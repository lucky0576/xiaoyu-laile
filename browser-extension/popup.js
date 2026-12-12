/* ------------------------------------------------------------------ */
/* 小鱼来了 · 网页抓取 —— 弹窗                                          */
/* ------------------------------------------------------------------ */

const $ = (s) => document.querySelector(s);

const RESULT_KEY = 'lastResult';

/*
 * 提取当前页面正文。
 *
 * 这个函数会被 chrome.scripting.executeScript 注入到目标页执行，
 * 因此必须是**自包含**的（不能引用外面的变量或函数）。
 *
 * 思路：
 *   1. 先按常见正文容器挑候选（公众号、政府站、通用 article）
 *   2. 按「清洗后文字长度」选最长的那块 —— 比固定选择器更抗改版
 *   3. 都太短就退回整个 body，去掉导航/页脚/按钮等噪声
 *   4. 段落、列表、表格行都转成换行，保留可读结构
 */
function extractPage() {
  const NOISE = 'script,style,noscript,iframe,svg,canvas,nav,footer,aside,form,button,input,select,textarea,[aria-hidden="true"],.header,.nav,.menu,.footer,.sidebar,.advert,.ad,.share,.comment,.related';

  const toText = (el) => {
    if (!el) return '';
    const clone = el.cloneNode(true);
    clone.querySelectorAll(NOISE).forEach((n) => n.remove());
    clone.querySelectorAll('br').forEach((n) => n.replaceWith('\n'));
    clone
      .querySelectorAll('p,div,li,tr,h1,h2,h3,h4,h5,h6,section,article,blockquote,pre,td')
      .forEach((n) => n.append('\n'));
    return String(clone.textContent || '')
      .replace(/\u00a0/g, ' ')
      .replace(/\r/g, '')
      .replace(/[ \t\u3000]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  };

  const SELECTORS = [
    '#js_content', '.rich_media_content', '.rich_media_area_primary',
    '.TRS_Editor', '.Custom_UnionStyle', '#zoom', '.vF_detail_content',
    'article', 'main', '[role="main"]', '.article-content', '.article_body',
    '.post-content', '.entry-content', '.detail-content', '.news-content',
    '.content-detail', '.article', '.detail', '.content', '#content',
  ];

  let bestText = '';
  let bestEl = null;
  for (const sel of SELECTORS) {
    let nodes = [];
    try {
      nodes = Array.from(document.querySelectorAll(sel));
    } catch {
      continue;
    }
    for (const el of nodes) {
      const t = toText(el);
      if (t.length > bestText.length) {
        bestText = t;
        bestEl = el;
      }
    }
  }

  if (bestText.length < 200) {
    const bodyText = toText(document.body);
    if (bodyText.length > bestText.length) {
      bestText = bodyText;
      bestEl = document.body;
    }
  }

  const h1 = document.querySelector('h1');
  const og = document.querySelector('meta[property="og:title"]');
  const rawTitle =
    (h1 && h1.textContent) || (og && og.getAttribute('content')) || document.title || '';
  const title = String(rawTitle).replace(/\s+/g, ' ').trim().slice(0, 120);

  return {
    title,
    text: bestText.slice(0, 40000),
    url: location.href,
    chars: Math.min(bestText.length, 40000),
    pageTitle: document.title || '',
  };
}

function setStatus(msg, cls) {
  const el = $('#status');
  if (!el) return;
  el.textContent = msg;
  el.className = 'status ' + (cls || '');
}

/** 把失败原因翻译成人能照着做的话 */
function explain(r) {
  const reason = (r && r.reason) || '';
  if (reason === 'need-login') {
    return '发布页跳到了登录页。先在这个浏览器里登录小鱼来了，再点一次抓取。';
  }
  if (reason === 'not-delivered') {
    return '发布页已打开但没接收成功。请把发布页刷新一下，再点一次抓取。';
  }
  if (reason === 'inject-failed') {
    return '无法写入发布页（可能是扩展刚更新）。刷新发布页后重试。';
  }
  if (reason === 'exception') {
    return '出错了：' + ((r && r.error) || '未知原因');
  }
  return '没有成功送到发布页。确认发布页已打开且已登录，然后重试。';
}

async function capture() {
  const btn = $('#go');
  btn.disabled = true;
  setStatus('正在读取页面…', 'busy');

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || tab.id == null) throw new Error('拿不到当前标签页');

    const url = String(tab.url || '');
    if (!/^https?:/i.test(url)) {
      throw new Error('这个页面不能抓（只支持 http/https 网页，chrome:// 之类不行）');
    }
    if (/^https:\/\/xiaoyulaile\.icu/i.test(url)) {
      throw new Error('当前就是小鱼来了站点，请到要抓的网页上使用');
    }

    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractPage,
    });
    const data = (res && res.result) || null;
    if (!data || !data.text) {
      throw new Error('没抓到正文。如果页面是滚动加载的，先滚到底再点。');
    }
    if (data.chars < 40) {
      throw new Error(`只抓到 ${data.chars} 字，太少，可能不是文章页。改用「截图/长图导入」更合适。`);
    }

    setStatus(`抓到 ${data.chars} 字，正在送到发布页…`, 'busy');

    // popup 会因切换标签而关闭，所以成功与否都写进 storage，下次打开能看到
    let r = null;
    try {
      r = await chrome.runtime.sendMessage({ type: 'xyll:capture', payload: data });
    } catch (e) {
      // 面板被关掉时 sendMessage 可能抛错，属正常
      r = null;
    }

    if (r && r.ok) {
      await chrome.storage.session.set({
        [RESULT_KEY]: { ok: true, chars: data.chars, at: Date.now() },
      });
      setStatus(`已送到发布页（${data.chars} 字）。确认后点「立即发布」。`, 'ok');
      setTimeout(() => window.close(), 700);
      return;
    }

    const msg = r ? explain(r) : `已发送（${data.chars} 字）。切到发布页看看，没填上的话刷新后再试。`;
    await chrome.storage.session.set({
      [RESULT_KEY]: { ok: Boolean(r && r.ok), chars: data.chars, msg, at: Date.now() },
    });
    setStatus(msg, r && r.ok ? 'ok' : 'err');
  } catch (err) {
    const msg = String((err && err.message) || err);
    setStatus(msg, 'err');
  } finally {
    btn.disabled = false;
  }
}

/** 打开面板时：显示上一次的结果（2 分钟内有效） */
async function showLastResult() {
  try {
    const got = await chrome.storage.session.get(RESULT_KEY);
    const last = got && got[RESULT_KEY];
    if (!last) return;
    if (Date.now() - (last.at || 0) > 120000) return;
    if (last.ok) {
      setStatus(`上次已送到发布页（${last.chars} 字）。`, 'ok');
    } else {
      setStatus(last.msg || '上次没成功送到发布页。', 'err');
    }
  } catch {
    /* ignore */
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  $('#go').addEventListener('click', capture);

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = String((tab && tab.url) || '');
  $('#page').textContent = url || '（未知页面）';

  if (/^https:\/\/xiaoyulaile\.icu/i.test(url)) {
    setStatus('当前是小鱼来了站点，请到要抓的网页上使用。', 'err');
    $('#go').disabled = true;
    return;
  }
  await showLastResult();
});
