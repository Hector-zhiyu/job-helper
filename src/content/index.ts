// 内容脚本入口：对后台暴露页面能力，并在页面右下角放一个“求职助手”浮动面板
import { fillProfile, clearHighlights } from './filler';
import { snapshot, exec, detectBlock, extractJobs, extractDetail, ruleApply, pageInfo } from './dom';
import { overlayCss } from './overlay-css';
import type { AgentRun, QueueState, Site } from '../shared/types';
import { detect, hostOf } from '../shared/platforms';
import { t, initLang } from '../shared/i18n';

const g = globalThis as any;
if (!g.JH?.__loaded) {
  g.JH = { __loaded: true, ping: () => 'pong', snapshot, exec, detectBlock, extractJobs, extractDetail, ruleApply, pageInfo, fillProfile, clearHighlights };
  if (window.top === window) setTimeout(() => initLang().then(initOverlay), 600);
}

const send = (type: string, payload: any = {}) => chrome.runtime.sendMessage({ type, ...payload }).catch(() => null);
const esc = (s: any) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

async function initOverlay() {
  const me = await send('whoami');
  const tabId: number = me?.data?.tabId;
  let open = false;
  let flash = '';
  const host = document.createElement('div');
  host.id = 'jh-root';
  const root = host.attachShadow({ mode: 'open' });
  const fontBase = chrome.runtime.getURL('fonts/');
  root.innerHTML = `<style>${overlayCss(fontBase)}</style><div class="wrap"></div>`;
  const wrap = root.querySelector('.wrap') as HTMLElement;
  let mounted = false;

  async function render() {
    const { settings = {}, agentRuns = [], queue = {}, sites = [] } = (await chrome.storage.local.get(['settings', 'agentRuns', 'queue', 'sites'])) as any;
    const run: AgentRun | undefined = (agentRuns as AgentRun[]).find((r) => r.tabId === tabId && ['running', 'confirm', 'need_user'].includes(r.status))
      || (agentRuns as AgentRun[]).find((r) => r.tabId === tabId && r.endedAt && Date.now() - r.endedAt < 8000);
    const q = queue as QueueState;
    const queueHere = q.running && q.tabId === tabId && q.currentJobId;
    const p = detect(location.hostname);
    const custom = (sites as Site[]).some((s) => !s.builtin && s.home && hostOf(s.home) && location.hostname.endsWith(hostOf(s.home).replace(/^www\./, '')));
    const fields = document.querySelectorAll('input:not([type=hidden]),select,textarea').length;
    const show = settings.showLauncher !== false && (p.id !== 'other' || custom || fields >= 3 || run || queueHere);
    if (!show) { if (mounted) { host.remove(); mounted = false; } return; }
    if (!mounted) { document.documentElement.appendChild(host); mounted = true; }

    const busy = run && run.status === 'running';
    let status = '';
    if (run) {
      const last = run.steps[run.steps.length - 1];
      const label = ({ running: t('正在处理'), confirm: t('等你确认'), need_user: t('需要你处理'), done: t('完成'), failed: t('没有完成'), stopped: t('已停止') } as any)[run.status];
      status = `<div class="run ${run.status}">
        <div class="runhead"><b>${label}</b><span>${esc(run.title)}</span></div>
        <p>${esc(run.message || last?.thought || t('读取页面中…'))}</p>
        ${run.status === 'confirm' ? `<div class="row"><button class="pri" data-a="approve">${t('批准并提交')}</button><button data-a="stop">${t('我自己来')}</button></div>` : ''}
        ${run.status === 'need_user' ? `<div class="row"><button class="pri" data-a="resume">${t('处理好了，继续')}</button><button data-a="stop">${t('停止')}</button></div>` : ''}
        ${busy ? `<div class="row"><button data-a="stop">${t('停止')}</button></div>` : ''}
      </div>`;
    }
    if (queueHere && !(run && run.status === 'running')) {
      status += `<div class="run"><div class="runhead"><b>${t('投递队列')}</b></div><div class="row">
        <button class="ok" data-a="q-done">${t('已投递，下一个')}</button><button data-a="q-skip">${t('跳过')}</button><button data-a="q-pause">${t('暂停队列')}</button></div></div>`;
    }
    wrap.innerHTML = `
      <button class="pill ${busy ? 'busy' : ''} ${run?.status === 'confirm' || run?.status === 'need_user' ? 'alert' : ''}" data-a="toggle" aria-expanded="${open}">
        <span class="stripe"></span><span class="pt">${busy ? t('AI 处理中') : run?.status === 'confirm' ? t('等你确认') : run?.status === 'need_user' ? t('需要你处理') : t('求职助手')}</span>
      </button>
      <section class="panel" ${open || (run && run.status !== 'running' && !run.endedAt) ? '' : 'hidden'}>
        <header><span class="stripe"></span><div><b>${esc(p.id === 'other' ? location.hostname.replace(/^www\./, '') : p.name)}</b><small>${esc(flash || t('在这个页面可以做的事'))}</small></div><button class="x" data-a="toggle" aria-label="${t('收起')}">×</button></header>
        ${status}
        <div class="acts">
          <button data-a="fill" ${busy ? 'disabled' : ''}><b>${t('填写这一页')}</b><small>${t('把档案填进当前表单，不会提交')}</small></button>
          <button data-a="apply" ${busy ? 'disabled' : ''}><b>${t('投递这个岗位')}</b><small>${settings.applyMode === 'auto' ? t('找到投递入口，填完申请表并提交') : t('找到投递入口，填完申请表，提交前问你')}</small></button>
          <button data-a="save"><b>${t('收藏这个岗位')}</b><small>${t('存进岗位列表，稍后批量投递')}</small></button>
          <button data-a="panel" class="link">${t('打开侧边栏')}</button>
        </div>
      </section>`;
  }

  root.addEventListener('click', async (e) => {
    const a = (e.target as HTMLElement).closest('button')?.dataset.a;
    if (!a) return;
    const { agentRuns = [], queue = {} } = await chrome.storage.local.get(['agentRuns', 'queue']);
    const run = (agentRuns as AgentRun[]).find((r) => r.tabId === tabId && ['running', 'confirm', 'need_user'].includes(r.status));
    if (a === 'toggle') { open = !open; return render(); }
    if (a === 'panel') { send('panel.open'); return; }
    if (a === 'fill') { open = true; const r = await send('agent.fillHere'); flash = r?.ok ? '' : r?.error || ''; }
    if (a === 'apply') { open = true; const r = await send('agent.applyHere'); flash = r?.ok ? '' : r?.error || ''; }
    if (a === 'save') { const r = await send('job.saveHere'); flash = r?.ok ? (r.data.added ? t('已收藏') : t('已更新这个岗位')) : r?.error || t('收藏失败'); }
    if (a === 'approve' && run) await send('agent.approve', { runId: run.id });
    if (a === 'resume' && run) await send('agent.resume', { runId: run.id });
    if (a === 'stop' && run) await send('agent.stop', { runId: run.id });
    const qid = (queue as QueueState).currentJobId;
    if (a === 'q-done') await send('queue.result', { jobId: qid, result: 'applied', note: t('手动确认') });
    if (a === 'q-skip') await send('queue.result', { jobId: qid, result: 'skipped', note: t('手动跳过') });
    if (a === 'q-pause') await send('queue.stop');
    render();
  });
  chrome.storage.onChanged.addListener(async (ch) => { if (ch.settings) await initLang(); if (ch.agentRuns || ch.queue || ch.settings || ch.sites) render(); });
  render();
  // 单页应用切换页面后重新判断是否显示
  let lastUrl = location.href;
  setInterval(() => { if (location.href !== lastUrl) { lastUrl = location.href; flash = ''; render(); } }, 1500);
}
