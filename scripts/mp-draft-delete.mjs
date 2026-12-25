#!/usr/bin/env node
/**
 * 【在服务器上运行】按 media_id 精确删除一条草稿
 *
 * 只接受完整的 media_id，不做前缀匹配、不批量删。
 * 草稿删除不可恢复，所以刻意把用法做得「难误用」。
 *
 * 用法：
 *   node scripts/mp-draft-delete.mjs sub 4cvFyubaJ4sBRCikePfx-xxxxx
 */

import fs from 'node:fs';

const account = process.argv[2] === 'service' ? 'service' : 'sub';
const mediaId = process.argv[3];
if (!mediaId || mediaId.length < 20) {
  console.error('必须给完整 media_id：node mp-draft-delete.mjs sub 4cvFyuba...');
  process.exit(2);
}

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
if (!secret) { console.error(`缺 ${KEYS[1]}`); process.exit(1); }

const tk = await (await fetch('https://api.weixin.qq.com/cgi-bin/stable_token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ grant_type: 'client_credential', appid, secret, force_refresh: false }),
  signal: AbortSignal.timeout(20000),
})).json();
if (!tk.access_token) { console.error(`token 失败 ${tk.errcode} ${tk.errmsg}`); process.exit(1); }

const r = await (await fetch(`https://api.weixin.qq.com/cgi-bin/draft/delete?access_token=${tk.access_token}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ media_id: mediaId }),
  signal: AbortSignal.timeout(20000),
})).json();

if (r.errcode === 0) {
  console.log(`✓ 已删除草稿 ${mediaId}`);
  process.exit(0);
}
console.error(`✗ 删除失败 ${r.errcode} ${r.errmsg}`);
process.exit(1);
