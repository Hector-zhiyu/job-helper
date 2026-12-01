import React, { useRef, useState } from 'react';
import { FileUp, Check, Sparkles, FileText, AlertTriangle } from 'lucide-react';
import type { Profile } from '../../shared/types';
import { heuristicProfile, validateParsed, diffProfile, applyRows, findContacts, setPresentWord, normDegree, mergeContacts, type DiffRow } from '../../shared/resume';
import { detectLang, PROFILE_LANGS, EMPTY_PROFILE, merge } from '../../shared/store';
import { t, lang as uiLang } from '../../shared/i18n';
import { bg, toast } from '../common/lib';
import { extractResume, type Extracted } from './extract';

type ListKey = 'work' | 'education' | 'projects';
type ListMode = 'replace' | 'append' | 'skip';
const LIST_NAMES: Record<ListKey, string> = { work: '工作 / 实习', education: '教育', projects: '项目' };
const STEPS = ['读取文件', '本地识别版面', 'AI 识别', '校验结果'];
const blank = () => merge(EMPTY_PROFILE, {}) as Profile;

interface Review { file: Extracted; method: string; next: Profile; rows: DiffRow[]; modes: Record<ListKey, ListMode>; attach: boolean; warn?: string; target: string; detected: string; contacts: boolean }

export function ResumeImport({ profiles, current, onApply }: { profiles: Record<string, Profile>; current: string; onApply: (p: Profile, lang: string) => Promise<void> }) {
  const [step, setStep] = useState(-1);
  const [error, setError] = useState('');
  const [review, setReview] = useState<Review | null>(null);
  const [paste, setPaste] = useState('');
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function run(ex: Extracted) {
    setError(''); setReview(null);
    try {
      setStep(1);
      const detected = ex.text.trim() ? detectLang(ex.text) : current;
      setPresentWord(detected);
      const heur = heuristicProfile(ex.lines, detected);
      const contacts = findContacts(ex.text);
      let next = heur.profile, method = t('本地识别（没有连接 AI，只识别了联系方式、学校、技能等）'), warn = '';
      if (await bg('ai.ready')) {
        setStep(2);
        const settings = (await chrome.storage.local.get('settings') as any).settings || {};
        const native = settings.ai?.provider === 'anthropic' && ex.kind === 'pdf';
        method = native ? t('AI 直接读取 PDF 原文件') : ex.images?.length ? t('AI 看图识别（扫描件 / 图片）') : t('AI 根据版面文字识别');
        const raw = await bg('ai.parseResume', { input: { text: ex.text, pdfBase64: native ? ex.pdfBase64 : undefined, images: ex.images, hints: { 联系方式: contacts, 分区: Object.fromEntries(Object.entries(heur.sections).map(([k, v]) => [k, v.length + ' 行'])) } } });
        setStep(3);
        next = validateParsed(raw, ex.text, heur.profile, detected);
      } else if (ex.scanned) warn = t('这是扫描件或图片，没有 AI 无法识别文字。到“设置”里连接 AI 后再导入。');
      const target = detected;
      const base = profiles[target] || blank();
      const has = (k: ListKey) => (base[k] as any[]).length > 0;
      setReview({
        file: ex, method, next, warn, target, detected,
        rows: diffProfile(base, next),
        modes: { work: has('work') ? 'skip' : 'replace', education: has('education') ? 'skip' : 'replace', projects: has('projects') ? 'skip' : 'replace' },
        attach: ex.kind === 'pdf' || ex.kind === 'docx',
        contacts: true
      });
      setStep(-1);
    } catch (e: any) { setStep(-1); setError(e.message || String(e)); }
  }
  const onFile = async (f?: File) => {
    if (!f) return;
    if (f.size > 15e6) return setError(t('文件太大了，请小于 15MB'));
    setStep(0);
    try { await run(await extractResume(f)); } catch (e: any) { setStep(-1); setError(e.message); }
  };

  async function apply() {
    if (!review) return;
    const base = profiles[review.target] || blank();
    let p = applyRows(base, review.rows);
    for (const k of Object.keys(LIST_NAMES) as ListKey[]) {
      const m = review.modes[k], items = review.next[k] as any[];
      if (m === 'replace') (p as any)[k] = items;
      if (m === 'append') (p as any)[k] = [...(p[k] as any[]), ...items];
    }
    if (review.attach) p.resumeFile = review.file.file;
    if (review.contacts) p.contacts = mergeContacts(p, review.next);
    await onApply(p, review.target);
    setReview(null); toast(t('已写入{lang}档案', { lang: PROFILE_LANGS[review.target] || review.target }));
  }

  if (review) {
    const r = review;
    const setRow = (i: number, accept: boolean) => setReview({ ...r, rows: r.rows.map((x, k) => (k === i ? { ...x, accept } : x)) });
    const setMode = (k: ListKey, m: ListMode) => setReview({ ...r, modes: { ...r.modes, [k]: m } });
    const base = profiles[r.target] || blank();
    const setTarget = (target: string) => { const b = profiles[target] || blank(); const has = (k: ListKey) => (b[k] as any[]).length > 0;
      const next = JSON.parse(JSON.stringify(r.next)); next.education = next.education.map((e: any) => ({ ...e, degree: normDegree(e.degree, target) }));
      setReview({ ...r, target, next, rows: diffProfile(b, next), modes: { work: has('work') ? 'skip' : 'replace', education: has('education') ? 'skip' : 'replace', projects: has('projects') ? 'skip' : 'replace' } }); };
    return (
      <div className="review">
        <div className="review-src"><FileText size={16} /><div><b>{r.file.file.name}</b><small>{r.method}</small></div></div>
        {r.warn && <p className="warn"><AlertTriangle size={14} />{r.warn}</p>}
        <label className="field target"><span>{t('存入哪份档案（识别到简历是{lang}）', { lang: PROFILE_LANGS[r.detected] || r.detected })}</span>
          <select value={r.target} onChange={(e) => setTarget(e.target.value)}>
            {Object.entries(PROFILE_LANGS).map(([k, v]) => <option key={k} value={k}>{v}{profiles[k] ? '' : t('（新建）')}</option>)}
          </select>
        </label>
        {r.rows.length > 0 && (
          <div className="review-group">
            <div className="review-gh">{t('信息')} <small>{t('勾选要写入的项；原有内容会被替换')}</small></div>
            {r.rows.map((row, i) => (
              <label key={row.key} className={`rrow ${row.accept ? 'on' : ''}`}>
                <input type="checkbox" checked={row.accept} onChange={(e) => setRow(i, e.target.checked)} />
                <span className="rk">{t(row.label)}</span>
                <span className="rv">{row.next}{row.cur && <s>{row.cur}</s>}</span>
              </label>
            ))}
          </div>
        )}
        {(() => { const fresh = mergeContacts(base, r.next).slice((base.contacts || []).length); return fresh.length ? (
          <div className="review-group">
            <label className={`rrow ${r.contacts ? 'on' : ''}`} style={{ borderTop: 0 }}>
              <input type="checkbox" checked={r.contacts} onChange={(e) => setReview({ ...r, contacts: e.target.checked })} />
              <span className="rk">{t('其他联系方式')}</span>
              <span className="rv">{fresh.map((c) => `${c.type}: ${c.value}`).join(' · ')}</span>
            </label>
          </div>) : null; })()}
        {(Object.keys(LIST_NAMES) as ListKey[]).filter((k) => (r.next[k] as any[]).length).map((k) => (
          <div className="review-group" key={k}>
            <div className="review-gh">{t(LIST_NAMES[k])} <small>{t('识别到 {n} 段', { n: (r.next[k] as any[]).length })}{(base[k] as any[]).length ? t('，档案里已有 {n} 段', { n: (base[k] as any[]).length }) : ''}</small></div>
            <div className="seg small" role="radiogroup">
              {([['replace', '替换'], ['append', '追加'], ['skip', '不导入']] as [ListMode, string][]).map(([m, l]) => <button key={m} role="radio" aria-checked={r.modes[k] === m} onClick={() => setMode(k, m)}>{t(l)}</button>)}
            </div>
            <ul className={`rlist ${r.modes[k] === 'skip' ? 'dim' : ''}`}>
              {(r.next[k] as any[]).map((it, i) => (
                <li key={i}><b>{it.company || it.school || it.name}</b><span>{[it.title || it.degree || it.role, it.major, [it.start, it.end].filter(Boolean).join(' – ')].filter(Boolean).join(uiLang() === 'en' ? ', ' : '，')}</span></li>
              ))}
            </ul>
          </div>
        ))}
        {!r.rows.length && !(['work', 'education', 'projects'] as ListKey[]).some((k) => (r.next[k] as any[]).length) && <p className="empty">{t('没有识别到新的信息')}</p>}
        {(r.file.kind === 'pdf' || r.file.kind === 'docx') && <label className="check" style={{ margin: '10px 0 2px' }}><input type="checkbox" checked={r.attach} onChange={(e) => setReview({ ...r, attach: e.target.checked })} />{t('同时把这个文件设为申请时上传的简历附件')}</label>}
        <div className="row-gap" style={{ marginTop: 12 }}>
          <button className="btn primary" onClick={apply}><Check size={15} />{t('写入档案')}</button>
          <button className="btn" onClick={() => setReview(null)}>{t('放弃')}</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className={`drop ${drag ? 'over' : ''} ${step >= 0 ? 'busy' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files[0]); }}
        onClick={() => step < 0 && inputRef.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && inputRef.current?.click()}>
        <input ref={inputRef} hidden type="file" accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
        {step < 0 ? (<><FileUp size={22} /><b>{t('把简历拖到这里，或点击选择')}</b><span>{t('支持 PDF、Word（.docx）、图片和扫描件，中英文都可以')}</span></>) : (
          <ol className="progress">
            {STEPS.map((s, i) => <li key={s} className={i < step ? 'done' : i === step ? 'now' : ''}>{i < step ? <Check size={13} /> : i === step ? <span className="spin" /> : <span className="dotm" />}{t(s)}</li>)}
          </ol>
        )}
      </div>
      {error && <p className="warn"><AlertTriangle size={14} />{error}</p>}
      <details className="pastebox">
        <summary>{t('没有文件？粘贴简历文字')}</summary>
        <textarea className="input" rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={t('把简历全文粘贴到这里')} />
        <button className="btn sm" style={{ marginTop: 6 }} disabled={paste.trim().length < 40 || step >= 0} onClick={() => run({ kind: 'text', text: paste, lines: paste.split(/\n+/).map((t) => ({ text: t.trim() })).filter((l) => l.text), file: { name: t('粘贴的文字'), type: 'text/plain', dataUrl: '' } })}><Sparkles size={14} />{t('识别')}</button>
      </details>
    </div>
  );
}
