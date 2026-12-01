import { useEffect, useState } from 'react';
import { store } from '../../shared/store';
import { t, lang } from '../../shared/i18n';

export async function bg<T = any>(type: string, payload: Record<string, any> = {}): Promise<T> {
  const r = await chrome.runtime.sendMessage({ type, ...payload });
  if (!r) throw new Error(t('后台没有响应，请重新打开侧边栏'));
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

export function useStore<T>(key: string, loader: () => Promise<T>, initial: T): [T, (v: T) => void] {
  const [val, setVal] = useState<T>(initial);
  useEffect(() => {
    let alive = true;
    loader().then((v) => alive && setVal(v));
    const on = (ch: Record<string, chrome.storage.StorageChange>, area: string) => { if (area === 'local' && ch[key]) loader().then((v) => alive && setVal(v)); };
    chrome.storage.onChanged.addListener(on);
    return () => { alive = false; chrome.storage.onChanged.removeListener(on); };
  }, [key]);
  return [val, setVal];
}
export const useJobs = () => useStore('jobs', store.jobs, [])[0];
export const useSettings = () => useStore('settings', store.settings, null as any)[0];
export const useSites = () => useStore('sites', store.sites, [])[0];
export const useRuns = () => useStore('agentRuns', store.runs, [])[0];
export const useQueue = () => useStore('queue', store.queue, null as any)[0];

let toastTimer: any;
export function toast(msg: string, ms = 2400) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t!.classList.remove('on'), ms);
}
export const guard = <A extends any[]>(fn: (...a: A) => Promise<any>) => async (...a: A) => { try { await fn(...a); } catch (e: any) { toast(e.message, 3800); console.error(e); } };

export function fmtTime(ts?: number) { if (!ts) return ''; const d = new Date(ts); const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; return lang() === 'en' ? `${d.toLocaleDateString('en-SG', { day: 'numeric', month: 'short' })} ${hm}` : `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`; }
export function ago(ts?: number) { if (!ts) return ''; const s = (Date.now() - ts) / 1000; if (s < 60) return t('刚刚'); if (s < 3600) return t('{n} 分钟前', { n: Math.floor(s / 60) }); if (s < 86400) return t('{n} 小时前', { n: Math.floor(s / 3600) }); return fmtTime(ts); }
export function download(name: string, text: string, type = 'application/json') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function readFile(file: File, as: 'dataURL' | 'text' | 'buffer' = 'dataURL'): Promise<any> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; as === 'text' ? r.readAsText(file) : as === 'buffer' ? r.readAsArrayBuffer(file) : r.readAsDataURL(file); });
}
export const scoreColor = (s: number) => (s >= 80 ? '#2E7A4E' : s >= 60 ? '#2442B0' : s >= 40 ? '#A8781A' : '#D8432F');

export const useAnswers = () => useStore('answers', store.answers, [])[0];
export const useInbox = () => useStore('inbox', store.inbox, [])[0];
export const useProfiles = () => useStore('profiles', store.profiles, {} as Record<string, import('../../shared/types').Profile>)[0];
