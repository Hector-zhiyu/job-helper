import React, { useState } from 'react';
import { RefreshCw, LogIn, Plus, ExternalLink, Trash2, Square, Flag, Globe2, Wrench, MapPin } from 'lucide-react';
import { aiReady } from '../../shared/ai';
import { store, PROFILE_LANGS } from '../../shared/store';
import { t } from '../../shared/i18n';
import type { Site } from '../../shared/types';
import { bg, guard, toast, useSettings, useSites, useStore, ago } from '../common/lib';
import { Section, Fold } from '../common/Section';

const SYNC_TEXT: Record<string, [string, string]> = { done: ['ok', '已同步'], failed: ['bad', '没完成'], login: ['bad', '需要登录'], need_user: ['bad', '需要处理'], stopped: ['', '已停止'] };

export function Sites() {
  const sites = useSites(); const settings = useSettings();
  const [sync] = useStore<any>('sync', () => store.get('sync', {}), {});
  const [adding, setAdding] = useState<null | { name: string; home: string; profileUrl: string; searchUrl: string }>(null);
  if (!settings) return null;
  const enabled = sites.filter((s) => s.enabled);
  const ai = aiReady(settings.ai);
  const groups: [string, string, React.ReactNode, Site[]][] = [
    ['sites-sg', '新加坡', <MapPin size={15} />, sites.filter((s) => s.builtin && s.region === 'sg')],
    ['sites-intl', '国际平台', <Globe2 size={15} />, sites.filter((s) => s.builtin && s.region === 'intl')],
    ['sites-cn', '中国大陆', <Flag size={15} />, sites.filter((s) => s.builtin && s.region === 'cn')],
    ['sites-custom', '我添加的网站', <Wrench size={15} />, sites.filter((s) => !s.builtin)]
  ];
  const startAdd = guard(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    let home = '', name = '';
    try { const u = new URL(tab?.url || ''); if (/^https?:/.test(u.protocol)) { home = u.origin + '/'; name = (tab.title || u.hostname).split(/[-|_–—]/)[0].trim().slice(0, 20); } } catch {}
    setAdding({ name, home, profileUrl: '', searchUrl: '' });
  });

  return (
    <div className="stack">
      <div className={`synccard ${sync?.running ? 'is-running' : ''}`}>
        {sync?.running && <div className="airmail moving qstripe" aria-hidden />}
        <b>{t('登录一次，资料自动同步')}</b>
        <p className="muted">{t('先在勾选的网站各登录一次；再点“同步资料”，AI 会逐个进入简历页，把档案填进去并保存。')}</p>
        <div className="row-gap" style={{ marginTop: 10 }}>
          <button className="btn" disabled={!enabled.length} onClick={guard(async () => { const n = await bg('sites.openLogins', { ids: enabled.map((s) => s.id) }); toast(t('已打开 {n} 个网站', { n })); })}><LogIn size={15} />{t('打开登录页')}</button>
          {sync?.running
            ? <button className="btn" onClick={guard(() => bg('sync.stop'))}><Square size={14} />{t('停止同步')}</button>
            : <button className="btn primary" disabled={!enabled.length || !ai} onClick={guard(async () => { await bg('sync.start', { ids: enabled.map((s) => s.id) }); toast(t('开始同步，会依次打开各网站')); })}><RefreshCw size={15} />{t('同步资料（{n}）', { n: enabled.length })}</button>}
        </div>
        {!ai && <p className="muted" style={{ marginTop: 8 }}>{t('需要先在设置里连接 AI。')}</p>}
        <label className="check" style={{ marginTop: 10 }}><input type="checkbox" checked={settings.syncConfirm} onChange={(e) => store.set({ settings: { ...settings, syncConfirm: e.target.checked } })} />{t('每次保存前先问我')}</label>
      </div>

      {groups.map(([id, title, icon, list]) => (
        <Section key={id} id={id} title={t(title)} icon={icon} summary={list.length ? t('已勾选 {a} / {b}', { a: list.filter((s) => s.enabled).length, b: list.length }) : t('还没有')}
          defaultOpen={id === 'sites-sg' || id === 'sites-intl' || (id === 'sites-custom' && list.length > 0)}
          action={id === 'sites-custom' ? <button className="icon-btn" aria-label={t('添加网站')} title={t('添加当前网站')} onClick={startAdd}><Plus size={16} /></button> : undefined}>
          {id === 'sites-custom' && adding && (
            <div className="addsite">
              <div className="grid2">
                <label className="field"><span>{t('名称')}</span><input value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} placeholder="Company Careers" /></label>
                <label className="field"><span>{t('网址')}</span><input value={adding.home} onChange={(e) => setAdding({ ...adding, home: e.target.value })} placeholder="https://..." /></label>
              </div>
              <label className="field"><span>{t('简历页网址（可选，不填 AI 自己找）')}</span><input value={adding.profileUrl} onChange={(e) => setAdding({ ...adding, profileUrl: e.target.value })} /></label>
              <label className="field"><span>{t('搜索链接（可选，{kw} 代表关键词）', { kw: '{kw}' })}</span><input value={adding.searchUrl} onChange={(e) => setAdding({ ...adding, searchUrl: e.target.value })} placeholder="https://example.com/jobs?q={kw}" /></label>
              <div className="row-gap">
                <button className="btn primary sm" onClick={guard(async () => { if (!adding.name || !/^https?:\/\//.test(adding.home)) return toast(t('请填写名称和以 http 开头的网址')); await bg('sites.add', { site: adding }); setAdding(null); toast(t('已添加')); })}>{t('保存网站')}</button>
                <button className="btn sm" onClick={() => setAdding(null)}>{t('取消')}</button>
              </div>
            </div>
          )}
          <div className="sitelist">{list.map((s) => <SiteRow key={s.id} s={s} current={!!sync?.running && sync.current === s.id} />)}</div>
          {!list.length && !adding && <p className="empty">{t('打开任何招聘网站，点右上角的 + 就能加进来')}</p>}
        </Section>
      ))}
    </div>
  );
}

function SiteRow({ s, current }: { s: Site; current: boolean }) {
  const [profileUrl, setProfileUrl] = useState(s.profileUrl || '');
  const [lang, setLang] = useState(s.lang || 'auto');
  const ls = s.lastSync; const st = ls ? SYNC_TEXT[ls.status] || ['', ls.status] : null;
  const defLang = s.region === 'cn' ? PROFILE_LANGS.zh : s.region === 'other' ? t('按页面语言') : PROFILE_LANGS.en;
  return (
    <Fold
      lead={<input className="site-check" type="checkbox" aria-label={t(s.name)} checked={!!s.enabled} onChange={(e) => bg('sites.update', { id: s.id, patch: { enabled: e.target.checked } })} />}
      head={t(s.name)}
      sub={current ? t('正在同步…') : ls ? ago(ls.at) : undefined}
      right={<span className="site-right">{current ? <span className="pill ok">{t('同步中')}</span> : st && <span className={`pill ${st[0]}`}>{t(st[1])}</span>}<button className="icon-btn" aria-label={t('打开')} title={t('打开')} onClick={() => chrome.tabs.create({ url: s.profileUrl || s.home })}><ExternalLink size={14} /></button></span>}>
      {ls?.message && <p className="muted" style={{ marginBottom: 8 }}>{t('上次同步：')}{ls.message}</p>}
      <div className="grid2">
        <label className="field" style={{ gridColumn: '1 / -1' }}><span>{t('简历页网址')}</span><input value={profileUrl} onChange={(e) => setProfileUrl(e.target.value)} placeholder={t('不填 AI 会自己找')} /></label>
        <label className="field" style={{ gridColumn: '1 / -1' }}><span>{t('在这个网站用哪份档案')}</span>
          <select value={lang} onChange={(e) => setLang(e.target.value)}>
            <option value="auto">{t('自动（{lang}）', { lang: defLang })}</option>
            {Object.entries(PROFILE_LANGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
      </div>
      <div className="row-gap">
        <button className="btn sm" onClick={guard(async () => { await bg('sites.update', { id: s.id, patch: { profileUrl, lang } }); toast(t('已保存')); })}>{t('保存')}</button>
        {!s.builtin && <button className="btn sm danger" onClick={guard(async () => { if (confirm(t('删除 {name}？', { name: s.name }))) await bg('sites.remove', { id: s.id }); })}><Trash2 size={13} />{t('删除')}</button>}
      </div>
    </Fold>
  );
}
