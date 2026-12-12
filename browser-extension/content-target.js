/* ------------------------------------------------------------------ */
/* 小鱼来了 · 网页抓取 —— 在发布页上把内容交出去                        */
/* ------------------------------------------------------------------ */
/*
 * 内容脚本运行在「隔离世界」，拿不到页面里的 window.__xyllExtImport，
 * 但 DOM 事件可以跨世界传递 —— 所以用自定义事件把数据交给页面。
 *
 * 时序问题：发布页是 SPA，标签刚打开时表单可能还没渲染完。
 * 这里先轮询等页面的监听器就绪（发布页模块加载完才会注册监听），
 * 再把事件发出去；发完就清掉暂存，避免刷新后重复填充。
 */

const KEY = 'pendingImport';
const EVENT = 'xyll-ext-import';
const RETRY_MS = 300;
const MAX_WAIT_MS = 20000;

/** 页面模块加载后才会挂上这个标记 */
function pageReady() {
  return Boolean(globalThis.__xyllExtListenerBound || document.querySelector('#pub-text'));
}

async function tryDeliver() {
  let payload = null;
  try {
    const got = await chrome.storage.session.get(KEY);
    payload = got && got[KEY];
  } catch {
    return; // 扩展被禁用或 storage 不可用
  }
  if (!payload || !payload.text) return;

  const started = Date.now();
  while (Date.now() - started < MAX_WAIT_MS) {
    if (pageReady()) {
      // 再等一小会儿，确保表单 id 都出来了
      if (document.querySelector('#pub-title') || document.querySelector('#pub-text')) {
        document.dispatchEvent(new CustomEvent(EVENT, { detail: payload }));
        try {
          await chrome.storage.session.remove(KEY);
        } catch {
          /* ignore */
        }
        return;
      }
    }
    await new Promise((r) => setTimeout(r, RETRY_MS));
  }
}

tryDeliver();
