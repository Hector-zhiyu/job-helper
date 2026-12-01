import React, { useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { STATUSES, PLATFORMS, platName } from '../../shared/platforms';
import type { Job, JobStatus } from '../../shared/types';
import { bg, download, fmtTime, guard, useJobs, useSites, toast } from '../common/lib';
import { t, initLang, lang } from '../../shared/i18n';
const BOARD = STATUSES.filter((s) => s.id !== 'found');

const stOf = Object.fromEntries(STATUSES.map((s) => [s.id, s]));
const RESPONDED: JobStatus[] = ['viewed', 'talking', 'interview', 'offer'];
const APPLIED: JobStatus[] = ['applied', 'viewed', 'talking', 'interview', 'offer', 'rejected'];
const reached = (j: Job, ids: JobStatus[]) => ids.includes(j.status) || (j.history || []).some((h) => ids.includes(h.status));
const when = (s?: string) => s ? new Date(s).toLocaleString(lang() === 'en' ? 'en-SG' : 'zh-CN', { month: 'short', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' }) : '';

function App() {
  const allJobs = useJobs(); const sites = useSites();
  const jobs = useMemo(() => allJobs.filter((j) => j.status !== 'found'), [allJobs]);
  const [q, setQ] = useState(''); const [plat, setPlat] = useState('');
  const [edit, setEdit] = useState<Job | 'new' | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const drag = useRef<string | null>(null);

  const list = useMemo(() => jobs.filter((j) => (!plat || j.platform === plat) && (!q || `${j.title} ${j.company} ${j.location}`.toLowerCase().includes(q.toLowerCase()))), [jobs, q, plat]);
  const applied = jobs.filter((j) => reached(j, APPLIED));
  const week = applied.filter((j) => (j.appliedAt || 0) > Date.now() - 7 * 864e5).length;
  const replied = applied.filter((j) => reached(j, RESPONDED)).length;
  const interviews = jobs.filter((j) => reached(j, ['interview', 'offer'])).length;
  const offers = jobs.filter((j) => j.status === 'offer').length;
  const upcoming = jobs.filter((j) => j.interviewAt && new Date(j.interviewAt).getTime() > Date.now() - 36e5).sort((a, b) => +new Date(a.interviewAt!) - +new Date(b.interviewAt!)).slice(0, 5);

  const exportCsv = () => {
    const cols: [string, (j: Job) => any][] = [[t('网站'), (j) => t(platName(j.platform, sites))], [t('职位'), (j) => j.title], [t('公司'), (j) => j.company], [t('薪资'), (j) => j.salary], [t('地点'), (j) => j.location], [t('状态'), (j) => t(stOf[j.status]?.label)],
      [t('匹配分'), (j) => j.score ?? ''], [t('投递时间'), (j) => (j.appliedAt ? new Date(j.appliedAt).toLocaleString() : '')], [t('面试时间'), (j) => j.interviewAt || ''], [t('联系人'), (j) => j.contact || ''], [t('备注'), (j) => j.notes || ''], [t('链接'), (j) => j.url]];
    const c = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    download(`job-applications-${new Date().toLocaleDateString('sv')}.csv`, '﻿' + [cols.map((x) => c(x[0])).join(','), ...list.map((j) => cols.map((x) => c(x[1](j))).join(','))].join('\n'), 'text/csv');
  };

  return (
    <>
      <div className="airmail topstripe" aria-hidden />
      <header className="dhead">
        <div>
          <h1>{t('求职进度')}</h1>
          <p className="lede">{applied.length ? t('已经寄出 {n} 份申请，{m} 份有了回音。', { n: applied.length, m: replied }) : t('投出第一份申请后，进度会出现在这里。')}</p>
        </div>
        <div className="tools">
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('搜索公司或职位')} />
          <select className="input" value={plat} onChange={(e) => setPlat(e.target.value)}><option value="">{t('全部网站')}</option>{[...PLATFORMS.map((p) => ({ id: p.id, name: p.name })), ...sites.filter((s) => !s.builtin)].map((p) => <option key={p.id} value={p.id}>{t(p.name)}</option>)}<option value="other">{t('其他网站')}</option></select>
          <button className="btn" onClick={() => setEdit('new')}>{t('手动记一笔')}</button>
          <button className="btn" onClick={exportCsv}>{t('导出表格')}</button>
        </div>
      </header>

      <section className="figures" aria-label={t('统计')}>
        {([['累计投递', applied.length], ['最近 7 天', week], ['有回音', replied], ['回音率', applied.length ? Math.round((replied / applied.length) * 100) + '%' : '–'], ['进入面试', interviews], ['Offer', offers]] as const).map(([l, n]) => (
          <div key={l} className="fig"><b>{n}</b><span>{t(l)}</span></div>
        ))}
      </section>

      {upcoming.length > 0 && (
        <section className="upcoming">
          <h2>{t('接下来的面试')}</h2>
          <ul>{upcoming.map((j) => <li key={j.id}><button onClick={() => setEdit(j)}><time>{when(j.interviewAt)}</time><b>{j.company}</b><span>{j.title}</span></button></li>)}</ul>
        </section>
      )}

      <section className="board">
        {BOARD.map((s) => {
          const items = list.filter((j) => j.status === s.id).sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
          return (
            <div key={s.id} className={`col ${over === s.id ? 'over' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setOver(s.id); }} onDragLeave={() => setOver(null)}
              onDrop={guard(async (e: any) => { e.preventDefault(); setOver(null); if (drag.current) await bg('jobs.setStatus', { ids: [drag.current], status: s.id }); drag.current = null; })}>
              <div className="col-h"><span className="stamp" style={{ color: s.color, borderColor: s.color }}>{items.length}</span><h3>{t(s.label)}</h3></div>
              {items.slice(0, 80).map((j) => (
                <article key={j.id} className="card" draggable onDragStart={() => (drag.current = j.id)} onClick={() => setEdit(j)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setEdit(j)}>
                  <h4>{j.title}</h4>
                  <p>{j.company}</p>
                  <footer>
                    {j.salary && <span className="salary">{j.salary}</span>}
                    <span className="muted">{t(platName(j.platform, sites))}</span>
                    {j.interviewAt ? <span className="iv">{when(j.interviewAt)}</span> : <span className="muted when">{fmtTime(j.appliedAt || j.createdAt)}</span>}
                  </footer>
                </article>
              ))}
              {items.length > 80 && <p className="muted more">{t('还有 {n} 个，用搜索缩小范围', { n: items.length - 80 })}</p>}
              {!items.length && <p className="col-empty">{t('拖到这里')}</p>}
            </div>
          );
        })}
      </section>
      {edit && <Editor job={edit === 'new' ? null : edit} onClose={() => setEdit(null)} sites={sites} />}
    </>
  );
}

function Editor({ job, onClose, sites }: { job: Job | null; onClose: () => void; sites: any[] }) {
  const [f, setF] = useState<any>(() => ({ title: '', company: '', salary: '', location: '', url: '', interviewAt: '', contact: '', notes: '', status: 'applied', platform: 'other', ...(job || {}) }));
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const save = guard(async () => {
    if (!f.title.trim()) return toast(t('职位名称不能为空'));
    const patch = { title: f.title, company: f.company, salary: f.salary, location: f.location, url: f.url, interviewAt: f.interviewAt, contact: f.contact, notes: f.notes, platform: f.platform, status: f.status };
    if (job) await bg('jobs.update', { id: job.id, patch });
    else { const r = await bg('jobs.upsert', { jobs: [{ ...patch }], source: 'manual' }); if (r.ids?.[0]) await bg('jobs.update', { id: r.ids[0], patch: { interviewAt: f.interviewAt, contact: f.contact, notes: f.notes } }); }
    onClose();
  });
  return (
    <div className="scrim" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={t('岗位详情')} onClick={(e) => e.stopPropagation()}>
        <h2>{job ? t('岗位详情') : t('手动记一笔')}</h2>
        <div className="grid2">
          <label className="field"><span>{t('职位')}</span><input value={f.title} onChange={set('title')} autoFocus /></label>
          <label className="field"><span>{t('公司')}</span><input value={f.company} onChange={set('company')} /></label>
          <label className="field"><span>{t('进度')}</span><select value={f.status} onChange={set('status')}>{BOARD.map((s) => <option key={s.id} value={s.id}>{t(s.label)}</option>)}</select></label>
          <label className="field"><span>{t('面试时间')}</span><input type="datetime-local" value={f.interviewAt} onChange={set('interviewAt')} /></label>
          <label className="field"><span>{t('薪资')}</span><input value={f.salary} onChange={set('salary')} /></label>
          <label className="field"><span>{t('地点')}</span><input value={f.location} onChange={set('location')} /></label>
          <label className="field"><span>{t('联系人')}</span><input value={f.contact} onChange={set('contact')} placeholder={t('HR 或面试官')} /></label>
          <label className="field"><span>{t('网站')}</span><select value={f.platform} onChange={set('platform')}>{[...PLATFORMS.map((p) => ({ id: p.id, name: p.name })), ...sites.filter((s) => !s.builtin), { id: 'other', name: '其他网站' }].map((p) => <option key={p.id} value={p.id}>{t(p.name)}</option>)}</select></label>
        </div>
        <label className="field"><span>{t('链接')}</span><input value={f.url} onChange={set('url')} /></label>
        <label className="field"><span>{t('备注：面试问了什么、反馈、薪资沟通')}</span><textarea rows={5} value={f.notes} onChange={set('notes')} /></label>
        {job?.history?.length ? <p className="muted hist">{job.history.map((h) => `${fmtTime(h.at)} ${t(stOf[h.status]?.label || h.status)}`).join('  →  ')}</p> : null}
        <div className="dlg-acts">
          {job && <button className="btn danger" onClick={guard(async () => { if (confirm(t('删除这个岗位？'))) { await bg('jobs.delete', { ids: [job.id] }); onClose(); } })}>{t('删除')}</button>}
          <span style={{ flex: 1 }} />
          {job?.url && <a className="btn" href={job.url} target="_blank">{t('打开岗位页')}</a>}
          <button className="btn" onClick={onClose}>{t('取消')}</button>
          <button className="btn primary" onClick={save}>{t('保存')}</button>
        </div>
      </div>
    </div>
  );
}

function Root() {
  const [l, setL] = React.useState<string | null>(null);
  React.useEffect(() => { initLang().then((x) => { setL(x); document.title = t('求职进度') + ' · ' + t('求职助手'); });
    const on = (ch: any) => { if (ch.settings) initLang().then(setL); }; chrome.storage.onChanged.addListener(on); return () => chrome.storage.onChanged.removeListener(on); }, []);
  return l ? <App key={l} /> : null;
}
createRoot(document.getElementById('app')!).render(<Root />);
