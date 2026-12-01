import React, { useEffect, useState } from 'react';
import { Play, Pause, FastForward, SlidersHorizontal, ListOrdered, History, X, Inbox, ExternalLink, RotateCcw } from 'lucide-react';
import { platName } from '../../shared/platforms';
import { aiReady } from '../../shared/ai';
import { store, today } from '../../shared/store';
import { t } from '../../shared/i18n';
import type { InboxItem } from '../../shared/types';
import { bg, guard, useJobs, useQueue, useSettings, useSites, useInbox, fmtTime, ago, toast } from '../common/lib';
import { Section } from '../common/Section';
import { QuestionForm } from './RunView';

const KIND: Record<InboxItem['kind'], [string, string]> = { question: ['需要回答问题', 'bad'], login: ['需要登录', 'bad'], captcha: ['需要验证', 'bad'], failed: ['没有完成', ''], confirm: ['等你确认', 'bad'] };

export function Queue() {
  const jobs = useJobs(); const q = useQueue(); const settings = useSettings(); const sites = useSites(); const inbox = useInbox();
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(i); }, []);
  if (!q || !settings) return null;
  const queued = jobs.filter((j) => j.status === 'queued').sort((a, b) => (a.queuedAt || 0) - (b.queuedAt || 0));
  const cur = jobs.find((j) => j.id === q.currentJobId);
  const count = q.todayDate === today() ? q.todayCount : 0;
  const wait = q.running && !cur && q.nextAt > Date.now() ? Math.ceil((q.nextAt - Date.now()) / 1000) : 0;
  const ai = aiReady(settings.ai);
  const pending = inbox.filter((x) => !x.resolved).slice().reverse();
  const done = inbox.filter((x) => x.resolved).length;
  const setMode = guard(async (mode: 'confirm' | 'auto') => {
    if (mode === 'auto' && !confirm(t('全自动模式会直接点击最终的“提交/投递”。\n\n招聘平台一般不允许自动化操作，投得太快可能导致账号受限。建议间隔 40 秒以上、每天不超过 40 个。确定开启？'))) return;
    await store.set({ settings: { ...settings, applyMode: mode } });
  });

  return (
    <div className="stack">
      <div className={`qcard ${q.running ? 'is-running' : ''}`}>
        {q.running && <div className="airmail moving qstripe" aria-hidden />}
        <div className="qtop">
          <div className="qnum"><b>{queued.length}</b><span>{t('个待投递')}</span></div>
          {!q.running
            ? <button className="btn primary" disabled={!queued.length} onClick={guard(() => bg('queue.start'))}><Play size={15} />{t('开始')}</button>
            : <button className="btn" onClick={guard(() => bg('queue.stop'))}><Pause size={15} />{t('暂停')}</button>}
        </div>
        <p className="qnow">{q.running ? (cur ? t('正在投递：{title}', { title: cur.title }) : wait ? t('{n} 秒后打开下一个', { n: wait }) : t('准备中…')) : queued.length ? t('队列已暂停') : t('队列是空的')}</p>
        <div className="qfoot">
          <span>{t('今天已投 {n} / {cap}', { n: count, cap: settings.dailyCap })}</span>
          <span>{settings.applyMode === 'auto' ? t('全自动') : t('提交前问我')}</span>
          {q.running && wait > 0 && <button className="btn quiet sm" onClick={guard(() => bg('queue.skipWait'))}><FastForward size={13} />{t('马上下一个')}</button>}
        </div>
      </div>

      {(pending.length > 0 || done > 0) && (
        <Section id="q-inbox" title={t('待处理')} icon={<Inbox size={15} />} tone={pending.length ? 'alert' : undefined} summary={pending.length ? t('{n} 个岗位需要你', { n: pending.length }) : t('都处理完了')}
          action={done > 0 ? <button className="btn quiet sm" onClick={guard(() => bg('inbox.clear'))}>{t('清除已处理')}</button> : undefined}>
          {!pending.length && <p className="empty">{t('都处理完了')}</p>}
          <div className="inbox">
            {pending.map((x) => (
              <div key={x.id} className="ibx">
                <div className="ibx-h">
                  <span className={`pill ${KIND[x.kind][1]}`}>{t(KIND[x.kind][0])}</span>
                  <span className="muted">{x.site}，{ago(x.at)}</span>
                </div>
                <b className="ibx-t">{x.title}</b>
                {x.message && <p className="ibx-m">{x.message}</p>}
                {x.kind === 'question' && x.questions?.length ? (
                  <QuestionForm questions={x.questions} submitText={t('保存答案并重新排队')} onSubmit={async (answers) => { await bg('inbox.resolve', { id: x.id, answers, requeue: true }); toast(t('已保存，岗位重新加入队列')); }} />
                ) : null}
                <div className="run-acts">
                  {x.url && <button className="btn sm" onClick={() => chrome.tabs.create({ url: x.url })}><ExternalLink size={13} />{t('打开岗位')}</button>}
                  {x.kind !== 'question' || !x.questions?.length ? <button className="btn sm" onClick={guard(() => bg('inbox.resolve', { id: x.id, requeue: true }))}><RotateCcw size={13} />{x.kind === 'login' || x.kind === 'captcha' ? t('处理好了，重新排队') : t('重新排队')}</button> : null}
                  <button className="btn quiet sm" onClick={guard(() => bg('inbox.resolve', { id: x.id }))}>{t('忽略')}</button>
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section id="q-mode" title={t('投递方式')} icon={<SlidersHorizontal size={15} />} summary={settings.applyMode === 'auto' ? t('全自动') : t('提交前问我')} defaultOpen={false}>
        <div className="modes">
          <label className={settings.applyMode === 'confirm' ? 'on' : ''}><input type="radio" name="mode" checked={settings.applyMode === 'confirm'} onChange={() => setMode('confirm')} />
            <b>{t('提交前问我')}</b><span>{ai ? t('AI 打开岗位、填好申请表，停在最后一步等你批准。') : t('打开岗位并标出投递按钮，由你点击。')}</span></label>
          <label className={settings.applyMode === 'auto' ? 'on' : ''}><input type="radio" name="mode" checked={settings.applyMode === 'auto'} onChange={() => setMode('auto')} />
            <b>{t('全自动')}</b><span>{ai ? t('AI 在任何网站上走完申请并直接提交。遇到答不了的问题会先跳过这个岗位，记到“待处理”。') : t('只在国内 5 个平台自动点击投递。')}</span></label>
        </div>
        <p className="muted">{t('两个岗位之间随机间隔 {a}–{b} 秒，可在设置里修改。', { a: settings.minDelay, b: settings.maxDelay })}</p>
      </Section>

      <Section id="q-list" title={t('待投递')} icon={<ListOrdered size={15} />} summary={t('{n} 个', { n: queued.length })}>
        <ol className="qlist">
          {queued.map((j) => (
            <li key={j.id} className={j.id === q.currentJobId ? 'now' : ''}>
              <div className="job-main"><a className="job-t" href={j.url} target="_blank">{j.title}</a><div className="job-m">{j.company}, {t(platName(j.platform, sites))}</div></div>
              <button className="icon-btn" aria-label={t('移出队列')} title={t('移出队列')} onClick={guard(() => bg('jobs.setStatus', { ids: [j.id], status: 'saved' }))}><X size={15} /></button>
            </li>
          ))}
        </ol>
        {!queued.length && <p className="empty">{t('去“岗位”勾选想投的岗位，点“加入队列”。')}</p>}
      </Section>

      <Section id="q-log" title={t('记录')} icon={<History size={15} />} summary={q.log?.length ? t('{n} 条', { n: q.log.length }) : t('暂无')} defaultOpen={false}
        action={q.log?.length ? <button className="btn quiet sm" onClick={guard(() => bg('queue.clearLog'))}>{t('清空')}</button> : undefined}>
        <ul className="log">{(q.log || []).slice().reverse().map((l, i) => <li key={i}><time>{fmtTime(l.at)}</time>{l.msg}</li>)}</ul>
        {!q.log?.length && <p className="empty">{t('还没有记录')}</p>}
      </Section>
    </div>
  );
}
