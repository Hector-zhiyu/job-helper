// 界面多语言：用中文原文做键，英文在 en.ts。缺少翻译时显示中文。
import { EN } from './en';

let LANG: 'zh' | 'en' = 'zh';
export const lang = () => LANG;
export function setLang(l: string) { LANG = l === 'en' ? 'en' : 'zh'; }
export function resolveLang(pref?: string) {
  if (pref === 'zh' || pref === 'en') return pref;
  const nav = (globalThis.navigator?.language || 'zh').toLowerCase();
  return nav.startsWith('zh') ? 'zh' : 'en';
}
export async function initLang() {
  const r: any = await chrome.storage.local.get('settings');
  setLang(resolveLang(r.settings?.uiLang));
  return LANG;
}
/** t('今天已投 {n} 个', { n: 3 }) */
export function t(zh: string, vars?: Record<string, any>) {
  let s = LANG === 'en' ? EN[zh] ?? zh : zh;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v ?? ''));
  return s;
}
