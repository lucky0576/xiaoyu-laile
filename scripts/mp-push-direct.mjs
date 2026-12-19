#!/usr/bin/env node
/**
 * 直连微信接口把文章推进草稿箱（不经过平台服务器）
 *
 * 什么时候用这个：
 *   平台服务器还没部署新版 / 服务器缺 Pillow / 只想快速把某天的稿子放进草稿箱确认。
 *   它在本地就完成「传封面 → 建草稿」，只要能连 api.weixin.qq.com 就行。
 *
 * 前置：
 *   · 该公众号的 AppID/AppSecret 可用
 *   · **本机公网 IP 必须在公众号的 IP 白名单里**，否则报 40164
 *
 * 用法：
 *   node scripts/mp-push-direct.mjs --dir=data/mp-geo/2026-12-19 --account=sub
 *   node scripts/mp-push-direct.mjs --dir=data/mp/2026-12-18 --account=sub --dry
 *
 * 密钥来源（按优先级）：
 *   环境变量 WECHAT_SUB_APP_ID / WECHAT_SUB_APP_SECRET，
 *   或仓库根目录 .secrets.env 里的同名键（该文件已在 .gitignore 里）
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
const dir = path.resolve(ROOT, arg('dir') || '');

async function readSecrets() {
  const out = {};
  try {
    const txt = await fs.readFile(path.join(ROOT, '.secrets.env'), 'utf8');
    for (const line of txt.split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  } catch {
    /* 没有就只看环境变量 */
  }
  return out;
}

const sec = await readSecrets();
const keyFor = account === 'service'
  ? ['WECHAT_APP_ID', 'WECHAT_APP_SECRET']
  : ['WECHAT_SUB_APP_ID', 'WECHAT_SUB_APP_SECRET'];

// 订阅号 AppID 已知（公开标识），缺 Secret 时用预置值兜底
const PRESET_APP_ID = { sub: 'wxe9a1951ac87f77bc', service: '' };

const appId = process.env[keyFor[0]] || sec[keyFor[0]] || PRESET_APP_ID[account] || '';
const appSecret = process.env[keyFor[1]] || sec[keyFor[1]] || '';

if (!appId || !appSecret) {
  console.error(`缺少凭据：${keyFor.join(' / ')}`);
  console.error('把它加进 .secrets.env（已被 gitignore），或先 export 成环境变量。');
  process.exit(1);
}
if (!dir) {
  console.error('缺少 --dir=（例如 data/mp-geo/2026-12-19）');
  process.exit(1);
}

let article = null;
try {
  article = JSON.parse(await fs.readFile(path.join(dir, 'article.json'), 'utf8'));
} catch {
  article = null;
}

if (!article?.html) {
  console.error(`${dir}/article.json 里没有 html 正文`);
  process.exit(1);
}

let coverBuf = null;
let coverName = '';
for (const n of ['cover.png', 'cover.jpg']) {
  try {
    coverBuf = await fs.readFile(path.join(dir, n));
    coverName = n;
    break;
  } catch {
    /* 继续找 */
  }
}

console.log(`目标：${account === 'service' ? '服务号' : '订阅号'}  appId=${appId.slice(0, 6)}****`);
console.log(`文章：${article.title}`);
console.log(`  摘要 ${(article.digest || '').length} 字 / 正文 ${article.html.length} 字符`);
console.log(`  封面 ${coverBuf ? `${coverName} ${(coverBuf.length / 1024).toFixed(0)} KB` : '缺失（草稿必须有封面）'}`);
console.log(`  原文链接 ${article.content_source_url || '(无)'}`);

if (DRY) {
  console.log('\n(--dry：没有调用微信接口)');
  process.exit(0);
}
if (!coverBuf) {
  console.error('没有封面，微信不接受无封面草稿。先跑 scripts/mp-daily-cover.py 生成。');
  process.exit(1);
}

/* ---------- 1. 换 token ---------- */
console.log('\n① 换 access_token…');
const tr = await fetch(`${API}/cgi-bin/stable_token`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ grant_type: 'client_credential', appid: appId, secret: appSecret, force_refresh: false }),
  signal: AbortSignal.timeout(20000),
});
const tj = await tr.json();
if (!tj.access_token) {
  const hints = {
    40164: '本机公网 IP 不在该公众号的 IP 白名单里（后台 → 设置与开发 → 基本配置 → IP 白名单）',
    40001: 'AppSecret 不正确（或与这个 AppID 不配对）',
    40013: 'AppID 不存在',
    40125: 'AppSecret 无效，去后台重置',
  };
  console.error(`   ✗ ${tj.errcode} ${tj.errmsg}`);
  console.error(`   → ${hints[tj.errcode] || '见微信文档'}`);
  process.exit(1);
}
const token = tj.access_token;
console.log('   ✓ token 已获取');

/* ---------- 2. 封面传永久素材 ---------- */
console.log('② 上传封面素材…');
const form = new FormData();
const isJpg = coverName.endsWith('.jpg');
form.append('media', new Blob([coverBuf], { type: isJpg ? 'image/jpeg' : 'image/png' }), coverName);
const mr = await fetch(`${API}/cgi-bin/material/add_material?access_token=${token}&type=image`, {
  method: 'POST',
  body: form,
  signal: AbortSignal.timeout(60000),
});
const mj = await mr.json();
if (!mj.media_id) {
  console.error(`   ✗ ${mj.errcode} ${mj.errmsg}`);
  process.exit(1);
}
console.log(`   ✓ thumb_media_id=${String(mj.media_id).slice(0, 24)}…`);

/* ---------- 3. 建草稿 ---------- */
console.log('③ 建草稿…');
const payload = {
  articles: [{
    title: String(article.title || '').slice(0, 64),
    author: '小鱼来了',
    digest: String(article.digest || '').slice(0, 120),
    content: article.html,
    content_source_url: article.content_source_url || '',
    thumb_media_id: mj.media_id,
    need_open_comment: 0,
    only_fans_can_comment: 0,
  }],
};
const dr = await fetch(`${API}/cgi-bin/draft/add?access_token=${token}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload),
  signal: AbortSignal.timeout(30000),
});
const dj = await dr.json();
if (!dj.media_id) {
  const hints = {
    48001: '这个号没有草稿接口权限 —— 多见于**个人主体未认证的订阅号**，不是配置错',
    40007: 'thumb_media_id 无效（封面没传成功）',
    53404: '账号被限制使用该接口',
  };
  console.error(`   ✗ ${dj.errcode} ${dj.errmsg}`);
  console.error(`   → ${hints[dj.errcode] || '见微信文档'}`);
  process.exit(1);
}
console.log(`   ✓ 草稿已建 media_id=${dj.media_id}`);
console.log('\n去公众号后台「草稿箱」确认内容，确认无误再点发表。');
