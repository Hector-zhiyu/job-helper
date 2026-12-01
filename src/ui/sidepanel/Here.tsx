import React, { useEffect, useState } from 'react';
import { PenLine, Send, Bookmark, ListPlus, Copy, Activity, CircleAlert, Plug } from 'lucide-react';
import { runInTab } from '../../background/tabs';
import { aiReady } from '../../shared/ai';
import { PROFILE_LANGS } from '../../shared/store';
import { t } from '../../shared/i18n';
import { bg, guard, toast, useRuns, useSettings, useProfiles } from '../common/lib';
import { Section } from '../common/Section';
import type { Profile } from '../../shared/types';
import { RunView } from './RunView';

function useActivePage() {
  const [page, setPage] = useState<{ tabId?: number; info?: any; error?: string; favicon?: string }>({});
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id || !/^https?:/.test(tab.url || '')) return alive && setPage({ tabId: tab?.id, error: t('打开一个招聘网站或申请页面后，这里会出现可以做的事') });
      try { const [info] = await runInTab(tab.id, 'pageInfo'); alive && setPage({ tabId: tab.id, info, favicon: tab.favIconUrl }); }
      catch { alive && setPage({ tabId: tab.id, error: t('这个页面不允许插件操作') }); }
    };
    load();
    const onUpd = (_id: number, ch: any) => { if (ch.status === 'complete' || ch.url) load(); };
    chrome.tabs.onActivated.addListener(load); chrome.tabs.onUpdated.addListener(onUpd);
    return () => { alive = false; chrome.tabs.onActivated.removeListener(load); chrome.tabs.onUpdated.removeListener(onUpd); };
  }, []);
  return page;
}

export function Here({ go }: { go: (t: string) => void }) {
  const page = useActivePage();
  const runs = useRuns(); const settings = useSettings(); const profiles = useProfiles();
  if (!settings) return null;
  const ai = aiReady(settings.ai);
  const profile: Profile | undefined = profiles[settings.defaultProfileLang] || Object.values(profiles)[0];
  const hasProfile = Object.values(profiles).some((p) => p.basic.name || p.work.length);
  const here = runs.find((r) => r.tabId === page.tabId && ['running', 'confirm', 'need_user'].includes(r.status)) || runs.find((r) => r.tabId === page.tabId && r.endedAt && Date.now() - r.endedAt < 10 * 60e3);
  const others = runs.filter((r) => r !== here && ['running', 'confirm', 'need_user'].includes(r.status));
  const recent = runs.filter((r) => r !== here && !others.includes(r)).slice(0, 6);
  const busy = here?.status === 'running';
  const info = page.info;
  const name = info ? (info.platform === 'other' ? info.host.replace(/^www\./, '') : info.platformName) : '';
  const state = page.error ? null : info?.block === 'login' ? ['bad', t('未登录')] : info?.block === 'captcha' ? ['bad', t('需要验证')] : info?.looksLikeJob ? ['ok', t('岗位页')] : info?.fields ? ['ok', t('{n} 个输入框', { n: info.fields })] : null;

  const langNote = (r: any) => (r?.lang && profiles[r.lang] ? t('（用{lang}档案）', { lang: PROFILE_LANGS[r.lang] || r.lang }) : '');
  const fill = guard(async () => { const r = await bg('agent.fillHere', { tabId: page.tabId }); if (r.mode === 'rules') toast(r.filled ? t('已填写 {n} 项（绿框标出）', { n: r.filled }) : t('没有找到能自动填写的空白输入框')); else toast(t('AI 开始填写') + langNote(r)); });
  const apply = guard(async () => { const r = await bg('agent.applyHere', { tabId: page.tabId }); if (r.mode === 'rules') toast(({ applied: t('已点击投递'), already: t('这个岗位之前投过了'), manual: t('已用红框标出投递按钮'), failed: t('没找到投递按钮'), login: t('需要先登录'), captcha: t('页面需要验证') } as any)[r.result] || r.result); });
  const save = guard(async () => { const r = await bg('job.saveHere', { tabId: page.tabId }); toast(r.added ? t('已收藏到岗位列表') : t('已收藏（岗位信息已更新）')); });
  const grab = guard(async () => { toast(t('正在读取岗位列表…'), 6000); const r = await bg('extract.tab', { tabId: page.tabId }); toast(r.found ? t('找到 {n} 个岗位，新增 {m} 个，在“岗位 → 搜索结果”里', { n: r.found, m: r.added }) : t('这个页面没识别到岗位列表')); });
  const dis = !info || busy;

  return (
    <div className="stack">
      {(!hasProfile || !ai) && (
        <div className="setup">
          {!hasProfile && <button onClick={() => go('profile')}><CircleAlert size={15} /><span><b>{t('先导入一份简历')}</b>{t('之后所有网站都从档案取信息')}</span></button>}
          {!ai && <button onClick={() => go('settings')}><Plug size={15} /><span><b>{t('连接 AI')}</b>{t('让它在任何网站上替你走完申请流程')}</span></button>}
        </div>
      )}

      <div className="pagecard">
        <div className="page-id">
          <span className="favi">{page.favicon ? <img src={page.favicon} alt="" /> : (name || '?').slice(0, 1).toUpperCase()}</span>
          <div className="page-name"><b>{name || t('当前页面')}</b><small>{page.error || info?.title?.slice(0, 40)}</small></div>
          {state && <span className={`pill ${state[0]}`}>{state[1]}</span>}
        </div>
        <div className="tiles">
          <button className="tile" disabled={dis} onClick={fill}><PenLine size={18} /><b>{t('填写这一页')}</b><small>{t('只填写，不提交')}</small></button>
          <button className="tile primary" disabled={dis} onClick={apply}><Send size={18} /><b>{t('投递这个岗位')}</b><small>{ai ? (settings.applyMode === 'auto' ? t('AI 填表并提交') : t('AI 填表，提交前问你')) : t('标出投递按钮')}</small></button>
          <button className="tile" disabled={!info} onClick={save}><Bookmark size={18} /><b>{t('收藏岗位')}</b><small>{t('稍后批量投递')}</small></button>
          <button className="tile" disabled={!info} onClick={grab}><ListPlus size={18} /><b>{t('采集列表')}</b><small>{t('把这一页的岗位放进搜索结果')}</small></button>
        </div>
      </div>

      {here && <RunView run={here} />}

      {others.length > 0 && (
        <Section id="here-others" title={t('其他页面的任务')} icon={<Activity size={15} />} summary={t('{n} 个进行中', { n: others.length })} tone="alert">
          <div className="stack-sm">{others.map((r) => <RunView key={r.id} run={r} compact />)}</div>
        </Section>
      )}
      {recent.length > 0 && (
        <Section id="here-recent" title={t('最近的 AI 任务')} icon={<Activity size={15} />} summary={t('{n} 个', { n: recent.length })} defaultOpen={false}>
          <div className="stack-sm">{recent.map((r) => <RunView key={r.id} run={r} compact />)}</div>
        </Section>
      )}
      <Section id="here-copy" title={t('手动复制')} icon={<Copy size={15} />} summary={t('填不进去时用')} defaultOpen={false}>
        {profile ? <CopyList profile={profile} /> : <p className="empty">{t('档案还是空的')}</p>}
      </Section>
    </div>
  );
}

function CopyList({ profile: p }: { profile: Profile }) {
  const b = p.basic, w = p.work[0] || {}, e = p.education[0] || {};
  const items: [string, string | undefined][] = [['姓名', b.name], ['英文名', b.nameEn], ['手机', b.phone], ['邮箱', b.email], ['现居城市', b.city], ['LinkedIn', b.linkedin],
    ['期望职位', p.intent.position], ['最近公司', w.company], ['最近职位', w.title], ['学校', e.school], ['专业', e.major], ['技能', p.skills], ['个人优势', p.summary]];
  for (const c of p.contacts || []) if (c.value) items.splice(5, 0, [c.type === 'Other' ? '其他' : c.type, c.value]);
  const list = items.filter(([, v]) => v);
  if (!list.length) return <p className="empty">{t('档案还是空的')}</p>;
  return <div className="copylist">{list.map(([k, v]) => <button key={k} onClick={async () => { await navigator.clipboard.writeText(v!); toast(t('已复制') + ' ' + t(k)); }}><span>{t(k)}</span><b>{v}</b><Copy size={13} className="cp" /></button>)}</div>;
}
