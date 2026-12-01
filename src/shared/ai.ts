// AI 接口：Claude（Anthropic）或任何兼容 OpenAI 的服务
import type { AISettings, Profile, Job } from './types';
import { profileForAI } from './store';

export const PRESETS: Record<string, { label: string; baseUrl: string; model: string }> = {
  anthropic: { label: 'Claude', baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-5-5' },
  deepseek: { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat' },
  qwen: { label: '通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
  openai: { label: '其他 OpenAI 兼容接口', baseUrl: '', model: '' }
};

export const aiReady = (ai: AISettings) => !!(ai && ai.apiKey && ai.model);

export type Part = { type: 'text'; text: string } | { type: 'pdf'; data: string } | { type: 'image'; dataUrl: string };

export async function chat(ai: AISettings, system: string, user: string | Part[], maxTokens = 2000): Promise<string> {
  const parts: Part[] = typeof user === 'string' ? [{ type: 'text', text: user }] : user;
  if (!ai?.apiKey) throw new Error('还没有配置 AI：到“设置”里填写 API Key');
  const base = (ai.baseUrl || PRESETS[ai.provider]?.baseUrl || '').replace(/\/+$/, '');
  if (!base || !ai.model) throw new Error('请在“设置”里填写 AI 接口地址和模型名');
  let res: Response, data: any;
  if (ai.provider === 'anthropic') {
    res = await fetch(base + '/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': ai.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: ai.model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: parts.map((x) =>
        x.type === 'text' ? { type: 'text', text: x.text }
        : x.type === 'pdf' ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: x.data } }
        : { type: 'image', source: { type: 'base64', media_type: x.dataUrl.slice(5, x.dataUrl.indexOf(';')), data: x.dataUrl.split(',')[1] } }) }] })
    });
    data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error('AI 请求失败：' + (data?.error?.message || res.status));
    return (data.content || []).map((c: any) => c.text || '').join('');
  }
  res = await fetch(base + '/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + ai.apiKey },
    body: JSON.stringify({ model: ai.model, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content:
      parts.every((x) => x.type === 'text') ? parts.map((x: any) => x.text).join('\n') : parts.filter((x) => x.type !== 'pdf').map((x) => x.type === 'text' ? { type: 'text', text: x.text } : { type: 'image_url', image_url: { url: (x as any).dataUrl } }) }] })
  });
  data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('AI 请求失败：' + (data?.error?.message || res.status));
  return data.choices?.[0]?.message?.content || '';
}

export function parseJson(text: string): any {
  const s = String(text).replace(/```(json)?/g, '');
  const starts = ['{', '['].map((c) => s.indexOf(c)).filter((i) => i >= 0);
  const i = Math.min(...starts); const j = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'));
  if (!starts.length || j < i) throw new Error('AI 返回的内容无法解析');
  return JSON.parse(s.slice(i, j + 1));
}

const PROFILE_SHAPE = `{"basic":{"name":"","nameEn":"","firstName":"","lastName":"","gender":"男/女","birth":"YYYY-MM","phone":"带国家区号，如 +65 8000 0000","email":"","city":"","hometown":"","nationality":"","linkedin":"","website":"","workYears":"","status":"","workAuth":"工作签证/身份，如 Student Pass"},
"contacts":[{"type":"WhatsApp/WeChat/Telegram/LINE/QQ/Email/Phone/Skype/Other","value":""}],
"intent":{"position":"","cities":"","salaryMin":"","salaryMax":"","jobType":"全职/实习/兼职","industry":"","availableDate":""},
"summary":"","skills":"逗号分隔","languages":"","certs":"",
"work":[{"company":"","title":"","department":"","start":"YYYY-MM","end":"YYYY-MM 或 至今","description":""}],
"education":[{"school":"","degree":"本科/硕士/博士/大专","major":"","start":"YYYY-MM","end":"YYYY-MM","gpa":""}],
"projects":[{"name":"","role":"","start":"","end":"","description":""}]}`;

const RESUME_SYSTEM = `你是精确的简历信息抽取器。只输出一个 JSON 对象，不要任何解释或 Markdown。
规则：
- 只抽取简历里明确写出的信息，没有就留空字符串，绝不推测或编造。
- 日期统一成 YYYY-MM；只有年份就写 YYYY；“至今/Present”写“至今”。
- 工作经历包括全职和实习，按时间倒序；description 保留原文要点，每条一行，用换行分隔，保持简历原语言。
- 科研、课程项目、比赛项目放 projects。学校社团、志愿活动如果有明确职责，也放 projects。
- 学历用：本科 / 硕士 / 博士 / 大专 / MBA / 高中。
- 所有内容保持简历原来的语言，不要翻译。
- 中文名放 name；有英文名时放 nameEn，并拆成 firstName（名）和 lastName（姓）。只有英文名时 name 也填英文名。
- workYears 只按全职工作估算整数年，只有实习就留空。
- 技能合并成一行，用逗号分隔。
- 主手机号放 basic.phone，主邮箱放 basic.email；微信、WhatsApp、Telegram、QQ、第二个邮箱或电话等放进 contacts。电话尽量保留国家区号。`;

export async function parseResume(ai: AISettings, input: { text: string; hints?: any; pdfBase64?: string; images?: string[] }) {
  const parts: Part[] = [];
  const nativePdf = ai.provider === 'anthropic' && input.pdfBase64 && input.pdfBase64.length < 30e6;
  if (nativePdf) parts.push({ type: 'pdf', data: input.pdfBase64! });
  else for (const img of (input.images || []).slice(0, 3)) parts.push({ type: 'image', dataUrl: img });
  parts.push({ type: 'text', text: `把这份简历抽取成以下 JSON 结构：
${PROFILE_SHAPE}

本地程序已经从文件里确定的信息（以此为准）：
${JSON.stringify(input.hints || {})}

${input.text ? '按版面还原的简历文字（' + (nativePdf ? '辅助参考，以上面的 PDF 为准' : '主要依据') + '）：\n' + input.text.slice(0, 16000) : '简历是图片，请直接看图识别。'}` });
  return parseJson(await chat(ai, RESUME_SYSTEM, parts, 5000));
}

function brief(p: Profile) {
  return [`期望：${p.intent.position} ${p.intent.cities} ${p.intent.salaryMin}-${p.intent.salaryMax} ${p.intent.jobType}`, `技能：${p.skills}`, `优势：${String(p.summary).slice(0, 400)}`,
    '经历：' + p.work.slice(0, 4).map((w) => `${w.company} ${w.title} ${w.start}-${w.end}`).join('；'),
    '项目：' + p.projects.slice(0, 3).map((w) => `${w.name} ${w.role}`).join('；'),
    '教育：' + p.education.slice(0, 2).map((e) => `${e.school} ${e.degree} ${e.major} ${e.end}`).join('；')].join('\n');
}

export async function scoreJobs(ai: AISettings, profile: Profile, jobs: Job[]) {
  const list = jobs.map((j) => ({ id: j.id, title: j.title, company: j.company, salary: j.salary, location: j.location, jd: String(j.description || '').slice(0, 800) }));
  return parseJson(await chat(ai, '你是求职顾问。根据求职者情况给每个岗位打匹配分 0-100，理由不超过 25 个字。只输出 JSON 数组 [{"id":"","score":0,"reason":""}]',
    `求职者：\n${brief(profile)}\n\n岗位：\n${JSON.stringify(list)}`, 3000));
}

export async function greeting(ai: AISettings, profile: Profile, job: Partial<Job>, region: string) {
  const en = region === 'intl';
  return (await chat(ai, en ? 'Write a short, specific opening message (max 60 words) from a job seeker to a recruiter. Output only the message.'
    : '帮求职者写给招聘方的打招呼消息：真诚自然，突出与岗位最相关的 1-2 个亮点，不超过 80 字，不要客套堆砌。只输出消息本身。',
  `求职者：\n${brief(profile)}\n\n岗位：${job.title} / ${job.company}\n${String(job.description || '').slice(0, 1200)}`, 400)).trim();
}

export async function extractJobsAI(ai: AISettings, url: string, cards: { i: number; text: string; href: string }[]) {
  const out = parseJson(await chat(ai,
    '你从招聘网站页面的链接列表中找出“具体岗位”的链接（不是导航、公司主页、分类）。只输出 JSON 数组 [{"i":0,"title":"","company":"","salary":"","location":""}]，没有就输出 []。',
    `页面：${url}\n候选：\n${cards.map((c) => `${c.i}. ${c.text} <${c.href}>`).join('\n')}`, 3000));
  return Array.isArray(out) ? out : [];
}

export const AGENT_SYSTEM = `你是“求职助手”的浏览器代理，在用户自己已登录的浏览器标签页里，替用户在招聘网站上操作。
每一步你会看到页面快照：可交互元素列表（每个有 id，如 e12）以及页面文字摘要。你决定接下来的几个动作。

只输出一个 JSON 对象，不要任何其他文字：
{"thought":"简短思考","status":"continue|done|confirm|need_user","message":"给用户看的一句话进度","actions":[...],"questions":[{"q":"问题原文","options":["选项1","选项2"]}]}
questions 只在 status=need_user 且需要用户回答问题时填写。

可用动作：
- {"type":"fill","id":"e3","value":"文字"}  在输入框/文本框/可编辑区域填写（会替换原内容）
- {"type":"select","id":"e5","value":"选项文字"}  原生下拉框
- {"type":"click","id":"e7"}  点击按钮、链接、标签页、自定义下拉框、下拉选项、单选/复选框
- {"type":"check","id":"e8"}  确保复选框/单选框被选中
- {"type":"upload","id":"e9","file":"resume"}  上传简历附件；"avatar" 上传头像。id 可以是文件上传框，也可以是“上传简历/Upload resume”按钮或拖放区域；已显示简历文件名时不要重复上传
- {"type":"press","id":"e3","key":"Enter"}
- {"type":"navigate","url":"https://..."}  只能前往快照中出现过的同站链接或“已知页面”里给出的链接
- {"type":"scroll"}  向下滚动查看更多
- {"type":"wait"}

规则：
1. 只使用用户档案和“问答库”里的信息，绝不编造经历、数字或答案。问答库里有同义的问题就直接用它的答案（必要时翻译成表单的语言、换成表单的选项写法）。
   档案和问答库都答不了的问题（例如 GPA、学位等级、是否需要签证担保、期望薪资），不要猜：先把能填的都填完，然后 status=need_user，把所有答不了的问题原文和选项放进 questions，一次问完。
   选填（非必填）且答不了的问题可以留空，不必问。
2. 绝不填写密码、验证码、身份证号、银行卡等。页面出现登录、验证码、人机验证时，status=need_user。
3. 每步最多 8 个动作。点击会打开菜单、弹窗或新页面的元素后，就结束这一步，等看到新状态再继续。
4. 已经是正确值的字段不要重复填写。
5. 自定义下拉框：先点击它，下一步再点击出现的选项。
6. 日期按输入框要求的格式填写；若是选择器，就点击对应年月。
7. 自由文本用网站的语言（中文网站写中文，英文网站写英文）。
8. 若页面与目标无关或无法完成，status=need_user 并说明原因。`;

export function agentUserPrompt(opts: { goal: string; profile: Profile; snapshot: any; history: string[]; known: Record<string, string>; confirmBeforeSubmit: boolean; overwrite: boolean; extra?: string; answers?: { q: string; a: string }[]; replyLang?: string }) {
  return `目标：${opts.goal}
thought 和 message 请用${opts.replyLang === 'en' ? '英文（English）' : '中文'}写。
${opts.confirmBeforeSubmit ? '【提交前确认】当只剩下最终的“提交/投递/发送/保存”这一下时，把这个点击放进 actions 并返回 status="confirm"（它要等用户批准才会执行）。' : '可以直接点击最终的提交/保存按钮。'}
${opts.overwrite ? '已有内容如果与档案不一致，可以覆盖。' : '已有内容的字段不要改动，只填空白字段。'}
${opts.extra || ''}
已知页面：${JSON.stringify(opts.known)}

用户档案：
${JSON.stringify(profileForAI(opts.profile))}

问答库（用户以前回答过的申请问题，优先使用）：
${opts.answers?.length ? opts.answers.map((x) => `- ${x.q} → ${x.a}`).join('\n') : '（空）'}

之前的步骤：
${opts.history.length ? opts.history.slice(-8).join('\n') : '（无）'}

当前页面快照：
${JSON.stringify(opts.snapshot)}`;
}

export async function agentStep(ai: AISettings, prompt: string) {
  const out = await chat(ai, AGENT_SYSTEM, prompt, 1800);
  const j = parseJson(out);
  const questions = Array.isArray(j.questions) ? j.questions.filter((x: any) => x && x.q).map((x: any) => ({ q: String(x.q), options: Array.isArray(x.options) ? x.options.map(String) : undefined })) : [];
  return { thought: String(j.thought || ''), status: j.status || 'continue', message: String(j.message || ''), actions: Array.isArray(j.actions) ? j.actions : [], questions };
}

export async function translateProfile(ai: AISettings, profile: Profile, target: string) {
  const names: Record<string, string> = { zh: '简体中文', en: 'English', ja: '日本語', ko: '한국어', ms: 'Bahasa Melayu', fr: 'Français', de: 'Deutsch', es: 'Español' };
  const { avatar, resumeFile, ...rest } = profile;
  const out = parseJson(await chat(ai, '你是专业的简历翻译。只输出 JSON，结构与输入完全相同，不要增减字段，不要编造。',
    `把下面的求职档案翻译成${names[target] || target}。要求：
- 公司、学校使用该语言里的通用正式名称（如 南洋理工大学 ↔ Nanyang Technological University）；没有通用译名的保留原文。
- 姓名：中文转英文时 name 用拼音（名在前、姓在后），nameEn/firstName/lastName 一并填好；英文转中文时 name 保留原英文名。
- 日期、邮箱、电话、网址保持原样；学历用目标语言的常用写法（英文用 Bachelor / Master / PhD）。
- 工作描述要通顺自然，符合目标语言的简历习惯。
档案：
${JSON.stringify(rest)}`, 6000));
  return { ...out, avatar, resumeFile: null };
}
