/**
 * 百度场景（百度众测 · 采集渠道项目广场）快照存储 + 每周更新状态
 *
 * 背景（2026-12-30 用户要求）：百度场景数据 **每周要更新一次**。
 *   - 默认读取静态快照 src/data/baidu-scenes.js（2026-12-28 抓取）
 *   - 管理员可在「场景管理 → 百度场景」粘贴新抓取的 JSON → 写入 db.collection('baidu_scenes').get('latest')
 *     （覆盖静态数据、无需重启发版；公开接口 /api/hangzhou/baidu-scenes 优先返回这份 override）
 *   - 超过 7 天未更新 → stale=true；server.js 定时任务每天给管理员发一次站内提醒
 *
 * 数据采集：来源 test.baidu.com/collection/channel/square 需要登录百度众测渠道账号，
 * 服务器端无法匿名抓取；本地爬虫脚本见 workspace 的 baidu/（crawl_all_cdp.mjs 等），
 * 抓取后把 items JSON 通过后台粘贴/接口上传即可。
 */
import db from '../store/db.js';
import notifySvc from './notify.js';
import {
  BAIDU_SCENES,
  BAIDU_SCENES_CAPTURED_AT,
  BAIDU_SCENES_SOURCE_URL,
  BAIDU_SCENES_SOURCE_NAME,
} from '../data/baidu-scenes.js';

const REFRESH_DAYS = 7;
const KEY = 'latest';
const REMIND_ID = 'baidu_scenes_remind';
const DAY_MS = 86400_000;

const col = () => db.collection('baidu_scenes');
const settings = () => db.collection('settings');

/** 解析抓取时间：'YYYY-MM-DD HH:mm[:ss]' / 'YYYY-MM-DD' 按北京时间理解；其它交给 Date.parse */
export function parseCapturedAt(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 8, +m[5], +(m[6] || 0));
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], -8, 0, 0);
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : 0;
}

/** 毫秒时间戳 → 北京时间 'YYYY-MM-DD HH:mm' */
export function formatCapturedAt(ms) {
  const d = new Date((Number(ms) || Date.now()) + 8 * 3600_000);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/** 只保留白名单字段，去掉奇怪的大字段（详情/附件保留，其它丢弃） */
function cleanItem(raw, idx) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id ?? '').trim().slice(0, 30);
  const title = String(raw.title || raw.name || '').trim().slice(0, 200);
  if (!id || !title) return null;
  const kind = raw.kind === 'recruit' ? 'recruit' : 'inquiry';
  const out = {
    id,
    kind,
    kindName: String(raw.kindName || (kind === 'recruit' ? '招募任务' : '询价任务')).slice(0, 20),
    title,
    url: String(raw.url || '').slice(0, 300),
    status: String(raw.status || '').slice(0, 20),
  };
  for (const k of ['titleEn', 'expectBegin', 'expectEnd', 'deadline', 'publishBegin']) {
    if (raw[k] !== undefined && raw[k] !== null && raw[k] !== '') out[k] = String(raw[k]).slice(0, 60);
  }
  if (raw.summary) out.summary = String(raw.summary).slice(0, 4000);
  if (raw.detail) out.detail = String(raw.detail).slice(0, 20000);
  if (Array.isArray(raw.subs)) {
    out.subs = raw.subs.slice(0, 50).map((s) => ({
      dimension: String(s?.dimension || '').slice(0, 100),
      quantity: String(s?.quantity || '').slice(0, 40),
      unit: String(s?.unit || '').slice(0, 20),
      deviceReq: String(s?.deviceReq ?? '').slice(0, 4),
      needSample: String(s?.needSample ?? '').slice(0, 4),
    }));
  }
  if (Array.isArray(raw.files)) {
    out.files = raw.files.slice(0, 60).map((f) => ({
      name: String(f?.name || '').slice(0, 200),
      url: String(f?.url || '').slice(0, 400),
      fileId: String(f?.fileId || '').slice(0, 60),
    }));
  }
  return out;
}

/** 公开：当前生效的百度场景快照 + 更新状态 */
export function getBaiduScenes() {
  const rec = col().get(KEY);
  let items;
  let capturedAt;
  let updatedBy = '';
  let updatedAt = '';
  let from = 'builtin';
  if (rec && Array.isArray(rec.items) && rec.items.length) {
    items = rec.items;
    capturedAt = rec.capturedAt || BAIDU_SCENES_CAPTURED_AT;
    updatedBy = rec.updatedBy || '';
    updatedAt = rec.updatedAt || '';
    from = 'override';
  } else {
    items = BAIDU_SCENES;
    capturedAt = BAIDU_SCENES_CAPTURED_AT;
  }
  const ts = parseCapturedAt(capturedAt);
  const now = Date.now();
  const ageDays = ts ? Math.max(0, Math.floor((now - ts) / DAY_MS)) : null;
  const stale = !ts || now - ts >= REFRESH_DAYS * DAY_MS;
  return {
    items,
    total: items.length,
    capturedAt,
    sourceUrl: BAIDU_SCENES_SOURCE_URL,
    sourceName: BAIDU_SCENES_SOURCE_NAME,
    ageDays,
    stale,
    refreshDays: REFRESH_DAYS,
    dueAt: ts ? formatCapturedAt(ts + REFRESH_DAYS * DAY_MS) : '',
    updatedBy,
    updatedAt,
    from,
  };
}

/** 管理员保存新快照（覆盖静态数据，立即生效） */
export function saveBaiduScenes({ items, capturedAt, by } = {}) {
  if (!Array.isArray(items) || !items.length) {
    const e = new Error('items 不能为空：请提交 [ { id, title, ... } ] 数组');
    e.status = 400; e.code = 'items_required';
    throw e;
  }
  if (items.length > 2000) {
    const e = new Error('单次最多 2000 条');
    e.status = 400; e.code = 'too_many';
    throw e;
  }
  const cleaned = [];
  const seen = new Set();
  for (let i = 0; i < items.length; i++) {
    const c = cleanItem(items[i], i);
    if (!c) continue;
    const key = `${c.kind}:${c.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(c);
  }
  if (!cleaned.length) {
    const e = new Error('没有有效数据：每条至少需要 id 和 title');
    e.status = 400; e.code = 'no_valid_items';
    throw e;
  }
  const ts = capturedAt ? parseCapturedAt(capturedAt) : 0;
  const cap = ts ? formatCapturedAt(ts) : formatCapturedAt(Date.now());
  const rec = {
    id: KEY,
    capturedAt: cap,
    items: cleaned,
    updatedBy: String(by || '').slice(0, 40),
    updatedAt: new Date().toISOString(),
  };
  if (col().get(KEY)) col().update(KEY, rec);
  else col().insert(rec);
  db.flush();
  return getBaiduScenes();
}

/** 每周更新提醒：超过 7 天未更新 → 给所有管理员发站内通知（每个自然日最多一次） */
export function checkAndRemind(now = Date.now()) {
  const meta = getBaiduScenes();
  if (!meta.stale) return { reminded: false, stale: false, ageDays: meta.ageDays, capturedAt: meta.capturedAt };
  const bj = new Date(now + 8 * 3600_000);
  const dayKey = bj.toISOString().slice(0, 10);
  const st = settings().get(REMIND_ID);
  if (st && st.lastDate === dayKey) return { reminded: false, stale: true, throttled: true, ageDays: meta.ageDays };
  const admins = db.collection('users').all().filter((u) => u && u.isAdmin && !u.banned);
  for (const a of admins) {
    try {
      notifySvc.notify({
        userId: a.id,
        type: 'system',
        title: '百度场景快照已超过 7 天，请更新',
        body: `上次抓取：${meta.capturedAt}（${meta.ageDays} 天前）。每周需更新一次：进入「场景管理 → 百度场景」，粘贴新抓取的数据 JSON 保存即可。`,
        link: '#/admin-hangzhou',
        meta: { channel: 'baidu-scenes', key: 'stale' },
      });
    } catch { /* 单个用户失败不影响其它 */ }
  }
  const state = { lastDate: dayKey, at: new Date(now).toISOString(), ageDays: meta.ageDays };
  if (st) settings().update(REMIND_ID, state);
  else settings().insert({ id: REMIND_ID, ...state });
  db.flush();
  return { reminded: true, stale: true, ageDays: meta.ageDays, capturedAt: meta.capturedAt, admins: admins.length };
}

export default { getBaiduScenes, saveBaiduScenes, checkAndRemind, parseCapturedAt, formatCapturedAt, REFRESH_DAYS };
