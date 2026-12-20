#!/usr/bin/env node
/**
 * 一次推 8 篇（公众号多图文）到草稿箱
 *
 * 微信规则：一条群发最多 8 篇；每篇都要有自己的封面（thumb_media_id）。
 * 本脚本读 scripts/mp-issue-8.mjs 产出的 articles.json，逐篇上传封面，
 * 然后一次 draft/add 建出「1 条消息 · N 篇」。
 *
 * 用法：
 *   node scripts/mp-push-8.mjs --dir=data/mp-8/2026-12-20 --account=sub [--dry]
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
const DRY = argv.includes('--dry');
const account = arg('account', 'sub');
const dir = path.resolve(ROOT, arg('dir') || path.join('data', 'mp-8', new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10)));

/* 凭据 */
const sec = {};
try {
  for (const line of (await fs.readFile(path.join(ROOT, '.secrets.env'), 'utf8')).split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) sec[m[1]] = m[2].trim();
  }
} catch { /* 用环境变量 */ }

const keys = account === 'service' ? ['WECHAT_APP_ID', 'WECHAT_APP_SECRET'] : ['WECHAT_SUB_APP_ID', 'WECHAT_SUB_APP_SECRET'];
const PRESET = { sub: 'wxe9a1951ac87f77bc', service: 'wx459bd0c44dac2d28' };
const appId = process.env[keys[0]] || sec[keys[0]] || PRESET[account] || '';
const appSecret = process.env[keys[1]] || sec[keys[1]] || '';
if (!appId || !appSecret) {
  console.error(`缺少凭据：${keys.join(' / ')}（写进 .secrets.env 或环境变量）`);
  process.exit(1);
}

const payload = JSON.parse(await fs.readFile(path.join(dir, 'articles.json'), 'utf8'));
const list = payload.articles || [];
if (!list.length) {
  console.error('articles.json 里没有文章');
  process.exit(1);
}
if (list.length > 8) {
  console.error(`微信一条群发最多 8 篇，现在是 ${list.length} 篇`);
  process.exit(1);
}

console.log(`目标：${account === 'service' ? '服务号' : '订阅号'}  共 ${list.length} 篇`);
list.forEach((a, i) => console.log(`  ${i + 1}. ${a.title}  (${a.title.length}/64)  封面 ${a.cover || '无'}`));

if (DRY) {
  console.log('\n(--dry：未调用微信接口)');
  process.exit(0);
}

/* ① token */
const tk = await (await fetch(`${API}/cgi-bin/stable_token`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ grant_type: 'client_credential', appid: appId, secret: appSecret, force_refresh: false }),
  signal: AbortSignal.timeout(20000),
})).json();
if (!tk.access_token) {
  console.error(`✗ 换 token 失败：${tk.errcode} ${tk.errmsg}`);
  process.exit(1);
}
console.log('\n① token ✓');

/* ② 逐篇上传封面 */
const articles = [];
for (let i = 0; i < list.length; i += 1) {
  const a = list[i];
  if (!a.cover) {
    console.error(`  ✗ 第 ${i + 1} 篇没有封面，微信不接受无封面文章`);
    process.exit(1);
  }
  const p = path.join(dir, a.cover);
  let buf;
  try {
    buf = await fs.readFile(p);
  } catch {
    console.error(`  ✗ 找不到封面文件 ${p}`);
    process.exit(1);
  }
  const isJpg = /\.jpe?g$/i.test(a.cover);
  const isGif = /\.gif$/i.test(a.cover);
  const form = new FormData();
  form.append('media', new Blob([buf], { type: isGif ? 'image/gif' : isJpg ? 'image/jpeg' : 'image/png' }), path.basename(p));
  const r = await (await fetch(`${API}/cgi-bin/material/add_material?access_token=${tk.access_token}&type=image`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(60000),
  })).json();
  if (!r.media_id) {
    console.error(`  ✗ 第 ${i + 1} 篇封面上传失败：${r.errcode} ${r.errmsg}`);
    process.exit(1);
  }
  console.log(`  ${i + 1}. 封面 ✓ ${String(r.media_id).slice(0, 18)}…`);
  articles.push({
    title: String(a.title).slice(0, 64),
    author: '小鱼来了',
    digest: String(a.digest || '').slice(0, 120),
    content: a.html,
    content_source_url: a.content_source_url || '',
    thumb_media_id: r.media_id,
    need_open_comment: 0,
    only_fans_can_comment: 0,
  });
}

/* ③ 一次建草稿（1 条消息 · N 篇） */
console.log('② 建草稿…');
const d = await (await fetch(`${API}/cgi-bin/draft/add?access_token=${tk.access_token}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ articles }),
  signal: AbortSignal.timeout(40000),
})).json();

if (!d.media_id) {
  const hints = {
    48001: '该号没有草稿接口权限（多为未认证主体）',
    40007: 'thumb_media_id 无效',
    45003: '标题超长或含非法字符',
    45004: '摘要超长',
    45110: '作者名过长（上限 8 字节）',
  };
  console.error(`✗ 建草稿失败：${d.errcode} ${d.errmsg}`);
  console.error(`  → ${hints[d.errcode] || '见微信文档'}`);
  process.exit(1);
}

console.log(`✓ 草稿已建：media_id=${d.media_id}`);
console.log(`  一条消息含 ${articles.length} 篇，去公众号后台「草稿箱」预览确认。`);
