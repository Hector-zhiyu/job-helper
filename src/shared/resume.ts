// 简历解析的本地部分（不依赖 AI）：
// 1) 版面行 → 按标题分区（思路参考开源项目 OpenResume 的解析器）
// 2) 用正则直接抓取联系方式等“确定性”信息
// 3) 校验 / 规范化 AI 的结果，防止编造（邮箱、电话必须在原文里出现）
import type { Profile } from './types';
import { EMPTY_PROFILE, merge } from './store';

export interface Line { text: string; bold?: boolean; size?: number; page?: number }

const HEADINGS: [string, RegExp][] = [
  ['summary', /^(个人(简介|总结|优势|评价|概述)|自我(评价|介绍)|简介|summary|profile|about me|objective|career objective|professional summary)$/i],
  ['education', /^(教育(经历|背景)?|学历|education|academic background|education background)$/i],
  ['work', /^(工作经[历验]|实习经[历验]|职业经历|工作与实习经历|实习|experience|work experience|professional experience|employment( history)?|internships?|work history)$/i],
  ['projects', /^(项目经[历验]|项目|projects?|project experience|research( experience)?|科研经历|研究经历)$/i],
  ['skills', /^(专业技能|技能|技能特长|个人技能|skills?|technical skills|skills & interests|core competencies)$/i],
  ['awards', /^(获奖(情况|经历)?|荣誉|奖项|awards?|honou?rs|achievements)$/i],
  ['certs', /^(证书|资格证书|certifications?|licenses?)$/i],
  ['languages', /^(语言(能力)?|languages?)$/i],
  ['contact', /^(联系方式|个人信息|基本信息|contact( info(rmation)?)?|personal (info|details))$/i],
  ['activities', /^(校园经历|社团经历|课外活动|leadership|activities|extracurricular|volunteer(ing)?)$/i]
];

const clean = (s: string) => String(s || '').replace(/[ \s]+/g, ' ').trim();

export function headingOf(line: Line): string | null {
  const t = clean(line.text).replace(/[:：|]+$/, '').replace(/^[■●◆▶►•\-–—\s]+/, '');
  if (!t || t.length > 28) return null;
  for (const [k, re] of HEADINGS) if (re.test(t)) return k;
  return null;
}

export function splitSections(lines: Line[]) {
  const sections: Record<string, string[]> = { header: [] };
  let cur = 'header';
  for (const l of lines) {
    const h = headingOf(l);
    if (h) { cur = h === 'contact' ? 'header' : h; sections[cur] ||= []; continue; }
    (sections[cur] ||= []).push(clean(l.text));
  }
  return sections;
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE = /(\+?\d{1,3}[\s-]?)?(\(?\d{2,4}\)?[\s-]?)?\d{3,4}[\s-]?\d{4}/g;
const URL_RE = /(https?:\/\/)?(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/[^\s,;)]*)?/gi;

export function findContacts(text: string) {
  const email = (text.match(EMAIL) || [])[0] || '';
  const phones = (text.replace(EMAIL, ' ').match(PHONE) || []).map((p) => p.trim()).filter((p) => p.replace(/\D/g, '').length >= 8 && p.replace(/\D/g, '').length <= 15 && !/^(19|20)\d{2}[\s-]?(19|20)\d{2}$/.test(p.replace(/\D/g, '').slice(0, 8)));
  const urls = (text.replace(EMAIL, ' ').match(URL_RE) || []).filter((u) => /linkedin|github|gitlab|behance|portfolio|\.io|\.me|\.dev|http/i.test(u));
  return {
    email, phone: phones[0] || '',
    linkedin: urls.find((u) => /linkedin\.com/i.test(u)) || '',
    website: urls.find((u) => /github|gitlab|behance|portfolio|\.io|\.me|\.dev/i.test(u) && !/linkedin/i.test(u)) || ''
  };
}

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
/** 各种日期写法 → YYYY-MM；“至今/Present” → 至今 */
let PRESENT = '至今';
export const setPresentWord = (lang: string) => { PRESENT = lang === 'zh' ? '至今' : 'Present'; };
export function normDate(s: any): string {
  const t = clean(s);
  if (!t) return '';
  if (/至今|现在|今$|present|now|current|ongoing/i.test(t)) return PRESENT;
  let m = t.match(/(19|20)\d{2}/);
  if (!m) return t;
  const y = m[0];
  const mon = t.match(/(19|20)\d{2}\s*[.\-/年]\s*(\d{1,2})/) || t.match(/(\d{1,2})\s*[./-]\s*(19|20)\d{2}/);
  let mm = 0;
  if (mon) mm = Number(/^(19|20)/.test(mon[0]) ? mon[2] : mon[1]);
  else { const w = t.toLowerCase().match(/(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*/); if (w) mm = MONTHS[w[1]]; }
  return mm >= 1 && mm <= 12 ? `${y}-${String(mm).padStart(2, '0')}` : y;
}

const DEGREE: [RegExp, string, string][] = [[/博士|ph\.?d|doctor/i, '博士', 'PhD'], [/mba/i, 'MBA', 'MBA'], [/硕士|研究生|master|m\.?sc|m\.?eng|m\.?s\.?\b|m\.?a\.?\b/i, '硕士', 'Master'], [/本科|学士|bachelor|b\.?sc|b\.?eng|b\.?a\.?\b|b\.?s\.?\b|undergraduate/i, '本科', 'Bachelor'], [/大专|专科|diploma|associate/i, '大专', 'Diploma'], [/高中|high school/i, '高中', 'High School']];
/** 学历规范化：中文档案用“本科/硕士”，其他语言用 Bachelor/Master */
export const normDegree = (s: string, lang = 'zh') => { for (const [re, zh, en] of DEGREE) if (re.test(s || '')) return lang === 'zh' ? zh : en; return clean(s); };
export const DEGREE_OPTIONS = (lang: string) => (lang === 'zh' ? ['', '本科', '硕士', '博士', '大专', 'MBA', '高中'] : ['', 'Bachelor', 'Master', 'PhD', 'Diploma', 'MBA', 'High School']);

/** 不用 AI 时的本地识别：联系方式、姓名猜测、教育学校、技能、简介 */
export function heuristicProfile(lines: Line[], lang = 'zh'): { profile: Profile; sections: Record<string, string[]> } {
  const text = lines.map((l) => l.text).join('\n');
  const sections = splitSections(lines);
  const p = merge(EMPTY_PROFILE, {});
  Object.assign(p.basic, findContacts(text));
  for (const [type, re] of [['WeChat', /(?:微信|wechat|weixin)\s*(?:号|id)?\s*[:：]?\s*([A-Za-z][\w-]{4,19}|\+?\d[\d\s-]{6,})/i], ['WhatsApp', /whats\s?app\s*[:：]?\s*(\+?\d[\d\s-]{6,})/i], ['Telegram', /telegram\s*[:：]?\s*(@?\w{4,})/i], ['QQ', /\bqq\s*(?:号)?\s*[:：]?\s*(\d{5,12})/i]] as [string, RegExp][]) {
    const m = text.match(re); if (m) p.contacts.push({ type, value: m[1].trim() });
  }
  // 姓名：页首字号最大、不含数字和@的短行
  const top = lines.slice(0, 8).filter((l) => clean(l.text).length >= 2 && clean(l.text).length <= 30 && !/[@\d]|简历|resume|curriculum/i.test(l.text));
  const nameLine = top.sort((a, b) => (b.size || 0) - (a.size || 0))[0];
  if (nameLine) {
    const n = clean(nameLine.text);
    if (/[一-龥]/.test(n)) p.basic.name = n.replace(/\s+/g, '').slice(0, 8);
    else { p.basic.nameEn = n; const parts = n.split(' '); p.basic.firstName = parts[0]; p.basic.lastName = parts.slice(1).join(' '); p.basic.name = n; }
  }
  const DATE_RE = /((jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+)?(19|20)\d{2}([.\-/年]\s*\d{1,2}月?)?|present|至今/gi;
  const eduLines = sections.education || [];
  eduLines.forEach((l, li) => {
    if (/大学|学院|学校|university|college|institute|school|polytechnic/i.test(l) && p.education.length < 4) {
      const dates = [...l.matchAll(DATE_RE)].map((m) => normDate(m[0]));
      const body = clean(l.replace(DATE_RE, ' ').replace(/\s[-–~至]\s|\s[-–~至]$/g, ' '));
      const m = body.match(/^(.*?(大学|学院|学校|University|College|Institute|Polytechnic|School)(\s+of\s+[A-Z][\w ]+)?)(.*)$/i);
      const school = clean(m ? m[1] : body), rest = clean(m ? m[4] : '');
      const degree = normDegree(rest || l, lang);
      const major = clean(rest.replace(/博士|硕士|本科|学士|大专|研究生|ph\.?d|master('?s)?( of)?|bachelor('?s)?( of)?|m\.?sc|b\.?sc|b\.?eng|m\.?eng|degree|in\b/gi, ' ').replace(/[,，|·]/g, ' '));
      const e = { school: school.slice(0, 60), degree: DEGREE.some(([re]) => re.test(rest || l)) ? degree : '', major: major.slice(0, 40), start: dates[0] || '', end: dates[1] || '' };
      // 学位常写在下一行：MSc in Applied AI
      const nx = eduLines[li + 1] || '';
      if (!e.degree && DEGREE.some(([re]) => re.test(nx)) && !/大学|university|college/i.test(nx)) {
        e.degree = normDegree(nx, lang);
        e.major ||= clean(nx.replace(/,?\s*gpa.*$/i, '').replace(/博士|硕士|本科|学士|ph\.?d|master('?s)?( of)?|bachelor('?s)?( of)?|m\.?sc|b\.?sc|b\.?eng|m\.?eng|\bin\b/gi, ' ')).slice(0, 40);
        const g = nx.match(/gpa[:：\s]*([\d.]+\s*\/\s*[\d.]+|[\d.]+)/i); if (g) (e as any).gpa = g[1];
      }
      p.education.push(e);
    }
  });
  if (sections.skills) p.skills = sections.skills.join('；').slice(0, 600);
  if (sections.summary) p.summary = sections.summary.join('\n').slice(0, 1200);
  if (sections.languages) p.languages = sections.languages.join('；').slice(0, 200);
  if (sections.certs) p.certs = sections.certs.join('；').slice(0, 300);
  return { profile: p, sections };
}

export function validateParsed(raw: any, text: string, heur: Profile, lang = 'zh'): Profile {
  const p = merge(EMPTY_PROFILE, raw || {});
  const plain = text.replace(/\s+/g, '');
  const inText = (v: string) => !!v && plain.includes(String(v).replace(/\s+/g, ''));
  const digits = (v: string) => String(v || '').replace(/\D/g, '');
  // 联系方式以原文为准
  if (!inText(p.basic.email)) p.basic.email = heur.basic.email || '';
  if (p.basic.phone && !plain.replace(/\D/g, '').includes(digits(p.basic.phone).slice(-8))) p.basic.phone = heur.basic.phone || '';
  if (!p.basic.phone) p.basic.phone = heur.basic.phone || '';
  for (const k of ['linkedin', 'website'] as const) if (!p.basic[k] && heur.basic[k]) p.basic[k] = heur.basic[k];
  if (!p.basic.name) p.basic.name = heur.basic.name;
  p.contacts = (Array.isArray(p.contacts) ? p.contacts : []).filter((c: any) => c && c.value && (inText(c.value) || plain.replace(/\D/g, '').includes(digits(c.value).slice(-7) || '###'))).map((c: any) => ({ type: String(c.type || 'Other'), value: clean(c.value) }));
  if (p.basic.wechat && !p.contacts.some((c) => c.type === 'WeChat')) p.contacts.push({ type: 'WeChat', value: p.basic.wechat });
  for (const c of heur.contacts || []) if (!p.contacts.some((x) => x.value.replace(/\s/g, '') === c.value.replace(/\s/g, ''))) p.contacts.push(c);
  if (p.basic.nameEn && (!p.basic.firstName || !p.basic.lastName)) { const parts = p.basic.nameEn.trim().split(/\s+/); p.basic.firstName ||= parts[0]; p.basic.lastName ||= parts.slice(1).join(' '); }
  if (p.basic.birth) p.basic.birth = normDate(p.basic.birth);
  const isMeaningful = (o: any) => Object.values(o || {}).some((v) => clean(v as string));
  p.work = (p.work || []).filter(isMeaningful).map((w) => ({ ...w, start: normDate(w.start), end: normDate(w.end) }));
  p.projects = (p.projects || []).filter(isMeaningful).map((w) => ({ ...w, start: normDate(w.start), end: normDate(w.end) }));
  p.education = (p.education || []).filter(isMeaningful).map((e) => ({ ...e, degree: normDegree(e.degree || '', lang), start: normDate(e.start), end: normDate(e.end) }));
  if (!p.education.length && heur.education.length) p.education = heur.education;
  for (const k of ['skills', 'summary', 'languages', 'certs'] as const) if (!clean(p[k]) && heur[k]) p[k] = heur[k];
  for (const sec of [p.basic, p.intent]) for (const k of Object.keys(sec)) sec[k] = clean(sec[k]);
  return p;
}

export interface DiffRow { key: string; label: string; cur: string; next: string; accept: boolean }
const LABELS: Record<string, string> = {
  'basic.name': '姓名', 'basic.nameEn': '英文名', 'basic.firstName': 'First name', 'basic.lastName': 'Last name', 'basic.gender': '性别', 'basic.birth': '出生年月', 'basic.phone': '手机', 'basic.email': '邮箱',
  'basic.city': '现居城市', 'basic.nationality': '国籍', 'basic.workAuth': '工作签证 / 身份', 'basic.workYears': '工作年限', 'basic.linkedin': 'LinkedIn', 'basic.website': '个人网站',
  'intent.position': '期望职位', 'intent.cities': '期望城市', 'intent.jobType': '工作性质', 'summary': '个人优势', 'skills': '技能', 'languages': '语言', 'certs': '证书'
};
export function diffProfile(cur: Profile, next: Profile): DiffRow[] {
  const get = (o: any, k: string) => k.split('.').reduce((a, x) => (a ? a[x] : ''), o) || '';
  return Object.keys(LABELS).map((key) => ({ key, label: LABELS[key], cur: String(get(cur, key)), next: String(get(next, key)) }))
    .filter((r) => r.next && r.next !== r.cur).map((r) => ({ ...r, accept: !r.cur }));
}
export function mergeContacts(cur: Profile, next: Profile) {
  const out = [...(cur.contacts || [])];
  for (const c of next.contacts || []) if (!out.some((x) => x.type === c.type && x.value.replace(/\s/g, '') === c.value.replace(/\s/g, ''))) out.push(c);
  return out;
}
export function applyRows(cur: Profile, rows: DiffRow[]) {
  const p: any = JSON.parse(JSON.stringify(cur));
  for (const r of rows) if (r.accept) { const ks = r.key.split('.'); let o = p; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]]; o[ks[ks.length - 1]] = r.next; }
  return p as Profile;
}
