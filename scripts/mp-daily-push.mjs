#!/usr/bin/env node
/**
 * 小鱼来了 · 每日速览 → 公众号草稿箱
 *
 * 做三件事：
 *   1. 用公众号 AppID/AppSecret 换 stable_token
 *   2. 把 cover.png 传成永久素材，拿 thumb_media_id
 *   3. draft/add 建草稿（标题、摘要、正文、阅读原文）
 *
 * 用法（建议在**服务器**上跑，因为要 IP 白名单 + 密钥）：
 *   WECHAT_APP_ID=... WECHAT_APP_SECRET=... node scripts/mp-daily-push.mjs --date-dir=data/mp/2026-12-01
 *   node scripts/mp-daily-push.mjs --date-dir=data/mp/2026-12-01 --dry   # 只打印将要发的 payload
 *
 * 前提：公众号要有「草稿箱 / 发布」接口权限（认证的订阅号或服务号）。
 * 未认证号调这些接口会返回 48001 api unauthorized —— 见 SKILL.md「权限」一节。
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const API = 'https://api.weixin.qq.com';
const argv = process.argv.slice(2);
const arg = (name, dflt = '') => {
  const hit = argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return dflt;
  const eq = hit.indexOf('=');
  return eq === -1 ? '1' : hit.slice(eq + 1);
};

const DRY = argv.includes('--dry') || arg('dry') === '1';
const DATE_DIR = path.resolve(arg('date-dir') || path.join('data', 'mp', new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)));
const AUTHOR = arg('author') || '小鱼来了';

const appId = process.env.WECHAT_APP_ID || '';
const appSecret = process.env.WECHAT_APP_SECRET || '';

async function post(url, body, { json = true } = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: json ? { 'Content-Type': 'application/json' } : {},
    body: json ? JSON.stringify(body) : body,
    signal: AbortSignal.timeout(30000),
  });
  return res.json();
}

async function token() {
  const d = await post(`${API}/cgi-bin/stable_token`, {
    grant_type: 'client_credential',
    appid: appId,
    secret: appSecret,
    force_refresh: false,
  });
  if (!d.access_token) {
    throw new Error(`换 token 失败：${d.errcode} ${d.errmsg}（检查 AppSecret 与服务器 IP 白名单）`);
  }
  return d.access_token;
}

/** 上传封面为永久素材，返回 media_id */
async function uploadCover(accessToken, file) {
  const buf = await fs.readFile(file);
  if (buf.length > 10 * 1024 * 1024) throw new Error(`封面太大：${buf.length}B（微信上限 10MB）`);
  const form = new FormData();
  form.append('media', new Blob([buf], { type: 'image/png' }), path.basename(file));
  const res = await fetch(`${API}/cgi-bin/material/add_material?access_token=${accessToken}&type=image`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(60000),
  });
  const d = await res.json();
  if (!d.media_id) throw new Error(`上传素材失败：${d.errcode} ${d.errmsg}`);
  return d.media_id;
}

async function main() {
  const article = JSON.parse(await fs.readFile(path.join(DATE_DIR, 'article.json'), 'utf8'));
  const coverPath = path.join(DATE_DIR, 'cover.png');

  const payload = {
    articles: [
      {
        title: article.title,
        author: AUTHOR,
        digest: article.digest,
        content: article.html,
        content_source_url: article.content_source_url,
        thumb_media_id: '<thumb_media_id>',
        need_open_comment: 0,
        only_fans_can_comment: 0,
      },
    ],
  };

  if (DRY) {
    console.log('标题：', article.title);
    console.log('摘要：', article.digest);
    console.log('阅读原文：', article.content_source_url);
    console.log('正文长度：', article.html.length, '字');
    console.log('封面：', coverPath);
    console.log('\ndraft/add 将提交：');
    console.log(JSON.stringify({ ...payload, articles: [{ ...payload.articles[0], content: article.html.slice(0, 120) + '…' }] }, null, 2));
    console.log('\n(--dry：没有真的调微信接口)');
    return;
  }

  if (!appId || !appSecret) {
    console.error('缺少 WECHAT_APP_ID / WECHAT_APP_SECRET。');
    console.error('这两个只在服务器 .env 里有：ssh 到服务器再跑，或在服务器上加一个管理接口。');
    process.exit(1);
  }

  const at = await token();
  console.log('token ok');
  const thumb = await uploadCover(at, coverPath);
  console.log('封面素材 media_id =', thumb);

  payload.articles[0].thumb_media_id = thumb;
  const d = await post(`${API}/cgi-bin/draft/add?access_token=${at}`, payload);
  if (!d.media_id) {
    console.error('建草稿失败：', d.errcode, d.errmsg);
    process.exit(1);
  }
  console.log('草稿已建：media_id =', d.media_id);
  console.log('去公众号后台「草稿箱」预览，确认后点「发表」。');
}

main().catch((e) => {
  console.error('失败：', e.message);
  process.exit(1);
});
