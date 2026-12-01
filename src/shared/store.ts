// 本地存储（chrome.storage.local）：所有数据只在用户自己的浏览器里
import type { Job, Profile, QueueState, Settings, Site, AgentRun, QA, InboxItem } from './types';
import { builtinSites } from './platforms';

export const DEFAULT_SETTINGS: Settings = {
  applyMode: 'confirm',
  minDelay: 40, maxDelay: 90, dailyCap: 40,
  indeedDomain: 'sg.indeed.com',
  fillOverwrite: false,
  greetingTemplate: '您好，我对贵公司的{title}岗位很感兴趣，有{years}年相关经验，期待和您进一步沟通！',
  aiGreeting: false,
  agentMaxSteps: 25,
  showLauncher: true,
  syncConfirm: false,
  keyword: '',
  location: 'Singapore',
  uiLang: 'auto',
  defaultProfileLang: 'zh',
  ai: { provider: 'anthropic', baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-5-5', apiKey: '' }
};

export const EMPTY_PROFILE: Profile = {
  basic: { name: '', nameEn: '', firstName: '', lastName: '', gender: '', birth: '', phone: '', email: '', wechat: '', city: '', hometown: '', nationality: '', linkedin: '', website: '', workYears: '', status: '', workAuth: '' },
  intent: { position: '', cities: '', salaryMin: '', salaryMax: '', jobType: '', industry: '', availableDate: '' },
  contacts: [],
  summary: '', skills: '', languages: '', certs: '',
  work: [], education: [], projects: [],
  avatar: '', resumeFile: null
};

export const CONTACT_TYPES: { id: string; label: string; re: RegExp }[] = [
  { id: 'WhatsApp', label: 'WhatsApp', re: /whats\s?app/i },
  { id: 'WeChat', label: '微信 WeChat', re: /wechat|weixin|微信/i },
  { id: 'Telegram', label: 'Telegram', re: /telegram/i },
  { id: 'LINE', label: 'LINE', re: /\bline\b(?!\s*(1|2|manager))/i },
  { id: 'QQ', label: 'QQ', re: /\bqq\b/i },
  { id: 'Email', label: '备用邮箱', re: /alternat\w* e-?mail|secondary e-?mail|备用邮箱|其他邮箱/i },
  { id: 'Phone', label: '备用电话', re: /alternat\w* (phone|number|mobile)|secondary (phone|number)|备用电话|其他电话|座机|home phone|landline/i },
  { id: 'Skype', label: 'Skype', re: /skype/i },
  { id: 'Signal', label: 'Signal', re: /signal/i },
  { id: 'Other', label: '其他', re: /^$/ }
];
export const contactOf = (p: Profile, type: string) => (p.contacts || []).find((c) => c.type === type && c.value)?.value || (type === 'WeChat' ? p.basic.wechat || '' : '');
/** 从手机号里拆出国家区号，如 +65 8000 0000 → { code: '+65', local: '80000000' } */
export function splitPhone(phone: string) {
  const s = String(phone || '').trim();
  const m = s.match(/^\+(\d{1,3})[\s-]*(.*)$/) || s.match(/^00(\d{1,3})[\s-]*(.*)$/);
  if (m) return { code: '+' + m[1], local: m[2].replace(/[^\d]/g, '') };
  return { code: '', local: s.replace(/[^\d]/g, '') };
}

export const PROFILE_LANGS: Record<string, string> = { zh: '中文', en: 'English', ja: '日本語', ko: '한국어', ms: 'Bahasa Melayu', fr: 'Français', de: 'Deutsch', es: 'Español' };

export function merge<T>(def: T, val: any): T {
  if (Array.isArray(def)) return (Array.isArray(val) ? val : JSON.parse(JSON.stringify(def))) as any;
  if (def && typeof def === 'object') {
    const out: any = {};
    for (const k of Object.keys(def)) out[k] = merge((def as any)[k], val ? val[k] : undefined);
    if (val && typeof val === 'object') for (const k of Object.keys(val)) if (!(k in out)) out[k] = val[k];
    return out;
  }
  return (val === undefined || val === null ? def : val) as T;
}

export function detectLang(text: string): string {
  const s = String(text || '').slice(0, 4000);
  const n = s.replace(/\s/g, '').length || 1;
  const kana = (s.match(/[぀-ヿ]/g) || []).length, hangul = (s.match(/[가-힯]/g) || []).length, han = (s.match(/[一-鿿]/g) || []).length;
  if (kana / n > 0.05) return 'ja';
  if (hangul / n > 0.1) return 'ko';
  if (han / n > 0.12) return 'zh';
  return 'en';
}

async function get<T>(key: string, def: T): Promise<T> { const r: any = await chrome.storage.local.get(key); return r[key] === undefined ? def : r[key]; }

async function profiles(): Promise<Record<string, Profile>> {
  let ps = await get<Record<string, any> | null>('profiles', null);
  if (!ps) {
    // 旧版本只有一份档案：按内容判断语言后迁移
    const old = await get<any>('profile', null);
    ps = {};
    if (old && (old.basic?.name || old.work?.length || old.education?.length)) ps[detectLang(JSON.stringify([old.basic?.name, old.summary, old.work]))] = old;
    if (!Object.keys(ps).length) ps.zh = {};
    await chrome.storage.local.set({ profiles: ps });
  }
  const out: Record<string, Profile> = {};
  for (const [k, v] of Object.entries(ps)) {
    const p = merge(EMPTY_PROFILE, v);
    // 旧版只有“微信”一栏：迁移到联系方式列表
    if (!p.contacts.length && p.basic.wechat) p.contacts = [{ type: 'WeChat', value: p.basic.wechat }];
    out[k] = p;
  }
  return out;
}

export const store = {
  get, set: (o: Record<string, any>) => chrome.storage.local.set(o),
  settings: async () => merge(DEFAULT_SETTINGS, await get('settings', {})),
  profiles,
  /** 取某种语言的档案；没有就用默认语言，再没有就用第一份 */
  profile: async (lang?: string): Promise<Profile> => {
    const ps = await profiles(); const s = await store.settings();
    return ps[lang || ''] || ps[s.defaultProfileLang] || Object.values(ps)[0] || merge(EMPTY_PROFILE, {});
  },
  saveProfile: async (lang: string, p: Profile) => { const ps: any = await get('profiles', {}); ps[lang] = p; await chrome.storage.local.set({ profiles: ps }); },
  removeProfile: async (lang: string) => { const ps: any = await get('profiles', {}); delete ps[lang]; await chrome.storage.local.set({ profiles: ps }); },
  jobs: () => get<Job[]>('jobs', []),
  runs: () => get<AgentRun[]>('agentRuns', []),
  answers: () => get<QA[]>('answers', []),
  inbox: () => get<InboxItem[]>('inbox', []),
  queue: async (): Promise<QueueState> => Object.assign({ running: false, tabId: null, currentJobId: null, dispatched: false, todayDate: '', todayCount: 0, nextAt: 0, log: [] }, await get('queue', {})),
  sites: async (): Promise<Site[]> => {
    const saved = await get<Site[]>('sites', []);
    const builtin: Site[] = builtinSites().map((b) => { const s = saved.find((x) => x.id === b.id); return { ...b, ...(s || {}), region: b.region, name: b.name, builtin: true }; });
    return builtin.concat(saved.filter((s) => !s.builtin));
  }
};

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const today = () => new Date().toLocaleDateString('sv');

// 给 AI 用的精简档案（去掉图片等大字段）
export function profileForAI(p: Profile) {
  const { avatar, resumeFile, ...rest } = p;
  return { ...rest, hasAvatar: !!avatar, resumeFileName: resumeFile?.name || '' };
}

/** 常见的额外申请问题（第一次使用时放进问答库，等用户补充答案） */
export const PRESET_QUESTIONS = [
  'GPA / CGPA', '学位等级（如 Honours 等级、一等/二等）', '已修学分 / 总学分', '是否需要新加坡工作签证担保（sponsorship）？', '目前的签证 / 身份（如 Student Pass、PR、公民）',
  '最早可以开始实习/工作的日期', '可以实习的时长（几个月）', '期望月薪（新币）', '每周可以工作几天（在读期间）', '是否愿意加班或轮班', '如何得知这个职位（How did you hear about us）'
];
export const normQ = (q: string) => String(q || '').toLowerCase().replace(/[\s*＊:：?？()（）\[\]【】.,，。'"’]/g, '');
