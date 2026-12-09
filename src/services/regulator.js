/**
 * 监管部门协查支持
 *
 * 背景（2026-12，公安安全评估第 6 项）：
 *   评估要求「为监管部门和执法部门依法履职提供技术、数据支持和协助的
 *   工作机制」。平台原本有 117 个管理接口，能力不缺，但缺两样东西：
 *
 *   ① 没有一个「按人/按时间段把关联数据一次性调出来」的出口 ——
 *      监管最常要的就是「给我这个人的全部资料」，原来得手工查七八个集合。
 *   ② 没有协查台账 —— 谁在什么时候因为什么事调了什么数据、给了什么结果，
 *      没记录。执法协助本身就是需要留痕的行为。
 *
 * 本模块补这两样。设计原则：
 *   · 只读：协查接口一律不改业务数据（下架/封禁走各自独立的接口并留痕）
 *   · 全量：该给的一次给齐，不让人来回要
 *   · 留痕：每次调用都写协查台账
 *   · 不删改：查到什么给什么，不做「美化」
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import db from '../store/db.js';
import { DATA_DIR } from '../config.js';

const users = () => db.collection('users');
const listings = () => db.collection('listings');
const comments = () => db.collection('comments');
const rooms = () => db.collection('chatRooms');
const messages = () => db.collection('messages');
const feedbacks = () => db.collection('feedback');
const files = () => db.collection('files');

/** 安全取值：集合不存在时返回空数组 */
function safeAll(col) {
  try { return col.all(); } catch { return []; }
}

/**
 * 按用户调取全部关联数据（协查主入口）。
 *
 * @param {string} userId
 * @param {object} opts
 * @param {number} opts.messageLimit 消息条数上限（默认 500，防超大响应）
 * @returns {object} 该用户的完整资料包
 */
export function userDossier(userId, { messageLimit = 500 } = {}) {
  const id = String(userId || '');
  if (!id) return null;
  const user = users().get(id);
  if (!user) return null;

  // 注册与身份信息（含实名认证材料记录 —— 监管需要能看到认证状态与证件引用）
  const profile = {
    id: user.id,
    phone: user.phone || '',
    phoneDigits: user.phoneDigits || '',
    email: user.email || '',
    wechatOpenId: user.wechatOpenId || '',
    wechatUnionId: user.wechatUnionId || '',
    wechatNickname: user.wechatNickname || '',
    nickname: user.nickname || '',
    realName: user.realName || '',
    accountType: user.accountType || '',
    company: user.company || '',
    profession: user.profession || '',
    industry: user.industry || '',
    city: user.city || '',
    status: user.status || 'active',
    isAdmin: Boolean(user.isAdmin),
    verified: Boolean(user.verified),
    verification: user.verification || null,
    qualification: user.qualification || null,
    createdAt: user.createdAt || '',
    updatedAt: user.updatedAt || '',
    lastLoginAt: user.lastLoginAt || '',
    closedAt: user.closedAt || '',
    closedReason: user.closedReason || '',
  };

  // 发布的内容
  const myListings = safeAll(listings()).filter((l) => l.ownerId === id).map((l) => ({
    id: l.id,
    category: l.category,
    type: l.type,
    title: l.title || '',
    status: l.status || '',
    link: l.link || '',
    sourceName: l.sourceName || '',
    createdAt: l.createdAt || '',
    publishedAt: l.publishedAt || '',
    views: l.views || 0,
    fileCount: (l.files || []).length,
  }));

  // 留言
  const myComments = safeAll(comments()).filter((c) => c.authorId === id).map((c) => ({
    id: c.id,
    listingId: c.listingId || '',
    text: String(c.text || '').slice(0, 500),
    createdAt: c.createdAt || '',
    status: c.status || '',
  }));

  // 群聊（作为成员或群主）
  const myRooms = safeAll(rooms()).filter(
    (r) => r.ownerId === id || (r.members || []).some((m) => m.userId === id),
  ).map((r) => ({
    id: r.id,
    name: r.name || '',
    type: r.type || '',
    ownerId: r.ownerId || '',
    isOwner: r.ownerId === id,
    memberCount: (r.members || []).length,
    announcement: r.announcement?.text ? String(r.announcement.text).slice(0, 300) : '',
    createdAt: r.createdAt || '',
  }));

  // 消息（含私聊与群聊，协查的重点）
  const myMessages = safeAll(messages())
    .filter((m) => m.userId === id)
    .slice(-messageLimit)
    .map((m) => ({
      id: m.id,
      roomId: m.roomId || '',
      type: m.type || 'text',
      text: String(m.text || '').slice(0, 1000),
      fileCount: (m.files || []).length,
      at: m.at || '',
    }));

  // 举报（作为举报人与被举报人）
  const reportsFiled = safeAll(feedbacks()).filter((f) => f.userId === id).map((f) => ({
    id: f.id,
    topics: f.topics || [],
    text: String(f.text || '').slice(0, 500),
    status: f.status || '',
    createdAt: f.createdAt || '',
  }));
  const reportsAgainst = safeAll(feedbacks()).filter((f) => f.toUserId === id).map((f) => ({
    id: f.id,
    topics: f.topics || [],
    text: String(f.text || '').slice(0, 500),
    status: f.status || '',
    createdAt: f.createdAt || '',
  }));

  // 上传的文件
  const myFiles = safeAll(files()).filter((f) => f.ownerId === id).map((f) => ({
    id: f.id,
    name: f.name || '',
    kind: f.kind || '',
    size: f.size || 0,
    createdAt: f.createdAt || '',
  }));

  return {
    generatedAt: new Date().toISOString(),
    note: '本资料包由平台管理端按用户 ID 汇总生成，数据未经删改。',
    profile,
    stats: {
      listings: myListings.length,
      comments: myComments.length,
      rooms: myRooms.length,
      messages: myMessages.length,
      reportsFiled: reportsFiled.length,
      reportsAgainst: reportsAgainst.length,
      files: myFiles.length,
    },
    listings: myListings,
    comments: myComments,
    rooms: myRooms,
    messages: myMessages,
    reportsFiled,
    reportsAgainst,
    files: myFiles,
  };
}

/* ------------------------------------------------------------------ */
/* 协查台账                                                            */
/*                                                                     */
/* 执法协助本身需要留痕：谁在什么时候、因什么事、调了什么、结果如何。      */
/* 这既是合规要求，也是平台自我保护 —— 证明每次数据调取都有据可查。       */
/* ------------------------------------------------------------------ */

function ledgerFile() {
  return path.join(DATA_DIR, 'regulator-ledger.jsonl');
}

/**
 * 记一条协查记录。
 * @param {object} o
 * @param {string} o.type    协查类型：user-dossier / export / takedown / ban / other
 * @param {string} o.target  调取对象（用户 ID / 时间范围 / 内容 ID）
 * @param {string} o.authority 提出单位（如「XX 市公安局网安支队」）
 * @param {string} o.caseNo  文号 / 事由编号
 * @param {string} o.reason  事由
 * @param {string} o.operator 平台经办人
 * @param {string} o.result  处理结果
 */
export function logLedger(o = {}) {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const rec = {
      id: `rg_${crypto.randomBytes(6).toString('hex')}`,
      ts: new Date().toISOString(),
      type: String(o.type || 'other'),
      target: String(o.target || '').slice(0, 200),
      authority: String(o.authority || '').slice(0, 100),
      caseNo: String(o.caseNo || '').slice(0, 100),
      reason: String(o.reason || '').slice(0, 500),
      operator: String(o.operator || '').slice(0, 60),
      result: String(o.result || '').slice(0, 500),
      status: String(o.status || '已提供'),
    };
    fs.appendFileSync(ledgerFile(), `${JSON.stringify(rec)}\n`, 'utf8');
    return rec;
  } catch (err) {
    console.warn('[regulator] 台账写入失败:', err.message);
    return null;
  }
}

/** 读协查台账 */
export function listLedger({ limit = 200, type = '' } = {}) {
  try {
    if (!fs.existsSync(ledgerFile())) return { total: 0, items: [] };
    let items = fs.readFileSync(ledgerFile(), 'utf8').split('\n').filter(Boolean).map((l) => {
      try { return JSON.parse(l); } catch { return null; }
    }).filter(Boolean);
    if (type) items = items.filter((r) => r.type === type);
    return { total: items.length, items: items.slice(-limit).reverse() };
  } catch {
    return { total: 0, items: [] };
  }
}

/**
 * 按时间范围导出业务数据（CSV）。
 * 用于监管要求的「某段时间内平台发布了什么」这类批量查询。
 */
export function exportRange({ from = '', to = '', kind = 'listings', limit = 5000 } = {}) {
  const t0 = from ? Date.parse(from) : 0;
  const t1 = to ? Date.parse(to) : Date.now() + 86400_000;
  const inRange = (ts) => {
    const t = Date.parse(ts || '');
    return Number.isFinite(t) && t >= t0 && t <= t1;
  };

  const sources = {
    listings: {
      col: listings(),
      cols: ['id', 'category', 'type', 'title', 'status', 'ownerId', 'link', 'sourceName', 'createdAt', 'publishedAt'],
    },
    users: {
      col: users(),
      cols: ['id', 'phone', 'nickname', 'company', 'city', 'status', 'verified', 'createdAt', 'lastLoginAt'],
    },
    feedbacks: {
      col: feedbacks(),
      cols: ['id', 'userId', 'userName', 'topics', 'text', 'status', 'feedId', 'toUserId', 'createdAt'],
    },
    messages: {
      col: messages(),
      cols: ['id', 'roomId', 'userId', 'authorName', 'type', 'text', 'at'],
    },
  };

  const src = sources[kind] || sources.listings;
  const timeKey = kind === 'messages' ? 'at' : 'createdAt';
  const items = safeAll(src.col).filter((r) => inRange(r[timeKey])).slice(0, limit);

  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""').slice(0, 2000)}"`;
  const lines = [src.cols.join(',')];
  for (const r of items) {
    lines.push(src.cols.map((c) => esc(Array.isArray(r[c]) ? r[c].join('/') : r[c])).join(','));
  }
  return {
    kind,
    from, to,
    count: items.length,
    csv: `\uFEFF${lines.join('\r\n')}`,
  };
}

/**
 * 平台可提供的能力清单（写申报材料时直接引用，避免每次都翻代码）。
 */
export function capabilities() {
  return {
    readOnly: [
      { name: '按用户调取全部关联数据', api: 'GET /api/admin/regulator/user/:id' },
      { name: '访问审计日志（按用户/时间/操作类型）', api: 'GET /api/admin/audit-logs' },
      { name: '审计日志 CSV 导出', api: 'GET /api/admin/audit-logs?format=csv' },
      { name: '日志留存天数核查', api: 'GET /api/admin/audit-logs/days' },
      { name: '违规内容台账', api: 'GET /api/admin/content-violations' },
      { name: '异常行为台账', api: 'GET /api/admin/anomaly-alerts' },
      { name: '举报/投诉工单', api: 'GET /api/admin/feedback' },
      { name: '按时间范围批量导出', api: 'GET /api/admin/regulator/export' },
      { name: '协查台账查询', api: 'GET /api/admin/regulator/ledger' },
    ],
    write: [
      { name: '内容下架', api: 'POST /api/admin/feeds/:id/takedown' },
      { name: '账号封禁 / 解封', api: 'POST /api/admin/users/:id/status' },
      { name: '举报工单回复 / 关闭', api: 'POST /api/admin/feedback/:id/reply' },
    ],
    note: '写操作均记录操作人与时间，可在访问审计日志中追溯。',
  };
}

export default { userDossier, logLedger, listLedger, exportRange, capabilities };
