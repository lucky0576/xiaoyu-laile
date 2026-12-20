#!/usr/bin/env node
/**
 * 单条信息推一篇草稿（可覆盖标题）
 *
 * 用途：某条信息想单独发、或要改标题时用。正文仍然「原文照发」，
 * 与 scripts/mp-issue-8.mjs 保持同一套清理规则（只清页面导航，不删内容）。
 *
 * 用法：
 *   node scripts/mp-push-listing.mjs --id=l_xxx --account=sub
 *   node scripts/mp-push-listing.mjs --id=l_xxx --title="报名｜……" --account=sub
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.env.XYL_BASE || 'https://www.xiaoyulaile.icu').replace(/\/+$/, '');
const API = 'https://api.weixin.qq.com';
const PY = process.env.XYL_PYTHON
  || 'C:/Users/Administrator/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/python/python.exe';

const argv = process.argv.slice(2);
const arg = (n, d = '') => {
  const hit = argv.find((a) => a === `--${n}` || a.startsWith(`--${n}=`));
  if (!hit) return d;
  const i = hit.indexOf('=');
  return i === -1 ? '1' : hit.slice(i + 1);
};
const id = arg('id');
const account = arg('account', 'sub');
const titleOverride = arg('title');
if (!id) { console.error('缺 --id='); process.exit(1); }

const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clip = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};
const maskPhones = (s) => String(s || '').replace(/\b(1[3-9]\d)\d{4}(\d{4})\b/g, '$1****$2');

async function getJson(p) {
  const r = await fetch(BASE + p, { signal: AbortSignal.timeout(30000) });
  const t = await r.text();
  try { return JSON.parse(t); } catch { return null; }
}

const j = await getJson(`/api/listings/${encodeURIComponent(id)}`);
const x = (j && j.data && j.data.listing) || null;
if (!x) { console.error('取不到这条信息：', id); process.exit(1); }

/* 原文：先抓原页，失败用平台 text */
async function fetchSourceText(url) {
  if (!url || !/^https?:\/\//.test(url)) return '';
  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131' },
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) return '';
    let t = await r.text();
    t = t.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    t = t
      .replace(/当前时间[:：][^。]{0,60}?(星期[一二三四五六日]\s*\d{2}:\d{2}:\d{2})/g, ' ')
      .replace(/首页\s*>[^。]{0,180}?(招标公告|交易公告|采购公告|结果公告|中标公告|变更公告|征集)/g, ' ')
      .replace(/(?:首页|交易信息|主体资信|曝光台|下载专区|新闻动态|通知公告|政策法规|办事指南|返回列表|打印本页|关闭窗口|-->)/g, ' ')
      .replace(/([^\s，。；]{6,40})\s*>\s*\1/g, '$1')
      .replace(/[^\s，。；]{0,40}常见问题及解决办法[^\s。；]{0,20}/g, ' ')
      .replace(/\b20(?:1\d|2[0-3])-\d{2}-\d{2}\b/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    return t;
  } catch { return ''; }
}

function toParagraphs(raw, per = 160) {
  const t = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  const out = [];
  let buf = '';
  for (const s of t.split(/(?<=[。！？；])/)) {
    if (!s.trim()) continue;
    if ((buf + s).length > per && buf) { out.push(buf.trim()); buf = ''; }
    buf += s;
    while (buf.length > per * 3) { out.push(buf.slice(0, per * 2).trim()); buf = buf.slice(per * 2); }
  }
  if (buf.trim()) out.push(buf.trim());
  return out.map((p) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.9;color:#3d3d3d;">${esc(p)}</p>`).join('\n  ');
}

const srcText = await fetchSourceText(x.link || '');
/*
 * 正文取「最长的那个来源」，而不是「第一个非空的」。
 * 踩过的坑：mp.weixin.qq.com 的链接会返回「环境异常 / 请完成验证」拦截页（约 170 字），
 * 它比真正的内容先拿到，于是正文变成了拦截提示。
 */
const ANTI_BOT = /(环境异常|请完成验证|继续访问|去验证|该内容已被发布者删除|参数错误|访问过于频繁)/;
const candidates = [
  { from: '原文页', text: srcText },
  { from: '平台OCR', text: x.textFromFiles },
  { from: '平台正文', text: x.text },
  { from: '摘要', text: x.summary },
]
  .map((c) => ({ ...c, text: String(c.text || '').replace(/\s+/g, ' ').trim() }))
  .filter((c) => c.text && !ANTI_BOT.test(c.text));
candidates.sort((a, b) => b.text.length - a.text.length);
const chosen = candidates[0] || { from: '无', text: '' };
console.log(`  正文来源：${chosen.from}（${chosen.text.length} 字）`);
const body = maskPhones(chosen.text);

/* 封面：原图 → 裁 2.35:1；没有就画卡 */
const outDir = path.join(ROOT, 'data', 'mp-one', String(id));
const imgDir = path.join(outDir, 'images');
await fs.mkdir(imgDir, { recursive: true });
let cover = '';
const rawCover = x.coverUrl || (x.cover && x.cover.url) || '';
if (rawCover) {
  try {
    const r = await fetch(rawCover.startsWith('http') ? rawCover : BASE + rawCover, { signal: AbortSignal.timeout(20000) });
    if (r.ok) {
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > 1024) {
        const src = path.join(imgDir, 'src.bin');
        await fs.writeFile(src, buf);
        const dst = path.join(imgDir, 'cover.png');
        await execFileAsync(PY, ['-X', 'utf8', path.join(ROOT, 'scripts', 'mp-fit-cover.py'), '--in', src, '--out', dst],
          { cwd: ROOT, timeout: 60000, maxBuffer: 4e6 });
        await fs.rm(src, { force: true });
        await fs.access(dst);
        cover = 'images/cover.png';
      }
    }
  } catch { /* 画卡兜底 */ }
}
if (!cover) {
  const dst = path.join(imgDir, 'cover.png');
  const titleForCard = titleOverride || x.title || '小鱼来了';
  await execFileAsync(PY, ['-X', 'utf8', path.join(ROOT, 'scripts', 'mp-item-card.py'),
    '--title', String(titleForCard).slice(0, 30), '--kicker', x.categoryName || '小鱼来了', '--out', dst],
  { cwd: ROOT, timeout: 60000, maxBuffer: 4e6 });
  cover = 'images/cover.png';
}

const title = (titleOverride || x.title || '').slice(0, 64);
const digest = clip(
  [x.categoryName, (x.cities || [])[0]?.name, x.sourceName].filter(Boolean).join(' · ')
  || clip(x.summary || x.title || '', 100),
  120,
);

const html = `<section style="max-width:677px;margin:0 auto;padding:0 4px;font-size:16px;line-height:1.8;color:#2b2b2b;">
  <p style="margin:0 0 12px;padding:10px 14px;background:#eef5ff;border-left:3px solid #1f6feb;border-radius:8px;font-size:14px;font-weight:600;color:#1f6feb;line-height:1.6;">👆 关注小鱼来了，获取更多信息</p>
  <img src="${esc(cover)}" style="display:block;width:100%;height:auto;border-radius:10px;margin:0 0 14px;" alt="${esc(title)}">
  <p style="margin:24px 0 10px;padding-left:10px;border-left:4px solid #1f6feb;font-size:17px;font-weight:700;color:#111;">公告原文</p>
  ${toParagraphs(body) || `<p style="margin:0 0 12px;font-size:15px;color:#3d3d3d;">${esc(clip(x.summary || '', 400))}</p>`}
  ${x.link ? `<p style="margin:0 0 8px;font-size:13px;color:#8a8a8a;">原文出处：${esc(x.sourceName || '')}　${esc(x.link)}</p>` : ''}
  <p style="margin:0 0 12px;font-size:15px;color:#3d3d3d;">完整内容与联系方式，点左下角「阅读原文」查看。</p>
  <p style="margin:26px 0 0;padding-top:14px;border-top:1px solid #eee;font-size:12.5px;color:#9a9a9a;line-height:1.7;">
    来源：小鱼来了 AI 信息发布平台（${esc(BASE.replace(/^https?:\/\//, ''))}）<br>
    信息收录自公开渠道，仅供参考，以官方公告为准。</p>
</section>`;

/* 推草稿 */
const sec = {};
try {
  for (const line of (await fs.readFile(path.join(ROOT, '.secrets.env'), 'utf8')).split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) sec[m[1]] = m[2].trim();
  }
} catch { /* env */ }
const keys = account === 'service' ? ['WECHAT_APP_ID', 'WECHAT_APP_SECRET'] : ['WECHAT_SUB_APP_ID', 'WECHAT_SUB_APP_SECRET'];
const PRESET = { sub: 'wxe9a1951ac87f77bc', service: 'wx459bd0c44dac2d28' };
const appId = process.env[keys[0]] || sec[keys[0]] || PRESET[account];
const appSecret = process.env[keys[1]] || sec[keys[1]];

const tk = await (await fetch(`${API}/cgi-bin/stable_token`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ grant_type: 'client_credential', appid: appId, secret: appSecret, force_refresh: false }),
  signal: AbortSignal.timeout(20000),
})).json();
if (!tk.access_token) { console.error('换 token 失败', tk.errcode, tk.errmsg); process.exit(1); }

const buf = await fs.readFile(path.join(outDir, cover));
const form = new FormData();
form.append('media', new Blob([buf], { type: 'image/png' }), 'cover.png');
const mat = await (await fetch(`${API}/cgi-bin/material/add_material?access_token=${tk.access_token}&type=image`, {
  method: 'POST', body: form, signal: AbortSignal.timeout(60000),
})).json();
if (!mat.media_id) { console.error('封面上传失败', mat.errcode, mat.errmsg); process.exit(1); }

const d = await (await fetch(`${API}/cgi-bin/draft/add?access_token=${tk.access_token}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    articles: [{
      title,
      author: '小鱼来了',
      digest,
      content: html,
      content_source_url: `${BASE}/#/detail/${x.id}`,
      thumb_media_id: mat.media_id,
      need_open_comment: 0,
      only_fans_can_comment: 0,
    }],
  }),
  signal: AbortSignal.timeout(30000),
})).json();

if (!d.media_id) { console.error('建草稿失败', d.errcode, d.errmsg); process.exit(1); }
console.log(`✓ 草稿已建：${d.media_id}`);
console.log(`  标题：${title}`);
console.log(`  正文字数：${body.replace(/\s/g, '').length}`);
console.log(`  阅读原文：${BASE}/#/detail/${x.id}`);
