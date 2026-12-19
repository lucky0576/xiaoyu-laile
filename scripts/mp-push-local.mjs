#!/usr/bin/env node
/**
 * 本地出稿 → 推到公众号草稿箱（服务号 / 订阅号 / 两个都推）
 *
 * 为什么在本地跑：
 *   服务器上没有 Pillow，封面生成不了，草稿就建不出来。
 *   本地有 Pillow，画好封面后把图片(base64)+正文一起发过去，
 *   服务器只负责「上传素材 + 建草稿」，不再依赖任何 Python 库。
 *
 * 用法：
 *   node scripts/mp-push-local.mjs --date=2026-12-19                    # 服务号
 *   node scripts/mp-push-local.mjs --date=2026-12-19 --account=both     # 两个号各一份
 *   node scripts/mp-push-local.mjs --dir=data/mp-geo/2026-12-19         # 指定产物目录
 *   node scripts/mp-push-local.mjs --list-accounts                      # 看哪个号配好了
 *
 * 产物目录里需要有 article.json（title/digest/html/content_source_url）；
 * 有 cover.png 就一起传，没有就让服务器自己想办法。
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const argv = process.argv.slice(2);
const arg = (name, dflt = '') => {
  const hit = argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return dflt;
  const eq = hit.indexOf('=');
  return eq === -1 ? '1' : hit.slice(eq + 1);
};

const BASE = (process.env.XYL_BASE || 'https://www.xiaoyulaile.icu').replace(/\/+$/, '');

async function readSecrets() {
  const out = {};
  try {
    const txt = await fs.readFile(path.join(ROOT, '.secrets.env'), 'utf8');
    for (const line of txt.split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  } catch {
    /* 没有就用环境变量 */
  }
  return {
    account: process.env.XYL_ADMIN_ACCOUNT || out.XYL_ADMIN_ACCOUNT || '',
    password: process.env.XYL_ADMIN_PASSWORD || out.XYL_ADMIN_PASSWORD || '',
  };
}

async function api(pathname, { method = 'GET', body, token } = {}) {
  const res = await fetch(BASE + pathname, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(180000),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text: text.slice(0, 800) };
}

const sec = await readSecrets();
if (!sec.account || !sec.password) {
  console.error('缺少管理员账号：在 .secrets.env 里配 XYL_ADMIN_ACCOUNT / XYL_ADMIN_PASSWORD');
  process.exit(1);
}

const login = await api('/api/auth/login', { method: 'POST', body: { account: sec.account, password: sec.password } });
const token = login.json?.data?.token;
if (!token) {
  console.error('登录失败：', login.status, login.text);
  process.exit(1);
}

/* ---------- 只看账号状态 ---------- */
if (argv.includes('--list-accounts')) {
  const r = await api('/api/mp/accounts', { token });
  const list = r.json?.data?.accounts || [];
  console.log('公众号账号状态：');
  for (const a of list) {
    console.log(`  ${a.name.padEnd(4)} ${a.configured ? '✅ 已配置 ' + a.appIdMasked : '❌ 未配置'}`);
  }
  if (!list.length) console.log('  （接口还没上线，说明服务器是旧版本）', r.status, r.text.slice(0, 120));
  process.exit(0);
}

/* ---------- 准备文章与封面 ---------- */
const date = arg('date') || new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const dir = path.resolve(ROOT, arg('dir') || path.join('data', 'mp', date));

let article;
try {
  article = JSON.parse(await fs.readFile(path.join(dir, 'article.json'), 'utf8'));
} catch {
  console.error(`读不到 ${dir}/article.json —— 先出稿（node scripts/mp-geo-article.mjs 或 mp-daily-build.mjs）`);
  process.exit(1);
}

let coverBase64 = '';
for (const name of ['cover.png', 'cover.jpg']) {
  try {
    const buf = await fs.readFile(path.join(dir, name));
    if (buf.length > 10 * 1024 * 1024) {
      console.error(`封面超过 10MB（${(buf.length / 1024 / 1024).toFixed(1)}MB），微信会拒`);
      process.exit(1);
    }
    coverBase64 = buf.toString('base64');
    console.log(`封面：${name} ${(buf.length / 1024).toFixed(0)} KB`);
    break;
  } catch {
    /* 换下一个 */
  }
}
if (!coverBase64) console.log('封面：未找到（让服务器自己生成，可能因缺 Pillow 失败）');

const coverKey = arg('cover-key') || (dir.includes('mp-geo') ? `geo-${date}` : date);
const account = arg('account') || 'service';

console.log(`\n推送：${article.title}`);
console.log(`  目录：${dir}`);
console.log(`  账号：${account}（service=服务号 / sub=订阅号 / both=两个都推）`);
console.log(`  摘要：${(article.digest || '').slice(0, 50)}…`);
console.log(`  正文：${(article.html || '').length} 字符`);

const r = await api('/api/mp/push-draft', {
  method: 'POST',
  token,
  body: {
    article: {
      ...article,
      coverKey,
    },
    account,
    coverBase64,
  },
});

console.log(`\n结果：HTTP ${r.status}`);
if (r.status === 404) {
  console.log('接口不存在 —— 服务器还是旧版本，需要先部署（见 scripts/server-refresh.sh）');
  console.log(r.text);
  process.exit(1);
}

const d = r.json?.data || {};
if (r.json?.ok) {
  for (const x of d.results || []) {
    console.log(`  ${x.name}：${x.ok ? '✅ 草稿已建 media_id=' + x.mediaId : '❌ ' + (x.hint || x.error)}`);
  }
  if (d.coverFallback) console.log(`  ⚠ 用了通用封面（${d.coverFallbackReason}），记得在后台换掉`);
  console.log('\n去公众号后台「草稿箱」确认内容，确认无误再点发表。');
} else {
  console.log(r.json ? JSON.stringify(r.json, null, 1).slice(0, 900) : r.text);
  process.exit(1);
}
