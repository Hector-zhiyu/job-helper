import React, { useEffect, useState } from 'react';
import { Plug, Gauge, PenLine, HardDrive, Check, Languages } from 'lucide-react';
import { t } from '../../shared/i18n';
import { PRESETS, aiReady } from '../../shared/ai';
import { store } from '../../shared/store';
import type { Settings as S } from '../../shared/types';
import { bg, download, guard, readFile, toast, useSettings } from '../common/lib';
import { Section } from '../common/Section';

export function Settings() {
  const saved = useSettings();
  const [s, setS] = useState<S | null>(null);
  const [test, setTest] = useState('');
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (saved && !s) setS(saved); }, [saved]);
  if (!s) return null;
  const set = (patch: Partial<S>) => { setS({ ...s, ...patch }); setDirty(true); };
  const setAI = (patch: Partial<S['ai']>) => { setS({ ...s, ai: { ...s.ai, ...patch } }); setDirty(true); };
  const save = async () => { await store.set({ settings: s }); setDirty(false); };

  return (
    <div className="stack">
      <Section id="set-lang" title={t('界面语言')} icon={<Languages size={15} />} summary={{ auto: t('跟随浏览器'), zh: '中文', en: 'English' }[s.uiLang]}>
        <div className="seg wide" role="radiogroup" aria-label={t('界面语言')}>
          {(['auto', 'zh', 'en'] as const).map((l) => <button key={l} role="radio" aria-checked={s.uiLang === l} onClick={async () => { const next = { ...s, uiLang: l }; setS(next); await store.set({ settings: next }); }}>{{ auto: t('跟随浏览器'), zh: '中文', en: 'English' }[l]}</button>)}
        </div>
        <p className="muted" style={{ marginTop: 8 }}>{t('档案的语言在“档案”页切换，和界面语言无关。')}</p>
      </Section>

      <Section id="set-ai" title={t('连接 AI')} icon={<Plug size={15} />} summary={aiReady(saved?.ai) ? `${PRESETS[saved.ai.provider]?.label || t('已连接')}` : t('未连接')}>
        <p className="muted" style={{ marginBottom: 10 }}>{t('AI 负责读懂网页、填写申请表、识别简历。Key 只保存在你的浏览器里，费用记在你自己的账号上。Claude 可以直接读取 PDF 原文件，简历识别最准。')}</p>
        <label className="field"><span>{t('服务')}</span>
          <select value={s.ai.provider} onChange={(e) => { const p = PRESETS[e.target.value]; setAI({ provider: e.target.value, baseUrl: p.baseUrl, model: p.model }); }}>
            {Object.entries(PRESETS).map(([k, v]) => <option key={k} value={k}>{t(v.label)}</option>)}
          </select>
        </label>
        <label className="field"><span>API Key</span><input type="password" autoComplete="off" value={s.ai.apiKey} onChange={(e) => setAI({ apiKey: e.target.value.trim() })} placeholder={t('粘贴你的 Key')} /></label>
        <div className="grid2">
          <label className="field"><span>{t('模型')}</span><input value={s.ai.model} onChange={(e) => setAI({ model: e.target.value.trim() })} /></label>
          <label className="field"><span>{t('接口地址')}</span><input value={s.ai.baseUrl} onChange={(e) => setAI({ baseUrl: e.target.value.trim() })} /></label>
        </div>
        <div className="row-gap">
          <button className="btn primary sm" onClick={guard(async () => { await save(); setTest(t('测试中…')); try { await bg('ai.test'); setTest(t('连接成功')); } catch (e: any) { setTest(e.message); } })}>{t('保存并测试')}</button>
          <span className={`muted ${test === t('连接成功') ? 'okt' : ''}`}>{test}</span>
        </div>
      </Section>

      <Section id="set-pace" title={t('投递节奏')} icon={<Gauge size={15} />} summary={t('间隔 {a}–{b} 秒，每天 {n} 个', { a: s.minDelay, b: s.maxDelay, n: s.dailyCap })} defaultOpen={false}>
        <div className="grid3">
          <label className="field"><span>{t('最短间隔（秒）')}</span><input type="number" min={5} value={s.minDelay} onChange={(e) => set({ minDelay: +e.target.value })} /></label>
          <label className="field"><span>{t('最长间隔（秒）')}</span><input type="number" min={5} value={s.maxDelay} onChange={(e) => set({ maxDelay: +e.target.value })} /></label>
          <label className="field"><span>{t('每天最多')}</span><input type="number" min={1} value={s.dailyCap} onChange={(e) => set({ dailyCap: +e.target.value })} /></label>
        </div>
        <label className="field"><span>{t('打招呼语模板，可用 {vars}', { vars: '{title} {company} {name} {years}' })}</span><textarea value={s.greetingTemplate} onChange={(e) => set({ greetingTemplate: e.target.value })} /></label>
        <label className="check"><input type="checkbox" checked={s.aiGreeting} onChange={(e) => set({ aiGreeting: e.target.checked })} />{t('让 AI 为每个岗位单独写打招呼语')}</label>
        <label className="field" style={{ marginTop: 10 }}><span>{t('Indeed 国家站点')}</span>
          <select value={s.indeedDomain} onChange={(e) => set({ indeedDomain: e.target.value })}>
            {['sg.indeed.com', 'www.indeed.com', 'uk.indeed.com', 'au.indeed.com', 'ca.indeed.com', 'hk.indeed.com', 'malaysia.indeed.com'].map((d) => <option key={d}>{d}</option>)}
          </select>
        </label>
      </Section>

      <Section id="set-fill" title={t('填写方式')} icon={<PenLine size={15} />} summary={s.fillOverwrite ? t('会覆盖已有内容') : t('只填空白处')} defaultOpen={false}>
        <div className="checks">
          <label className="check"><input type="checkbox" checked={s.fillOverwrite} onChange={(e) => set({ fillOverwrite: e.target.checked })} />{t('已有内容与档案不一致时，用档案覆盖')}</label>
          <label className="check"><input type="checkbox" checked={s.showLauncher} onChange={(e) => set({ showLauncher: e.target.checked })} />{t('在招聘网站右下角显示“求职助手”按钮')}</label>
        </div>
        <label className="field" style={{ marginTop: 10, maxWidth: 200 }}><span>{t('AI 每个任务最多操作步数')}</span><input type="number" min={5} max={60} value={s.agentMaxSteps} onChange={(e) => set({ agentMaxSteps: +e.target.value })} /></label>
      </Section>

      <Section id="set-backup" title={t('备份与迁移')} icon={<HardDrive size={15} />} summary={t('导出 / 导入')} defaultOpen={false}>
        <p className="muted" style={{ marginBottom: 10 }}>{t('数据只在这台电脑上。换电脑前先导出，导出文件不含 API Key。')}</p>
        <div className="row-gap">
          <button className="btn sm" onClick={guard(async () => { const all: any = await chrome.storage.local.get(null); delete all.queue; delete all.agentRuns; if (all.settings?.ai) all.settings.ai.apiKey = ''; download(`job-helper-backup-${new Date().toLocaleDateString('sv')}.json`, JSON.stringify({ app: 'job-helper', version: 2, ...all })); })}>{t('导出全部数据')}</button>
          <label className="btn sm">{t('导入备份')}<input hidden type="file" accept=".json" onChange={guard(async (e: any) => {
            const f = e.target.files?.[0]; if (!f) return; const data = JSON.parse(await readFile(f, 'text'));
            if (data.app !== 'job-helper') throw new Error(t('这不是求职助手的备份文件'));
            if (!confirm(t('导入会覆盖现在的档案、岗位和设置，继续吗？'))) return;
            const { app, version, ...rest } = data; if (rest.settings?.ai && !rest.settings.ai.apiKey) rest.settings.ai.apiKey = s.ai.apiKey;
            await chrome.storage.local.set(rest); toast(t('导入完成')); location.reload();
          })} /></label>
        </div>
      </Section>

      <div className={`savebar ${dirty ? 'dirty' : ''}`}>
        <span>{dirty ? t('设置有修改') : t('设置已保存')}</span>
        <button className="btn primary" disabled={!dirty} onClick={guard(async () => { await save(); toast(t('设置已保存')); })}><Check size={15} />{t('保存')}</button>
      </div>
    </div>
  );
}
