#!/usr/bin/env node
/**
 * 【在服务器上运行】查询某个号今天/某天的草稿状态，输出 JSON 给编排脚本用
 *
 * 为什么需要它：
 * 2026-12-24 的 cron 因为「今天已有 1 条草稿（08:30）」而跳过，
 * 但那条是**别的来源**推的（标题没有「招投标｜」这类前缀）。
 * 只按「今天有没有草稿」判断，会把别人的稿当成自己的。
 *
 * 这里改成按**标题特征**认自己的稿子：
 *   自己的稿子标题一定以这些前缀开头：
 *     招投标｜ 政策｜ 项目｜ 招商｜ 供需｜ 活动｜ 科技｜ 赛事｜ 资讯｜ 主理人｜ 服务商｜
 *   且一条消息 8 篇。
 *
 * 用法：
 *   node scripts/mp-draft-status.mjs            # 服务号
 *   node scripts/mp-draft-status.mjs sub 2026-12-24
 * 输出：{"account":"sub","date":"2026-12-24","ours":[...],"others":[...],"ok":true}
 */

import fs from 'node:fs';

const PREFIX = /^(招投标|政策|项目|招商|供需|活动|科技|赛事|资讯|主理人|服务商|代理业务|关于小鱼来了|场景|大厂入驻|大厂与园区项目)｜/;
const account = process.argv[2] === 'service' ? 'service' : 'sub';
const date = process.argv[3] || new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);

const env = {};
for (const f of ['/opt/xiaoyu-laile/.secrets.env', '/opt/xiaoyu-laile/.env']) {
  try {
    for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
      if (m && env[m[1]] === undefined) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  } catch { /* 没有就算了 */ }
}

const KEYS = account === 'service'
  ? ['WECHAT_APP_ID', 'WECHAT_APP_SECRET']
  : ['WECHAT_SUB_APP_ID', 'WECHAT_SUB_APP_SECRET'];
const PRESET = { sub: 'wxe9a1951ac87f77bc', service: 'wx459bd0c44dac2d28' };
const appid = env[KEYS[0]] || PRESET[account];
const secret = env[KEYS[1]];

const out = { account, date, ours: [], others: [], ok: false, error: '' };

try {
  if (!secret) throw new Error(`缺 ${KEYS[1]}`);
  const tk = await (await fetch('https://api.weixin.qq.com/cgi-bin/stable_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant_type: 'client_credential', appid, secret, force_refresh: false }),
    signal: AbortSignal.timeout(20000),
  })).json();
  if (!tk.access_token) throw new Error(`token ${tk.errcode} ${tk.errmsg}`);

  const r = await (await fetch(`https://api.weixin.qq.com/cgi-bin/draft/batchget?access_token=${tk.access_token}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ offset: 0, count: 20, no_content: 1 }),
    signal: AbortSignal.timeout(25000),
  })).json();
  if (r.errcode) throw new Error(`batchget ${r.errcode} ${r.errmsg}`);

  for (const it of r.item || []) {
    const when = new Date((it.update_time || 0) * 1000 + 8 * 3600e3).toISOString().slice(0, 10);
    if (when !== date) continue;
    const news = (it.content && it.content.news_item) || [];
    const titles = news.map((a) => String(a.title || ''));
    const mine = titles.filter((t) => PREFIX.test(t)).length;
    const rec = {
      mediaId: it.media_id,
      count: news.length,
      time: new Date((it.update_time || 0) * 1000).toISOString(),
      firstTitle: titles[0] || '',
      prefixed: mine,
    };
    // 一条消息 8 篇 + 至少 5 篇带我们的前缀 → 认为是我们的稿
    if (news.length === 8 && mine >= 5) out.ours.push(rec);
    else out.others.push(rec);
  }
  out.ok = out.ours.length > 0;
} catch (e) {
  out.error = e.message || String(e);
}

console.log(JSON.stringify(out));
process.exit(0);
