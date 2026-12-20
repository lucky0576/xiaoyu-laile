#!/usr/bin/env node
/**
 * 公众号草稿箱工具（带删除保护）
 *
 * 为什么要有这个：2026-12-20 我用「删掉除最新以外全部」的逻辑清理草稿，
 * 误删了用户在公众号后台**手工建的另一条草稿**。草稿删除不可恢复。
 * 所以这里把规则写死：
 *   · 默认只列，不删
 *   · 删除必须显式给 --delete=<media_id>
 *   · --delete-old-from=<articles.json> 只删「标题集合与本次生成完全一致」的旧草稿，
 *     任何一条对不上就整体拒绝 —— 宁可留垃圾，不删别人的东西
 *
 * 用法：
 *   node scripts/mp-drafts.mjs
 *   node scripts/mp-drafts.mjs --delete=4cvF...            # 精确删一条
 *   node scripts/mp-drafts.mjs --delete-old-from=data/mp-8/2026-12-20/articles.json
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://api.weixin.qq.com';
const argv = process.argv.slice(2);
const arg = (n, d = '') => {
  const hit = argv.find((a) => a === `--${n}` || a.startsWith(`--${n}=`));
  if (!hit) return d;
  const i = hit.indexOf('=');
  return i === -1 ? '1' : hit.slice(i + 1);
};
const account = arg('account', 'sub');

const sec = {};
try {
  for (const line of (await fs.readFile(path.join(ROOT, '.secrets.env'), 'utf8')).split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) sec[m[1]] = m[2].trim();
  }
} catch { /* 环境变量 */ }
const keys = account === 'service' ? ['WECHAT_APP_ID', 'WECHAT_APP_SECRET'] : ['WECHAT_SUB_APP_ID', 'WECHAT_SUB_APP_SECRET'];
const PRESET = { sub: 'wxe9a1951ac87f77bc', service: 'wx459bd0c44dac2d28' };
const appId = process.env[keys[0]] || sec[keys[0]] || PRESET[account];
const appSecret = process.env[keys[1]] || sec[keys[1]];

const tk = await (await fetch(`${API}/cgi-bin/stable_token`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ grant_type: 'client_credential', appid: appId, secret: appSecret, force_refresh: false }),
  signal: AbortSignal.timeout(20000),
})).json();
if (!tk.access_token) { console.error('换 token 失败', tk.errcode, tk.errmsg); process.exit(1); }

async function listDrafts() {
  const r = await (await fetch(`${API}/cgi-bin/draft/batchget?access_token=${tk.access_token}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ offset: 0, count: 20, no_content: 1 }),
    signal: AbortSignal.timeout(25000),
  })).json();
  return (r.item || []).map((it) => ({
    mediaId: it.media_id,
    time: it.update_time,
    titles: ((it.content && it.content.news_item) || []).map((a) => String(a.title || '')),
  })).sort((a, b) => b.time - a.time);
}

const drafts = await listDrafts();
console.log(`草稿 ${drafts.length} 条（新的在前）：`);
drafts.forEach((d, i) => {
  console.log(`  ${i + 1}. ${new Date(d.time * 1000).toLocaleString('zh-CN')}  ${d.titles.length} 篇`);
  d.titles.slice(0, 3).forEach((t) => console.log(`       ${t}`));
  if (d.titles.length > 3) console.log(`       … 另 ${d.titles.length - 3} 篇`);
  console.log(`       media_id ${d.mediaId}`);
});

const only = arg('delete');
const from = arg('delete-old-from');

async function del(mediaId) {
  const r = await (await fetch(`${API}/cgi-bin/draft/delete?access_token=${tk.access_token}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ media_id: mediaId }),
    signal: AbortSignal.timeout(20000),
  })).json();
  return r.errcode === 0;
}

if (only) {
  const ok = await del(only);
  console.log(ok ? `已删除 ${only}` : `删除失败 ${only}`);
  process.exit(ok ? 0 : 1);
}

if (from) {
  const payload = JSON.parse(await fs.readFile(path.resolve(ROOT, from), 'utf8'));
  const mine = new Set((payload.articles || []).map((a) => String(a.title || '')));
  const latest = drafts[0];
  const candidates = drafts.slice(1).filter((d) => {
    if (!d.titles.length) return false;
    // 标题集合必须完全一致：少一篇、多一篇、改一个字都不删
    if (d.titles.length !== mine.size) return false;
    return d.titles.every((t) => mine.has(t));
  });

  console.log(`\n匹配「本次生成」的旧草稿 ${candidates.length} 条（未匹配的一律不动）`);
  if (!candidates.length) {
    console.log('没有可安全删除的旧草稿。');
    process.exit(0);
  }
  for (const c of candidates) {
    const ok = await del(c.mediaId);
    console.log(`  ${ok ? '已删' : '失败'} ${new Date(c.time * 1000).toLocaleString('zh-CN')} ${c.titles.length} 篇`);
  }
  console.log(`\n保留最新一条：${latest.titles[0] || '(无)'}`);
}
