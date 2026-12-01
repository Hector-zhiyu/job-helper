export type JobStatus = 'found' | 'saved' | 'queued' | 'applied' | 'viewed' | 'talking' | 'interview' | 'offer' | 'rejected';

export interface Job {
  id: string;
  platform: string;
  title: string;
  company: string;
  salary: string;
  location: string;
  url: string;
  description: string;
  source: string;
  notes: string;
  contact?: string;
  interviewAt?: string;
  score?: number;
  scoreReason?: string;
  status: JobStatus;
  history: { status: JobStatus; at: number; note?: string }[];
  createdAt: number;
  updatedAt?: number;
  appliedAt?: number;
  queuedAt?: number;
  lastNote?: string;
  blocked?: string;
}

export interface WorkItem { company?: string; title?: string; department?: string; start?: string; end?: string; description?: string }
export interface EduItem { school?: string; degree?: string; major?: string; start?: string; end?: string; gpa?: string }
export interface ProjectItem { name?: string; role?: string; start?: string; end?: string; description?: string }

export interface Contact { type: string; value: string }

export interface Profile {
  basic: Record<string, string>;
  contacts: Contact[];          // 其他联系方式：WhatsApp、微信、Telegram、QQ、备用邮箱……
  intent: Record<string, string>;
  summary: string; skills: string; languages: string; certs: string;
  work: WorkItem[]; education: EduItem[]; projects: ProjectItem[];
  avatar: string;
  resumeFile: { name: string; type: string; dataUrl: string } | null;
}

export interface AISettings { provider: string; baseUrl: string; model: string; apiKey: string }

export interface Settings {
  applyMode: 'confirm' | 'auto';
  minDelay: number; maxDelay: number; dailyCap: number;
  indeedDomain: string;
  fillOverwrite: boolean;
  greetingTemplate: string;
  aiGreeting: boolean;
  agentMaxSteps: number;
  showLauncher: boolean;
  syncConfirm: boolean;
  keyword: string;
  location: string;
  uiLang: 'auto' | 'zh' | 'en';
  defaultProfileLang: string;
  ai: AISettings;
}

export interface Site {
  id: string; name: string; region: 'cn' | 'sg' | 'intl' | 'other';
  lang?: string;           // 用哪种语言的档案：auto 跟随页面
  home: string;            // 首页 / 登录入口
  profileUrl?: string;     // 个人资料（简历）编辑页
  searchUrl?: string;      // 搜索链接模板，{kw} {loc}
  builtin?: boolean;
  enabled?: boolean;
  loginState?: 'unknown' | 'in' | 'out';
  lastSync?: { at: number; status: string; message: string };
}

export interface AgentAction {
  type: 'fill' | 'select' | 'click' | 'check' | 'upload' | 'press' | 'scroll' | 'wait' | 'navigate';
  id?: string; value?: string; file?: 'resume' | 'avatar'; url?: string; key?: string;
  label?: string;
}

export interface AgentStep { at: number; thought: string; actions: AgentAction[]; results?: string[]; url?: string }

export type AgentKind = 'fill' | 'apply' | 'profile' | 'search';
export interface AgentRun {
  id: string; tabId: number; kind: AgentKind; goal: string; title: string;
  status: 'running' | 'confirm' | 'need_user' | 'done' | 'failed' | 'stopped';
  message: string; steps: AgentStep[]; pending?: AgentAction[];
  startedAt: number; endedAt?: number; jobId?: string; siteId?: string;
  questions?: { q: string; options?: string[] }[];
  profileLang?: string;
}

export interface QA { id: string; q: string; a: string; source: 'auto' | 'user' | 'preset'; site?: string; updatedAt: number; uses?: number }

export interface InboxItem {
  id: string; at: number; kind: 'question' | 'login' | 'captcha' | 'failed' | 'confirm';
  title: string; site: string; message: string; url?: string;
  jobId?: string; runId?: string; tabId?: number;
  questions?: { q: string; options?: string[] }[];
  resolved?: boolean;
}

export interface QueueState {
  running: boolean; tabId: number | null; currentJobId: string | null; dispatched: boolean;
  todayDate: string; todayCount: number; nextAt: number; log: { at: number; msg: string }[];
}
