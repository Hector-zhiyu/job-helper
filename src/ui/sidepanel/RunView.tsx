import React, { useState } from 'react';
import { ChevronRight, ExternalLink } from 'lucide-react';
import type { AgentRun } from '../../shared/types';
import { t } from '../../shared/i18n';
import { bg, guard, ago } from '../common/lib';

const STATUS_TEXT: Record<AgentRun['status'], string> = { running: 'AI 正在操作', confirm: '等你确认提交', need_user: '需要你处理', done: '完成', failed: '没有完成', stopped: '已停止' };
const ACT: Record<string, string> = { fill: '填写', select: '选择', click: '点击', check: '勾选', upload: '上传', press: '按键', scroll: '滚动', wait: '等待', navigate: '打开' };

export function QuestionForm({ questions, onSubmit, submitText }: { questions: { q: string; options?: string[] }[]; onSubmit: (a: { q: string; a: string }[]) => Promise<any>; submitText: string }) {
  const [vals, setVals] = useState<string[]>(questions.map(() => ''));
  return (
    <div className="qform">
      {questions.map((x, i) => (
        <label key={i} className="field">
          <span>{x.q}</span>
          {x.options?.length
            ? <select value={vals[i]} onChange={(e) => setVals(vals.map((v, k) => (k === i ? e.target.value : v)))}><option value="">{t('请选择')}</option>{x.options.map((o) => <option key={o}>{o}</option>)}</select>
            : <input value={vals[i]} onChange={(e) => setVals(vals.map((v, k) => (k === i ? e.target.value : v)))} />}
        </label>
      ))}
      <p className="muted">{t('答案会存进“档案 → 申请问答”，以后遇到同样的问题自动填写。')}</p>
      <button className="btn primary sm" disabled={vals.every((v) => !v.trim())} onClick={guard(() => onSubmit(questions.map((x, i) => ({ q: x.q, a: vals[i] }))))}>{submitText}</button>
    </div>
  );
}

export function RunView({ run, compact }: { run: AgentRun; compact?: boolean }) {
  const [open, setOpen] = useState(!compact && run.status === 'running');
  const live = ['running', 'confirm', 'need_user'].includes(run.status);
  return (
    <div className={`run run-${run.status} ${compact ? 'compact' : ''}`}>
      <div className={`run-bar ${run.status === 'running' ? 'airmail moving' : ''}`} aria-hidden />
      <div className="run-body">
        <div className="run-head">
          <span className="run-st">{t(STATUS_TEXT[run.status])}</span>
          <span className="muted">{ago(run.startedAt)}</span>
        </div>
        <div className="run-title">{run.title}</div>
        <p className="run-msg">{run.message}</p>
        {run.status === 'confirm' && run.pending?.length ? <p className="muted">{t('将要执行：')}{run.pending.map((a) => `${t(ACT[a.type] || a.type)}「${a.label || a.id}」`).join(', ')}</p> : null}
        {run.status === 'need_user' && run.questions?.length ? (
          <QuestionForm questions={run.questions} submitText={t('保存答案并继续')} onSubmit={(answers) => bg('agent.answer', { runId: run.id, answers })} />
        ) : null}
        <div className="run-acts">
          {run.status === 'confirm' && <button className="btn primary sm" onClick={guard(() => bg('agent.approve', { runId: run.id }))}>{t('批准并提交')}</button>}
          {run.status === 'need_user' && !run.questions?.length && <button className="btn primary sm" onClick={guard(() => bg('agent.resume', { runId: run.id }))}>{t('处理好了，继续')}</button>}
          {live && <button className="btn sm" onClick={guard(() => bg('agent.stop', { runId: run.id }))}>{run.status === 'confirm' ? t('不提交') : t('停止')}</button>}
          {run.status === 'failed' && <button className="btn sm" onClick={guard(() => bg('agent.resume', { runId: run.id }))}>{t('再试一次')}</button>}
          {compact && <button className="btn quiet sm" onClick={() => chrome.tabs.update(run.tabId, { active: true }).catch(() => {})}><ExternalLink size={13} />{t('切过去')}</button>}
          {run.steps.length > 0 && <button className="btn quiet sm steps-toggle" aria-expanded={open} onClick={() => setOpen(!open)}><ChevronRight size={13} className="chev" />{t('{n} 步', { n: run.steps.length })}</button>}
        </div>
        {open && (
          <ol className="steps">
            {run.steps.map((s, i) => (
              <li key={i}>
                <div className="step-t">{s.thought}</div>
                {s.actions.length > 0 && <div className="step-a">{s.actions.map((a, k) => <span key={k} className="chip">{t(ACT[a.type] || a.type)}{a.label ? ` ${a.label.slice(0, 14)}` : ''}</span>)}</div>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
