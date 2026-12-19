#!/usr/bin/env node
/**
 * 把「一期 8 篇」推进公众号草稿箱（一次 draft/add 建一篇多图文消息）。
 *
 * 用法：
 *   node scripts/mp-push-issue.mjs --dir=data/mp-issues/sub-2026-12-19 --account=sub [--dry]
 *
 * 凭据：环境变量 WECHAT_SUB_APP_ID/SECRET（订阅号）或 WECHAT_APP_ID/SECRET（服务号），
 *       或仓库根 .secrets.env（已 gitignore）。
 *
 * 流程：逐篇传封面（永久素材）→ 一次 draft/add 提交 articles 数组（最多 8 条）→ 建草稿。
 * 发表仍然留给人到公众号后台点。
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
const account = (arg('account', 'sub') || 'sub').toLowerCase();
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
    /* 没有 .secrets.env 就用环境变量 */
  }
  return out;
}

const sec = await readSecrets();
const keys = account === 'service'
  ? ['WECHAT_APP_ID', 'WECHAT_APP_SECRET']
  : ['WECHAT_SUB_APP_ID', 'WECHAT_SUB_APP_SECRET'];
const appId = process.env[keys[0]] || sec[keys[0]] || '';
const appSecret = process.env[keys[1]] || sec[keys[1]] || '';
if (!appId || !appSecret) {
  console.error(`  缺少凭据：${keys.join(' / ')}（不需要的话忽略这一条）`);
  process.exit(1);
}
if (!dir) {
  console.error('  缺少 --dir=（例：data/mp-issues/sub-2026-12-19）');
  process.exit(1);
}

let issue = null;
try {
  issue = JSON.parse(await fs.readFile(path.join(dir, 'issue.json'), 'utf8'));
} catch {
  issue = null;
}
const arts = (issue && issue.articles) || [];
if (!arts.length || !arts[0].html) {
  console.error(`  ${dir}/issue.json 里没有 articles/html`);
  process.exit(1);
}
if (arts.length > 8) {
  console.error(`  微信一期最多 8 篇（当前 ${arts.length} 篇）`);
  process.exit(1);
}

console.log(`  目标：${account === 'service' ? '服务号' : '订阅号'}  appId=${appId.slice(0, 6)}****`);
console.log(`  期号：${issue.date || ''}  共 ${arts.length} 篇`);
arts.forEach((a, i) => console.log(`   ${i + 1}. ${String(a.title).slice(0, 52)} -> ${a.content_source_url || '(无)'}`));

if (DRY) {
  console.log('\n  (--dry：没有调用微信接口)');
  process.exit(0);
}

/* ---------- 1. token ---------- */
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
    40164: '服务器公网 IP 不在该公众号 IP 白名单',
    40001: 'AppSecret 不正确',
    40125: 'AppSecret 无效',
    40013: 'AppID 不存在',
  };
  console.error(`   ✗ ${tj.errcode} ${tj.errmsg}\n   → ${hints[tj.errcode] || ''}`);
  process.exit(1);
}
const token = tj.access_token;
console.log('   ✓ token 已获取');

/* ---------- 2. 逐篇上传封面 → 组装 articles ---------- */
const payloadArticles = [];
for (let i = 0; i < arts.length; i += 1) {
  const a = arts[i];
  const coverPath = path.join(dir, `a${i + 1}`, 'cover.png');
  let coverBuf = null;
  try {
    coverBuf = await fs.readFile(coverPath);
  } catch {
    /* 没有单独封面就找 issue 同目录 cover.png */
    try {
      coverBuf = await fs.readFile(path.join(dir, 'cover.png'));
    } catch {
      coverBuf = null;
    }
  }
  if (!coverBuf) {
    console.error(`   ✗ 缺少封面：${coverPath}`);
    process.exit(1);
  }
  console.log(`② 上传封面 a${i + 1}…`);
  const form = new FormData();
  form.append('media', new Blob([coverBuf], { type: 'image/png' }), `a${i + 1}.png`);
  const mr = await fetch(`${API}/cgi-bin/material/add_material?access_token=${token}&type=image`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(60000),
  });
  const mj = await mr.json();
  if (!mj.media_id) {
    console.error(`   ✗ 封面 a${i + 1} 上传失败：${mj.errcode} ${mj.errmsg}`);
    process.exit(1);
  }
  payloadArticles.push({
    title: String(a.title || '').slice(0, 64),
    author: '小鱼来了',
    digest: String(a.digest || '').slice(0, 120),
    content: a.html,
    content_source_url: a.content_source_url || '',
    thumb_media_id: mj.media_id,
    need_open_comment: 0,
    only_fans_can_comment: 0,
  });
}

/* ---------- 3. 一次 draft/add 建多图文草稿 ---------- */
console.log('③ 建草稿（8 篇多图文）…');
const dr = await fetch(`${API}/cgi-bin/draft/add?access_token=${token}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ articles: payloadArticles }),
  signal: AbortSignal.timeout(30000),
});
const dj = await dr.json();
if (!dj.media_id) {
  const hints = {
    48001: '这个号没有草稿接口权限（多为未认证）',
    40007: 'thumb_media_id 无效',
    53404: '账号被限制使用该接口',
  };
  console.error(`   ✗ ${dj.errcode} ${dj.errmsg}\n   → ${hints[dj.errcode] || ''}`);
  process.exit(1);
}
console.log(`   ✓ 草稿已建 media_id=${dj.media_id}`);
console.log('\n去公众号后台「草稿箱」确认内容，确认无误再点发表。');
