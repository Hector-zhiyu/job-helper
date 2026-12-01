// 页面读写：给 AI 的页面快照、执行 AI 动作、岗位采集、岗位详情、登录/验证码检测
import { detect, normalizeUrl, type Platform } from '../shared/platforms';
import type { AgentAction } from '../shared/types';
import { detectLang } from '../shared/store';
import { labelTexts, setNative, fillFile, fillSelect, mark } from './filler';

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const clean = (s: any) => String(s ?? '').replace(/\s+/g, ' ').trim();
const cut = (s: any, n: number) => { const t = clean(s); return t.length > n ? t.slice(0, n) + '…' : t; };

export function isShown(el: Element) {
  if ((globalThis as any).__JH_TEST) return true;
  const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
  const st = getComputedStyle(el); return st.visibility !== 'hidden' && st.display !== 'none' && st.opacity !== '0';
}

export function topDialog(): Element | null {
  const ds = [...document.querySelectorAll('[role="dialog"],[role="alertdialog"],[aria-modal="true"],dialog[open],.artdeco-modal,.ant-modal-wrap,.el-dialog,.modal.show')]
    .filter((d) => isShown(d) && !d.closest('#jh-root') && d.querySelector('input,select,textarea,button'));
  return ds[ds.length - 1] || null;
}

let seq = 0;
const SEL = 'input,select,textarea,button,a[href],[role="button"],[role="link"],[role="combobox"],[role="option"],[role="menuitem"],[role="tab"],[role="checkbox"],[role="radio"],[role="switch"],[contenteditable="true"],[aria-haspopup]';
export function snapshot() {
  const dialog = topDialog();
  const root = dialog || document.body;
  const fields: any[] = [], buttons: any[] = [], links: any[] = [];
  const seenLink = new Set<string>();
  for (const el of root.querySelectorAll<HTMLElement>(SEL)) {
    if (el.closest('#jh-root')) continue;
    const tag = el.tagName.toLowerCase();
    const type = ((el as any).type || '').toLowerCase();
    const isFile = tag === 'input' && type === 'file';
    if (tag === 'input' && type === 'hidden') continue;
    if (!isFile && !isShown(el)) continue;
    if ((el as any).disabled) continue;
    if (!el.dataset.jhId) el.dataset.jhId = 'e' + ++seq;
    const id = el.dataset.jhId;
    const role = el.getAttribute('role') || '';
    const isField = ['input', 'select', 'textarea'].includes(tag) || el.isContentEditable || role === 'combobox';
    if (isField) {
      const f: any = { id, kind: tag === 'select' ? 'select' : el.isContentEditable ? 'editable' : role === 'combobox' && tag !== 'input' ? 'combobox' : tag, label: cut(labelTexts(el).slice(0, 3).join(' | '), 120) };
      if (type && type !== 'text') f.type = type;
      if (tag === 'select') { f.options = [...(el as HTMLSelectElement).options].slice(0, 50).map((o) => cut(o.text, 40)); f.value = cut((el as HTMLSelectElement).selectedOptions[0]?.text, 40); }
      else if (type === 'checkbox' || type === 'radio') f.checked = (el as HTMLInputElement).checked;
      else if (isFile) f.hasFile = !!(el as HTMLInputElement).files?.length;
      else f.value = cut(el.isContentEditable ? el.textContent : (el as any).value, 80) || undefined;
      if ((el as any).required || el.getAttribute('aria-required') === 'true') f.required = true;
      if (el.getAttribute('aria-invalid') === 'true') f.invalid = true;
      if (role === 'combobox') f.expanded = el.getAttribute('aria-expanded');
      fields.push(f);
    } else if (tag === 'a' && !role) {
      const text = cut(el.innerText || el.getAttribute('aria-label') || el.title, 60);
      const href = (el as HTMLAnchorElement).href;
      if (!text || !href || href.startsWith('javascript') || seenLink.has(href)) continue;
      seenLink.add(href);
      let path = href; try { const u = new URL(href); path = u.origin === location.origin ? u.pathname + u.search : href; } catch {}
      links.push({ id, text, href: cut(path, 100) });
    } else {
      const text = cut(el.innerText || el.getAttribute('aria-label') || el.title || (el as any).value, 60);
      if (!text) continue;
      const b: any = { id, kind: role || tag, text };
      if (role === 'option' || role === 'tab' || role === 'checkbox' || role === 'radio' || role === 'switch') b.selected = el.getAttribute('aria-selected') || el.getAttribute('aria-checked') || undefined;
      buttons.push(b);
    }
  }
  const textRoot = (dialog || document.querySelector('main') || document.body) as HTMLElement;
  return {
    url: location.href, title: document.title, inDialog: !!dialog,
    headings: [...root.querySelectorAll('h1,h2,h3')].filter(isShown).slice(0, 10).map((h) => cut((h as HTMLElement).innerText, 60)),
    errors: [...root.querySelectorAll('[role="alert"],[class*="error" i],[class*="invalid" i]')].filter(isShown).map((e) => cut((e as HTMLElement).innerText, 80)).filter(Boolean).slice(0, 6),
    text: cut(textRoot.innerText, dialog ? 2500 : 1800),
    fields: fields.slice(0, 120), buttons: buttons.slice(0, 90), links: links.slice(0, dialog ? 20 : 70)
  };
}

function byId(id?: string) { return id ? document.querySelector<HTMLElement>(`[data-jh-id="${CSS.escape(id)}"]`) : null; }
function nameOf(el: HTMLElement) { return cut(labelTexts(el)[0] || el.innerText || el.getAttribute('aria-label') || el.tagName, 24); }
function realClick(el: HTMLElement) {
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect(); const o = { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, view: window };
  el.dispatchEvent(new PointerEvent('pointerdown', o)); el.dispatchEvent(new MouseEvent('mousedown', o));
  el.dispatchEvent(new PointerEvent('pointerup', o)); el.dispatchEvent(new MouseEvent('mouseup', o));
  el.click();
}

export async function exec(actions: AgentAction[]) {
  const results: string[] = [];
  const { profile } = (await chrome.storage.local.get('profile')) as any;
  for (const a of actions || []) {
    try {
      if (a.type === 'scroll') { const d = topDialog(); const sc = d?.querySelector('[class*="content" i]') || d; if (sc && sc.scrollHeight > sc.clientHeight) sc.scrollBy(0, sc.clientHeight * 0.8); else window.scrollBy(0, innerHeight * 0.8); results.push('向下滚动'); await sleep(500); continue; }
      if (a.type === 'wait') { await sleep(1200); results.push('等待'); continue; }
      if (a.type === 'navigate') { if (a.url) { location.href = new URL(a.url, location.href).href; results.push('打开 ' + cut(a.url, 60)); } break; }
      const el = byId(a.id);
      if (!el) { results.push(`找不到元素 ${a.id}`); continue; }
      const nm = nameOf(el);
      if (a.type === 'fill') {
        el.scrollIntoView({ block: 'center' }); el.focus();
        if (el.isContentEditable) { el.textContent = a.value || ''; el.dispatchEvent(new InputEvent('input', { bubbles: true })); }
        else setNative(el, a.value ?? '');
        mark(el); results.push(`填写「${nm}」`);
      } else if (a.type === 'select') {
        if (el.tagName === 'SELECT') { const ok = fillSelect(el, a.value); if (ok) mark(el); results.push(ok ? `选择「${nm}」= ${a.value}` : `「${nm}」没有选项 ${a.value}`); }
        else { realClick(el); results.push(`点击「${nm}」`); }
      } else if (a.type === 'click' || a.type === 'check') {
        const inp = el as HTMLInputElement;
        if (a.type === 'check' && (inp.checked || el.getAttribute('aria-checked') === 'true')) { results.push(`「${nm}」已选中`); continue; }
        const link = el.closest('a') as HTMLAnchorElement | null;
        if (link && link.target === '_blank' && link.href && !link.href.startsWith('javascript')) { location.href = link.href; results.push(`打开「${nm}」`); break; }
        realClick(el); results.push(`点击「${nm}」`);
        await sleep(400);
      } else if (a.type === 'upload') {
        const file = a.file === 'avatar' ? (profile?.avatar ? { name: 'avatar.png', type: 'image/png', dataUrl: profile.avatar } : null) : profile?.resumeFile;
        if (!file) { results.push('档案里没有' + (a.file === 'avatar' ? '头像' : '简历附件')); continue; }
        results.push(await uploadTo(el, file));
      } else if (a.type === 'press') {
        el.focus();
        for (const t of ['keydown', 'keypress', 'keyup']) el.dispatchEvent(new KeyboardEvent(t, { key: a.key || 'Enter', code: a.key || 'Enter', keyCode: 13, which: 13, bubbles: true }));
        results.push(`按 ${a.key || 'Enter'}`);
      }
      await sleep(180 + Math.random() * 220);
    } catch (e: any) { results.push(`出错：${e.message}`); }
  }
  return results;
}

// 上传文件：支持普通上传框、隐藏上传框和拖放上传区
async function toFile(f: { name: string; type: string; dataUrl: string }) {
  const blob = await (await fetch(f.dataUrl)).blob();
  return new File([blob], f.name, { type: f.type || blob.type, lastModified: Date.now() });
}
function findFileInput(el: HTMLElement, file: File): HTMLInputElement | null {
  if (el instanceof HTMLInputElement && el.type === 'file') return el;
  for (const sib of [el.previousElementSibling, el.nextElementSibling]) if (sib instanceof HTMLInputElement && sib.type === 'file') return sib;
  const forId = el.closest('label')?.getAttribute('for') || el.getAttribute('for');
  if (forId) { const x = document.getElementById(forId); if (x instanceof HTMLInputElement && x.type === 'file') return x; }
  let node: HTMLElement | null = el;
  for (let i = 0; i < 4 && node; i++) {
    const xs = node.querySelectorAll<HTMLInputElement>('input[type=file]');
    if (xs.length === 1) return xs[0];
    if (xs.length > 1) break;
    node = node.parentElement;
  }
  // 点的是“上传简历”这类按钮：整个弹窗/页面里只有一个合适的上传框时用它
  if (!/上传|upload|attach|附件|简历|resume|cv/i.test(el.innerText || el.getAttribute('aria-label') || '')) return null;
  const scope = topDialog() || document;
  const all = [...scope.querySelectorAll<HTMLInputElement>('input[type=file]')];
  const fit = all.filter((x) => acceptOk(x, file) && !/image|avatar|photo|头像/i.test(x.accept + ' ' + x.name + ' ' + x.id));
  return fit.length === 1 ? fit[0] : all.length === 1 ? all[0] : null;
}
function acceptOk(input: HTMLInputElement, f: File) {
  const acc = (input.accept || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  if (!acc.length) return true;
  const ext = '.' + f.name.split('.').pop()!.toLowerCase();
  return acc.some((a) => a === ext || a === f.type || (a.endsWith('/*') && f.type.startsWith(a.slice(0, -1))));
}
export async function uploadTo(el: HTMLElement, fileMeta: { name: string; type: string; dataUrl: string }) {
  const file = await toFile(fileMeta);
  const input = findFileInput(el, file);
  const count = () => { const t = document.body.innerText; const base = file.name.replace(/\.[^.]+$/, ''); return t.split(base).length - 1; };
  const before = count();
  const shown = () => count() > before;
  if (input) {
    if (!acceptOk(input, file)) return `上传框只接受 ${input.accept}，而简历附件是 ${file.name}`;
    const dt = new DataTransfer(); dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  // 拖放上传区：没有上传框，或者上传框没反应
  if (!input || !shown()) {
    const zone = (input && (input.closest('[class*="drop" i],[class*="upload" i]') as HTMLElement)) || el;
    const dt = new DataTransfer(); dt.items.add(file);
    for (const t of ['dragenter', 'dragover', 'drop']) zone.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt }));
  }
  for (let i = 0; i < 16; i++) { if (shown()) return `已上传 ${file.name}`; await sleep(300); }
  return input?.files?.length ? `已选择 ${file.name}（页面暂未显示文件名，可能还在上传）` : '没找到能上传文件的地方';
}

export function detectBlock(): null | 'captcha' | 'login' {
  const url = location.href.toLowerCase();
  if (/captcha|security-check|checkpoint\/challenge|\/robot/.test(url)) return 'captcha';
  if ([...document.querySelectorAll('iframe')].some((f) => /captcha|geetest|recaptcha|hcaptcha|turnstile|nc_iframe/.test((f.src || '').toLowerCase()) && isShown(f))) return 'captcha';
  if ([...document.querySelectorAll('[class*="captcha" i],[class*="geetest" i],[id*="captcha" i]')].some(isShown)) return 'captcha';
  const body = (document.body?.innerText || '').slice(0, 3000);
  if (/请完成(安全)?验证|滑动验证|拖动滑块|人机验证|verify you are (a )?human|are you a robot/i.test(body)) return 'captcha';
  const pw = [...document.querySelectorAll('input[type="password"]')].some(isShown);
  if (/\/(login|signin|sign-in|passport|uas\/login|authwall)/.test(url) || (pw && /登录|log ?in|sign ?in/i.test(body.slice(0, 1500)))) return 'login';
  return null;
}

export function findButton(texts: string[]) {
  const cands = [...document.querySelectorAll<HTMLElement>('button,a,[role="button"],[class*="btn" i],input[type="submit"],input[type="button"]')]
    .filter((el) => !el.closest('#jh-root') && isShown(el));
  const t = (el: HTMLElement) => clean(el.innerText || (el as any).value || el.getAttribute('aria-label') || '');
  for (const w of texts.map((x) => x.toLowerCase())) { const ex = cands.find((el) => t(el).toLowerCase() === w); if (ex) return ex; }
  for (const w of texts.map((x) => x.toLowerCase())) {
    const near = cands.filter((el) => { const x = t(el).toLowerCase(); return x.length <= w.length + 8 && x.includes(w); }).sort((a, b) => t(a).length - t(b).length)[0];
    if (near) return near;
  }
  return null;
}
export async function ruleApply(auto: boolean): Promise<{ result: string; note?: string }> {
  const p = detect(location.hostname);
  const block = detectBlock(); if (block) return { result: block };
  let btn: HTMLElement | null = null;
  for (let i = 0; i < 16 && !btn; i++) {
    if (findButton(p.doneTexts)) return { result: 'already', note: '之前已投递' };
    btn = findButton(p.applyTexts); if (!btn) await sleep(500);
  }
  if (!btn) return { result: auto && p.autoApply ? 'failed' : 'manual', note: '没找到投递按钮' };
  btn.scrollIntoView({ block: 'center' });
  btn.style.outline = '3px solid #D8432F'; btn.style.outlineOffset = '3px';
  if (!(auto && p.autoApply)) return { result: 'manual', note: '已标出投递按钮' };
  await sleep(800 + Math.random() * 1200); btn.click(); await sleep(2500);
  const b2 = detectBlock(); if (b2) return { result: b2 };
  const ok = /投递成功|申请成功|已投递|已申请|发送成功|已向.{0,10}发送|继续沟通|application (sent|submitted)/i.test(document.body.innerText.slice(0, 20000));
  return { result: 'applied', note: ok ? '' : '已点击，未检测到成功提示' };
}

const SALARY_RE = /(\d+(\.\d+)?\s*[-~–至]\s*\d+(\.\d+)?\s*[kK万千]|\d+(\.\d+)?\s*[kK万千](\s*[·x×]\s*\d+薪)?|[$S]\$?\s?[\d,]{3,}(\s*[-–]\s*[$S]?\$?\s?[\d,]{3,})?|薪资面议|面议|negotiable)/i;
const lines = (el: HTMLElement) => String(el.innerText || el.textContent || '').split(/\n+/).map(clean).filter(Boolean);
const textOf = (root: Element, sel?: string) => { if (!sel) return ''; const n = root.querySelector<HTMLElement>(sel); return n ? clean(n.innerText || n.textContent) : ''; };

// LinkedIn 新版搜索页：岗位卡片没有链接，需要逐个点击卡片，从地址栏的 currentJobId 得到岗位链接
async function linkedinCards() {
  const cards = [...document.querySelectorAll<HTMLElement>('div[role="button"][componentkey], li[data-occludable-job-id], div[data-job-id]')]
    .filter((d) => !d.closest('#jh-root') && d.innerText.length < 600 && d.innerText.split('\n').filter((s) => s.trim()).length >= 3);
  const jobs: any[] = [];
  const startUrl = location.href;
  for (const card of cards.slice(0, 30)) {
    const ls = lines(card).filter((l) => !/^已选中，|^\(|已通过验证/.test(l));
    const raw = lines(card)[0] || '';
    const title = (ls[0] || raw.replace(/^已选中，/, '').replace(/\s*\(已通过验证的职位\)|\s*\(Verified job\)/i, '')).slice(0, 100);
    let id = card.getAttribute('data-occludable-job-id') || card.getAttribute('data-job-id') || '';
    if (!id) {
      card.scrollIntoView({ block: 'center' }); card.click();
      for (let i = 0; i < 12; i++) { await sleep(150); const m = location.search.match(/currentJobId=(\d+)/); if (m && !jobs.some((j) => j.url.includes(m[1]))) { id = m[1]; break; } }
    }
    if (!id || !title) continue;
    jobs.push({ platform: 'linkedin', url: `https://www.linkedin.com/jobs/view/${id}/`, title, company: (ls[1] || '').slice(0, 60), location: (ls[2] || '').slice(0, 60), salary: (ls.find((l) => SALARY_RE.test(l)) || '').slice(0, 40) });
  }
  if (location.href !== startUrl) history.replaceState(history.state, '', startUrl);
  return jobs;
}

export async function extractJobs() {
  const platform: Platform = detect(location.hostname);
  const groups = new Map<string, HTMLAnchorElement[]>();
  for (const a of document.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    if (a.closest('#jh-root') || !platform.jobLink.test(a.href)) continue;
    const url = normalizeUrl(a.href); if (!groups.has(url)) groups.set(url, []); groups.get(url)!.push(a);
  }
  const countIn = (el: Element) => { const s = new Set<string>(); el.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((a) => { if (platform.jobLink.test(a.href)) s.add(normalizeUrl(a.href)); }); return s.size; };
  const jobs: any[] = [];
  for (const [url, links] of groups) {
    let card: HTMLElement = links[0];
    for (let i = 0; i < 10 && card.parentElement && card.parentElement !== document.body; i++) { if (countIn(card.parentElement) > 1) break; card = card.parentElement; }
    const ls = lines(card);
    let title = textOf(card, platform.titleSel);
    if (!title) title = links.map((a) => clean(a.getAttribute('title') || a.innerText)).find((t) => t && t.length <= 60 && !SALARY_RE.test(t)) || ls[0] || '';
    title = title.split('\n')[0].slice(0, 80);
    let company = textOf(card, platform.companySel);
    if (!company) { const c = card.querySelector<HTMLElement>('[class*="company" i],[class*="corp" i],[class*="employer" i],[class*="cname" i]'); company = c ? clean(c.innerText) : (ls.find((l) => l !== title && !SALARY_RE.test(l) && l.length <= 40) || ''); }
    let salary = textOf(card, platform.salarySel);
    if (!salary) { const m = (card.innerText || '').match(SALARY_RE); salary = m ? clean(m[0]) : ''; }
    let loc = textOf(card, platform.locationSel);
    if (!loc) { const c = card.querySelector<HTMLElement>('[class*="location" i],[class*="area" i],[class*="city" i],[class*="address" i]'); loc = c ? clean(c.innerText) : ''; }
    if (title) jobs.push({ platform: platform.id, url, title, company: company.split('\n')[0].slice(0, 60), salary: salary.slice(0, 40), location: loc.slice(0, 40) });
  }
  if (platform.id === 'linkedin' && jobs.length < 3) { const more = await linkedinCards(); for (const j of more) if (!jobs.some((x) => x.url === j.url)) jobs.push(j); }
  // 给 AI 判断用的候选链接（规则识别太少时使用）
  let candidates: any[] = [];
  if (jobs.length < 3) {
    const seen = new Set<string>();
    for (const a of document.querySelectorAll<HTMLAnchorElement>('main a[href], body a[href]')) {
      if (candidates.length >= 120) break;
      const text = clean(a.innerText); const href = a.href;
      if (!text || text.length < 3 || text.length > 120 || seen.has(href) || !/^https?:/.test(href) || a.closest('nav,header,footer,#jh-root') || !isShown(a)) continue;
      seen.add(href);
      let box: HTMLElement = a; for (let i = 0; i < 3 && box.parentElement; i++) { const t = clean(box.parentElement.innerText); if (t.length > 220) break; box = box.parentElement; }
      candidates.push({ i: candidates.length, text: cut(box.innerText, 160), href });
    }
  }
  return { jobs, candidates, platform: platform.id };
}

export function extractDetail() {
  const platform = detect(location.hostname);
  const job: any = { platform: platform.id, url: normalizeUrl(location.href) };
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(s.textContent || '');
      const arr = Array.isArray(data) ? data : data['@graph'] || [data];
      const jp = arr.find((x: any) => x && /JobPosting/i.test(String(x['@type'])));
      if (jp) {
        job.title = jp.title; job.company = jp.hiringOrganization?.name || '';
        const addr = [].concat(jp.jobLocation || [])[0]?.['address'] || {};
        job.location = [addr.addressLocality, addr.addressRegion].filter(Boolean).join(', ');
        const bs = jp.baseSalary?.value; if (bs) job.salary = [bs.minValue, bs.maxValue].filter(Boolean).join('-') + (bs.unitText ? '/' + bs.unitText : '');
        const div = document.createElement('div'); div.innerHTML = jp.description || ''; job.description = clean(div.textContent).slice(0, 6000);
        break;
      }
    } catch {}
  }
  if (platform.id === 'linkedin') {
    job.title = job.title || textOf(document.body, '.job-details-jobs-unified-top-card__job-title, .jobs-unified-top-card__job-title, h1');
    job.company = job.company || textOf(document.body, '.job-details-jobs-unified-top-card__company-name, .jobs-unified-top-card__company-name');
    job.description = job.description || textOf(document.body, '.jobs-description__content, #job-details, .jobs-box__html-content');
    const cur = new URL(location.href).searchParams.get('currentJobId'); if (cur) job.url = `https://www.linkedin.com/jobs/view/${cur}/`;
    const tp = document.title.split('|').map((s) => s.trim());
    if (tp.length >= 3 && /linkedin/i.test(tp[tp.length - 1])) { job.title = job.title || tp[0]; job.company = job.company || tp[1]; }
  }
  if (!job.title) job.title = clean((document.querySelector('h1') as HTMLElement)?.innerText || document.title).slice(0, 80);
  if (!job.company) { const c = document.querySelector<HTMLElement>(platform.companySel || '[class*="company-name" i]') || document.querySelector<HTMLElement>('[class*="company" i]'); job.company = c ? clean(c.innerText).split('\n')[0].slice(0, 60) : ''; }
  if (!job.salary) { const m = (document.querySelector<HTMLElement>('main') || document.body).innerText.match(SALARY_RE); job.salary = m ? clean(m[0]) : ''; }
  if (!job.description) { const d = document.querySelector<HTMLElement>('[class*="job-sec" i],[class*="description" i],[class*="job-detail" i],[id*="description" i],main,article'); job.description = clean(d ? d.innerText : document.body.innerText).slice(0, 6000); }
  return job;
}

export function pageInfo() {
  const p = detect(location.hostname);
  const fields = [...document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]),select,textarea')].filter(isShown).length;
  const lang = detectLang(((topDialog() || document.querySelector('main') || document.body) as HTMLElement).innerText.slice(0, 3000));
  return { host: location.hostname, platform: p.id, platformName: p.name, fields, title: document.title, url: location.href, block: detectBlock(), looksLikeJob: !!findButton(p.applyTexts) || p.jobLink.test(location.href), lang };
}
