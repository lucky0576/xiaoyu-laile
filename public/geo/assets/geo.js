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
  version: 2,
  /* 模块1：基础实体信息（NAP） */
  brand: '',
  shortName: '',
  aliases: [],
  registeredAddress: '',
  officeAddress: '',
  phone: '',
  site: '',
  city: '',
  /* 模块2：核心业务与服务信息 */
  intro: '', // 一句话说清：给谁、做什么、强在哪
  industry: '',
  serviceAreas: '',
  audience: '',
  priceRange: '',
  serviceProcess: '',
  keywords: [], // GEO 关键词包：关键词 | 优先级 P0/P1/P2 | 目标 AI 平台
  competitors: [],
  /* 模块3：产品/服务详情与差异化优势 */
  products: [], // {name, desc, price}
  advantages: '',
  guarantee: '',
  faqs: [], // 常见问答：问题 | 回答
  painSolutions: [], // 客户痛点与解决方案：痛点 | 解决方案 | 证据/效果
  boundaries: '', // 适用场景 / 不适用边界
  forbiddenClaims: '', // 对外禁用 / 慎用表述
  /* 模块4：资质与权威背书 */
  quals: [], // 行业准入资质
  honors: [], // 行业荣誉 / 体系认证
  ip: [], // 专利 / 软著 / 知识产权
  endorsements: [], // 第三方协会 / 机构背书
  /* 模块5：标杆客户案例 */
  cases: [],
  /* 模块6：现有数字资产盘点 */
  officialAccounts: [],
  platforms: [],
  /* 模块7：补充信息 */
  slogan: '',
  extra: '',
  updatedAt: '',
};

const KB_TEXT_KEYS = [
  'brand', 'shortName', 'registeredAddress', 'officeAddress', 'phone', 'site', 'city',
  'intro', 'industry', 'serviceAreas', 'audience', 'priceRange', 'serviceProcess',
  'advantages', 'guarantee', 'boundaries', 'forbiddenClaims', 'slogan', 'extra',
];
const KB_ARRAY_KEYS = [
  'aliases', 'keywords', 'competitors', 'quals', 'honors', 'ip', 'endorsements', 'cases',
  'faqs', 'painSolutions',
  'officialAccounts', 'platforms',
];

/** 兼容旧版知识库：补齐 7 大模块字段、把历史字符串/数组统一成安全结构 */
export function normalizeKB(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = { ...KB_DEFAULT, ...src, version: 2 };
  for (const k of KB_TEXT_KEYS) out[k] = String(out[k] == null ? '' : out[k]).trim();
  for (const k of KB_ARRAY_KEYS) {
    out[k] = (Array.isArray(out[k]) ? out[k] : [])
      .map((x) => String(x == null ? '' : x).trim())
      .filter(Boolean);
  }
  out.products = (Array.isArray(out.products) ? out.products : [])
    .map((p) => (typeof p === 'string'
      ? { name: p.trim(), desc: '', price: '' }
      : { name: String(p && p.name || '').trim(), desc: String(p && p.desc || '').trim(), price: String(p && p.price || '').trim() }))
    .filter((p) => p.name);
  return out;
}

export function loadKB() {
  try {
    const raw = JSON.parse(localStorage.getItem(kbKey()) || 'null');
    return normalizeKB(raw || {});
  } catch {
    return normalizeKB({});
  }
}

export function saveKB(kb) {
  const next = normalizeKB({ ...kb, updatedAt: new Date().toISOString() });
  localStorage.setItem(kbKey(), JSON.stringify(next));
  return next;
}

/**
 * 知识库完整度：按文章里的 7 大模块逐项打分（满分 100）。
 * 缺项直接影响 AI 能不能准确识别企业、能不能匹配到精准客户。
 */
export function kbScore(kb) {
  const k = normalizeKB(kb);
  const arr = (name) => (k[name] || []).length > 0;
  const hasProductPrice = (k.products || []).some((p) => p.price);
  const items = [
    // 模块1 基础实体信息（26）
    { k: '工商注册全称', ok: Boolean(k.brand), w: 10, m: '基础实体信息' },
    { k: '官方统一简称', ok: Boolean(k.shortName) || arr('aliases'), w: 4, m: '基础实体信息' },
    { k: '注册地址', ok: Boolean(k.registeredAddress), w: 4, m: '基础实体信息' },
    { k: '官方联系电话', ok: Boolean(k.phone), w: 4, m: '基础实体信息' },
    { k: '官网 / 落地页', ok: Boolean(k.site), w: 4, m: '基础实体信息' },
    // 模块2 核心业务与服务信息（21）
    { k: '核心简介（给谁 / 做什么 / 强在哪）', ok: Boolean(k.intro), w: 5, m: '核心业务与服务' },
    { k: 'GEO 关键词包', ok: arr('keywords'), w: 5, m: '前期准备' },
    { k: '核心主营服务 / 行业词', ok: Boolean(k.industry), w: 6, m: '核心业务与服务' },
    { k: '服务覆盖地域', ok: Boolean(k.serviceAreas) || Boolean(k.city), w: 4, m: '核心业务与服务' },
    { k: '目标客户群体', ok: Boolean(k.audience), w: 4, m: '核心业务与服务' },
    { k: '价格区间', ok: Boolean(k.priceRange) || hasProductPrice, w: 4, m: '核心业务与服务' },
    { k: '标准服务流程 / 交付周期', ok: Boolean(k.serviceProcess), w: 3, m: '核心业务与服务' },
    // 模块3 产品/服务详情与差异化优势（14）
    { k: '产品 / 服务详情', ok: arr('products'), w: 7, m: '产品与差异化' },
    { k: '差异化优势 / 核心优势', ok: Boolean(k.advantages), w: 4, m: '产品与差异化' },
    { k: '服务保障 / 售后承诺', ok: Boolean(k.guarantee), w: 3, m: '产品与差异化' },
    { k: '常见问答 FAQ', ok: arr('faqs'), w: 6, m: 'AI 知识原料库' },
    { k: '客户痛点与解决方案', ok: arr('painSolutions'), w: 5, m: 'AI 知识原料库' },
    { k: '适用场景 / 不适用边界', ok: Boolean(k.boundaries), w: 3, m: '产品与差异化' },
    { k: '对外禁用 / 慎用表述', ok: Boolean(k.forbiddenClaims), w: 2, m: '合规口径' },
    // 模块4 资质与权威背书（16）
    { k: '行业准入资质', ok: arr('quals'), w: 6, m: '资质与背书' },
    { k: '行业荣誉 / 体系认证', ok: arr('honors'), w: 4, m: '资质与背书' },
    { k: '专利 / 软著 / 知识产权', ok: arr('ip'), w: 3, m: '资质与背书' },
    { k: '第三方协会 / 机构背书', ok: arr('endorsements'), w: 3, m: '资质与背书' },
    // 模块5 标杆客户案例（8）
    { k: '标杆客户案例', ok: arr('cases'), w: 8, m: '标杆案例' },
    // 模块6 现有数字资产盘点（8）
    { k: '已认证官方账号', ok: arr('officialAccounts'), w: 4, m: '数字资产' },
    { k: '已入驻第三方平台', ok: arr('platforms'), w: 4, m: '数字资产' },
    // 模块7 补充信息（5）
    { k: '企业 Slogan', ok: Boolean(k.slogan), w: 2, m: '补充信息' },
    { k: '分支机构 / 品牌历史 / 其他', ok: Boolean(k.extra), w: 3, m: '补充信息' },
    // 诊断对比用
    { k: '主要竞品', ok: arr('competitors'), w: 2, m: '诊断对比' },
  ];
  const got = items.reduce((s, x) => s + (x.ok ? x.w : 0), 0);
  const max = items.reduce((s, x) => s + x.w, 0);
  const score = max > 0 ? Math.round((got / max) * 100) : 0;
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
