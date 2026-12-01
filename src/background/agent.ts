// AI 页面代理：读页面 → 让 AI 决定动作 → 执行 → 再读页面，直到完成或需要用户处理
import { store, uid, normQ } from '../shared/store';
import { t, lang } from '../shared/i18n';
import type { Profile, QA } from '../shared/types';
import { agentStep, agentUserPrompt, aiReady } from '../shared/ai';
import type { AgentAction, AgentKind, AgentRun } from '../shared/types';
import { runInTab, runInTabNav, waitTabReady, notify, sleep } from './tabs';

const live = new Map<string, AgentRun>();
const waiters = new Map<string, ((r: AgentRun) => void)[]>();
let saveTimer: any = null;

async function persist(run: AgentRun) {
  live.set(run.id, run);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const runs = await store.runs();
    const map = new Map(runs.map((r) => [r.id, r]));
    for (const r of live.values()) map.set(r.id, JSON.parse(JSON.stringify(r)));
    const all = [...map.values()].sort((a, b) => b.startedAt - a.startedAt).slice(0, 25);
    await chrome.storage.local.set({ agentRuns: all });
  }, 60);
}
async function getRun(id: string) { return live.get(id) || (await store.runs()).find((r) => r.id === id); }

function finish(run: AgentRun, status: AgentRun['status'], message: string) {
  run.status = status; run.message = message;
  if (['done', 'failed', 'stopped'].includes(status)) run.endedAt = Date.now();
  persist(run);
  if (['confirm', 'need_user'].includes(status)) if (!(run as any).quiet) notify(status === 'confirm' ? t('求职助手：等你确认') : t('求职助手：需要你处理'), message);
  const ws = waiters.get(run.id) || []; waiters.delete(run.id); ws.forEach((f) => f(run));
}

export function waitRun(id: string): Promise<AgentRun> {
  return new Promise((res) => { const l = waiters.get(id) || []; l.push(res); waiters.set(id, l); });
}
/** 等到运行真正结束（完成/失败/停止），中间的“等确认/需要处理”会继续等 */
export async function waitFinal(id: string): Promise<AgentRun> {
  for (;;) { const r = await waitRun(id); if (['done', 'failed', 'stopped'].includes(r.status)) return r; }
}

export interface StartOpts { tabId: number; kind: AgentKind; goal: string; title: string; jobId?: string; siteId?: string; confirm: boolean; extra?: string; known?: Record<string, string>; profileLang?: string; quiet?: boolean }

export async function startAgent(o: StartOpts) {
  const settings = await store.settings();
  if (!aiReady(settings.ai)) throw new Error('这个功能需要 AI：到“设置”里填写 API Key');
  for (const r of live.values()) if (r.tabId === o.tabId && ['running', 'confirm', 'need_user'].includes(r.status)) finish(r, 'stopped', t('被新任务替换'));
  const run: AgentRun = { id: uid(), tabId: o.tabId, kind: o.kind, goal: o.goal, title: o.title, status: 'running', message: t('读取页面中…'), steps: [], startedAt: Date.now(), jobId: o.jobId, siteId: o.siteId, profileLang: o.profileLang };
  (run as any).opts = { confirm: o.confirm, extra: o.extra || '', known: o.known || {} };
  (run as any).quiet = !!o.quiet;
  await persist(run);
  loop(run.id);
  return run;
}

export async function stopAgent(id: string) { const r = await getRun(id); if (r) { live.set(r.id, r); finish(r, 'stopped', t('已停止')); } }
export async function resumeAgent(id: string) {
  const r = await getRun(id); if (!r || !['need_user', 'confirm', 'failed'].includes(r.status)) return;
  live.set(r.id, r); r.status = 'running'; r.message = t('继续…'); r.pending = undefined; persist(r); loop(r.id);
}
export async function answerAgent(id: string, answers: { q: string; a: string }[]) {
  const r = await getRun(id); if (!r) return;
  await saveAnswers(answers.filter((x) => x.a.trim()).map((x) => ({ ...x, source: 'user' as const })));
  live.set(r.id, r);
  ((r as any).history ||= []).push(`用户回答了问题：${answers.map((x) => `「${x.q}」=${x.a}`).join('；')}。这些答案已存进问答库。`);
  r.questions = undefined;
  await resumeAgent(id);
}

// 问答库：自动收集表单上填过的答案
let ansLock: Promise<any> = Promise.resolve();
export function saveAnswers(items: { q: string; a: string; source: QA['source']; site?: string }[]) {
  if (!items.length) return Promise.resolve();
  ansLock = ansLock.then(async () => {
    const list = await store.answers();
    for (const it of items) {
      const q = it.q.trim().slice(0, 200), a = String(it.a).trim().slice(0, 1000);
      if (!q || !a) continue;
      const ex = list.find((x) => normQ(x.q) === normQ(q));
      if (ex) { if (ex.source === 'user' && it.source === 'auto' && ex.a) continue; ex.a = a; ex.updatedAt = Date.now(); if (it.source === 'user') ex.source = 'user'; else if (ex.source === 'preset') ex.source = 'auto'; }
      else list.push({ id: uid(), q, a, source: it.source, site: it.site, updatedAt: Date.now() });
    }
    await chrome.storage.local.set({ answers: list });
  }).catch(() => {});
  return ansLock;
}
const SKIP_LABEL = /search|搜索|password|密码|验证码|captcha|keyword|关键词|^(first|last|full|given|family)?\s*name$|姓名|e-?mail|邮箱|phone|手机|电话|^address|地址/i;
export function harvest(snap: any, profile: Profile, site: string) {
  const known = JSON.stringify(profile).toLowerCase();
  const items: { q: string; a: string; source: 'auto'; site: string }[] = [];
  for (const f of snap?.fields || []) {
    const q = String(f.label || '').split(' | ')[0].trim();
    const a = String(f.value || '').trim();
    if (!q || q.length < 2 || !a || a.length > 300 || SKIP_LABEL.test(q) || ['file', 'password', 'hidden'].includes(f.type)) continue;
    if (/^(请选择|select|choose|--)/i.test(a)) continue;
    if (known.includes(a.toLowerCase()) && a.length > 2) continue; // 档案里已有的信息不重复记
    items.push({ q, a, source: 'auto', site });
  }
  return saveAnswers(items);
}

export async function approveAgent(id: string) {
  const r = await getRun(id); if (!r || r.status !== 'confirm') return;
  live.set(r.id, r);
  // 提交前把表单上的答案（包括你手动改过的）收进问答库
  try { const [snap] = await runInTab(r.tabId, 'snapshot'); if (snap) await harvest(snap, await store.profile(r.profileLang), new URL(snap.url).hostname); } catch {}
  const pending = r.pending || [];
  r.status = 'running'; r.message = t('已批准，正在提交…'); r.pending = undefined; persist(r);
  const results = await runInTabNav(r.tabId, 'exec', [pending]).then((x) => x[0] || []).catch((e) => ['出错：' + e.message]);
  r.steps.push({ at: Date.now(), thought: '用户批准后提交', actions: pending, results });
  ((r as any).history ||= []).push(`用户批准后执行：${results.join('，')}`);
  persist(r);
  await sleep(2000);
  loop(r.id);
}

async function loop(id: string) {
  const run = live.get(id); if (!run) return;
  const settings = await store.settings();
  const opts = (run as any).opts || { confirm: true, extra: '', known: {} };
  const history: string[] = ((run as any).history ||= []);
  let sameCount = 0, lastSig = '', errCount = 0;
  while (run.status === 'running') {
    if (run.steps.length >= settings.agentMaxSteps) return finish(run, 'failed', t('已经尝试 {n} 步还没完成，请看一下页面', { n: settings.agentMaxSteps }));
    try {
      await waitTabReady(run.tabId);
      await sleep(700);
      if (run.status !== 'running') return;
      const block = (await runInTab(run.tabId, 'detectBlock'))[0];
      if (block) (run as any).block = block;
      if (block) return finish(run, 'need_user', block === 'login' ? t('需要先登录这个网站。登录后点“继续”。') : t('页面出现了验证，请手动完成后点“继续”。'));
      const snap = (await runInTab(run.tabId, 'snapshot'))[0];
      if (!snap) throw new Error('读取不到页面');
      errCount = 0;
      const profile = await store.profile(run.profileLang);
      if (run.kind === 'apply' || run.kind === 'fill') harvest(snap, profile, new URL(snap.url).hostname);
      const answers = (await store.answers()).filter((x) => x.a).map((x) => ({ q: x.q, a: x.a }));
      const prompt = agentUserPrompt({ goal: run.goal, profile, snapshot: snap, history, known: opts.known, confirmBeforeSubmit: opts.confirm, overwrite: settings.fillOverwrite, extra: opts.extra, answers, replyLang: lang() });
      const resp = await agentStep(settings.ai, prompt);
      if (run.status !== 'running') return;
      const labels = new Map<string, string>();
      for (const f of [...snap.fields, ...snap.buttons, ...snap.links]) labels.set(f.id, (f.label || f.text || '').split(' | ')[0]);
      const acts: AgentAction[] = resp.actions.map((a: AgentAction) => ({ ...a, label: labels.get(a.id || '') || a.url || '' }));
      const step = { at: Date.now(), thought: resp.thought, actions: acts, results: [] as string[], url: snap.url };
      run.steps.push(step);
      run.message = resp.message || resp.thought;
      persist(run);

      if (resp.status === 'need_user') {
        run.questions = resp.questions?.length ? resp.questions : undefined;
        history.push(`第${run.steps.length}步：需要用户处理（${resp.message}）`);
        return finish(run, 'need_user', resp.message || t('需要你处理一下页面'));
      }
      if (resp.status === 'confirm') {
        run.pending = acts;
        history.push(`第${run.steps.length}步：等待用户批准提交`);
        return finish(run, 'confirm', resp.message || t('表单已填好，确认后提交'));
      }
      if (acts.length) {
        step.results = (await runInTabNav(run.tabId, 'exec', [acts]))[0] || [];
        persist(run);
      }
      history.push(`第${run.steps.length}步：${resp.message}｜动作：${acts.map((a) => `${a.type} ${a.id || a.url || ''}${a.label ? `(${a.label})` : ''}${a.value ? '=' + String(a.value).slice(0, 30) : ''}`).join('；') || '无'}｜结果：${step.results.join('；')}`);
      if (resp.status === 'done') return finish(run, 'done', resp.message || t('完成'));
      const sig = snap.url + '|' + JSON.stringify(acts);
      sameCount = sig === lastSig ? sameCount + 1 : 0; lastSig = sig;
      if (sameCount >= 2) return finish(run, 'need_user', t('页面好像没有变化，可能卡住了，请看一下'));
      await sleep(900);
    } catch (e: any) {
      const tabGone = await chrome.tabs.get(run.tabId).then(() => false, () => true);
      if (tabGone) return finish(run, 'failed', t('页面已关闭'));
      errCount++;
      if (errCount > 6) return finish(run, 'failed', t('页面一直无法读取：') + e.message);
      history.push('出错：' + e.message);
      if (/AI 请求失败|API Key|无法解析/.test(e.message)) { run.steps.push({ at: Date.now(), thought: e.message, actions: [] }); if (run.steps.filter((s) => !s.actions.length).length >= 3) return finish(run, 'failed', e.message); }
      await sleep(1500);
    }
  }
}

export async function activeRunForTab(tabId: number) {
  for (const r of live.values()) if (r.tabId === tabId && ['running', 'confirm', 'need_user'].includes(r.status)) return r;
  return null;
}
