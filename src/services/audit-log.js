/**
 * 结构化访问审计日志
 *
 * 背景（2026-12，为公安安全评估第 2 项）：
 *   评估要求留存「用户账号、操作时间、操作类型、网络源地址和目标地址、
 *   网络源端口、客户端硬件特征」等日志信息。
 *
 * 分层设计（两层互补，各有各的用）：
 *   第一层 · 反向代理（Caddy）
 *     已经把源 IP / 源端口 / UA / 目标 host / URI / 方法 / 状态码 / 耗时
 *     写进 /var/log/caddy-xyll/access.log（JSON 格式）。
 *     但它**不知道请求是哪个登录用户发的**（user_id 恒为空）。
 *   第二层 · 应用层（本模块）
 *     补上 Caddy 拿不到的 **用户账号**，并记录**业务语义的操作类型**。
 *     同时把数据留在应用自己的目录里，便于按用户/时间检索与导出。
 *
 * 落盘：data/logs/access-YYYY-MM-DD.jsonl（每行一条 JSON，按天分文件）
 * 留存：KEEP_DAYS（默认 180 天，满足《网络安全法》第 21 条「不少于六个月」）
 *
 * 为什么用 JSONL 而不是 JSON 数组：
 *   日志是**只追加**的，不能每次写都读整个文件再全量重写（会很慢，
 *   且进程被杀时可能截断已有数据）。JSONL 追加一行就是一条，天然安全。
 */

import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../config.js';

/** 日志保留天数 */
export const KEEP_DAYS = 180;

/** 允许作为「业务操作类型」记录的路径前缀 */
const ACTION_RULES = [
  [/^\/api\/auth\/phone\/register$/, 'post', '注册账号'],
  [/^\/api\/auth\/sms\/send$/, 'post', '发送短信验证码'],
  [/^\/api\/auth\/login$/, 'post', '登录'],
  [/^\/api\/auth\/logout$/, 'post', '退出登录'],
  [/^\/api\/users\/me\/verification$/, 'post', '提交实名认证'],
  [/^\/api\/users\/me$/, 'patch', '修改个人资料'],
  [/^\/api\/listings$/, 'post', '发布信息'],
  [/^\/api\/listings\/[^/]+$/, 'patch', '修改信息'],
  [/^\/api\/listings\/[^/]+$/, 'delete', '删除信息'],
  [/^\/api\/listings\/[^/]+\/comments$/, 'post', '发表留言'],
  [/^\/api\/listings\/[^/]+\/register$/, 'post', '提交项目对接'],
  [/^\/api\/chat\/rooms$/, 'post', '创建群聊'],
  [/^\/api\/chat\/rooms\/[^/]+\/join$/, 'post', '加入群聊'],
  [/^\/api\/chat\/rooms\/[^/]+\/messages$/, 'post', '发送群消息'],
  [/^\/api\/feedback$/, 'post', '提交投诉举报'],
  [/^\/api\/admin\//, '*', '管理员操作'],
];

/** 把请求映射成业务操作类型 */
export function actionOf(method, path) {
  const m = String(method || '').toUpperCase();
  const p = String(path || '');
  for (const [re, want, label] of ACTION_RULES) {
    if (want !== '*' && want !== m.toLowerCase()) continue;
    if (re.test(p)) return label;
  }
  // 兜底：读操作统一记为「浏览」，写操作按 HTTP 方法记
  if (m === 'GET' || m === 'HEAD') return '浏览';
  return `写操作(${m})`;
}

function logsDir() {
  return path.join(DATA_DIR, 'logs');
}

function fileOf(dateStr) {
  return path.join(logsDir(), `access-${dateStr}.jsonl`);
}

function dayStr(d = new Date()) {
  // 服务器时区是 Asia/Shanghai，按本地日切分更符合运营直觉
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 10);
}

/** 确保日志目录存在（首次写入时惰性创建） */
function ensureDir() {
  const dir = logsDir();
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * 写入一条访问审计记录。
 * 失败只告警、绝不抛错 —— 日志写不进去不能影响正常请求。
 */
export function writeAccess(rec) {
  try {
    ensureDir();
    const line = `${JSON.stringify(rec)}\n`;
    fs.appendFileSync(fileOf(rec.ts_day || dayStr()), line, 'utf8');
  } catch (err) {
    console.warn('[audit-log] 写入失败:', err.message);
  }
}

/**
 * 组装一条标准记录。
 * 字段命名对齐评估要求的表述，便于申报时逐条对照。
 */
export function buildRecord({ req, user, status, ms }) {
  const now = new Date();
  return {
    // 操作时间（含时区偏移，避免跨时区解读歧义）
    ts: now.toISOString(),
    ts_day: dayStr(now),
    ts_epoch: now.getTime(),

    // 用户账号
    userId: (user && user.id) || '',
    userNickname: (user && user.nickname) || '',
    userPhone: (user && user.phoneDigits) || '',

    // 操作类型（业务语义）
    action: actionOf(req.method, req.path),
    method: req.method,

    // 网络源地址 / 源端口
    clientIp: req.headers['x-real-ip'] || req.headers['x-forwarded-for']?.split(',')[0]?.trim() || (req.socket?.remoteAddress || ''),
    clientPort: req.socket?.remotePort || '',

    // 目标地址
    host: req.headers.host || '',
    path: req.path,
    query: req.url && req.url.includes('?') ? req.url.slice(req.url.indexOf('?') + 1).slice(0, 300) : '',

    // 客户端硬件特征
    userAgent: String(req.headers['user-agent'] || '').slice(0, 400),
    referer: String(req.headers.referer || '').slice(0, 300),

    // 结果
    status: Number(status) || 0,
    durationMs: Number(ms) || 0,
  };
}

/**
 * 清理超过 KEEP_DAYS 的日志文件。
 * 由定时任务调用（服务启动时也调一次）。
 * @returns {number} 删除的文件数
 */
export function pruneLogs({ keepDays = KEEP_DAYS } = {}) {
  let removed = 0;
  try {
    const dir = logsDir();
    if (!fs.existsSync(dir)) return 0;
    const cutoff = new Date(Date.now() - keepDays * 86400000);
    const cutoffDay = dayStr(cutoff);
    for (const f of fs.readdirSync(dir)) {
      const m = /^access-(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(f);
      if (!m) continue;
      if (m[1] < cutoffDay) {
        fs.unlinkSync(path.join(dir, f));
        removed += 1;
      }
    }
  } catch (err) {
    console.warn('[audit-log] 清理失败:', err.message);
  }
  return removed;
}

/** 列出已有日志日期（倒序） */
export function listLogDates() {
  try {
    const dir = logsDir();
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir)
      .map((f) => /^access-(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(f)?.[1])
      .filter(Boolean)
      .sort()
      .reverse();
  } catch {
    return [];
  }
}

/**
 * 读取指定日期的日志（供管理员检索 / 配合监管导出）。
 * @param {object} o
 * @param {string} o.date      日期 YYYY-MM-DD，缺省取最近一天
 * @param {string} o.userId    只取该用户的记录
 * @param {string} o.action    只取该操作类型
 * @param {number} o.limit     最多返回条数
 * @param {boolean} o.fromEnd  从文件末尾往前取（默认 true，要最新的）
 */
export function readLogs({ date = '', userId = '', action = '', limit = 500, fromEnd = true } = {}) {
  const days = listLogDates();
  if (!days.length) return { date: '', items: [], total: 0, days: [] };
  const d = date && days.includes(date) ? date : days[0];
  const file = fileOf(d);
  if (!fs.existsSync(file)) return { date: d, items: [], total: 0, days };
  const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
  let items = lines.map((l) => {
    try { return JSON.parse(l); } catch { return null; }
  }).filter(Boolean);
  if (userId) items = items.filter((r) => r.userId === userId);
  if (action) items = items.filter((r) => r.action === action);
  const total = items.length;
  if (fromEnd) items = items.slice(-limit).reverse();
  else items = items.slice(0, limit);
  return { date: d, items, total, days };
}

export default { writeAccess, buildRecord, pruneLogs, readLogs, listLogDates, actionOf, KEEP_DAYS };
