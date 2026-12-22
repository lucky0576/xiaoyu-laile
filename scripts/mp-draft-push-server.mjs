#!/usr/bin/env node
/**
 * 【在服务器上运行】把一批文章一次性推进公众号草稿箱（多图文）
 *
 * 为什么要在服务器上跑：
 *   微信接口要求调用方 IP 在白名单里。办公网/家宽的出口 IP 天天变，
 *   只有服务器 IP（110.40.188.37）是长期加白的。
 *
 * 它做三件事：
 *   ① 把正文里的 <img src="images/x.png"> 上传到微信（media/uploadimg），
 *      换成 mmbiz.qpic.cn 的地址 —— 不换的话草稿里图片是坏的
 *   ② 把封面图上传成永久素材，拿 thumb_media_id
 *   ③ draft/add 一次建出「一条消息 · N 篇」
 *
 * 用法（服务器上）：
 *   node mp-draft-push-server.mjs --bundle=/tmp/draft-8 --account=sub
 *   node mp-draft-push-server.mjs --bundle=/tmp/draft-8 --account=sub --dry
 *
 * bundle 目录结构（本地 mp-push-8 的产物直接就是）：
 *   articles.json   { articles: [ { title, digest, html, content_source_url, cover } ] }
 *   images/*.png
 *
 * 凭据查找顺序：环境变量 → /opt/xiaoyu-laile/.secrets.env → /opt/xiaoyu-laile/.env
 */

import fs from 'node:fs/promises';
import path from 'node:path';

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
const bundle = path.resolve(arg('bundle', './draft-8'));

/* ---------------- 凭据 ---------------- */
const KEYS = account === 'service'
  ? ['WECHAT_APP_ID', 'WECHAT_APP_SECRET']
  : ['WECHAT_SUB_APP_ID', 'WECHAT_SUB_APP_SECRET'];
const PRESET = { sub: 'wxe9a1951ac87f77bc', service: 'wx459bd0c44dac2d28' };

async function readEnvFile(p) {
  const out = {};
  try {
    for (const line of (await fs.readFile(p, 'utf8')).split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
      if (m) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  } catch { /* 没有就算了 */ }
  return out;
}

// 服务器上是 /opt/xiaoyu-laile；本地调试时用仓库根的 .secrets.env
const here = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const env = {
  ...(await readEnvFile('/opt/xiaoyu-laile/.secrets.env')),
  ...(await readEnvFile('/opt/xiaoyu-laile/.env')),
  ...(await readEnvFile(path.join(here, '.secrets.env'))),
  ...process.env,
};
const appId = env[KEYS[0]] || PRESET[account] || '';
const appSecret = env[KEYS[1]] || '';
if (!appId || !appSecret) {
  console.error(`缺凭据：${KEYS.join(' / ')}`);
  console.error('可以临时这样跑：WECHAT_SUB_APP_ID=xx WECHAT_SUB_APP_SECRET=yy node mp-draft-push-server.mjs …');
  process.exit(1);
}

/* ---------------- 读包 ---------------- */
const payload = JSON.parse(await fs.readFile(path.join(bundle, 'articles.json'), 'utf8'));
const list = payload.articles || [];
if (!list.length) { console.error('articles.json 里没有文章'); process.exit(1); }
if (list.length > 8) { console.error(`微信一条群发最多 8 篇，现在是 ${list.length} 篇`); process.exit(1); }

console.log(`目标：${account === 'service' ? '服务号' : '订阅号'}｜共 ${list.length} 篇｜bundle ${bundle}`);
list.forEach((a, i) => console.log(`  ${i + 1}. ${a.title}  (${a.title.length}/64)  封面 ${a.cover || '无'}`));
if (DRY) { console.log('\n(--dry：未调用微信接口)'); process.exit(0); }

/* ---------------- ① token ---------------- */
const tk = await (await fetch(`${API}/cgi-bin/stable_token`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ grant_type: 'client_credential', appid: appId, secret: appSecret, force_refresh: false }),
  signal: AbortSignal.timeout(20000),
})).json();
if (!tk.access_token) {
  console.error(`✗ 换 token 失败：${tk.errcode} ${tk.errmsg}`);
  if (tk.errcode === 40164) console.error('  → 这台服务器的 IP 不在公众号白名单里');
  process.exit(1);
}
console.log('① token ✓');

/* ---------------- ② 上传正文图 + 封面 ---------------- */
const mimeOf = (p) => (/\.jpe?g$/i.test(p) ? 'image/jpeg' : /\.gif$/i.test(p) ? 'image/gif' : 'image/png');

/** 上传正文图片，返回微信可用的 url */
async function uploadInline(file, token) {
  const buf = await fs.readFile(file);
  const form = new FormData();
  form.append('media', new Blob([buf], { type: mimeOf(file) }), path.basename(file));
  const r = await (await fetch(`${API}/cgi-bin/media/uploadimg?access_token=${token}`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(60000),
  })).json();
  if (!r.url) throw new Error(`uploadimg 失败 ${r.errcode} ${r.errmsg}`);
  return r.url;
}

/** 上传封面，返回 thumb_media_id */
async function uploadCover(file, token) {
  const buf = await fs.readFile(file);
  const form = new FormData();
  form.append('media', new Blob([buf], { type: mimeOf(file) }), path.basename(file));
  const r = await (await fetch(`${API}/cgi-bin/material/add_material?access_token=${token}&type=image`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(60000),
  })).json();
  if (!r.media_id) throw new Error(`add_material 失败 ${r.errcode} ${r.errmsg}`);
  return r.media_id;
}

const articles = [];
const urlCache = new Map();

for (let i = 0; i < list.length; i += 1) {
  const a = list[i];
  let html = String(a.html || '');

  // 正文内所有本地图片 → 微信地址（同一张图只传一次）
  const srcs = [...html.matchAll(/src="(images\/[^"]+)"/g)].map((m) => m[1]);
  for (const rel of new Set(srcs)) {
    let url = urlCache.get(rel);
    if (!url) {
      const file = path.join(bundle, rel);
      try {
        url = await uploadInline(file, tk.access_token);
        urlCache.set(rel, url);
      } catch (e) {
        console.error(`  ✗ 第 ${i + 1} 篇图片上传失败 ${rel}：${e.message}`);
        url = '';
      }
    }
    if (url) html = html.split(`src="${rel}"`).join(`src="${url}"`);
    else html = html.split(`src="${rel}"`).join('src=""');
  }

  let thumb = '';
  if (a.cover) {
    try {
      thumb = await uploadCover(path.join(bundle, a.cover), tk.access_token);
    } catch (e) {
      console.error(`  ✗ 第 ${i + 1} 篇封面失败：${e.message}`);
      process.exit(1);
    }
  }
  if (!thumb) { console.error(`  ✗ 第 ${i + 1} 篇没有封面，微信不接受`); process.exit(1); }

  console.log(`  ${i + 1}. 图 ${srcs.length} 张 · 封面 ✓ ${String(thumb).slice(0, 16)}…`);
  articles.push({
    title: String(a.title).slice(0, 64),
    author: a.author || '小鱼来了',
    digest: String(a.digest || '').slice(0, 120),
    content: html,
    content_source_url: a.content_source_url || '',
    thumb_media_id: thumb,
    need_open_comment: 0,
    only_fans_can_comment: 0,
  });
}
console.log('② 图片与封面 ✓');

/* ---------------- ③ 建草稿 ---------------- */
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
console.log(`  一条消息含 ${articles.length} 篇，去公众号后台「草稿箱」预览。`);
