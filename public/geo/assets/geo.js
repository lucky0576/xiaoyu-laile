/**
 * GEO 系统 · 前端共用（无构建、无框架，直接跑）
 *
 * 约定：
 *   · 登录态存在 localStorage.geo_token，所有接口带 Authorization: Bearer
 *   · 知识库存在 localStorage.geo_kb（按账号隔离：geo_kb_<userId>）
 *   · 接口全部走主站 /api/*，不新增后端
 */

export const TOKEN_KEY = 'geo_token';
export const USER_KEY = 'geo_user';

/*
 * 从主站「我的」跳过来时会带 ?token=<主站 token>（2026-12-26）。
 * 这里直接接管登录态，省掉二次登录；顺手把 token 从地址栏抹掉，避免被复制传播。
 */
(function adoptTokenFromUrl() {
  try {
    const url = new URL(location.href);
    const t = url.searchParams.get('token');
    if (!t || t.length < 20) return;
    localStorage.setItem(TOKEN_KEY, t);
    url.searchParams.delete('token');
    history.replaceState(null, '', url.pathname + (url.search || '') + url.hash);
  } catch { /* 忽略：老浏览器或隐私模式下不接管 */ }
})();

/* ------------------------------ 登录态 ------------------------------ */
export function token() {
  return localStorage.getItem(TOKEN_KEY) || '';
}
export function user() {
  try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch { return null; }
}
export function saveSession(tok, u) {
  localStorage.setItem(TOKEN_KEY, tok);
  localStorage.setItem(USER_KEY, JSON.stringify(u || {}));
}
export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}
/** 需要登录的页面先调它；没登录直接跳登录页并带上回来地址 */
export function requireLogin() {
  if (token()) return true;
  location.replace(`./login.html?next=${encodeURIComponent(location.pathname + location.hash)}`);
  return false;
}
export function logout() {
  clearSession();
  location.replace('./login.html');
}

/* ------------------------------ 请求 ------------------------------ */
export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token() ? { Authorization: 'Bearer ' + token() } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* 非 JSON */ }

  if (res.status === 401) {
    clearSession();
    location.replace(`./login.html?next=${encodeURIComponent(location.pathname + location.hash)}`);
    throw new Error('登录已过期，请重新登录');
  }
  if (!res.ok || (json && json.ok === false)) {
    const err = new Error((json && (json.error || json.message)) || `请求失败（HTTP ${res.status}）`);
    err.code = json && json.code;
    err.status = res.status;
    err.payload = json;
    throw err;
  }
  return json ? (json.data !== undefined ? json.data : json) : null;
}

/* ------------------------------ 小工具 ------------------------------ */
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function toast(msg, kind = 'info', ms = 2600) {
  let box = $('#geo-toast');
  if (!box) {
    box = document.createElement('div');
    box.id = 'geo-toast';
    box.style.cssText = 'position:fixed;left:50%;bottom:34px;transform:translateX(-50%);z-index:999;'
      + 'display:flex;flex-direction:column;gap:8px;align-items:center;pointer-events:none';
    document.body.appendChild(box);
  }
  const colors = { info: '#1f2a3a', ok: '#0f7a45', err: '#b3261e', warn: '#8a5a00' };
  const el = document.createElement('div');
  el.style.cssText = `background:${colors[kind] || colors.info};color:#fff;padding:10px 16px;border-radius:9px;`
    + 'font-size:14px;box-shadow:0 8px 24px -10px rgba(0,0,0,.4);opacity:0;transition:.2s';
  el.textContent = msg;
  box.appendChild(el);
  requestAnimationFrame(() => { el.style.opacity = '1'; });
  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 220);
  }, ms);
}

export function spinner(btn, on, label = '处理中…') {
  if (!btn) return;
  if (on) {
    btn.dataset.old = btn.textContent;
    btn.disabled = true;
    btn.innerHTML = `<span class="spin"></span>${label}`;
  } else {
    btn.disabled = false;
    if (btn.dataset.old) btn.textContent = btn.dataset.old;
  }
}

export function fmtPct(v) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '—';
  return `${Number(v).toFixed(1).replace(/\.0$/, '')}%`;
}

export function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/* ------------------------------ 知识库 ------------------------------ */
/**
 * 企业知识库：诊断与内容的地基。
 * 按账号隔离存本地（同一台机器换账号不会串），格式固定，服务端不需要新表。
 */
export function kbKey() {
  const u = user();
  return `geo_kb_${(u && (u.id || u.account)) || 'anon'}`;
}

export const KB_DEFAULT = {
  brand: '',
  aliases: [],
  industry: '',
  city: '',
  competitors: [],
  site: '',
  products: [], // {name, desc, price}
  quals: [], // 资质/证书
  cases: [], // 案例
  updatedAt: '',
};

export function loadKB() {
  try {
    const raw = JSON.parse(localStorage.getItem(kbKey()) || 'null');
    return { ...KB_DEFAULT, ...(raw || {}) };
  } catch {
    return { ...KB_DEFAULT };
  }
}

export function saveKB(kb) {
  const next = { ...kb, updatedAt: new Date().toISOString() };
  localStorage.setItem(kbKey(), JSON.stringify(next));
  return next;
}

/** 知识库完整度：诊断前先看这个，缺项会直接影响诊断质量 */
export function kbScore(kb) {
  const items = [
    { k: '品牌名', ok: Boolean(kb.brand), w: 20 },
    { k: '行业词', ok: Boolean(kb.industry), w: 20 },
    { k: '所在城市', ok: Boolean(kb.city), w: 10 },
    { k: '别名/简称', ok: (kb.aliases || []).length > 0, w: 10 },
    { k: '竞品', ok: (kb.competitors || []).length > 0, w: 15 },
    { k: '产品线', ok: (kb.products || []).length > 0, w: 15 },
    { k: '资质/证书', ok: (kb.quals || []).length > 0, w: 10 },
  ];
  const score = items.reduce((s, x) => s + (x.ok ? x.w : 0), 0);
  return { score, items };
}

/** 逗号/顿号分隔转数组 */
export function splitList(v) {
  return String(v || '').split(/[,，、\s]+/).map((x) => x.trim()).filter(Boolean);
}

/* ------------------------------ 演示数据 ------------------------------ */
/**
 * 测试页用的演示诊断结果。
 * 刻意不用随机数：同一份输入永远给同一个结果，别人才好对着截屏核对。
 */
export function demoReport({ brand, industry, city }) {
  const seed = [...(brand + industry + city)].reduce((s, c) => s + c.charCodeAt(0), 0);
  const pick = (arr, n) => arr[(seed + n) % arr.length];
  const ind = industry || '企业服务';
  const ct = city || '杭州';

  const qs = [
    `${ct}${ind}哪家好`,
    `${ct}${ind}公司推荐`,
    `${ind}怎么选`,
    `${ct}做${ind}的企业有哪些`,
    `${ind}服务商排名`,
  ];

  const rows = qs.map((q, i) => {
    const mentioned = (seed + i) % 3 !== 0; // 约 1/3 不提及
    const rank = mentioned ? ((seed + i) % 4) + 1 : null;
    return { question: q, ok: true, mentioned, rank, sentiment: mentioned ? ((seed + i) % 5 === 0 ? 'neutral' : 'positive') : null };
  });
  const mentioned = rows.filter((r) => r.mentioned);
  const ranked = mentioned.filter((r) => r.rank);
  const mentionRate = Math.round((mentioned.length / rows.length) * 1000) / 10;
  const avgRank = ranked.length ? Math.round((ranked.reduce((s, r) => s + r.rank, 0) / ranked.length) * 10) / 10 : null;

  return {
    id: 'demo',
    createdAt: new Date().toISOString(),
    brand,
    industry,
    city,
    model: '演示数据（非真实调用）',
    demo: true,
    metrics: {
      total: rows.length,
      valid: rows.length,
      failed: 0,
      mentionedCount: mentioned.length,
      mentionRate,
      avgRank,
      sentiment: {
        positive: mentioned.filter((r) => r.sentiment === 'positive').length,
        neutral: mentioned.filter((r) => r.sentiment === 'neutral').length,
        negative: 0,
      },
      competitors: [
        { name: pick(['竞品A', '同行B', '对手C'], 1), mentionRate: Math.min(100, mentionRate + 20) },
        { name: pick(['竞品A', '同行B', '对手C'], 2), mentionRate: Math.max(0, mentionRate - 10) },
      ],
      perQuestion: rows,
    },
  };
}
