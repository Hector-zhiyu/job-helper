import React, { useEffect, useMemo, useState } from 'react';
import { Search, ListChecks, Sparkles, Trash2, Send, Bookmark, Eraser } from 'lucide-react';
import { STATUSES, platName } from '../../shared/platforms';
import { store } from '../../shared/store';
import { t } from '../../shared/i18n';
import { bg, guard, toast, useJobs, useSettings, useSites, scoreColor } from '../common/lib';
import { Section } from '../common/Section';

type Filter = 'found' | 'saved' | 'all';

export function Jobs() {
  const jobs = useJobs(); const sites = useSites(); const settings = useSettings();
  const [kw, setKw] = useState(''); const [loc, setLoc] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [filter, setFilter] = useState<Filter>('found');
  const [q, setQ] = useState(''); const [sort, setSort] = useState<'new' | 'score'>('new');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState('');

  useEffect(() => { if (settings) { setKw((k) => k || settings.keyword || ''); setLoc((l) => l || settings.location || ''); } }, [!!settings]);
  useEffect(() => { if (sites.length && !picked.length) setPicked(sites.filter((s) => s.enabled).map((s) => s.id)); }, [sites.length]);
  useEffect(() => { store.get<Filter>('uiJobFilter', 'found').then(setFilter); }, []);
  useEffect(() => {
    const on = (ch: any, area: string) => { const r = ch.lastSearchResult?.newValue; if (area === 'local' && r) toast(t('{site}：找到 {n} 个岗位，新增 {m} 个', { site: r.site || '', n: r.found, m: r.added }), 3200); };
    chrome.storage.onChanged.addListener(on); return () => chrome.storage.onChanged.removeListener(on);
  }, []);
  const setF = (f: Filter) => { setFilter(f); setSel(new Set()); store.set({ uiJobFilter: f }); };

  const counts = { found: jobs.filter((j) => j.status === 'found').length, saved: jobs.filter((j) => j.status === 'saved').length, all: jobs.length };
  const list = useMemo(() => {
    let l = jobs.filter((j) => filter === 'all' || j.status === filter);
    const s = q.trim().toLowerCase();
    if (s) l = l.filter((j) => `${j.title} ${j.company} ${j.location} ${platName(j.platform, sites)}`.toLowerCase().includes(s));
    if (sort === 'score') l = [...l].sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    return l;
  }, [jobs, filter, q, sort, sites]);
  const stLabel = Object.fromEntries(STATUSES.map((s) => [s.id, s]));
  const ids = [...sel].filter((id) => list.some((j) => j.id === id));
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const search = guard(async () => {
    if (!kw.trim()) return toast(t('先输入想找的职位，比如 AI Product Intern'));
    if (!picked.length) return toast(t('至少选一个网站'));
    await store.set({ settings: { ...settings, keyword: kw.trim(), location: loc.trim() } });
    const r = await bg('search', { keyword: kw.trim(), location: loc.trim(), siteIds: picked });
    setF('found');
    toast(t('已打开 {sites}，加载完会自动采集到“搜索结果”', { sites: r.opened.join(', ') }), 3500);
  });

  return (
    <div className="stack">
      <Section id="jobs-search" title={t('多网站搜索')} icon={<Search size={15} />} summary={settings?.keyword || t('{n} 个网站', { n: picked.length })} defaultOpen={!jobs.length}>
        <div className="grid2">
          <label className="field"><span>{t('职位关键词')}</span><input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="AI Product Intern" onKeyDown={(e) => e.key === 'Enter' && search()} /></label>
          <label className="field"><span>{t('地点')}</span><input value={loc} onChange={(e) => setLoc(e.target.value)} placeholder="Singapore" /></label>
        </div>
        <div className="site-picks" role="group" aria-label={t('在哪些网站搜索')}>
          {sites.map((s) => (
            <label key={s.id} className={`pick ${picked.includes(s.id) ? 'on' : ''}`}>
              <input type="checkbox" checked={picked.includes(s.id)} onChange={() => setPicked((p) => (p.includes(s.id) ? p.filter((x) => x !== s.id) : [...p, s.id]))} />{t(s.name)}
            </label>
          ))}
        </div>
        <button className="btn primary block" onClick={search}><Search size={15} />{t('搜索并采集')}</button>
        <p className="muted" style={{ marginTop: 8 }}>{t('找到的岗位先放在“搜索结果”，你看过后点“收藏”或直接加入投递队列。')}</p>
      </Section>

      <Section id="jobs-list" title={t('岗位')} icon={<ListChecks size={15} />} summary={t('{n} 个', { n: list.length })}>
        <div className="seg wide" role="tablist">
          {(['found', 'saved', 'all'] as Filter[]).map((f) => (
            <button key={f} role="tab" aria-selected={filter === f} onClick={() => setF(f)}>{t({ found: '搜索结果', saved: '已收藏', all: '全部' }[f])}<i>{counts[f]}</i></button>
          ))}
        </div>
        <div className="filterrow">
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('按职位、公司、网站筛选')} />
          <select className="input" style={{ width: 110 }} value={sort} onChange={(e) => setSort(e.target.value as any)}><option value="new">{t('最新')}</option><option value="score">{t('匹配度')}</option></select>
        </div>
        {list.length > 0 && (
          <div className={`bulk ${ids.length ? 'active' : ''}`}>
            <label className="check"><input type="checkbox" checked={ids.length > 0 && ids.length === list.length} onChange={(e) => setSel(new Set(e.target.checked ? list.map((j) => j.id) : []))} />{ids.length ? t('已选 {n}', { n: ids.length }) : t('全选')}</label>
            <span style={{ flex: 1 }} />
            {filter !== 'saved' && <button className="btn sm" disabled={!ids.length} onClick={guard(async () => { await bg('jobs.setStatus', { ids, status: 'saved' }); setSel(new Set()); toast(t('已收藏 {n} 个', { n: ids.length })); })}><Bookmark size={13} />{t('收藏')}</button>}
            <button className="btn sm" disabled={!!busy} onClick={guard(async () => {
              const target = ids.length ? ids : list.filter((j) => j.score == null).slice(0, 45).map((j) => j.id);
              if (!target.length) return toast(t('没有需要打分的岗位'));
              setBusy('score'); toast(t('AI 正在给 {n} 个岗位打分…', { n: target.length }), 9000);
              try { const r = await bg('ai.score', { ids: target }); toast(t('打好分了：{n} 个', { n: r.done })); setSort('score'); } finally { setBusy(''); }
            })}><Sparkles size={13} />{busy === 'score' ? t('打分中…') : t('AI 打分')}</button>
            <button className="btn primary sm" disabled={!ids.length} onClick={guard(async () => { await bg('jobs.setStatus', { ids, status: 'queued' }); setSel(new Set()); toast(t('{n} 个岗位已加入投递队列', { n: ids.length })); })}><Send size={13} />{t('加入队列')}</button>
            <button className="icon-btn danger" aria-label={t('删除所选')} title={t('删除所选')} disabled={!ids.length} onClick={guard(async () => { if (confirm(t('删除 {n} 个岗位？', { n: ids.length }))) { await bg('jobs.delete', { ids }); setSel(new Set()); } })}><Trash2 size={15} /></button>
          </div>
        )}
        <ul className="joblist">
          {list.slice(0, 300).map((j) => (
            <li key={j.id} className={sel.has(j.id) ? 'on' : ''}>
              <input type="checkbox" aria-label={j.title} checked={sel.has(j.id)} onChange={() => toggle(j.id)} />
              <div className="job-main">
                <a href={j.url} target="_blank" className="job-t" title={j.title}>{j.title}</a>
                <div className="job-m">{j.company}{j.location ? `, ${j.location}` : ''}</div>
                <div className="job-tags">
                  {j.salary && <span className="salary">{j.salary}</span>}
                  <span className="chip">{t(platName(j.platform, sites))}</span>
                  {filter === 'all' && <span className="chip" style={{ color: stLabel[j.status]?.color }}>{t(stLabel[j.status]?.label || '')}</span>}
                  {j.blocked && <span className="chip warnchip">{t('需要处理')}</span>}
                </div>
                {j.scoreReason && <div className="muted">{j.scoreReason}</div>}
              </div>
              {j.status === 'found' && <button className="icon-btn" aria-label={t('收藏')} title={t('收藏')} onClick={guard(() => bg('jobs.setStatus', { ids: [j.id], status: 'saved' }))}><Bookmark size={15} /></button>}
              {j.score != null && <span className="score" style={{ color: scoreColor(j.score), borderColor: scoreColor(j.score) }}>{j.score}</span>}
            </li>
          ))}
        </ul>
        {!list.length && <p className="empty">{filter === 'found' ? t('还没有搜索结果。用上面的搜索，或者在任何招聘网站的列表页点“采集列表”。') : filter === 'saved' ? t('还没有收藏。在搜索结果里点书签图标收藏。') : t('还没有岗位')}</p>}
        {filter === 'found' && counts.found > 0 && <button className="btn quiet sm" style={{ marginTop: 8 }} onClick={guard(async () => { if (confirm(t('清空全部 {n} 个搜索结果？收藏的岗位不受影响。', { n: counts.found }))) await bg('jobs.clearFound'); })}><Eraser size={13} />{t('清空搜索结果')}</button>}
      </Section>
    </div>
  );
}
