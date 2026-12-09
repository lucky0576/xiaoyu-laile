/**
 * 异常行为监测
 *
 * 背景（2026-12，公安安全评估第 4 项）：
 *   评估要求「防范违法有害信息传播扩展、社会动员功能失控风险」。
 *   前面几轮已经把「单次行为的强度和门槛」收紧了（群需要加入码、
 *   群有 200 人上限、建群需实名、私聊有日限额）。
 *   但**频次是另一回事**：一个实名用户也能在一小时内建 50 个群、
 *   发 200 条信息、拉 500 个人 —— 这不是单次违规，是「规模化动员」，
 *   必须单独盯。
 *
 * 两层设计：
 *   硬限（block）  超阈值直接拒绝，用 _util.js 的 rateLimit（内存滑动窗口）
 *   软告警（alert） 有异常特征但不阻断，写台账供人工研判
 *                   —— 阻断会误伤正常业务，告警不会
 *
 * 为什么软告警不阻断：
 *   规模化行为和正常经营行为在低频区间是重叠的（一个活跃的招商中介
 *   一天发 30 条信息完全正常）。所以低频放行、只在明显异常时告警，
 *   由人来判断，而不是机器一刀切。
 */

import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../config.js';

/** 各类行为的软告警阈值（窗口内超过就告警，不阻断） */
export const THRESHOLDS = {
  // 注册：同一 IP 一小时
  register_ip: { windowMs: 3600_000, limit: 5, label: '同 IP 高频注册' },
  // 发布信息：同一用户一小时
  listing_user: { windowMs: 3600_000, limit: 20, label: '高频发布信息' },
  // 建群：同一用户一天
  group_user: { windowMs: 86400_000, limit: 5, label: '高频建群' },
  // 拉人（邀请）：同一用户一小时
  invite_user: { windowMs: 3600_000, limit: 50, label: '高频拉人' },
  // 私聊发起：同一用户一天
  direct_user: { windowMs: 86400_000, limit: 20, label: '高频发起私聊' },
  // 留言：同一用户一小时
  comment_user: { windowMs: 3600_000, limit: 30, label: '高频留言' },
};

/** 内存滑动窗口：[key] -> [timestamp,...] */
const buckets = new Map();

function nowTs() {
  return Date.now();
}

/**
 * 记一次行为并判断是否超过软告警阈值。
 * @param {string} kind  行为类型（THRESHOLDS 的键）
 * @param {string} who   主体标识（用户 id 或 IP）
 * @returns {{count:number, alert:boolean, limit:number, label:string}}
 */
export function note(kind, who) {
  const t = THRESHOLDS[kind];
  if (!t) return { count: 0, alert: false, limit: 0, label: '' };
  const key = `${kind}:${who}`;
  const cutoff = nowTs() - t.windowMs;
  const arr = (buckets.get(key) || []).filter((ts) => ts > cutoff);
  arr.push(nowTs());
  buckets.set(key, arr);
  return {
    count: arr.length,
    alert: arr.length > t.limit,
    limit: t.limit,
    label: t.label,
  };
}

/** 清掉过期的桶，避免内存无限增长（由定时任务调用） */
export function sweep() {
  const maxWindow = Math.max(...Object.values(THRESHOLDS).map((t) => t.windowMs));
  const cutoff = nowTs() - maxWindow;
  let removed = 0;
  for (const [key, arr] of buckets) {
    const keep = arr.filter((ts) => ts > cutoff);
    if (keep.length) buckets.set(key, keep);
    else { buckets.delete(key); removed += 1; }
  }
  return removed;
}

/**
 * 写异常告警台账。
 * 与内容违规台账分开存，因为二者的研判口径不同
 * （违规是「这条内容有问题」，异常是「这个人的行为模式有问题」）。
 */
export function alert(o = {}) {
  try {
    const rec = {
      id: `an_${Math.random().toString(16).slice(2, 10)}`,
      ts: new Date().toISOString(),
      kind: String(o.kind || ''),
      label: String(o.label || ''),
      who: String(o.who || ''),
      userId: String(o.userId || ''),
      userNickname: String(o.userNickname || ''),
      count: Number(o.count || 0),
      limit: Number(o.limit || 0),
      ip: String(o.ip || ''),
      refId: String(o.refId || ''),
      handled: '待人工研判',
    };
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.appendFileSync(path.join(DATA_DIR, 'anomaly.jsonl'), JSON.stringify(rec) + '\n', 'utf8');
    console.warn(`[anomaly] ${rec.label} — ${rec.userNickname || rec.userId || rec.who} (${rec.count}/${rec.limit})`);
    return rec;
  } catch (err) {
    console.warn('[anomaly] 台账写入失败:', err.message);
    return null;
  }
}

/** 读异常台账（管理员用） */
export function listAlerts({ limit = 200, kind = '' } = {}) {
  try {
    const f = path.join(DATA_DIR, 'anomaly.jsonl');
    if (!fs.existsSync(f)) return { total: 0, items: [] };
    let items = fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => {
      try { return JSON.parse(l); } catch { return null; }
    }).filter(Boolean);
    if (kind) items = items.filter((r) => r.kind === kind);
    return { total: items.length, items: items.slice(-limit).reverse() };
  } catch {
    return { total: 0, items: [] };
  }
}

export default { note, alert, sweep, listAlerts, THRESHOLDS };
