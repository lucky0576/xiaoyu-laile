/* ------------------------------------------------------------------ */
/* 小鱼来了 · 网页抓取 —— Service Worker                                */
/* ------------------------------------------------------------------ */
/*
 * 职责：
 *   1. 收下 popup 抓到的正文，暂存到 storage.session
 *   2. 打开或复用发布页标签
 *   3. 把内容**主动注入**发布页（MAIN world 直接调 window.__xyllExtImport）
 *
 * 为什么不用「声明式 content script」投递：
 *   content script 只在页面加载时执行一次。如果用户早就开着发布页标签，
 *   tabs.update 到同一个 #/publish 地址不会触发重新加载，脚本就不会再跑，
 *   内容永远送不进去 —— 用户看到的就是「点了没反应」。
 *   改成后台主动注入后，无论标签是新开还是已开，都能投递。
 *
 * 为什么用 world: 'MAIN'：
 *   发布页把接收函数挂在页面自己的 window 上（window.__xyllExtImport），
 *   隔离世界看不到它。MAIN world 注入才能直接调用。
 */

const PUBLISH_URL = 'https://xiaoyulaile.icu/#/publish';
const KEY = 'pendingImport';

/** 在页面主世界尝试投递一次 */
async function tryDeliver(tabId, payload) {
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      args: [payload],
      func: (p) => {
        if (typeof window.__xyllExtImport !== 'function') {
          // 顺便回报一下当前地址，便于判断是不是被踢到登录页了
          return { delivered: false, href: location.href, hasForm: !!document.querySelector('#pub-text') };
        }
        try {
          const r = window.__xyllExtImport(p);
          return { delivered: true, result: r, href: location.href };
        } catch (e) {
          return { delivered: false, error: String((e && e.message) || e), href: location.href };
        }
      },
    });
    return (res && res.result) || { delivered: false, reason: 'no-result' };
  } catch (err) {
    return { delivered: false, reason: 'inject-failed', error: String((err && err.message) || err) };
  }
}

/** 轮询投递，直到成功或超时 */
async function pollDeliver(tabId, payload, timeoutMs) {
  const started = Date.now();
  let last = { delivered: false };
  while (Date.now() - started < timeoutMs) {
    last = await tryDeliver(tabId, payload);
    if (last.delivered) return last;
    await new Promise((r) => setTimeout(r, 400));
  }
  return last;
}

/** 等标签加载完（status === 'complete'） */
async function waitComplete(tabId, timeoutMs = 25000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const t = await chrome.tabs.get(tabId);
      if (t.status === 'complete') return true;
    } catch {
      return false;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

/** 打开或复用发布页，返回 tabId */
async function openPublishTab() {
  const tabs = await chrome.tabs.query({ url: 'https://xiaoyulaile.icu/*' });
  const pub = tabs.find((t) => (t.url || '').includes('#/publish')) || tabs[0];
  if (pub && pub.id != null) {
    await chrome.tabs.update(pub.id, { active: true });
    if (pub.windowId != null) {
      try {
        await chrome.windows.update(pub.windowId, { focused: true });
      } catch {
        /* 无窗口权限时忽略 */
      }
    }
    return { tabId: pub.id, reused: true };
  }
  const created = await chrome.tabs.create({ url: PUBLISH_URL, active: true });
  return { tabId: created.id, reused: false };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== 'xyll:capture') return undefined;

  (async () => {
    try {
      const payload = msg.payload || {};
      await chrome.storage.session.set({ [KEY]: payload });

      const { tabId, reused } = await openPublishTab();

      // ① 标签已经开着：页面很可能已经挂好接收函数，先直接投一次
      let r = reused ? await pollDeliver(tabId, payload, 3000) : { delivered: false };

      // ② 没投进去：强制导航 + 刷新，再等加载完成后投
      if (!r.delivered) {
        await chrome.tabs.update(tabId, { url: PUBLISH_URL });
        try {
          await chrome.tabs.reload(tabId);
        } catch {
          /* 有些情况下 reload 会报错，忽略即可 */
        }
        await waitComplete(tabId);
        r = await pollDeliver(tabId, payload, 20000);
      }

      if (r.delivered) {
        try {
          await chrome.storage.session.remove(KEY);
        } catch {
          /* ignore */
        }
        sendResponse({ ok: true, via: reused ? 'reused' : 'new' });
        return;
      }

      // ③ 还是不行：把最有用的线索带回去
      const href = String(r.href || '');
      const needLogin = /#\/(login|register)/.test(href);
      sendResponse({
        ok: false,
        reason: needLogin ? 'need-login' : (r.reason || 'not-delivered'),
        error: r.error || '',
        href,
      });
    } catch (err) {
      sendResponse({ ok: false, reason: 'exception', error: String((err && err.message) || err) });
    }
  })();

  return true; // 异步响应
});
