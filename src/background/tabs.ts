export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 在页面中调用内容脚本暴露的 JH[fn]，必要时先注入内容脚本 */
export async function runInTab(tabId: number, fn: string, args: any[] = [], allFrames = false): Promise<any[]> {
  const exec = () => chrome.scripting.executeScript({
    target: { tabId, allFrames },
    func: (n: string, a: any[]) => { const J = (globalThis as any).JH; return J && typeof J[n] === 'function' ? J[n](...a) : '__NO_JH__'; },
    args: [fn, args]
  });
  let res = await exec();
  if (res.some((r) => r.result === '__NO_JH__')) {
    await chrome.scripting.executeScript({ target: { tabId, allFrames }, files: ['content.js'] });
    res = await exec();
  }
  return res.map((r) => r.result).filter((r) => r !== '__NO_JH__' && r !== undefined);
}

/** 执行可能引起页面跳转的操作：页面开始跳转或超时都会返回，不会卡住 */
export function runInTabNav(tabId: number, fn: string, args: any[] = [], timeout = 30000): Promise<any[]> {
  return new Promise((resolve, reject) => {
    let done = false;
    const end = (v: any, err?: any) => { if (done) return; done = true; chrome.tabs.onUpdated.removeListener(onUpd); clearTimeout(t); err ? reject(err) : resolve(v); };
    const onUpd = (id: number, info: any) => { if (id === tabId && (info.status === 'loading' || info.url)) end([['页面跳转了']]); };
    chrome.tabs.onUpdated.addListener(onUpd);
    const t = setTimeout(() => end([['操作超时']]), timeout);
    runInTab(tabId, fn, args).then((v) => end(v), (e) => end(null, e));
  });
}

export async function waitTabReady(tabId: number, timeout = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const tab = await chrome.tabs.get(tabId);
    if (tab.status === 'complete') return tab;
    await sleep(300);
  }
  return chrome.tabs.get(tabId);
}

export async function openOrReuse(tabId: number | null, url: string, active = true) {
  if (tabId) { try { return await chrome.tabs.update(tabId, { url, active }); } catch {} }
  return chrome.tabs.create({ url, active });
}

export function notify(title: string, message: string) {
  try { chrome.notifications.create('', { type: 'basic', iconUrl: 'icons/icon128.png', title, message }); } catch {}
}
