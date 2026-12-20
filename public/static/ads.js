/**
 * 广告位运行时
 *
 * 页面只需要留一个 <div class="ad-slot" data-ad-slot="home_mid"></div>，
 * 这里读取 /api/ads/config 后按配置渲染：
 *   · adsense：加载 Google AdSense 脚本 + <ins class="adsbygoogle">
 *   · baidu / 360 / custom：管理员粘贴的联盟代码放进隔离 iframe（避免 document.write 影响主页面）
 * 配置没开或没填代码时不展示任何东西，页面不留空白。
 */

let config = null;
let configPromise = null;
let adsenseLoaded = false;
let adsenseLoading = null;
let refreshQueued = false;

function loadConfig(force = false) {
  if (config && !force) return Promise.resolve(config);
  if (configPromise && !force) return configPromise;
  configPromise = fetch('/api/ads/config', { cache: 'no-store', credentials: 'same-origin' })
    .then((r) => r.ok ? r.json() : null)
    .then((j) => {
      config = (j && j.ok && j.data) || { enabled: false, slots: {} };
      return config;
    })
    .catch(() => { config = { enabled: false, slots: {} }; return config; });
  return configPromise;
}

function ensureAdsense(client) {
  if (!client) return Promise.resolve();
  if (adsenseLoaded) return Promise.resolve();
  if (adsenseLoading) return adsenseLoading;
  adsenseLoading = new Promise((resolve) => {
    const s = document.createElement('script');
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(client);
    s.onload = () => { adsenseLoaded = true; resolve(); };
    s.onerror = () => resolve();
    document.head.appendChild(s);
  });
  return adsenseLoading;
}

function hideSlot(slotEl) {
  slotEl.classList.add('ad-slot-off');
  slotEl.innerHTML = '';
  slotEl.setAttribute('data-ad-done', '1');
}

function renderAdsense(slotEl, slot, client) {
  const ins = document.createElement('ins');
  ins.className = 'adsbygoogle';
  ins.style.display = 'block';
  ins.style.minHeight = String(slot.height || 120) + 'px';
  ins.setAttribute('data-ad-client', client);
  ins.setAttribute('data-ad-slot', slot.adsenseSlot);
  ins.setAttribute('data-ad-format', 'auto');
  ins.setAttribute('data-full-width-responsive', 'true');
  slotEl.querySelector('.ad-content').appendChild(ins);
  try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* AdSense 脚本未就绪时刷新后会重试 */ }
}

function renderCodeIframe(slotEl, slot) {
  const code = String(slot.code || '');
  const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<base target="_blank"><style>html,body{margin:0;padding:0;overflow:hidden;background:transparent;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}img,video,iframe{max-width:100%}</style></head><body>'
    + code + '</body></html>';
  const frame = document.createElement('iframe');
  frame.title = '广告';
  frame.loading = 'lazy';
  frame.setAttribute('scrolling', 'no');
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms');
  frame.style.width = '100%';
  frame.style.height = String(slot.height || 120) + 'px';
  frame.style.border = '0';
  frame.style.display = 'block';
  frame.srcdoc = html;
  slotEl.querySelector('.ad-content').appendChild(frame);
}

function renderSlot(slotEl, cfg) {
  const id = slotEl.getAttribute('data-ad-slot');
  const slot = cfg && cfg.slots && cfg.slots[id];
  if (!cfg || !cfg.enabled || !slot) return hideSlot(slotEl);

  slotEl.removeAttribute('data-ad-done');
  slotEl.classList.remove('ad-slot-off');
  slotEl.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = 'ad-wrap';
  const label = document.createElement('div');
  label.className = 'ad-label';
  label.textContent = '广告';
  const content = document.createElement('div');
  content.className = 'ad-content';
  wrap.appendChild(label);
  wrap.appendChild(content);
  slotEl.appendChild(wrap);

  if (slot.provider === 'adsense') {
    ensureAdsense(cfg.adsenseClient).then(() => renderAdsense(slotEl, slot, cfg.adsenseClient));
  } else {
    renderCodeIframe(slotEl, slot);
  }
  slotEl.setAttribute('data-ad-done', '1');
}

function refresh() {
  refreshQueued = false;
  const els = document.querySelectorAll('.ad-slot');
  if (!els.length) return;
  loadConfig().then((cfg) => {
    els.forEach((el) => {
      if (el.getAttribute('data-ad-done')) return;
      renderSlot(el, cfg);
    });
  });
}

function scheduleRefresh() {
  if (refreshQueued) return;
  refreshQueued = true;
  requestAnimationFrame(refresh);
}

function init() {
  refresh();
  try {
    const app = document.getElementById('app') || document.body;
    const mo = new MutationObserver(scheduleRefresh);
    mo.observe(app, { childList: true, subtree: true });
    window.addEventListener('hashchange', scheduleRefresh);
  } catch { /* 老浏览器没有 MutationObserver 时只渲染首屏 */ }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

window.XYAds = { refresh, reload: () => {
  config = null;
  configPromise = null;
  document.querySelectorAll('.ad-slot').forEach((el) => el.removeAttribute('data-ad-done'));
  refresh();
} };
