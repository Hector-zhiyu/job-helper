import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MousePointerClick, Briefcase, Send, Globe, UserRound, Settings as Gear, LayoutDashboard, ArrowLeft } from 'lucide-react';
import { store } from '../../shared/store';
import { t, initLang } from '../../shared/i18n';
import { useRuns, useQueue, useJobs, useInbox } from '../common/lib';
import { Here } from './Here';
import { Jobs } from './Jobs';
import { Queue } from './Queue';
import { Sites } from './Sites';
import { Profile } from './Profile';
import { Settings } from './Settings';

const TABS = [['here', '此页', MousePointerClick], ['jobs', '岗位', Briefcase], ['queue', '投递', Send], ['sites', '网站', Globe], ['profile', '档案', UserRound]] as const;
type Tab = typeof TABS[number][0] | 'settings';

function App() {
  const [tab, setTab] = useState<Tab>('here');
  const runs = useRuns(); const q = useQueue(); const jobs = useJobs(); const inbox = useInbox();
  useEffect(() => { store.get<Tab>('uiTab', 'here').then(setTab); }, []);
  const go = (t: Tab) => { setTab(t); store.set({ uiTab: t }); window.scrollTo(0, 0); };
  const working = runs.some((r) => r.status === 'running') || !!q?.running;
  const waiting = runs.filter((r) => r.status === 'confirm' || r.status === 'need_user').length;
  const pending = inbox.filter((x) => !x.resolved).length;
  const badge: Partial<Record<Tab, [number, boolean]>> = { here: [waiting, true], queue: pending ? [pending, true] : [jobs.filter((j) => j.status === 'queued').length, false] };
  document.documentElement.lang = t('zh-CN');

  return (
    <>
      <header className="top">
        <div className={`airmail topstripe ${working ? 'moving' : ''}`} aria-hidden />
        <div className="topbar">
          {tab === 'settings'
            ? <button className="back" onClick={() => go('here')}><ArrowLeft size={16} />{t('设置')}</button>
            : <h1>{t('求职助手')}</h1>}
          <div className="top-acts">
            <button className="icon-btn" title={t('求职进度看板')} aria-label={t('求职进度看板')} onClick={() => chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') })}><LayoutDashboard size={17} /></button>
            <button className={`icon-btn ${tab === 'settings' ? 'on' : ''}`} title={t('设置')} aria-label={t('设置')} onClick={() => go(tab === 'settings' ? 'here' : 'settings')}><Gear size={17} /></button>
          </div>
        </div>
        {tab !== 'settings' && (
          <nav className="tabs" role="tablist">
            {TABS.map(([id, label, Icon]) => {
              const b = badge[id];
              return (
                <button key={id} role="tab" aria-selected={tab === id} onClick={() => go(id)}>
                  <span className="tab-ic"><Icon size={17} strokeWidth={tab === id ? 2.2 : 1.8} />{!!b?.[0] && <i className={`badge ${b[1] ? 'alert' : ''}`}>{b[0]}</i>}</span>
                  <span>{t(label)}</span>
                </button>
              );
            })}
          </nav>
        )}
      </header>
      <main key={tab} className="view">
        {tab === 'here' && <Here go={go as any} />}
        {tab === 'jobs' && <Jobs />}
        {tab === 'queue' && <Queue />}
        {tab === 'sites' && <Sites />}
        {tab === 'profile' && <Profile />}
        {tab === 'settings' && <Settings />}
      </main>
    </>
  );
}

/** 界面语言改变时整体重新渲染 */
function Root() {
  const [lang, setLangState] = useState<string | null>(null);
  useEffect(() => {
    initLang().then(setLangState);
    const on = (ch: any, area: string) => { if (area === 'local' && ch.settings) initLang().then(setLangState); };
    chrome.storage.onChanged.addListener(on); return () => chrome.storage.onChanged.removeListener(on);
  }, []);
  return lang ? <App key={lang} /> : null;
}

createRoot(document.getElementById('app')!).render(<Root />);
