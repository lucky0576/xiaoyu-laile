#!/usr/bin/env node
/**
 * 【在服务器上运行】把草稿真正「发出去」
 *
 * 微信有两条完全不同的路，别混：
 *
 *  ① freepublish/submit  ——「发表」
 *     内容进「发表记录」，粉丝能在公众号历史里看到、能搜到、能被收录。
 *     **不消耗群发次数**，也不会主动推到粉丝会话。
 *
 *  ② message/mass/sendall ——「群发」
 *     主动推到粉丝会话（就是大家熟悉的"收到公众号推送"）。
 *     消耗次数：订阅号 1 次/天、服务号 4 次/月；一个月发错一次就少一次。
 *
 * 默认用 ①（安全、无次数限制）；要真推送加 --mode=mass。
 *
 * 用法：
 *   node scripts/mp-publish.mjs --account=sub                 # 发表今天的
 *   node scripts/mp-publish.mjs --account=sub --date=2026-12-26
 *   node scripts/mp-publish.mjs --account=service --mode=mass # 群发
 *   node scripts/mp-publish.mjs --account=sub --dry           # 只检查不提交
 */

import fs from 'node:fs';

const API = 'https://api.weixin.qq.com';
const OUR_PREFIX = /^(招投标|政策|项目|招商|供需|活动|科技|赛事|资讯|主理人|服务商|代理业务|关于小鱼来了|场景|大厂入驻|大厂与园区项目)｜/;

const argv = process.argv.slice(2);
const arg = (n, d = '') => {
  const hit = argv.find((a) => a === `--${n}` || a.startsWith(`--${n}=`));
  if (!hit) return d;
  const i = hit.indexOf('=');
  return i === -1 ? '1' : hit.slice(i + 1);
};
const has = (n) => argv.includes(`--${n}`);

const account = arg('account', 'sub') === 'service' ? 'service' : 'sub';
const date = arg('date') || new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const mode = arg('mode', 'freepublish') === 'mass' ? 'mass' : 'freepublish';
const dry = has('dry');

const env = {};
for (const f of ['/opt/xiaoyu-laile/.secrets.env', '/opt/xiaoyu-laile/.env']) {
  try {
    for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
      if (m && env[m[1]] === undefined) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  } catch { /* 忽略 */ }
}
const KEYS = account === 'service'
  ? ['WECHAT_APP_ID', 'WECHAT_APP_SECRET']
  : ['WECHAT_SUB_APP_ID', 'WECHAT_SUB_APP_SECRET'];
const PRESET = { sub: 'wxe9a1951ac87f77bc', service: 'wx459bd0c44dac2d28' };
const appid = env[KEYS[0]] || PRESET[account];
const secret = env[KEYS[1]];
if (!secret) { console.error(`✗ 缺 ${KEYS[1]}`); process.exit(1); }

const log = (...a) => console.log(`[${new Date().toISOString()}]`, ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ① token */
const tk = await (await fetch(`${API}/cgi-bin/stable_token`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ grant_type: 'client_credential', appid, secret, force_refresh: false }),
  signal: AbortSignal.timeout(20000),
})).json();
if (!tk.access_token) { console.error(`✗ token 失败 ${tk.errcode} ${tk.errmsg}`); process.exit(1); }

/* ② 找今天「我们自己的」草稿 */
const list = await (await fetch(`${API}/cgi-bin/draft/batchget?access_token=${tk.access_token}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ offset: 0, count: 20, no_content: 1 }),
  signal: AbortSignal.timeout(25000),
})).json();
if (list.errcode) { console.error(`✗ 读草稿失败 ${list.errcode} ${list.errmsg}`); process.exit(1); }

const candidates = [];
for (const it of list.item || []) {
  const d = new Date((it.update_time || 0) * 1000 + 8 * 3600e3).toISOString().slice(0, 10);
  if (d !== date) continue;
  const news = (it.content && it.content.news_item) || [];
  const prefixed = news.filter((a) => OUR_PREFIX.test(String(a.title || ''))).length;
  if (news.length === 8 && prefixed >= 5) {
    candidates.push({ mediaId: it.media_id, count: news.length, time: it.update_time, first: news[0].title });
  }
}
candidates.sort((a, b) => b.time - a.time);

if (!candidates.length) {
  log(`✗ ${date} 的${account === 'service' ? '服务号' : '订阅号'}草稿里没有本系统的稿，先推草稿再来`);
  process.exit(2);
}
const target = candidates[0];
log(`目标：${account === 'service' ? '服务号' : '订阅号'}｜${date}｜${target.count} 篇｜${target.first.slice(0, 26)}`);
log(`media_id=${target.mediaId}`);
log(`方式：${mode === 'mass' ? '群发（推送到粉丝会话，消耗次数）' : '发表（不消耗群发次数）'}`);

if (dry) { log('(--dry：未提交)'); process.exit(0); }

/* ③ 发起 */
if (mode === 'freepublish') {
  const r = await (await fetch(`${API}/cgi-bin/freepublish/submit?access_token=${tk.access_token}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ media_id: target.mediaId }),
    signal: AbortSignal.timeout(30000),
  })).json();
  if (r.errcode) {
    console.error(`✗ 发表失败 ${r.errcode} ${r.errmsg}`);
    if (r.errcode === 48001) console.error('  → 该号没有「发布」接口权限（多为未认证主体）');
    if (r.errcode === 40007) console.error('  → media_id 无效');
    process.exit(1);
  }
  log(`✓ 已提交发表 publish_id=${r.publish_id}`);
  // 轮询结果
  for (let i = 0; i < 12; i += 1) {
    await sleep(5000);
    const g = await (await fetch(`${API}/cgi-bin/freepublish/get?access_token=${tk.access_token}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ publish_id: r.publish_id }),
      signal: AbortSignal.timeout(20000),
    })).json();
    const st = g.publish_status;
    const txt = { 0: '成功', 1: '发布中', 2: '原创失败', 3: '常规失败', 4: '平台审核不通过', 5: '成功后用户删除', 6: '审核不通过' }[st] || `状态${st}`;
    log(`  第 ${i + 1} 次查询：${txt}`);
    if (st === 0) {
      const ids = (g.article_detail && g.article_detail.item) || [];
      ids.forEach((a, idx) => log(`  ${idx + 1}. article_id=${a.article_id}`));
      log('✓ 发表完成，去公众号「发表记录」看');
      process.exit(0);
    }
    if (st !== 1) { log('✗ 未成功，去看公众号后台提示'); process.exit(1); }
  }
  log('…仍在发布中，稍后到后台确认');
  process.exit(0);
}

/* 群发 */
const r = await (await fetch(`${API}/cgi-bin/message/mass/sendall?access_token=${tk.access_token}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    filter: { is_to_all: true },
    mpnews: { media_id: target.mediaId },
    msgtype: 'mpnews',
    send_ignore_reprint: 0,
  }),
  signal: AbortSignal.timeout(30000),
})).json();
if (r.errcode) {
  console.error(`✗ 群发失败 ${r.errcode} ${r.errmsg}`);
  const hints = {
    45009: '群发次数用完了（订阅号 1 次/天、服务号 4 次/月）',
    48001: '该号没有群发接口权限（多为未认证）',
    45028: '该号已被限制群发能力',
  };
  if (hints[r.errcode]) console.error(`  → ${hints[r.errcode]}`);
  process.exit(1);
}
log(`✓ 群发已提交 msg_id=${r.msg_id}（注意：群发消耗当月次数）`);
