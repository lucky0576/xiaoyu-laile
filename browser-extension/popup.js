/* ------------------------------------------------------------------ */
/* 小鱼来了 · 网页抓取 —— 弹窗                                          */
/* ------------------------------------------------------------------ */

const $ = (s) => document.querySelector(s);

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
    // <br> 与块级元素转成换行，保住段落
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
    '#js_content', '.rich_media_content', '.rich_media_area_primary', // 公众号
    '.TRS_Editor', '.Custom_UnionStyle', '#zoom', '.vF_detail_content', // 政府站常见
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

  // 候选都太短（<200 字）就退回整个 body
  if (bestText.length < 200) {
    const bodyText = toText(document.body);
    if (bodyText.length > bestText.length) {
      bestText = bodyText;
      bestEl = document.body;
    }
  }

  // 标题：h1 → og:title → <title>
  const h1 = document.querySelector('h1');
  const og = document.querySelector('meta[property="og:title"]');
  const rawTitle =
    (h1 && h1.textContent) ||
    (og && og.getAttribute('content')) ||
    document.title ||
    '';
  const title = String(rawTitle).replace(/\s+/g, ' ').trim().slice(0, 120);

  // 顺带取一张主图地址（供平台参考，不自动上传）
  const imgEl = bestEl && bestEl.querySelector ? bestEl.querySelector('img[src]') : null;
  const firstImage = imgEl ? imgEl.src : '';

  return {
    title,
    text: bestText.slice(0, 40000),
    url: location.href,
    chars: Math.min(bestText.length, 40000),
    pageTitle: document.title || '',
    firstImage: firstImage || '',
  };
}

function setStatus(msg, cls) {
  const el = $('#status');
  if (!el) return;
  el.textContent = msg;
  el.className = 'status ' + (cls || '');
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
      throw new Error('这个页面不能抓（只支持 http/https 网页）');
    }
    if (/^https:\/\/xiaoyulaile\.icu/i.test(url)) {
      throw new Error('当前就是小鱼来了站点，请在要抓的网页上使用');
    }

    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractPage,
    });
    const data = (res && res.result) || null;
    if (!data || !data.text) {
      throw new Error('没抓到正文（页面可能需要滚动加载，或内容在弹层里）');
    }
    if (data.chars < 40) {
      throw new Error(`只抓到 ${data.chars} 字，内容太少，可能不是文章页`);
    }

    setStatus(`抓到 ${data.chars} 字，正在打开发布页…`, 'busy');
    const r = await chrome.runtime.sendMessage({ type: 'xyll:capture', payload: data });
    if (!r || !r.ok) throw new Error((r && r.error) || '打开发布页失败');

    setStatus(`已发送 ${data.chars} 字。发布页里确认后点「立即发布」。`, 'ok');
    setTimeout(() => window.close(), 800);
  } catch (err) {
    setStatus(String((err && err.message) || err), 'err');
  } finally {
    btn.disabled = false;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  $('#go').addEventListener('click', capture);
  chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
    const url = String((tab && tab.url) || '');
    $('#page').textContent = url || '（未知页面）';
    if (/^https:\/\/xiaoyulaile\.icu/i.test(url)) {
      setStatus('请在要抓的网页上点这个按钮', 'err');
      $('#go').disabled = true;
    }
  });
});
