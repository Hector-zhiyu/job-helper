// 后台服务：岗位数据、搜索采集、投递队列、AI 代理、资料同步
import { store, uid, today, detectLang } from '../shared/store';
import { t, initLang, lang } from '../shared/i18n';
import { detect, byId, normalizeUrl, hostOf, PLATFORMS } from '../shared/platforms';
import { aiReady, parseResume, scoreJobs, greeting as aiGreeting, extractJobsAI, chat, translateProfile } from '../shared/ai';
import type { Job, JobStatus, Site, AgentRun, InboxItem } from '../shared/types';
import { runInTab, waitTabReady, openOrReuse, notify, sleep } from './tabs';
import { startAgent, stopAgent, resumeAgent, approveAgent, answerAgent, saveAnswers, waitRun, waitFinal } from './agent';

initLang();
chrome.storage.onChanged.addListener((ch) => { if (ch.settings) initLang(); });

chrome.sidePanel?.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

const norm = (s: string) => String(s || '').toLowerCase().replace(/[\s·・|｜()（）\-_,，.。]/g, '');

let lock: Promise<any> = Promise.resolve();
function locked<T>(fn: () => Promise<T>): Promise<T> { const p = lock.then(fn, fn); lock = p.catch(() => {}); return p; }
const mutateJobs = <T>(fn: (jobs: Job[]) => T | Promise<T>) => locked(async () => { const jobs = await store.jobs(); const r = await fn(jobs); await chrome.storage.local.set({ jobs }); return r; });
const mutateQueue = <T>(fn: (q: any) => T | Promise<T>) => locked(async () => { const q = await store.queue(); const r = await fn(q); q.log = (q.log || []).slice(-80); await chrome.storage.local.set({ queue: q }); return r; });
const mutateSites = <T>(fn: (s: Site[]) => T | Promise<T>) => locked(async () => { const s = await store.sites(); const r = await fn(s); await chrome.storage.local.set({ sites: s }); return r; });
const qlog = (q: any, msg: string) => { (q.log ||= []).push({ at: Date.now(), msg }); };

function setStatus(job: Job, status: JobStatus, note?: string) {
  if (status && job.status !== status) {
    (job.history ||= []).push({ status, at: Date.now(), note: note || '' });
    job.status = status;
    if (status === 'applied' && !job.appliedAt) job.appliedAt = Date.now();
    if (status === 'queued') job.queuedAt = Date.now();
  }
  job.updatedAt = Date.now();
}

async function upsertJobs(list: any[], source: string, status?: JobStatus) {
  const want: JobStatus = status || (source === 'search' || source === 'page' ? 'found' : 'saved');
  return mutateJobs((jobs) => {
    let added = 0; const ids: string[] = [];
    for (const raw of list || []) {
      if (!raw || (!raw.title && !raw.url)) continue;
      const url = raw.url ? normalizeUrl(raw.url) : '';
      const key2 = norm(raw.title) + '@' + norm(raw.company);
      const ex = jobs.find((j) => (url && j.url === url) || (raw.company && norm(j.title) + '@' + norm(j.company) === key2));
      if (ex) {
        for (const k of ['title', 'company', 'salary', 'location', 'platform'] as const) if (!ex[k] && raw[k]) (ex as any)[k] = raw[k];
        if (raw.description && raw.description.length > (ex.description || '').length) ex.description = raw.description;
        if (ex.status === 'found' && want !== 'found') setStatus(ex, want);
        ids.push(ex.id); continue;
      }
      const job: Job = { id: uid(), platform: raw.platform || detect(hostOf(url)).id, title: raw.title || '', company: raw.company || '', salary: raw.salary || '', location: raw.location || '',
        url, description: raw.description || '', source, notes: '', createdAt: Date.now(), status: want, history: [{ status: want, at: Date.now() }] };
      if (raw.status && raw.status !== want) setStatus(job, raw.status);
      jobs.unshift(job); added++; ids.push(job.id);
    }
    return { added, total: jobs.length, ids };
  });
}

async function extractFromTab(tabId: number, source: string, siteId?: string) {
  const [r] = await runInTab(tabId, 'extractJobs');
  let jobs = r?.jobs || [];
  const settings = await store.settings();
  if (jobs.length < 3 && r?.candidates?.length && aiReady(settings.ai)) {
    const found = await extractJobsAI(settings.ai, (await chrome.tabs.get(tabId)).url || '', r.candidates).catch(() => []);
    jobs = jobs.concat(found.map((f: any) => ({ ...f, url: r.candidates[f.i]?.href, platform: siteId || r.platform })).filter((j: any) => j.url && j.title));
  }
  if (siteId) jobs.forEach((j: any) => { if (j.platform === 'other') j.platform = siteId; });
  const res = await upsertJobs(jobs, source);
  return { found: jobs.length, ...res };
}

async function search({ keyword, location, siteIds }: { keyword: string; location: string; siteIds: string[] }) {
  const settings = await store.settings();
  const sites = await store.sites();
  const opened: string[] = [];
  const pending = ((await chrome.storage.session.get('pendingExtract')).pendingExtract || {}) as Record<number, any>;
  for (const id of siteIds) {
    const site = sites.find((s) => s.id === id); if (!site) continue;
    const p = PLATFORMS.find((x) => x.id === id);
    const url = p?.search ? p.search(keyword, location, settings) : site.searchUrl ? site.searchUrl.replace('{kw}', encodeURIComponent(keyword)).replace('{loc}', encodeURIComponent(location || '')) : site.home;
    const tab = await chrome.tabs.create({ url, active: opened.length === 0 });
    opened.push(site.name);
    if (p?.search || site.searchUrl) pending[tab.id!] = { siteId: id };
    else if (aiReady(settings.ai)) {
      // 没有搜索链接的网站：让 AI 在页面上用搜索框搜索，然后采集
      (async () => {
        await waitTabReady(tab.id!);
        const run = await startAgent({ tabId: tab.id!, kind: 'search', title: `在 ${site.name} 搜索`, confirm: false,
          goal: `在这个网站上搜索岗位：关键词「${keyword}」${location ? `，地点「${location}」` : ''}。使用页面上的搜索框输入并搜索，看到岗位结果列表后 status=done。不要投递。` });
        let r = await waitRun(run.id);
        if (r.status === 'done') { const x = await extractFromTab(tab.id!, 'search', id); await chrome.storage.local.set({ lastSearchResult: { site: site.name, ...x, at: Date.now() } }); }
      })().catch(() => {});
    }
  }
  await chrome.storage.session.set({ pendingExtract: pending });
  return { opened };
}

const GOALS = {
  fill: '把用户档案填进当前页面的表单（多段经历按顺序对应填写）。只填写，不要点击提交、保存、发送或下一步按钮。能填的字段都填好后 status=done，message 说明填了什么、还有哪些需要用户自己填。',
  apply: (j: Partial<Job>, greet: string) => `在当前页面投递这个岗位：「${j.title || '当前岗位'}」${j.company ? '，公司「' + j.company + '」' : ''}。
找到并点击投递入口（如 Easy Apply、Apply、Quick apply、立即投递、立即沟通、申请职位）。出现申请表时，逐页用档案填写，需要简历时上传 resume 文件，点“下一步/Next/Review”继续，直到最终提交。
聊天式投递（如 Boss直聘、猎聘）：点“立即沟通”后，在聊天输入框发送这段打招呼语：「${greet}」。
如果页面显示已投递 / 已申请 / Applied / 继续沟通，说明之前投过：status=done，message 写“之前已投递过”。
看到投递成功的提示后 status=done。如果投递需要跳到公司官网，就跟过去完成申请。`,
  profile: `让这个网站上的在线简历 / 个人资料和用户档案一致。
如果当前不在简历编辑页，先找到入口（我的简历、在线简历、个人中心、编辑资料、Profile、Edit profile 等）。
逐个模块处理：基本信息、求职意向、个人优势、工作经历、教育经历、项目经历、技能。每个模块点“编辑/添加”，填好后点这个模块的“保存/完成/Save”。档案里有、网站上缺少的经历要“添加”。
所有模块处理完 status=done，message 总结改了哪些模块。`
};

async function makeGreeting(job: Partial<Job>, plang?: string) {
  const [settings, profile] = await Promise.all([store.settings(), store.profile(plang)]);
  if (settings.aiGreeting && aiReady(settings.ai)) { try { return await aiGreeting(settings.ai, profile, job, byId(job.platform || '').region); } catch {} }
  return String(settings.greetingTemplate || '').replace(/\{title\}/g, job.title || '').replace(/\{company\}/g, job.company || '')
    .replace(/\{name\}/g, profile.basic.name || '').replace(/\{years\}/g, profile.basic.workYears || '');
}

/** 这个页面用哪种语言的档案：网站设置 > 国内网站用中文、新加坡/海外用英文 > 按页面文字判断；没有该语言的档案就用默认档案 */
async function profileLangFor(tabId: number) {
  const [tab, sites, profiles, settings] = await Promise.all([chrome.tabs.get(tabId), store.sites(), store.profiles(), store.settings()]);
  const host = hostOf(tab.url || '');
  const bare = (h: string) => h.replace(/^www\./, '');
  const site = sites.find((s) => { const h = hostOf(s.home); return h && (bare(host) === bare(h) || host.endsWith('.' + bare(h))); }) || sites.find((s) => s.builtin && detect(host).id === s.id);
  let lang = site?.lang && site.lang !== 'auto' ? site.lang : site?.region === 'cn' ? 'zh' : site && ['sg', 'intl'].includes(site.region) ? 'en' : '';
  if (!lang) { try { const [info] = await runInTab(tabId, 'pageInfo'); lang = info?.lang || ''; } catch {} }
  const ok = (l: string) => { const p = profiles[l]; return !!p && !!(p.basic.name || p.work.length || p.education.length); };
  return ok(lang) ? lang : ok(settings.defaultProfileLang) ? settings.defaultProfileLang : Object.keys(profiles).find(ok) || settings.defaultProfileLang;
}

async function fillHere(tabId: number) {
  const plang = await profileLangFor(tabId);
  const [settings, profile] = await Promise.all([store.settings(), store.profile(plang)]);
  const ruled = await runInTab(tabId, 'fillProfile', [profile, { overwrite: settings.fillOverwrite }], true).catch(() => []);
  const filled = ruled.reduce((a: number, r: any) => a + (r?.filled || 0), 0);
  if (!aiReady(settings.ai)) return { mode: 'rules', filled, unmatched: [...new Set(ruled.flatMap((r: any) => r?.unmatched || []))].slice(0, 12) };
  const run = await startAgent({ tabId, kind: 'fill', title: t('填写这一页'), confirm: true, goal: GOALS.fill, profileLang: plang, extra: filled ? `（规则引擎已经先填好 ${filled} 个字段，检查并补全剩下的。）` : '' });
  return { mode: 'ai', filled, runId: run.id, lang: plang };
}

async function applyHere(tabId: number) {
  const settings = await store.settings();
  const [detail] = await runInTab(tabId, 'extractDetail');
  const up = detail?.title ? await upsertJobs([detail], 'detail', 'saved') : { ids: [] as string[] };
  const jobId = up.ids[0];
  if (!aiReady(settings.ai)) {
    const [r] = await runInTab(tabId, 'ruleApply', [settings.applyMode === 'auto']);
    if (jobId && ['applied', 'already'].includes(r?.result)) await mutateJobs((js) => { const j = js.find((x) => x.id === jobId); if (j) setStatus(j, 'applied', r.note); });
    return { mode: 'rules', ...r };
  }
  const plang = await profileLangFor(tabId);
  const greet = await makeGreeting(detail || {}, plang);
  const run = await startAgent({ tabId, kind: 'apply', title: detail?.title || t('投递岗位'), jobId, profileLang: plang, confirm: settings.applyMode !== 'auto', goal: GOALS.apply(detail || {}, greet) });
  waitFinal(run.id).then((r) => { if (r.status === 'done' && jobId) mutateJobs((js) => { const j = js.find((x) => x.id === jobId); if (j) setStatus(j, 'applied', r.message); }); });
  return { mode: 'ai', runId: run.id };
}

async function processNext() {
  const settings = await store.settings();
  const jobs = await store.jobs();
  const action = await mutateQueue((q) => {
    if (!q.running) return null;
    if (q.todayDate !== today()) { q.todayDate = today(); q.todayCount = 0; }
    if (q.todayCount >= settings.dailyCap) { q.running = false; qlog(q, t('已达到今日上限 {n} 个，队列已停止', { n: settings.dailyCap })); notify(t('求职助手'), t('今天的投递数量到上限了')); return null; }
    const next = jobs.filter((j) => j.status === 'queued' && j.url).sort((a, b) => (a.queuedAt || 0) - (b.queuedAt || 0))[0];
    if (!next) { q.running = false; q.currentJobId = null; qlog(q, t('队列已全部处理完')); store.inbox().then((l) => { const n = l.filter((x) => !x.resolved).length; notify(t('求职助手'), n ? t('投递队列处理完了，有 {n} 个岗位需要你处理，去“投递 → 待处理”查看', { n }) : t('投递队列已全部处理完')); }); return null; }
    q.currentJobId = next.id; q.dispatched = false; q.nextAt = 0;
    qlog(q, t('打开：{title}（{company}）', { title: next.title, company: next.company }));
    return { url: next.url, tabId: q.tabId };
  });
  if (!action) return;
  const tab = await openOrReuse(action.tabId, action.url, true);
  await mutateQueue((q) => { q.tabId = tab.id; });
}

async function dispatchApply() {
  const q = await store.queue();
  if (!q.running || !q.currentJobId || !q.tabId) return;
  const [settings, jobs] = await Promise.all([store.settings(), store.jobs()]);
  const job = jobs.find((j) => j.id === q.currentJobId);
  if (!job) return processNext();
  try {
    if (aiReady(settings.ai)) {
      const plang = await profileLangFor(q.tabId);
      const auto = settings.applyMode === 'auto';
      const run = await startAgent({ tabId: q.tabId, kind: 'apply', title: job.title, jobId: job.id, profileLang: plang, quiet: auto, confirm: !auto, goal: GOALS.apply(job, await makeGreeting(job, plang)) });
      const watch = async () => {
        const r: any = await waitRun(run.id);
        if (r.status === 'done') return handleResult({ jobId: job.id, result: /之前已投递|already applied/i.test(r.message) ? 'already' : 'applied', note: r.message });
        if (r.status === 'failed') { await addInbox({ kind: 'failed', job, run: r }); return handleResult({ jobId: job.id, result: 'failed', note: r.message }); }
        if (r.status === 'stopped') return handleResult({ jobId: job.id, result: 'skipped', note: t('已停止') });
        if (r.status === 'need_user' && r.block) { await addInbox({ kind: r.block, job, run: r }); return handleResult({ jobId: job.id, result: r.block, note: r.message }); }
        if (r.status === 'need_user' && auto) {
          // 全自动：这个岗位需要你回答问题，先跳过，记到“待处理”，继续下一个
          const msg = r.message;
          await addInbox({ kind: 'question', job, run: { ...r } });
          await stopAgent(r.id);
          return handleResult({ jobId: job.id, result: 'blocked', note: msg });
        }
        watch(); // 确认模式：等你确认或处理
      };
      watch();
    } else {
      const [r] = await runInTab(q.tabId, 'ruleApply', [settings.applyMode === 'auto']);
      if (r && r.result !== 'manual') await handleResult({ jobId: job.id, result: r.result, note: r.note });
      // manual：等用户在页面浮动面板点“已投递/跳过”
    }
  } catch (e: any) { await handleResult({ jobId: job.id, result: 'failed', note: t('页面无法操作：') + e.message }); }
}

const mutateInbox = <T>(fn: (l: InboxItem[]) => T | Promise<T>) => locked(async () => { const l = await store.inbox(); const r = await fn(l); await chrome.storage.local.set({ inbox: l.slice(-200) }); return r; });
async function addInbox({ kind, job, run }: { kind: InboxItem['kind']; job: Job; run?: AgentRun }) {
  const sites = await store.sites();
  const site = sites.find((s) => s.id === job.platform)?.name || hostOf(job.url);
  await mutateInbox((l) => {
    for (const x of l) if (x.jobId === job.id && !x.resolved) x.resolved = true; // 同一岗位只保留最新一条
    l.push({ id: uid(), at: Date.now(), kind, title: job.title, site, message: run?.message || '', url: job.url, jobId: job.id, runId: run?.id, questions: run?.questions });
  });
}

async function handleResult({ jobId, result, note }: { jobId: string; result: string; note?: string }) {
  const settings = await store.settings();
  const q0 = await store.queue();
  if (!jobId || jobId !== q0.currentJobId) return { ignored: true };
  const map: Record<string, JobStatus> = { applied: 'applied', already: 'applied', skipped: 'saved', failed: 'saved', blocked: 'saved' };
  await mutateJobs((jobs) => {
    const j = jobs.find((x) => x.id === jobId); if (!j) return;
    if (map[result]) setStatus(j, map[result], note);
    if (note) j.lastNote = note;
    j.blocked = result === 'blocked' || result === 'failed' ? note || ' ' : undefined;
    if (result === 'failed' || result === 'skipped') j.notes = [j.notes, `[${new Date().toLocaleString()}] ${result === 'failed' ? '投递没完成' : '已跳过'}${note ? '：' + note : ''}`].filter(Boolean).join('\n');
  });
  const labels: Record<string, string> = { applied: t('已投递'), already: t('之前已投递过'), skipped: t('跳过'), failed: t('没完成，已记到待处理'), blocked: t('需要你回答问题，已跳过并记到待处理'), captcha: t('遇到验证，已暂停'), login: t('需要登录，已暂停'), paused: t('已暂停') };
  const delay = await mutateQueue((q) => {
    qlog(q, `${labels[result] || result}${note ? (lang() === 'en' ? ': ' : '：') + note : ''}`);
    q.currentJobId = null; q.dispatched = false;
    if (result === 'applied') q.todayCount = (q.todayCount || 0) + 1;
    if (['captcha', 'login', 'paused'].includes(result)) { q.running = false; return -1; }
    if (!q.running) return -1;
    const ms = result === 'applied' ? 1000 * (settings.minDelay + Math.random() * Math.max(0, settings.maxDelay - settings.minDelay)) : 1500;
    q.nextAt = Date.now() + ms; return ms;
  });
  if (result === 'captcha' || result === 'login') notify(t('求职助手：需要你处理'), result === 'captcha' ? t('页面出现验证，完成后在侧边栏点“开始投递”继续') : t('需要先登录，登录后在侧边栏点“开始投递”继续'));
  if (delay < 0) return { ok: true };
  if (delay < 25000) setTimeout(processNext, delay); else chrome.alarms.create('jh-next', { when: Date.now() + delay });
  return { ok: true };
}

chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'jh-next') processNext(); });

chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (info.status !== 'complete') return;
  const pending = ((await chrome.storage.session.get('pendingExtract')).pendingExtract || {}) as Record<number, any>;
  if (pending[tabId]) {
    const meta = pending[tabId]; delete pending[tabId];
    await chrome.storage.session.set({ pendingExtract: pending });
    setTimeout(async () => {
      try { const r = await extractFromTab(tabId, 'search', meta.siteId); const sites = await store.sites(); await chrome.storage.local.set({ lastSearchResult: { site: sites.find((s) => s.id === meta.siteId)?.name, ...r, at: Date.now() } }); } catch {}
    }, 4500);
  }
  const go = await mutateQueue((q) => { if (q.running && q.tabId === tabId && q.currentJobId && !q.dispatched) { q.dispatched = true; return true; } return false; });
  if (go) setTimeout(dispatchApply, 2000);
});
chrome.tabs.onRemoved.addListener((tabId) => mutateQueue((q) => {
  if (q.tabId !== tabId) return; q.tabId = null;
  if (q.running) { q.running = false; q.currentJobId = null; qlog(q, t('投递标签页被关闭，队列已暂停')); }
}));

async function syncProfiles(siteIds: string[]) {
  const settings = await store.settings();
  if (!aiReady(settings.ai)) throw new Error(t('资料同步需要 AI：到“设置”里填写 API Key'));
  const sites = (await store.sites()).filter((s) => siteIds.includes(s.id));
  await chrome.storage.local.set({ sync: { running: true, siteIds, current: null, startedAt: Date.now() } });
  (async () => {
    let tabId: number | null = null;
    for (const site of sites) {
      const st = (await store.get<any>('sync', {}));
      if (!st.running) break;
      await chrome.storage.local.set({ sync: { ...st, current: site.id } });
      const url = site.profileUrl || site.home;
      const tab = await openOrReuse(tabId, url, true); tabId = tab.id!;
      await waitTabReady(tabId); await sleep(1500);
      let status = 'failed', message = '';
      try {
        const plang = await profileLangFor(tabId);
        const run = await startAgent({ tabId, kind: 'profile', title: t('同步资料到 {site}', { site: site.name }), siteId: site.id, profileLang: plang, quiet: true, confirm: settings.syncConfirm, goal: GOALS.profile, known: { 简历页: site.profileUrl || '', 首页: site.home } });
        let r: AgentRun = await waitRun(run.id);
        while (r.status === 'confirm') r = await waitRun(run.id); // 用户批准后会继续
        if (r.status === 'need_user') { await stopAgent(run.id); status = /登录/.test(r.message) ? 'login' : 'need_user'; }
        else status = r.status;
        message = r.message;
      } catch (e: any) { message = e.message; }
      await mutateSites((all) => { const s = all.find((x) => x.id === site.id); if (s) { s.lastSync = { at: Date.now(), status, message }; if (status === 'login') s.loginState = 'out'; else if (status === 'done') s.loginState = 'in'; } });
    }
    const st = await store.get<any>('sync', {});
    await chrome.storage.local.set({ sync: { ...st, running: false, current: null, endedAt: Date.now() } });
    notify(t('求职助手'), t('资料同步完成，去侧边栏“网站”页看结果'));
  })();
  return true;
}

type Handler = (m: any, sender: chrome.runtime.MessageSender) => any;
const tabOf = (m: any, s: chrome.runtime.MessageSender) => m.tabId || s.tab?.id;
const handlers: Record<string, Handler> = {
  whoami: (_m, s) => ({ tabId: s.tab?.id }),
  'panel.open': async (_m, s) => { if (s.tab?.windowId) await chrome.sidePanel.open({ windowId: s.tab.windowId }); return true; },
  'jobs.upsert': ({ jobs, source, status }) => upsertJobs(jobs, source || 'manual', status),
  'jobs.clearFound': () => mutateJobs((jobs) => { for (let i = jobs.length - 1; i >= 0; i--) if (jobs[i].status === 'found') jobs.splice(i, 1); return true; }),
  'agent.answer': ({ runId, answers }) => answerAgent(runId, answers || []),
  'answers.save': ({ items }) => saveAnswers(items || []),
  'inbox.resolve': async ({ id, answers, requeue }) => {
    if (answers?.length) await saveAnswers(answers.filter((x: any) => x.a?.trim()).map((x: any) => ({ ...x, source: 'user' })));
    const item = await mutateInbox((l) => { const x = l.find((i) => i.id === id); if (x) x.resolved = true; return x; });
    if (requeue && item?.jobId) await mutateJobs((jobs) => { const j = jobs.find((x) => x.id === item.jobId); if (j) { j.blocked = undefined; setStatus(j, 'queued'); } });
    return true;
  },
  'inbox.clear': () => mutateInbox((l) => { l.splice(0, l.length, ...l.filter((x) => !x.resolved)); }),
  'ai.translateProfile': async ({ from, to }) => {
    const s = await store.settings(); const p = await store.profile(from);
    const out = await translateProfile(s.ai, p, to);
    await store.saveProfile(to, { ...out, avatar: p.avatar, resumeFile: null });
    return true;
  },
  'jobs.update': ({ id, patch }) => mutateJobs((jobs) => { const j = jobs.find((x) => x.id === id); if (!j) return false; const { status, ...rest } = patch || {}; Object.assign(j, rest); if (status) setStatus(j, status); else j.updatedAt = Date.now(); return true; }),
  'jobs.setStatus': ({ ids, status }) => mutateJobs((jobs) => { for (const j of jobs) if (ids.includes(j.id)) setStatus(j, status); return true; }),
  'jobs.delete': ({ ids }) => mutateJobs((jobs) => { for (let i = jobs.length - 1; i >= 0; i--) if (ids.includes(jobs[i].id)) jobs.splice(i, 1); return true; }),
  search: (m) => search(m),
  'extract.tab': (m, s) => extractFromTab(tabOf(m, s), 'page'),
  'job.saveHere': async (m, s) => { const [d] = await runInTab(tabOf(m, s), 'extractDetail'); if (!d?.title) throw new Error(t('没识别到岗位信息')); return upsertJobs([d], 'detail', 'saved'); },
  'agent.fillHere': (m, s) => fillHere(tabOf(m, s)),
  'agent.applyHere': (m, s) => applyHere(tabOf(m, s)),
  'agent.stop': ({ runId }) => stopAgent(runId),
  'agent.resume': ({ runId }) => resumeAgent(runId),
  'agent.approve': ({ runId }) => approveAgent(runId),
  'queue.start': async () => { await mutateQueue((q) => { q.running = true; q.currentJobId = null; q.dispatched = false; qlog(q, t('开始投递')); }); processNext(); return true; },
  'queue.stop': async () => { chrome.alarms.clear('jh-next'); await mutateQueue((q) => { q.running = false; q.currentJobId = null; q.nextAt = 0; qlog(q, t('已暂停')); }); return true; },
  'queue.skipWait': async () => { chrome.alarms.clear('jh-next'); processNext(); return true; },
  'queue.result': (m) => handleResult(m),
  'queue.clearLog': () => mutateQueue((q) => { q.log = []; }),
  'sites.add': ({ site }) => mutateSites((all) => { const s: Site = { id: 'c_' + uid(), name: site.name, region: 'other', home: site.home, profileUrl: site.profileUrl || '', searchUrl: site.searchUrl || '', enabled: true }; all.push(s); return s; }),
  'sites.update': ({ id, patch }) => mutateSites((all) => { const s = all.find((x) => x.id === id); if (s) Object.assign(s, patch); return true; }),
  'sites.remove': ({ id }) => mutateSites((all) => { const i = all.findIndex((x) => x.id === id && !x.builtin); if (i >= 0) all.splice(i, 1); return true; }),
  'sites.openLogins': async ({ ids }) => { const sites = (await store.sites()).filter((s) => ids.includes(s.id)); for (const [i, s] of sites.entries()) await chrome.tabs.create({ url: s.home, active: i === 0 }); return sites.length; },
  'sync.start': ({ ids }) => syncProfiles(ids),
  'sync.stop': async () => { const st = await store.get<any>('sync', {}); await chrome.storage.local.set({ sync: { ...st, running: false } }); for (const r of await store.runs()) if (r.kind === 'profile' && r.status === 'running') await stopAgent(r.id); return true; },
  'ai.test': async () => chat((await store.settings()).ai, 'You are an assistant', 'Reply with exactly: OK', 20),
  'ai.parseResume': async ({ input }) => parseResume((await store.settings()).ai, input),
  'ai.ready': async () => aiReady((await store.settings()).ai),
  'ai.score': async ({ ids }) => {
    const [s, profile, jobs] = await Promise.all([store.settings(), store.profile(), store.jobs()]);
    const targets = jobs.filter((j) => ids.includes(j.id)); let done = 0;
    for (let i = 0; i < targets.length; i += 15) {
      const scores = await scoreJobs(s.ai, profile, targets.slice(i, i + 15));
      await mutateJobs((all) => { for (const r of scores || []) { const j = all.find((x) => x.id === r.id); if (j) { j.score = Number(r.score) || 0; j.scoreReason = r.reason || ''; done++; } } });
    }
    return { done };
  }
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const h = handlers[msg?.type]; if (!h) return false;
  Promise.resolve().then(() => h(msg, sender)).then((data) => sendResponse({ ok: true, data })).catch((e) => sendResponse({ ok: false, error: e?.message || String(e) }));
  return true;
});

// 浏览器重启后，把残留的“进行中”状态标记为中断
chrome.runtime.onStartup.addListener(async () => {
  const runs = await store.runs();
  runs.forEach((r) => { if (r.status === 'running') { r.status = 'stopped'; r.message = '浏览器重启，任务已中断'; } });
  await chrome.storage.local.set({ agentRuns: runs });
  await mutateQueue((q) => { q.running = false; q.currentJobId = null; });
});
