import React, { useEffect, useState } from 'react';
import { User, Target, Sparkles, Briefcase, GraduationCap, FolderKanban, Paperclip, FileUp, Plus, Trash2, MessageSquareText, Languages, Star, AtSign } from 'lucide-react';
import { store, EMPTY_PROFILE, merge, PROFILE_LANGS, PRESET_QUESTIONS, normQ, uid, CONTACT_TYPES } from '../../shared/store';
import { DEGREE_OPTIONS } from '../../shared/resume';
import { aiReady } from '../../shared/ai';
import { t } from '../../shared/i18n';
import type { Profile as P, QA } from '../../shared/types';
import { bg, guard, readFile, toast, fmtTime, useProfiles, useSettings, useAnswers } from '../common/lib';
import { Section, Fold } from '../common/Section';
import { ResumeImport } from '../resume/ResumeImport';

type F = [key: string, label: string, opt?: string[] | 'area' | 'month' | 'wide'];
const BASIC: F[] = [['name', '姓名'], ['nameEn', '英文名'], ['firstName', 'First name'], ['lastName', 'Last name'], ['gender', '性别', ['', '男', '女']], ['birth', '出生年月', 'month'],
  ['phone', '手机（带国家区号）'], ['email', '邮箱'], ['city', '现居城市'], ['nationality', '国籍'], ['workAuth', '签证 / 身份'], ['workYears', '工作年限'],
  ['status', '求职状态'], ['linkedin', 'LinkedIn', 'wide'], ['website', '个人网站 / GitHub', 'wide']];
const INTENT: F[] = [['position', '期望职位', 'wide'], ['cities', '期望城市'], ['jobType', '工作性质'], ['salaryMin', '薪资下限'], ['salaryMax', '薪资上限'], ['availableDate', '到岗时间', 'wide']];
const LISTS = (lang: string) => ({
  work: { title: '工作与实习', icon: <Briefcase size={15} />, noun: '经历', head: (x: any) => x.company, sub: (x: any) => [x.title, [x.start, x.end].filter(Boolean).join(' – ')].filter(Boolean).join(', '),
    fields: [['company', '公司', 'wide'], ['title', '职位'], ['department', '部门'], ['start', '开始', 'month'], ['end', '结束 / 至今'], ['description', '做了什么、有什么结果', 'area']] as F[] },
  education: { title: '教育', icon: <GraduationCap size={15} />, noun: '学校', head: (x: any) => x.school, sub: (x: any) => [x.degree, x.major, x.end].filter(Boolean).join(', '),
    fields: [['school', '学校', 'wide'], ['degree', '学历', DEGREE_OPTIONS(lang)], ['major', '专业'], ['start', '入学', 'month'], ['end', '毕业', 'month'], ['gpa', 'GPA / 排名', 'wide']] as F[] },
  projects: { title: '项目', icon: <FolderKanban size={15} />, noun: '项目', head: (x: any) => x.name, sub: (x: any) => [x.role, [x.start, x.end].filter(Boolean).join(' – ')].filter(Boolean).join(', '),
    fields: [['name', '项目名称', 'wide'], ['role', '你的角色'], ['start', '开始', 'month'], ['end', '结束'], ['description', '项目描述', 'area']] as F[] }
});
type LK = 'work' | 'education' | 'projects';
const GENDER = (l: string) => (l === 'zh' ? ['', '男', '女'] : ['', 'Male', 'Female']);

function Input({ f, value, onChange }: { f: F; value: string; onChange: (v: string) => void }) {
  const [, label, opt] = f;
  return (
    <label className="field" style={opt === 'area' || opt === 'wide' ? { gridColumn: '1 / -1' } : undefined}>
      <span>{t(label)}</span>
      {Array.isArray(opt) ? <select value={value || ''} onChange={(e) => onChange(e.target.value)}>{(opt.includes(value) || !value ? opt : [...opt, value]).map((o) => <option key={o} value={o}>{o || t('请选择')}</option>)}</select>
        : opt === 'area' ? <textarea rows={4} value={value || ''} onChange={(e) => onChange(e.target.value)} />
        : <input value={value || ''} placeholder={opt === 'month' ? 'YYYY-MM' : undefined} onChange={(e) => onChange(e.target.value)} />}
    </label>
  );
}

function completeness(p: P) {
  const checks = [p.basic.name, p.basic.email, p.basic.phone, p.basic.city, p.intent.position, p.summary, p.skills, p.work.length, p.education.length, p.resumeFile];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

export function Profile() {
  const profiles = useProfiles(); const settings = useSettings(); const answers = useAnswers();
  const [lang, setLangSel] = useState<string>('');
  const [p, setP] = useState<P>(merge(EMPTY_PROFILE, {}));
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState(0);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState('');
  const langs = Object.keys(profiles);
  useEffect(() => { if (!lang && settings && langs.length) store.get('uiProfileLang', '').then((l: any) => setLangSel(profiles[l] ? l : profiles[settings.defaultProfileLang] ? settings.defaultProfileLang : langs[0])); }, [settings, langs.length]);
  useEffect(() => { if (lang && profiles[lang] && !dirty) setP(profiles[lang]); }, [profiles, lang]);
  if (!settings || !lang) return null;

  const switchLang = (l: string) => { if (dirty && !confirm(t('有修改还没保存，确定切换？'))) return; setDirty(false); setLangSel(l); store.set({ uiProfileLang: l }); if (profiles[l]) setP(profiles[l]); };
  const up = (fn: (d: P) => void) => { setP((cur) => { const d = JSON.parse(JSON.stringify(cur)); fn(d); return d; }); setDirty(true); };
  const save = guard(async (v: P = p, l: string = lang) => { await store.saveProfile(l, v); if (l === lang) { setP(v); setDirty(false); setSavedAt(Date.now()); } });
  const pct = completeness(p);
  const empty = !p.basic.name && !p.work.length && !p.education.length;
  const L = LISTS(lang);
  const ai = aiReady(settings.ai);

  const addLang = guard(async (target: string, from?: string) => {
    if (from) {
      setBusy(target); toast(t('AI 正在把档案翻译成{lang}…', { lang: PROFILE_LANGS[target] }), 20000);
      try { await bg('ai.translateProfile', { from, to: target }); toast(t('{lang}档案已生成，请检查一下', { lang: PROFILE_LANGS[target] })); } finally { setBusy(''); }
    } else await store.saveProfile(target, merge(EMPTY_PROFILE, {}));
    setAdding(false); setDirty(false); setLangSel(target); store.set({ uiProfileLang: target });
  });
  const avatar = guard(async (f: File) => {
    const img = new Image(); img.src = await readFile(f); await img.decode();
    const s = Math.min(1, 480 / Math.max(img.width, img.height)); const c = document.createElement('canvas');
    c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    up((d) => { d.avatar = c.toDataURL('image/png'); });
  });
  const pickOpts = (k: string): F[2] => (k === 'gender' ? GENDER(lang) : k === 'jobType' ? (lang === 'zh' ? ['', '全职', '实习', '兼职'] : ['', 'Full-time', 'Internship', 'Part-time']) : k === 'status' ? (lang === 'zh' ? ['', '在校-可实习', '应届毕业', '离职-随时到岗', '在职-月内到岗', '在职-看机会'] : ['', 'Student - available for internship', 'Fresh graduate', 'Available immediately', 'Employed - 1 month notice', 'Employed - open to offers']) : undefined);

  return (
    <div className="stack">
      <div className="langbar">
        <Languages size={15} aria-hidden />
        <div className="seg small" role="tablist" aria-label={t('档案语言')}>
          {langs.map((l) => <button key={l} role="tab" aria-selected={lang === l} onClick={() => switchLang(l)}>{PROFILE_LANGS[l] || l}{settings.defaultProfileLang === l && <Star size={10} className="star" aria-label={t('默认')} />}</button>)}
        </div>
        <button className="icon-btn" title={t('添加其他语言的档案')} aria-label={t('添加其他语言的档案')} onClick={() => setAdding(!adding)}><Plus size={16} /></button>
      </div>
      {adding && (
        <div className="addlang">
          <b>{t('添加一份其他语言的档案')}</b>
          <p className="muted">{t('网站会自动用对应语言的档案：国内网站用中文，新加坡和国际网站用英文，可以在“网站”里单独设置。')}</p>
          {Object.entries(PROFILE_LANGS).filter(([k]) => !profiles[k]).map(([k, v]) => (
            <div key={k} className="addlang-row">
              <span>{v}</span>
              {ai && <button className="btn sm primary" disabled={!!busy} onClick={() => addLang(k, lang)}>{busy === k ? t('翻译中…') : t('从{lang}档案翻译', { lang: PROFILE_LANGS[lang] || lang })}</button>}
              <button className="btn sm" disabled={!!busy} onClick={() => addLang(k)}>{t('空白档案')}</button>
            </div>
          ))}
        </div>
      )}

      <div className="meter">
        <div className="meter-top"><b>{t('{lang}档案完整度 {n}%', { lang: PROFILE_LANGS[lang] || lang, n: pct })}</b>
          {settings.defaultProfileLang !== lang
            ? <button className="btn quiet sm" onClick={() => store.set({ settings: { ...settings, defaultProfileLang: lang } })}>{t('设为默认')}</button>
            : <span className="muted">{t('默认档案')}</span>}
        </div>
        <div className="meter-bar"><i style={{ width: pct + '%' }} /></div>
      </div>

      <Section id="pf-import" title={t('从简历导入')} icon={<FileUp size={15} />} defaultOpen={empty} summary={empty ? t('推荐先做这一步') : t('用新简历更新档案')}>
        <ResumeImport profiles={profiles} current={lang} onApply={async (next, target) => { await save(next, target); if (target !== lang) { setDirty(false); setLangSel(target); store.set({ uiProfileLang: target }); } }} />
      </Section>

      <Section id="pf-basic" title={t('基本信息')} icon={<User size={15} />} summary={[p.basic.name, p.basic.email].filter(Boolean).join(', ') || t('未填写')}>
        <div className="grid2">{BASIC.map((f) => { const o = pickOpts(f[0]); return <Input key={f[0]} f={o ? [f[0], f[1], o] : f} value={p.basic[f[0]]} onChange={(v) => up((d) => { d.basic[f[0]] = v; })} />; })}</div>
      </Section>
      <Section id="pf-contacts" title={t('其他联系方式')} icon={<AtSign size={15} />} summary={p.contacts.filter((c) => c.value).map((c) => c.type).join(', ') || t('未填写')} defaultOpen={false}>
        <Contacts lang={lang} list={p.contacts} onChange={(list) => up((d) => { d.contacts = list; })} />
      </Section>
      <Section id="pf-intent" title={t('求职意向')} icon={<Target size={15} />} summary={p.intent.position || t('未填写')} defaultOpen={false}>
        <div className="grid2">{INTENT.map((f) => { const o = pickOpts(f[0]); return <Input key={f[0]} f={o ? [f[0], f[1], o] : f} value={p.intent[f[0]]} onChange={(v) => up((d) => { d.intent[f[0]] = v; })} />; })}</div>
      </Section>
      <Section id="pf-text" title={t('优势与技能')} icon={<Sparkles size={15} />} summary={p.skills ? p.skills.slice(0, 24) : t('未填写')} defaultOpen={false}>
        {([['summary', '个人优势 / 自我介绍', 'area'], ['skills', '技能（逗号分隔）', 'area'], ['languages', '语言能力', 'wide'], ['certs', '证书', 'wide']] as F[]).map((f) => <Input key={f[0]} f={f} value={(p as any)[f[0]]} onChange={(v) => up((d) => { (d as any)[f[0]] = v; })} />)}
      </Section>

      {(Object.keys(L) as LK[]).map((k) => {
        const S = L[k]; const items = p[k] as any[];
        return (
          <Section key={k} id={'pf-' + k} title={t(S.title)} icon={S.icon} summary={items.length ? t('{n} 段', { n: items.length }) : t('无')} defaultOpen={false}
            action={<button className="icon-btn" title={t('添加')} aria-label={t('添加')} onClick={() => up((d) => { (d[k] as any[]).unshift({}); })}><Plus size={16} /></button>}>
            {items.map((it, i) => (
              <Fold key={i} defaultOpen={!S.head(it)} head={S.head(it) || t('新的一段')} sub={S.sub(it)}
                right={<button className="icon-btn danger" aria-label={t('删除')} title={t('删除')} onClick={() => up((d) => { (d[k] as any[]).splice(i, 1); })}><Trash2 size={14} /></button>}>
                <div className="grid2">{S.fields.map((f) => <Input key={f[0]} f={f} value={it[f[0]]} onChange={(v) => up((d) => { (d[k] as any[])[i][f[0]] = v; })} />)}</div>
              </Fold>
            ))}
            {!items.length && <p className="empty">{t('还没有，点右上角的 + 添加')}</p>}
          </Section>
        );
      })}

      <Section id="pf-files" title={t('头像与简历附件')} icon={<Paperclip size={15} />} summary={p.resumeFile ? p.resumeFile.name : t('未上传附件')} defaultOpen={false}>
        <div className="media">
          <label className="avatar" title={t('更换头像')}>
            {p.avatar ? <img src={p.avatar} alt="" /> : <span>{t('头像')}</span>}
            <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && avatar(e.target.files[0])} />
          </label>
          <div className="media-t">
            <b>{p.resumeFile?.name || t('还没有简历附件')}</b>
            <span className="muted">{t('网站要求上传简历时，就上传这个文件。每种语言的档案可以用不同的简历。')}</span>
            <label className="btn sm">{p.resumeFile ? t('换一个文件') : t('上传 PDF / Word')}<input hidden type="file" accept=".pdf,.doc,.docx" onChange={guard(async (e: any) => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 10e6) return toast(t('文件要小于 10MB')); const dataUrl = await readFile(f); up((d) => { d.resumeFile = { name: f.name, type: f.type, dataUrl }; }); })} /></label>
          </div>
        </div>
      </Section>

      <Answers answers={answers} />

      <div className={`savebar ${dirty ? 'dirty' : ''}`}>
        <span>{dirty ? t('有修改还没保存') : savedAt ? t('已保存 {time}', { time: fmtTime(savedAt) }) : t('只保存在这台电脑的浏览器里')}</span>
        <button className="btn primary" disabled={!dirty} onClick={() => save()}>{t('保存')}</button>
      </div>
    </div>
  );
}

function Contacts({ lang, list, onChange }: { lang: string; list: { type: string; value: string }[]; onChange: (l: { type: string; value: string }[]) => void }) {
  const order = lang === 'zh' ? ['WeChat', 'QQ', 'WhatsApp', 'Telegram', 'Email', 'Phone'] : ['WhatsApp', 'Telegram', 'WeChat', 'LINE', 'Email', 'Phone'];
  const label = (id: string) => t(CONTACT_TYPES.find((c) => c.id === id)?.label || id);
  const set = (i: number, patch: any) => onChange(list.map((c, k) => (k === i ? { ...c, ...patch } : c)));
  return (
    <div className="contacts">
      <p className="muted" style={{ marginBottom: 8 }}>{t('主手机号和邮箱在“基本信息”里。这里放其他联系方式，网站问到哪种就填哪种。')}</p>
      {list.map((c, i) => (
        <div key={i} className="contact-row">
          <select value={c.type} onChange={(e) => set(i, { type: e.target.value })} aria-label={t('类型')}>
            {CONTACT_TYPES.map((x) => <option key={x.id} value={x.id}>{t(x.label)}</option>)}
          </select>
          <input value={c.value} onChange={(e) => set(i, { value: e.target.value })} placeholder={c.type === 'WhatsApp' || c.type === 'Phone' ? '+65 8000 0000' : c.type === 'Email' ? 'name@example.com' : t('账号 / ID')} />
          <button className="icon-btn danger" aria-label={t('删除')} title={t('删除')} onClick={() => onChange(list.filter((_, k) => k !== i))}><Trash2 size={14} /></button>
        </div>
      ))}
      <div className="contact-add">
        {order.map((id) => <button key={id} className="chip addq" onClick={() => onChange([...list, { type: id, value: '' }])}>+ {label(id)}</button>)}
        <button className="chip addq" onClick={() => onChange([...list, { type: 'Other', value: '' }])}>+ {t('其他')}</button>
      </div>
    </div>
  );
}

function Answers({ answers }: { answers: QA[] }) {
  const missing = PRESET_QUESTIONS.filter((q) => !answers.some((a) => normQ(a.q) === normQ(q)));
  const filled = answers.filter((a) => a.a).length;
  const write = (list: QA[]) => store.set({ answers: list });
  const upd = (id: string, patch: Partial<QA>) => write(answers.map((a) => (a.id === id ? { ...a, ...patch, source: 'user', updatedAt: Date.now() } : a)));
  return (
    <Section id="pf-qa" title={t('申请问答')} icon={<MessageSquareText size={15} />} summary={t('已记住 {n} 条', { n: filled })} defaultOpen={false}
      action={<button className="icon-btn" title={t('添加问题')} aria-label={t('添加问题')} onClick={() => write([{ id: uid(), q: '', a: '', source: 'user', updatedAt: Date.now() }, ...answers])}><Plus size={16} /></button>}>
      <p className="muted" style={{ marginBottom: 8 }}>{t('投递时填过的额外问题（GPA、学位等级、签证等）会自动记在这里，下次遇到同样的问题直接用。你也可以提前填好。')}</p>
      <div className="qa">
        {answers.map((a) => (
          <div key={a.id} className={`qa-row ${a.a ? '' : 'todo'}`}>
            <input className="qa-q" defaultValue={a.q} placeholder={t('问题')} onBlur={(e) => e.target.value !== a.q && upd(a.id, { q: e.target.value })} />
            <input className="qa-a" defaultValue={a.a} placeholder={t('你的答案')} onBlur={(e) => e.target.value !== a.a && upd(a.id, { a: e.target.value })} />
            <div className="qa-meta"><span className="chip">{a.source === 'auto' ? t('自动收集') : a.source === 'preset' ? t('常见问题') : t('你填写的')}</span>{a.site && <span className="muted">{a.site}</span>}
              <button className="icon-btn danger" aria-label={t('删除')} onClick={() => write(answers.filter((x) => x.id !== a.id))}><Trash2 size={13} /></button></div>
          </div>
        ))}
        {missing.length > 0 && <div className="qa-presets"><span className="muted">{t('常见问题，点一下加入：')}</span>{missing.map((q) => <button key={q} className="chip addq" onClick={() => write([...answers, { id: uid(), q: t(q), a: '', source: 'preset', updatedAt: Date.now() }])}>+ {t(q)}</button>)}</div>}
      </div>
    </Section>
  );
}
