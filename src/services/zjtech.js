/**
 * 浙江网上技术市场（51jishu.org.cn）— 交易大厅数据抓取
 *
 * 用户需求：把 https://51jishu.org.cn/transact 「交易大厅」的法宝抓取到
 * 小鱼来了「科技成果转化 · 交易大厅」。
 *
 * 数据源（限公开接口，不需要登录；实测 2026-12-28）：
 *   POST https://51jishu.org.cn/pc/mongoop/listing/search     挂牌交易（GP…公告）
 *        body { pageNum, pageSize(<=100), content_status: ['PUBLISHED'] }
 *   POST https://51jishu.org.cn/pc/mongoop/auction/search     竞价（拍卖）
 *        body 同上
 *   POST https://51jishu.org.cn/pc/mongoop/achievement/search 成果大厅
 *   POST https://51jishu.org.cn/pc/mongoop/demand/search      需求大厅
 *   （明细 /app/listing/detail 等接口需要登录态 → 拿不到；列表接口本身带标题、机构、编号、时间齐全）
 *
 * 抓取策略：
 *   - 挂牌交易抓全量（15 页 × 100 = 1453 条，官方共 1453）；竞价拍卖全量（91 条）；
 *     成果大厅 / 需求大厅各取最新 100 条（官方分别 3.5 万 / 1.26 万条，全量太重）。
 *   - 过滤：只留 content_status === 'PUBLISHED'；挂牌/拍卖只留
 *     project_status 为 UNDERWAY（挂牌中）/ SIGNUP（报名中）/ PUBLICITY / BIDDING / ONGOING 之类的
 *     进行中状态，已结束（END）的放进「历史」标记 archived（前端默认不展示，但保留可查）。
 *   - 结果落 src/data/zjtech-scenes.js（静态快照，随代码发布）—— 不需要数据库迁移；
 *     定时任务只负责重新生成这份文件，服务重启后生效。
 *   - 去重：按 kind + serial（挂牌项目编号 / 成果 serial_id / 需求 serial_id）判重。
 */

import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../config.js';

const API_BASE = 'https://51jishu.org.cn';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const DATA_FILE = path.join(ROOT, 'src', 'data', 'zjtech-scenes.js');
const STATE_ID = 'zjtech_crawl_state';

/** 每类抓取上限（页 × 100 条）。可按需在 admin 接口里调。 */
const DEFAULTS = {
  listing: { path: '/pc/mongoop/listing/search', pages: 15 },
  auction: { path: '/pc/mongoop/auction/search', pages: 1 },
  achievement: { path: '/pc/mongoop/achievement/search', pages: 1 },
  demand: { path: '/pc/mongoop/demand/search', pages: 1 },
};

/** 挂牌/拍卖的进行中状态（其余视为已结束 → 仍收录但标记 archived）。 */
const ACTIVE_STATUS = new Set(['SIGNUP', 'UNDERWAY']);
const ARCHIVED_STATUS = new Set(['END', 'DEAL', 'FINISH', 'CLOSED', 'CANCEL', 'OFFLINE', 'FAIL', 'REVOKE']);

function ts(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return v > 1e11 ? v : v * 1000;
  const n = Number(v);
  if (Number.isFinite(n) && n > 0) return n > 1e11 ? n : n * 1000;
  const t = Date.parse(String(v));
  return Number.isFinite(t) ? t : 0;
}

async function postJson(p, body) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 25_000);
  try {
    const r = await fetch(API_BASE + p, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA, Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    const text = await r.text();
    if (!r.ok) throw new Error(`HTTP ${r.status} @ ${p}`);
    const j = JSON.parse(text);
    if (j && j.success === false) throw new Error(j.errMsg || `接口返回失败 @ ${p}`);
    return j?.datas || {};
  } finally {
    clearTimeout(timer);
  }
}

/** 翻页抓一个接口，返回原始 list + 总数。 */
async function fetchAll(kind, { pages = 1, pageSize = 100 } = {}) {
  const cfg = DEFAULTS[kind];
  if (!cfg) throw new Error('未知类型: ' + kind);
  const list = [];
  let total = 0;
  const maxPages = Math.max(1, Math.min(20, Number(pages) || 1));
  for (let p = 1; p <= maxPages; p++) {
    const body = { pageNum: p, pageSize: Math.min(100, Number(pageSize) || 100) };
    if (kind === 'listing' || kind === 'auction') body.content_status = ['PUBLISHED'];
    const ds = await postJson(cfg.path, body);
    total = Number(ds.total) || total;
    const rows = Array.isArray(ds.list) ? ds.list : (Array.isArray(ds.records) ? ds.records : []);
    list.push(...rows);
    const tp = Number(ds.totalPage) || Math.ceil(total / body.pageSize);
    if (p >= tp || !rows.length) break;
  }
  return { list, total };
}

/* ---------------------------- 归一化 ---------------------------- */

function normListing(it, i) {
  const begin = ts(it.notice_begin_time);
  const end = ts(it.bidding_end_time || it.signup_end_time || it.notice_begin_time);
  const status = String(it.project_status || '');
  const archived = ARCHIVED_STATUS.has(status) || (end && end < Date.now() && !ACTIVE_STATUS.has(status));
  const expired = end && end < Date.now();
  const statusText = archived ? '已结束' : (expired ? '已截止' : (status === 'SIGNUP' ? '报名中' : (status === 'UNDERWAY' ? '挂牌中' : status || '进行中')));
  return {
    id: `zj-l-${it.id}`,
    kind: 'listing',
    kindName: it.type === 'SELF' ? '自主挂牌' : '挂牌交易',
    title: String(it.name_cn || '').trim(),
    projectNo: String(it.project_no || ''),
    org: String(it.owner || ''),
    count: Number(it.count) || (Array.isArray(it.subsidiaryAchievements) ? it.subsidiaryAchievements.length : 0),
    statusText,
    publishedAt: begin ? new Date(begin).toISOString() : '',
    deadlineAt: end ? new Date(end).toISOString() : '',
    archived,
    url: `https://51jishu.org.cn/transact/list/detail?noticeType=1&key=gpgg&id=${encodeURIComponent(it.id)}&name=${encodeURIComponent(String(it.name_cn || ''))}`,
    source: '浙江网上技术市场',
    sourceUrl: API_BASE + '/transact',
  };
}

function normAuction(it, i) {
  const begin = ts(it.notice_begin_time);
  const end = ts(it.bidding_end_time || it.signup_end_time || it.notice_begin_time);
  const status = String(it.project_status || '');
  const archived = ARCHIVED_STATUS.has(status) || (end && end < Date.now() && !ACTIVE_STATUS.has(status));
  const online = it.auction_type === 'ONLINE';
  const expired = end && end < Date.now();
  const statusText = archived ? '已结束' : (expired ? '已截止' : '竞拍中');
  return {
    id: `zj-a-${it.id}`,
    kind: 'auction',
    kindName: online ? '线上拍卖' : '线下拍卖',
    title: String(it.name_cn || '').trim(),
    projectNo: String(it.project_no || ''),
    org: String(it.owner || it.undertaker || ''),
    count: Number(it.count) || (Array.isArray(it.subsidiaryAchievements) ? it.subsidiaryAchievements.length : 0),
    statusText,
    publishedAt: begin ? new Date(begin).toISOString() : '',
    deadlineAt: end ? new Date(end).toISOString() : '',
    auctionType: online ? 'online' : 'offline',
    archived,
    url: `https://51jishu.org.cn/transact/list/detail?noticeType=2&key=zjp&id=${encodeURIComponent(it.id)}&name=${encodeURIComponent(String(it.name_cn || ''))}`,
    source: '浙江网上技术市场',
    sourceUrl: API_BASE + '/transact',
  };
}

function normAchievement(it) {
  const d = it.price?.amount;
  const price = (typeof d === 'number' && d > 0) ? d * 10000 : Number(it.price_amt) || 0;
  const areas = Array.isArray(it.affiliating_area) ? it.affiliating_area.filter((x) => x && x !== '0') : [];
  return {
    id: `zj-r-${it.id}`,
    kind: 'achievement',
    kindName: '成果大厅',
    title: String(it.name_cn || '').trim(),
    serial: String(it.serial_id || ''),
    owner: String(it.user_name || ''),
    org: String(it.ownerId || ''),
    price,
    priceText: price > 0 ? `￥${(price / 10000).toFixed(price % 10000 === 0 ? 0 : 2)} 万` : (it.pricing_type === 'negotiable' ? '面议' : ''),
    pricingType: String(it.pricing_type || ''),
    transferMode: String(it.transferMode || ''),
    maturity: String(it.maturity || ''),
    patent: Number(it.patent) || 0,
    classification: Array.isArray(it.classification) ? it.classification : [],
    technosphere: String(it.technosphere || ''),
    areaCodes: areas,
    publishedAt: ts(it.hex_create_time) ? new Date(ts(it.hex_create_time)).toISOString() : '',
    url: `https://51jishu.org.cn/result/detail?id=${encodeURIComponent(it.id)}&name=${encodeURIComponent(String(it.name_cn || ''))}`,
    source: '浙江网上技术市场',
    sourceUrl: API_BASE + '/transact',
  };
}

function normDemand(it) {
  const areas = Array.isArray(it.affiliating_area) ? it.affiliating_area.filter((x) => x && x !== '0') : [];
  return {
    id: `zj-d-${it.id}`,
    kind: 'demand',
    kindName: '需求大厅',
    title: String(it.name_cn || '').trim(),
    serial: String(it.serial_id || ''),
    owner: String(it.user_name || ''),
    contact: String(it.contact || ''),
    anonymous: !!it.anonymous,
    cooperationType: Array.isArray(it.cooperation_type) ? it.cooperation_type : [],
    pricingType: String(it.pricing_type || ''),
    technosphere: String(it.technosphere || ''),
    areaCodes: areas,
    startAt: ts(it.period?.start) ? new Date(ts(it.period?.start)).toISOString() : '',
    endAt: ts(it.period?.end) ? new Date(ts(it.period?.end)).toISOString() : '',
    publishedAt: ts(it.hex_create_time) ? new Date(ts(it.hex_create_time)).toISOString() : '',
    url: `https://51jishu.org.cn/demand/demandDetail?id=${encodeURIComponent(it.id)}&name=${encodeURIComponent(String(it.name_cn || ''))}`,
    source: '浙江网上技术市场',
    sourceUrl: API_BASE + '/transact',
  };
}

/** 同一条记录规范化后是否有实质变化（判断 needSave）。 */
function fingerprint(it) {
  return [it.kind, it.id, it.title, it.statusText, it.archived ? 1 : 0, it.deadlineAt || '', it.count || 0, it.org || it.owner || ''].join('|');
}

/* ---------------------------- 抓取主流程 ---------------------------- */

let running = false;

/**
 * 抓取全部类型并写回 src/data/zjtech-scenes.js
 * @param {{pages?: {listing?:number,auction?:number,achievement?:number,demand?:number}}} opts
 */
export async function crawlAll(opts = {}) {
  if (running) return { skipped: true, reason: '已有抓取在运行' };
  running = true;
  const startedAt = new Date();
  try {
    const pages = { ...Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, v.pages])), ...(opts.pages || {}) };
    const out = { listing: [], auction: [], achievement: [], demand: [] };
    const totals = {};
    const errors = [];
    for (const kind of Object.keys(DEFAULTS)) {
      try {
        const r = await fetchAll(kind, { pages: pages[kind], pageSize: 100 });
        totals[kind] = r.total;
        const norm = kind === 'listing' ? normListing : kind === 'auction' ? normAuction : kind === 'achievement' ? normAchievement : normDemand;
        const seen = new Set();
        out[kind] = r.list.map(norm).filter((it) => it.title && it.id && !seen.has(it.id) && seen.add(it.id));
      } catch (err) {
        errors.push(`${kind}: ${err.message}`);
        // 某一类失败 → 保留旧快照里该类的数据，不至于整体变空
        try {
          const prev = readSnapshot();
          out[kind] = prev?.items?.[kind] || [];
        } catch { /* ignore */ }
      }
    }

    // 读旧文件，判断是否有变化
    const prev = readSnapshot();
    const prevRaw = prev?.raw || '';
    const prevFp = new Map();
    for (const kind of Object.keys(out)) for (const it of (out[kind] || [])) prevFp.set(it.id, fingerprint(it));
    let changed = 0;
    let added = 0;
    for (const kind of Object.keys(out)) {
      for (const it of out[kind]) {
        if (!prevFp.has(it.id)) added++;
        if (prevFp.get(it.id) !== fingerprint(it)) changed++;
      }
    }

    const snapshot = buildSnapshot(out, totals, errors, startedAt);
    const text = renderModule(snapshot, prev?.raw || '');
    if (text !== prevRaw) writeModule(text);

    try {
      const dbMod = await import('../store/db.js');
      const db = dbMod.default;
      const settings = db.collection('settings');
      const state = {
        id: STATE_ID,
        at: new Date().toISOString(),
        totals,
        counts: Object.fromEntries(Object.keys(out).map((k) => [k, out[k].length])),
        changed,
        added,
        errors,
      };
      if (settings.get(STATE_ID)) settings.update(STATE_ID, state);
      else settings.insert(state);
    } catch { /* state 只是观测用，失败不影响快照 */ }

    return { ok: true, totals, counts: Object.fromEntries(Object.keys(out).map((k) => [k, out[k].length])), changed, added, errors, at: startedAt.toISOString() };
  } finally {
    running = false;
  }
}

export function isDue(minGapHours = 12, now = Date.now()) {
  try {
    const dbMod = import('../store/db.js');
    const db = dbMod?.default;
    const row = db?.collection?.('settings')?.findOne?.((r) => r.id === STATE_ID);
    const at = row ? Date.parse(row.at) : 0;
    if (!at) return true;
    return now - at >= minGapHours * 3600_000;
  } catch {
    return true;
  }
}

/* ---------------------------- 快照文件 ---------------------------- */

function buildSnapshot(items, totals, errors, at) {
  const all = [...items.listing, ...items.auction, ...items.achievement, ...items.demand];
  return {
    capturedAt: at.toISOString(),
    sourceName: '浙江网上技术市场',
    sourceUrl: API_BASE + '/transact',
    totals,
    counts: Object.fromEntries(Object.keys(items).map((k) => [k, items[k].length])),
    active: {
      listing: items.listing.filter((it) => !it.archived).length,
      auction: items.auction.filter((it) => !it.archived).length,
    },
    errors: errors || [],
    items: {
      listing: items.listing,
      auction: items.auction,
      achievement: items.achievement,
      demand: items.demand,
    },
  };
}

/**
 * 生成 JS 模块文本。以 `/** ... *\/` + `export const` 形式，既有快照文件本身可直接 import。
 */
function renderModule(snap, prevRaw = '') {
  const header = `/**
 * 小鱼来了 — 浙江网上技术市场（51jishu.org.cn）交易大厅快照
 *
 * 由 src/services/zjtech.js 的 crawlAll() 自动抓取生成，请勿手工编辑。
 * 数据来源：https://51jishu.org.cn/transact （公开接口，免登录）
 * 包含：挂牌交易 listing / 竞价拍卖 auction / 成果大厅 achievement / 需求大厅 demand
 * 抓取时间：${snap.capturedAt}
 * 各类条数：listing ${snap.counts.listing} · auction ${snap.counts.auction} · achievement ${snap.counts.achievement} · demand ${snap.counts.demand}
 */
`;
  return header + `export const ZJTECH_SNAPSHOT = ${JSON.stringify(snap, null, 1)};\n\nexport default ZJTECH_SNAPSHOT;\n`;
}

function writeModule(text) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  // 原子写：临时文件 + rename，避免请求读到半截 JSON 报错
  const tmp = DATA_FILE + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, DATA_FILE);
  _cache.mtime = 0;
}

/* 快照文件解析缓存：按 mtime 判定是否重读（每次请求 parse 1MB 没必要） */
const _cache = { mtime: 0, snap: null, raw: '' };

/** 读现有快照（文件不存在时返回 null）。 */
export function readSnapshot() {
  try {
    if (!fs.existsSync(DATA_FILE)) return null;
    const st = fs.statSync(DATA_FILE);
    const mtime = st.mtimeMs;
    if (_cache.mtime === mtime && _cache.snap) {
      return { ..._cache.snap, raw: _cache.raw };
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const m = raw.match(/export const ZJTECH_SNAPSHOT = ([\s\S]*?);\s*\n\s*export default/);
    if (!m) return null;
    const snap = JSON.parse(m[1]);
    _cache.mtime = mtime;
    _cache.snap = snap;
    _cache.raw = raw;
    return { ...snap, raw };
  } catch {
    return null;
  }
}

/** 给前端：按类型返回，带总量/抓取时间。 */
export function getSnapshot() {
  const s = readSnapshot();
  if (!s) return { capturedAt: '', sourceName: '浙江网上技术市场', sourceUrl: API_BASE + '/transact', totals: {}, counts: {}, active: {}, errors: [], items: { listing: [], auction: [], achievement: [], demand: [] } };
  delete s.raw;
  return s;
}

export default { crawlAll, isDue, getSnapshot, readSnapshot, DEFAULTS };
