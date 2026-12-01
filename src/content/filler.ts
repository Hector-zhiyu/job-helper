// @ts-nocheck
// 规则填表引擎（免费、即时）：根据标签/提示文字/name 等识别字段，从档案取值填写。
// 识别不了的字段交给 AI 代理处理。
// 字段识别规则按顺序匹配，越具体的越靠前
import { contactOf, splitPhone, CONTACT_TYPES } from '../shared/store';
const R = (key, re, opt = {}) => ({ key, re, ...opt });
const RULES = [
  // 各种联系方式要排在“电话/邮箱”前面，避免 WhatsApp number 被当成手机号
  ...CONTACT_TYPES.filter((c) => c.id !== 'Other').map((c) => R('contact.' + c.id, c.re)),
  R('contact.any', /其他联系方式|联系方式（其他）|other contact|instant messag|messaging app|\bim\b/i),
  R('basic.phoneCode', /country code|dial(ing)? code|calling code|区号|国家代码|国际区号|国家\/地区代码/i),
  R('basic.email', /e-?mail|邮箱|电子邮件/i),
  R('basic.phone', /手机|电话|phone|mobile|联系方式|\btel\b|cellphone/i),
    R('basic.linkedin', /linkedin|领英/i),
  R('basic.website', /github|portfolio|website|个人主页|作品集|博客|personal site|blog/i),
  R('basic.lastName', /^(姓|姓氏)$|last ?name|family ?name|surname/i),
  R('basic.firstName', /^名$|first ?name|given ?name/i),
  R('basic.nameEn', /英文名|english name|preferred name/i),
  R('basic.name', /姓名|full ?name|^name$|your name|^名字$|真实姓名|legal name|^称呼$/i),
  R('basic.gender', /性别|gender|^sex$/i),
  R('basic.birth', /出生|生日|birth|\bdob\b/i),
  R('basic.nationality', /国籍|nationality|citizenship/i),
  R('basic.hometown', /户口|籍贯|户籍|hometown/i),
  R('basic.workYears', /工作年限|years? of (work |relevant )?experience|经验年限/i),
  R('basic.status', /求职状态|当前状态|在职状态|employment status/i),
  R('intent.salary', /期望(薪资|月薪|薪水|年薪|工资)|expected (salary|pay)|salary expectation|desired salary/i),
  R('intent.position', /期望(职位|岗位|职能)|意向(职位|岗位)|求职意向|desired (position|role|job)|target (role|position)/i),
  R('intent.cities', /期望(城市|地点|工作地)|意向城市|preferred (work )?location|desired location/i),
  R('intent.availableDate', /到岗|可入职|入职时间|availability|available (from|date)|notice period/i, { sections: ['none'] }),
  R('intent.jobType', /工作性质|工作类型|job type|employment type/i, { sections: ['none'] }),
  R('intent.industry', /期望行业|industry/i, { sections: ['none'] }),
  R('project.name', /项目名称|project (name|title)/i, { forceSection: 'project' }),
  R('project.role', /项目角色|担任角色|项目职务|your role/i, { forceSection: 'project' }),
  R('edu.school', /学校|院校|school|university|college|institution/i, { forceSection: 'edu' }),
  R('edu.degree', /学历|学位|degree|education level|highest education/i, { forceSection: 'edu' }),
  R('edu.major', /专业|major|field of study|discipline/i, { forceSection: 'edu' }),
  R('edu.gpa', /gpa|绩点/i, { forceSection: 'edu' }),
  R('edu.start', /入学(时间|日期)?/i, { forceSection: 'edu' }),
  R('edu.end', /毕业(时间|日期|年份)?|graduation/i, { forceSection: 'edu' }),
  R('work.company', /公司|company|employer|单位|organi[sz]ation/i, { sections: ['work', 'none'] }),
  R('work.title', /职位|岗位|职务|job title|^title$|^position$|^role$|current title/i, { sections: ['work', 'none'] }),
  R('work.department', /部门|department/i, { sections: ['work', 'none'] }),
  R('x.start', /开始|起始|入职|^from$|start|起止|时间段/i, { sections: ['work', 'edu', 'project'] }),
  R('x.end', /结束|截止|离职|^to$|end date|until|^end$/i, { sections: ['work', 'edu', 'project'] }),
  R('x.description', /描述|职责|内容|业绩|description|responsibilit|duties|achievement/i, { sections: ['work', 'project'] }),
  R('summary', /自我评价|个人优势|个人简介|自我介绍|个人总结|summary|about (me|you)|cover letter|求职信|introduce yourself|additional information/i),
  R('skills', /技能|专长|skills?|expertise/i),
  R('languages', /语言能力|外语|languages?/i),
  R('certs', /证书|certificat|资格证/i),
  R('basic.city', /现居|所在城市|居住城市|所在地|居住地|current (city|location)|^city$|^location$|城市|^address$|地址/i)
];

const SECTION_RE = [
  ['project', /项目经[历验]|project experience|^projects?$/i],
  ['edu', /教育经历|教育背景|学历信息|^education/i],
  ['work', /工作经[历验]|实习经[历验]|职业经历|work experience|employment history|^experience$|work history/i],
  ['none', /基本信息|个人信息|联系方式|求职意向|personal (info|details)|contact info/i]
];

const SKIP_TYPES = new Set(['hidden', 'submit', 'button', 'image', 'reset', 'password', 'search', 'checkbox', 'range', 'color']);
function visible(el) {
  if ((globalThis as any).__JH_TEST) return true;
  if (!el.isConnected) return false;
  const st = getComputedStyle(el);
  if (st.display === 'none' || st.visibility === 'hidden') return false;
  return el.getClientRects().length > 0;
}
const clean = (s) => String(s || '').replace(/[*＊:：]/g, ' ').replace(/\s+/g, ' ').trim();
const splitCamel = (s) => String(s || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-.[\]]+/g, ' ').trim();

// 取元素文字，但跳过下拉选项、脚本等
function ownText(node) {
  let s = '';
  const w = node.ownerDocument.createTreeWalker(node, NodeFilter.SHOW_TEXT, {
    acceptNode: (t) => (t.parentElement && t.parentElement.closest('select,option,script,style,noscript') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
  });
  while (w.nextNode()) { s += w.currentNode.nodeValue + ' '; if (s.length > 200) break; }
  return s;
}

function labelTexts(el) {
  const out = [];
  const doc = el.ownerDocument;
  if (el.id) doc.querySelectorAll(`label[for="${CSS.escape(el.id)}"]`).forEach((l) => out.push(l.textContent));
  const wrap = el.closest('label'); if (wrap) out.push(wrap.textContent);
  const lb = el.getAttribute('aria-labelledby');
  if (lb) lb.split(/\s+/).forEach((id) => { const n = doc.getElementById(id); if (n) out.push(n.textContent); });
  ['aria-label', 'placeholder', 'title', 'data-placeholder'].forEach((a) => el.getAttribute(a) && out.push(el.getAttribute(a)));
  // 向上找只包含这一个输入框的容器，取其中的文字作为标签
  let node = el, best = '';
  for (let i = 0; i < 5 && node.parentElement; i++) {
    const p = node.parentElement;
    if (p.querySelectorAll('input,select,textarea,[contenteditable="true"]').length > 1) break;
    const t = clean(ownText(p));
    if (t && t.length <= 60) best = t;
    node = p;
  }
  if (best) out.push(best);
  else {
    const prev = node.previousElementSibling;
    if (prev && !prev.querySelector('input,select,textarea')) { const t = clean(prev.textContent); if (t && t.length <= 40) out.push(t); }
  }
  const fs = el.closest('fieldset'); if (fs && fs.querySelector('legend')) out.push(fs.querySelector('legend').textContent);
  ['name', 'id', 'autocomplete'].forEach((a) => el.getAttribute(a) && out.push(splitCamel(el.getAttribute(a))));
  return out.map(clean).filter(Boolean);
}

function matchRule(texts, section) {
  for (const rule of RULES) {
    if (rule.sections && !rule.sections.includes(section) && !(section === 'none' && rule.sections.includes('none'))) continue;
    if (texts.some((t) => rule.re.test(t))) return rule;
  }
  return null;
}

function findRoot(doc) {
  const dialogs = [...doc.querySelectorAll('[role="dialog"],[aria-modal="true"],.artdeco-modal,.ant-modal,.el-dialog,.modal.show')]
    .filter((d) => visible(d) && d.querySelector('input,select,textarea'));
  return dialogs[dialogs.length - 1] || doc.body;
}

function sectionMarkers(root) {
  const cand = root.querySelectorAll('h1,h2,h3,h4,h5,h6,legend,strong,b,dt,[class*="title"],[class*="Title"],[class*="header"],[class*="head"],[class*="label"]');
  const out = [];
  cand.forEach((el) => {
    const t = clean(el.textContent);
    if (!t || t.length > 16) return;
    for (const [sec, re] of SECTION_RE) if (re.test(t)) { out.push({ el, sec }); break; }
  });
  return out;
}

const get = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
function profileValue(p, key, sec, idx) {
  const b = p.basic || {};
  if (key.startsWith('contact.')) {
    const type = key.slice(8);
    if (type === 'any') { const c = (p.contacts || []).find((x) => x.value); return c ? `${c.type}: ${c.value}` : ''; }
    return contactOf(p, type) || (type === 'WhatsApp' || type === 'Phone' ? '' : '');
  }
  if (key === 'basic.phoneCode') return splitPhone(b.phone).code;
  const nameEn = b.nameEn || [b.firstName, b.lastName].filter(Boolean).join(' ');
  switch (key) {
    case 'basic.firstName': return b.firstName || (nameEn ? nameEn.split(' ')[0] : (b.name ? b.name.slice(1) : ''));
    case 'basic.lastName': return b.lastName || (nameEn ? nameEn.split(' ').slice(1).join(' ') : (b.name ? b.name.slice(0, 1) : ''));
    case 'basic.nameEn': return nameEn;
    case 'intent.salary': { const i = p.intent || {}; return i.salaryMin && i.salaryMax ? `${i.salaryMin}-${i.salaryMax}` : (i.salaryMin || i.salaryMax || ''); }
    case 'summary': case 'skills': case 'languages': case 'certs': return p[key] || '';
  }
  const [grp, field] = key.split('.');
  if (grp === 'basic' || grp === 'intent') return get(p, key) || '';
  const listName = { work: 'work', edu: 'education', project: 'projects', x: { work: 'work', edu: 'education', project: 'projects' }[sec] }[grp];
  if (!listName) return '';
  const item = (p[listName] || [])[idx];
  if (!item) return '';
  if (field === 'name' && grp === 'project') return item.name || '';
  if (field === 'role' && grp === 'project') return item.role || '';
  return item[field] || '';
}

const SYN = {
  '男': ['男', 'male', 'm', '先生'], '女': ['女', 'female', 'f', '女士'],
  '本科': ['本科', 'bachelor', '学士', 'undergraduate', 'degree'], '硕士': ['硕士', 'master', '研究生'], '博士': ['博士', 'phd', 'doctor', 'doctorate'],
  '大专': ['大专', '专科', 'diploma', 'associate'], '高中': ['高中', 'high school', '中专'], 'mba': ['mba'],
  '全职': ['全职', 'full-time', 'full time', 'permanent'], '实习': ['实习', 'intern'], '兼职': ['兼职', 'part-time', 'part time']
};
function synonyms(v) {
  const s = String(v).toLowerCase();
  for (const [k, list] of Object.entries(SYN)) if (k.toLowerCase() === s || list.includes(s)) return list;
  return [s];
}

function formatDate(v, el) {
  const s = String(v || '').trim();
  if (!s) return '';
  const present = /至今|现在|present|now|current/i.test(s);
  const m = s.match(/(\d{4})\D*(\d{1,2})?/);
  if (el.type === 'date' || el.type === 'month') {
    if (present || !m) return '';
    const mm = String(m[2] || '1').padStart(2, '0');
    return el.type === 'date' ? `${m[1]}-${mm}-01` : `${m[1]}-${mm}`;
  }
  if (present) return /[一-龥]/.test(el.ownerDocument.title + (el.placeholder || '')) ? '至今' : 'Present';
  return m ? `${m[1]}-${String(m[2] || '1').padStart(2, '0')}` : s;
}

function hasValue(el) {
  if (el.tagName === 'SELECT') {
    const o = el.options[el.selectedIndex];
    return !!(o && el.selectedIndex > 0 && o.value !== '' && !/请选择|请输入|^select|choose|^-+$/i.test(clean(o.text)));
  }
  const v = el.isContentEditable ? el.textContent : el.value;
  return !!(v && String(v).trim());
}
function setNative(el, value) {
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
  setter.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  el.dispatchEvent(new Event('blur', { bubbles: true }));
}

function fillSelect(el, value) {
  const wants = synonyms(value);
  const opts = [...el.options];
  let opt = opts.find((o) => wants.includes(clean(o.text).toLowerCase()) || wants.includes(String(o.value).toLowerCase()));
  if (!opt) opt = opts.find((o) => { const t = clean(o.text).toLowerCase(); return t && wants.some((w) => w.length > 1 && (t.includes(w) || w.includes(t))); });
  if (!opt) return false;
  setNative(el, opt.value);
  return true;
}

function fillRadioGroup(radios, value) {
  const wants = synonyms(value);
  for (const r of radios) {
    const t = labelTexts(r).concat([r.value]).map((x) => x.toLowerCase());
    if (t.some((x) => wants.includes(x) || wants.some((w) => w.length > 1 && x.includes(w)))) { r.click(); return true; }
  }
  return false;
}

function mark(el) {
  if (!el.dataset.jhOutline) el.dataset.jhOutline = el.style.outline || 'none';
  el.style.outline = '2px solid #2ea44f';
  el.style.outlineOffset = '1px';
}
function clearHighlights() {
  document.querySelectorAll('[data-jh-outline]').forEach((el) => { el.style.outline = el.dataset.jhOutline === 'none' ? '' : el.dataset.jhOutline; delete el.dataset.jhOutline; });
};

async function dataUrlToFile(f) {
  const blob = await (await fetch(f.dataUrl)).blob();
  return new File([blob], f.name, { type: f.type || blob.type });
}
async function fillFile(el, file) {
  if (!file || (el.files && el.files.length)) return false;
  const dt = new DataTransfer();
  dt.items.add(await dataUrlToFile(file));
  el.files = dt.files;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

async function fillProfile(profile, opts: any = {}) {
  const doc = document;
  const root = findRoot(doc);
  const base = { work: Number(opts.workIndex) || 0, edu: Number(opts.eduIndex) || 0, project: Number(opts.projectIndex) || 0 };
  const fields = [...root.querySelectorAll('input,select,textarea,[contenteditable="true"]')]
    .filter((el) => !el.disabled && !el.readOnly && !SKIP_TYPES.has((el.type || '').toLowerCase()) && visible(el) && !el.closest('#jh-root'));
  const markers = sectionMarkers(root);
  const items = fields.map((el) => ({ el, kind: 'field' })).concat(markers.map((m) => ({ ...m, kind: 'marker' })));
  items.sort((a, b) => (a.el === b.el ? 0 : a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));

  // 表单里有单独的“国家区号”栏时，手机号只填本地号码
  const codeRule = RULES.find((r) => r.key === 'basic.phoneCode');
  const hasCode = fields.some((el) => labelTexts(el).some((x) => codeRule.re.test(x)));
  let section = 'none';
  const entry = { work: { idx: base.work, seen: new Set() }, edu: { idx: base.edu, seen: new Set() }, project: { idx: base.project, seen: new Set() } };
  const doneRadio = new Set();
  const result = { filled: 0, filledFields: [], unmatched: [], total: 0 };

  for (const it of items) {
    if (it.kind === 'marker') { section = it.sec; if (entry[section]) entry[section].seen = new Set(); continue; }
    const el = it.el;
    const type = (el.type || '').toLowerCase();
    result.total++;
    const texts = labelTexts(el);

    if (type === 'file') {
      const t = texts.join(' ') + ' ' + (el.accept || '');
      let ok = false;
      if (/头像|照片|avatar|photo|picture|image\//i.test(t) && profile.avatar) ok = await fillFile(el, { name: 'avatar.png', type: 'image/png', dataUrl: profile.avatar });
      else if (/简历|resume|\bcv\b|附件|attach|pdf|\.doc/i.test(t) && profile.resumeFile) ok = await fillFile(el, profile.resumeFile);
      if (ok) { result.filled++; result.filledFields.push(texts[0] || '文件'); }
      continue;
    }
    if (type === 'radio') {
      if (doneRadio.has(el.name)) continue;
      doneRadio.add(el.name);
      const group = el.name ? [...root.querySelectorAll(`input[type=radio][name="${CSS.escape(el.name)}"]`)] : [el];
      if (group.some((r) => r.checked) && !opts.overwrite) continue;
      const gtexts = [el.closest('fieldset')?.querySelector('legend')?.textContent, el.closest('[role="radiogroup"]')?.getAttribute('aria-label'), splitCamel(el.name)]
        .concat(labelTexts(el.parentElement?.parentElement || el)).map(clean).filter(Boolean);
      const rule = matchRule(gtexts, section);
      if (rule && (rule.key === 'basic.gender' || rule.key === 'edu.degree' || rule.key === 'intent.jobType')) {
        const v = profileValue(profile, rule.key, section, entry.edu.idx);
        if (v && fillRadioGroup(group, v)) { result.filled++; result.filledFields.push(gtexts[0] || rule.key); group.forEach(mark); }
      }
      continue;
    }

    const rule = matchRule(texts, section);
    if (!rule) { result.unmatched.push(texts[0] || el.name || el.id || el.tagName.toLowerCase()); continue; }
    let sec = rule.forceSection || (rule.key.startsWith('work.') ? 'work' : section);
    if (rule.key.startsWith('x.') && sec === 'none') sec = 'work';
    let idx = 0;
    if (entry[sec]) {
      const k = rule.key.split('.')[1];
      if (entry[sec].seen.has(k)) { entry[sec].idx++; entry[sec].seen = new Set(); }
      entry[sec].seen.add(k);
      idx = entry[sec].idx;
    }
    let value = profileValue(profile, rule.key, sec, idx);
    if (/\.(start|end|birth|availableDate)$/.test(rule.key)) value = formatDate(value, el);
    if (rule.key === 'basic.phone' && hasCode) value = splitPhone(value).local || value;
    if (!value) continue;

    if (!opts.overwrite && hasValue(el)) continue;
    let ok = true;
    if (el.tagName === 'SELECT') ok = fillSelect(el, value);
    else if (el.isContentEditable) { el.textContent = value; el.dispatchEvent(new Event('input', { bubbles: true })); }
    else {
      if (el.maxLength > 0 && String(value).length > el.maxLength) value = String(value).slice(0, el.maxLength);
      setNative(el, value);
    }
    if (ok) { result.filled++; result.filledFields.push(texts[0] || rule.key); mark(el); }
  }
  return result;
};


export { fillProfile, clearHighlights, labelTexts, hasValue, setNative, fillFile, visible, clean, mark, fillSelect };
