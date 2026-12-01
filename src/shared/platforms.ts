// 内置平台规则。规则只是“快速通道”：识别不到时由 AI 代理接手，所以任何网站都能用。
import type { Site } from './types';

const e = encodeURIComponent;
const slug = (s: string) => String(s || '').trim().toLowerCase().replace(/\s+/g, '-');

export interface Platform {
  id: string; name: string; region: 'cn' | 'sg' | 'intl' | 'other'; hosts: string[];
  home?: string; profileUrl?: string;
  search?: (kw: string, loc: string, s?: any) => string;
  jobLink: RegExp;
  titleSel?: string; companySel?: string; salarySel?: string; locationSel?: string;
  applyTexts: string[]; doneTexts: string[]; autoApply: boolean; chat?: boolean;
}

export const PLATFORMS: Platform[] = [
  { id: 'boss', name: 'Boss直聘', region: 'cn', hosts: ['zhipin.com'], home: 'https://www.zhipin.com/', profileUrl: 'https://www.zhipin.com/web/geek/resume',
    search: (kw) => `https://www.zhipin.com/web/geek/job?query=${e(kw)}`, jobLink: /zhipin\.com\/job_detail\/[\w~-]+\.html/i,
    titleSel: '.job-name, .job-title', companySel: '.company-name, .boss-name', salarySel: '.salary, .job-salary', locationSel: '.job-area, .company-location',
    applyTexts: ['立即沟通'], doneTexts: ['继续沟通'], autoApply: true, chat: true },
  { id: 'zhilian', name: '智联招聘', region: 'cn', hosts: ['zhaopin.com'], home: 'https://www.zhaopin.com/', profileUrl: 'https://i.zhaopin.com/resume',
    search: (kw) => `https://sou.zhaopin.com/?kw=${e(kw)}`, jobLink: /(jobs?\.zhaopin\.com\/[\w]+\.htm|zhaopin\.com\/jobdetail\/)/i,
    titleSel: '.jobinfo__name, .job-name, [class*="jobName"]', companySel: '.companyinfo__name, .company-name, [class*="companyName"]', salarySel: '.jobinfo__salary, [class*="salary"]', locationSel: '[class*="area"], [class*="city"]',
    applyTexts: ['立即投递', '申请职位', '投递简历', '申请'], doneTexts: ['已申请', '已投递'], autoApply: true },
  { id: 'liepin', name: '猎聘', region: 'cn', hosts: ['liepin.com'], home: 'https://www.liepin.com/', profileUrl: 'https://c.liepin.com/resume/getdefaultresume',
    search: (kw) => `https://www.liepin.com/zhaopin/?key=${e(kw)}`, jobLink: /liepin\.com\/(job|a|lptjob)\/\d+/i,
    titleSel: '.job-title-box .ellipsis-1, .job-title, [class*="jobName"]', companySel: '.company-name, [class*="company-name"]', salarySel: '.job-salary, [class*="salary"]', locationSel: '.job-dq-box, [class*="area"]',
    applyTexts: ['立即沟通', '聊一聊', '投递简历', '立即投递'], doneTexts: ['继续沟通', '已投递'], autoApply: true, chat: true },
  { id: '51job', name: '前程无忧', region: 'cn', hosts: ['51job.com'], home: 'https://www.51job.com/', profileUrl: 'https://i.51job.com/resume/resume_center.php',
    search: (kw) => `https://we.51job.com/pc/search?keyword=${e(kw)}`, jobLink: /jobs\.51job\.com\/[^?#]*\d+\.html/i,
    titleSel: '.jname, .job-name', companySel: '.cname, .company-name', salarySel: '.sal, [class*="salary"]', locationSel: '.area, [class*="area"]',
    applyTexts: ['申请职位', '立即申请', '投递简历', '申请'], doneTexts: ['已申请', '已投递'], autoApply: true },
  { id: 'lagou', name: '拉勾', region: 'cn', hosts: ['lagou.com'], home: 'https://www.lagou.com/', profileUrl: 'https://www.lagou.com/resume/myresume.html',
    search: (kw) => `https://www.lagou.com/wn/jobs?kd=${e(kw)}`, jobLink: /lagou\.com\/(wn\/)?jobs\/\d+\.html/i,
    titleSel: '[class*="p-top"] a, .position_link h3', companySel: '[class*="company-name"], .company_name', salarySel: '.money, [class*="money"]', locationSel: 'em, .add',
    applyTexts: ['投个简历', '投递简历', '立即沟通'], doneTexts: ['已投递'], autoApply: true },
  { id: 'linkedin', name: 'LinkedIn', region: 'intl', hosts: ['linkedin.com'], home: 'https://www.linkedin.com/feed/', profileUrl: 'https://www.linkedin.com/in/me/',
    search: (kw, loc) => `https://www.linkedin.com/jobs/search/?keywords=${e(kw)}&location=${e(loc || '')}`, jobLink: /linkedin\.com\/jobs\/view\/\d+/i,
    titleSel: '.job-card-list__title--link strong, .job-card-list__title, .base-search-card__title, .artdeco-entity-lockup__title', companySel: '.artdeco-entity-lockup__subtitle, .job-card-container__primary-description, .base-search-card__subtitle', salarySel: '[class*="salary"]', locationSel: '.artdeco-entity-lockup__caption, .job-card-container__metadata-item, .job-search-card__location',
    applyTexts: ['Easy Apply', '快速申请', '轻松申请', 'Apply'], doneTexts: ['Applied', '已申请'], autoApply: false },
  { id: 'indeed', name: 'Indeed', region: 'intl', hosts: ['indeed.com'], home: 'https://sg.indeed.com/', profileUrl: 'https://profile.indeed.com/',
    search: (kw, loc, s) => `https://${(s && s.indeedDomain) || 'sg.indeed.com'}/jobs?q=${e(kw)}&l=${e(loc || '')}`, jobLink: /indeed\.com\/(viewjob|rc\/clk|pagead\/clk)/i,
    titleSel: 'h2.jobTitle, .jobTitle span[title]', companySel: '[data-testid="company-name"], .companyName', salarySel: '[class*="salary"], [data-testid*="salary"]', locationSel: '[data-testid="text-location"], .companyLocation',
    applyTexts: ['Apply now', 'Easily apply', 'Apply on company site', 'Apply'], doneTexts: ['Applied'], autoApply: false },
  { id: 'jobstreet', name: 'JobStreet', region: 'sg', hosts: ['jobstreet.com'], home: 'https://sg.jobstreet.com/', profileUrl: 'https://sg.jobstreet.com/profile',
    search: (kw, loc) => `https://sg.jobstreet.com/${slug(kw)}-jobs${loc ? '/in-' + slug(loc) : ''}`, jobLink: /jobstreet\.com\/(en\/)?job\/\d+/i,
    titleSel: '[data-automation="jobTitle"]', companySel: '[data-automation="jobCompany"]', salarySel: '[data-automation="jobSalary"]', locationSel: '[data-automation="jobLocation"]',
    applyTexts: ['Quick apply', 'Apply', '快速申请'], doneTexts: ['Applied'], autoApply: false },
  { id: 'mcf', name: 'MyCareersFuture', region: 'sg', hosts: ['mycareersfuture.gov.sg'], home: 'https://www.mycareersfuture.gov.sg/', profileUrl: 'https://www.mycareersfuture.gov.sg/dashboard',
    search: (kw) => `https://www.mycareersfuture.gov.sg/search?search=${e(kw)}&sortBy=relevancy&page=0`, jobLink: /mycareersfuture\.gov\.sg\/job\/[\w-]+/i,
    titleSel: '[data-testid="job-card__job-title"], [data-cy="job-card__job-title"]', companySel: '[data-testid="company-hire-info"], [data-cy="company-hire-info"]', salarySel: '[data-testid="salary-range"], [class*="salary"]', locationSel: '[data-testid="job-card__location"]',
    applyTexts: ['Apply now', 'Apply'], doneTexts: ['Applied'], autoApply: false },
  { id: 'internsg', name: 'InternSG', region: 'sg', hosts: ['internsg.com'], home: 'https://www.internsg.com/jobs/',
    jobLink: /internsg\.com\/job\/[\w%-]+/i, applyTexts: ['Apply Now', 'Apply'], doneTexts: ['Applied'], autoApply: false },
  { id: 'internhunt', name: 'InternHunt', region: 'sg', hosts: ['internhunt.sg'], home: 'https://www.internhunt.sg/',
    jobLink: /internhunt\.sg\/(internships?|jobs?|job-details?)\/[\w%-]+/i, applyTexts: ['Apply Now', 'Apply'], doneTexts: ['Applied'], autoApply: false },
  { id: 'careeraxis', name: 'NTU CareerAxis', region: 'sg', hosts: ['careeraxis.ntu.edu.sg'], home: 'https://careeraxis.ntu.edu.sg/students/jobs',
    search: (kw) => `https://careeraxis.ntu.edu.sg/students/jobs/Search?keywords=${e(kw)}`, jobLink: /careeraxis\.ntu\.edu\.sg\/students\/jobs\/(Detail|detail)\/\d+/i,
    applyTexts: ['Apply', 'Apply Now'], doneTexts: ['Applied'], autoApply: false },
  { id: 'efinancial', name: 'eFinancialCareers', region: 'sg', hosts: ['efinancialcareers.com', 'efinancialcareers.sg'], home: 'https://www.efinancialcareers.sg/',
    jobLink: /efinancialcareers\.[a-z.]+\/jobs-[\w.-]+\.id\d+|efinancialcareers\.[a-z.]+\/jobs\/[\w-]+/i, applyTexts: ['Apply now', 'Apply'], doneTexts: ['Applied'], autoApply: false },
  { id: 'sgx', name: 'SGX Careers', region: 'sg', hosts: ['careers.sgx.com'], home: 'https://careers.sgx.com/',
    jobLink: /careers\.sgx\.com\/.*(job|requisition)[\w/-]*/i, applyTexts: ['Apply now', 'Apply'], doneTexts: ['Applied'], autoApply: false },
  { id: 'foundit', name: 'foundit（原 Monster）', region: 'sg', hosts: ['foundit.sg', 'monster.com.sg'], home: 'https://www.foundit.sg/',
    search: (kw) => `https://www.foundit.sg/srp/results?query=${e(kw)}`, jobLink: /foundit\.sg\/job\/[\w-]+/i, applyTexts: ['Apply', 'Quick Apply'], doneTexts: ['Applied'], autoApply: false }
];

export const GENERIC: Platform = {
  id: 'other', name: '其他网站', region: 'other', hosts: [],
  jobLink: /\/(jobs?|positions?|careers?|vacanc(y|ies)|zhaopin|job_detail|opening|requisition)s?[\/_-][\w%.-]+/i,
  applyTexts: ['立即投递', '投递简历', '申请职位', 'Apply now', 'Apply for this job', 'Apply', '申请'], doneTexts: ['已投递', '已申请', 'Applied'], autoApply: false
};

export const STATUSES = [
  { id: 'found', label: '搜索结果', color: '#9AA1AA' },
  { id: 'saved', label: '收藏', color: '#687080' },
  { id: 'queued', label: '待投递', color: '#A8781A' },
  { id: 'applied', label: '已投递', color: '#2442B0' },
  { id: 'viewed', label: '被查看', color: '#6A4BC4' },
  { id: 'talking', label: '沟通中', color: '#11808A' },
  { id: 'interview', label: '面试', color: '#D8432F' },
  { id: 'offer', label: 'Offer', color: '#2E7A4E' },
  { id: 'rejected', label: '未通过', color: '#8A8F98' }
] as const;

export function hostOf(url: string) { try { return new URL(url).hostname.toLowerCase(); } catch { return ''; } }
export function detect(hostname: string): Platform {
  const h = String(hostname || '').toLowerCase();
  return PLATFORMS.find((p) => p.hosts.some((x) => h === x || h.endsWith('.' + x))) || GENERIC;
}
export function byId(id: string): Platform { return PLATFORMS.find((p) => p.id === id) || GENERIC; }
export function platName(id: string, sites: Site[] = []) {
  const p = PLATFORMS.find((x) => x.id === id); if (p) return p.name;
  return sites.find((s) => s.id === id)?.name || '其他网站';
}

export function normalizeUrl(url: string) {
  try {
    const u = new URL(url);
    const p = detect(u.hostname);
    if (p.id === 'indeed') { const jk = u.searchParams.get('jk') || u.searchParams.get('vjk'); if (jk) return `https://${u.hostname}/viewjob?jk=${jk}`; }
    if (p.id === 'linkedin') {
      const m = u.pathname.match(/\/jobs\/view\/(\d+)/); const id = m ? m[1] : u.searchParams.get('currentJobId');
      if (id) return `https://www.linkedin.com/jobs/view/${id}/`;
    }
    u.hash = '';
    if (p.id !== 'other') u.search = '';
    return u.toString();
  } catch { return url; }
}

export function builtinSites(): Site[] {
  return PLATFORMS.map((p) => ({ id: p.id, name: p.name, region: p.region, home: p.home || '', profileUrl: p.profileUrl, builtin: true, lang: 'auto', enabled: ['linkedin', 'mcf', 'internsg', 'indeed', 'jobstreet'].includes(p.id) }));
}
