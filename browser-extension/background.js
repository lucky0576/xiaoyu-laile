/* ------------------------------------------------------------------ */
/* 小鱼来了 · 网页抓取 —— Service Worker                                */
/* ------------------------------------------------------------------ */
/*
 * 职责很窄：
 *   1. 收下 popup 抓到的正文，暂存到 storage.session
 *   2. 打开（或复用）发布页标签
 *   3. 由 content-target.js 在发布页上把内容交出去
 *
 * 为什么用 storage.session：抓到的正文可能几万字，不适合塞进 URL；
 * session 在浏览器关闭后自然清空，也不落盘留隐私。
 */

const PUBLISH_URL = 'https://xiaoyulaile.icu/#/publish';
const KEY = 'pendingImport';

/** 找到已有的发布页标签就复用，没有就开一个 */
async function openPublishTab() {
  const tabs = await chrome.tabs.query({ url: 'https://xiaoyulaile.icu/*' });
  const reusable = tabs.find((t) => (t.url || '').includes('#/publish')) || tabs[0];
  if (reusable && reusable.id != null) {
    await chrome.tabs.update(reusable.id, { active: true, url: PUBLISH_URL });
    if (reusable.windowId != null) {
      try {
        await chrome.windows.update(reusable.windowId, { focused: true });
      } catch {
        /* 无窗口权限时忽略 */
      }
    }
    return reusable.id;
  }
  const created = await chrome.tabs.create({ url: PUBLISH_URL, active: true });
  return created.id;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== 'xyll:capture') return undefined;

  (async () => {
    try {
      const payload = msg.payload || {};
      await chrome.storage.session.set({ [KEY]: payload });
      await openPublishTab();
      sendResponse({ ok: true });
    } catch (err) {
      sendResponse({ ok: false, error: String((err && err.message) || err) });
    }
  })();

  // 异步响应
  return true;
});
