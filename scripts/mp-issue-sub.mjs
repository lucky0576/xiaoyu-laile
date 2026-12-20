#!/usr/bin/env node
/**
 * 订阅号「本月精选」期：项目/合作 + 新闻 + 快截止招投标
 *
 * 和 mp-issue-daily.mjs 的区别：
 *   那个以「当天全部信息」为主；这个按用户 2026-12-20 的要求组版——
 *   ① 本月我发布的项目与合作（project/trade/event/subsidy/invest/contest，排除招投标）
 *   ② 今日新闻精选（/api/news）
 *   ③ 快到期的招投标（投标截止 ≤N 天，最紧迫放最前面）
 *   ④ 关注引导 + 往期精选 + 小鱼来了介绍
 *
 * 用法：
 *   node scripts/mp-issue-sub.mjs --date=2026-12-20 [--force] [--days=7] [--owner=use_xxx]
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.env.XYL_BASE || 'https://www.xiaoyulaile.icu').replace(/\/+$/, '');
const LEDGER = path.join(ROOT, 'data', 'mp-ledger.json');
const PUBLISHED = path.join(ROOT, 'data', 'mp-published.json');
const DAY = 86400000;

const argv = process.argv.slice(2);
const arg = (n, d = '') => {
  const hit = argv.find((a) => a === `--${n}` || a.startsWith(`--${n}=`));
  if (!hit) return d;
  const i = hit.indexOf('=');
  return i === -1 ? '1' : hit.slice(i + 1);
};
const DRY = argv.includes('--dry');
const FORCE = argv.includes('--force');
/*
 * 服务号内容暂时下线（用户 2026-12-20 要求：订阅号这期先不出现服务号）。
 * 以后要恢复，加 --with-service 即可，不用改代码。
 */
const WITH_SERVICE = argv.includes('--with-service');
const todayCn = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const date = arg('date') || todayCn;
const month = date.slice(0, 7);
const DAYS = Number(arg('days') || 7);

/* ---------------------------- 小工具 ---------------------------- */
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clip = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};
const cityOf = (x) => x?.cities?.[0]?.name || '';
const shortTitle = (s, n = 999) => {
  let t = String(s || '').replace(/^关于/, '').trim();
  // 去掉转载尾巴「[某代理公司]」「【来源】」——不用字符类写法，避免正则转义踩坑
  const openAscii = t.lastIndexOf('[');
  const openCjk = t.lastIndexOf('【');
  const at = Math.max(openAscii, openCjk);
  if (at > 4 && (t.endsWith(']') || t.endsWith('】'))) t = t.slice(0, at).trim();
  t = t.replace(/(公开招标公告|招标公告|中标结果公告|采购公告|更正公告|成交公告|候选人公示|结果公告|公示)\s*$/, '').replace(/的\s*$/, '');
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

async function getJson(p) {
  const r = await fetch(BASE + p, { signal: AbortSignal.timeout(30000) });
  const t = await r.text();
  try { return JSON.parse(t); } catch { return null; }
}

function deadlineLeft(x) {
  const raw = x?.bidding?.bidDeadline || '';
  if (!raw) return null;
  const t = Date.parse(String(raw).replace(/\//g, '-').replace(/\s+/, 'T'));
  return Number.isFinite(t) ? (t - Date.now()) / DAY : null;
}

/* ---------------------------- 台账 ---------------------------- */
async function readJson(p, f) {
  try { return JSON.parse(await fs.readFile(p, 'utf8')); } catch { return f; }
}
const ledger = await readJson(LEDGER, { ids: [], log: [] });
const published = await readJson(PUBLISHED, { service: [], sub: [] });

let effectiveIds = [...(ledger.ids || [])];
let effectiveLog = [...(ledger.log || [])];
if (FORCE) {
  const prev = effectiveLog.filter((x) => x.date === date);
  if (prev.length) {
    const others = new Set(effectiveLog.filter((x) => x.date !== date).flatMap((x) => x.ids || []));
    for (const id of new Set(prev.flatMap((x) => x.ids || []))) {
      if (!others.has(id)) effectiveIds = effectiveIds.filter((x) => x !== id);
    }
    effectiveLog = effectiveLog.filter((x) => x.date !== date);
    console.log(`[force] 释放 ${date} 上一版占用的条目`);
  }
}
const usedIds = new Set(effectiveIds);

/**
 * 标题质量闸门。
 * 实测有「广州市·融资｜【从链接导入的正文】（投资 / 410万元）」这种占位标题——
 * 是导入时没解析出真标题留下的，发出去像故障，直接不要。
 */
function badTitle(t) {
  const s = String(t || '').trim();
  if (s.length < 8) return true;
  if (/从链接导入|未命名|无标题|测试|占位|undefined|null/.test(s)) return true;
  // 只剩符号/数字的标题
  if (!/[\u4e00-\u9fa5]{4,}/.test(s)) return true;
  return false;
}

/* ---------------------------- 取材 ---------------------------- */
// 1) 本月「我发布」的非招投标内容
const OWNER = arg('owner') || '';
const NON_BIDDING = [
  ['project', '项目'],
  ['invest', '招商/投资'],
  ['trade', '供需'],
  ['event', '活动/服务'],
  ['tech', '科技成果'],
  ['subsidy', '政策补贴'],
  ['contest', '赛事'],
];
const monthly = [];
for (const [cat, label] of NON_BIDDING) {
  const q = OWNER ? `&ownerId=${encodeURIComponent(OWNER)}` : '';
  const d = await getJson(`/api/listings?status=published&category=${cat}&sort=latest&pageSize=100&page=1${q}`);
  const items = (d && d.data && d.data.items) || [];
  for (const x of items) {
    const p = String(x.publishedAt || x.createdAt || '');
    if (!p.startsWith(month)) continue;
    const exp = Date.parse(x.expiresAt || '');
    if (Number.isFinite(exp) && exp < Date.now()) continue;
    if (usedIds.has(x.id)) continue;
    if (badTitle(x.title)) continue;
    monthly.push({ it: x, label, cat });
  }
}

// 2) 今日新闻
const newsRaw = await getJson('/api/news?pageSize=40&page=1');
const newsItems = ((newsRaw && newsRaw.data && newsRaw.data.items) || []).filter((n) => {
  const p = String(n.publishedAt || n.createdAt || '');
  return p.startsWith(date.slice(0, 7)) && n.title;
});
const news = [];
for (const n of newsItems) {
  if (news.length >= 6) break;
  if (usedIds.has(n.id)) continue;
  if (badTitle(n.title)) continue;
  news.push(n);
}

// 3) 快截止招投标
const all = [];
for (let p = 1; p <= 8; p += 1) {
  const d = await getJson(`/api/listings?status=published&sort=latest&pageSize=100&page=${p}`);
  const items = (d && d.data && d.data.items) || [];
  all.push(...items);
  if (items.length < 100) break;
}
const closing = all
  .filter((x) => x.category === 'bidding')
  .map((x) => ({ it: x, left: deadlineLeft(x) }))
  .filter((r) => r.left != null && r.left >= 0 && r.left <= DAYS)
  .filter((r) => !usedIds.has(r.it.id))
  .sort((a, b) => a.left - b.left)
  .slice(0, 10);

/* 图片 */
const outDir = path.join(ROOT, 'data', 'mp-issue-sub', date);
const imgDir = path.join(outDir, 'images');
async function downloadCover(x, tag) {
  const raw = x.coverUrl || (x.cover && x.cover.url) || '';
  if (!raw) return cardImage(x.title || '', tag);
  const url = raw.startsWith('http') ? raw : BASE + raw;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) return '';
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 1024) return '';
    // 按真实扩展名落盘：gif 存成 .jpg 会变成坏图
    const ext = /\.png$/i.test(raw) ? 'png' : /\.gif$/i.test(raw) ? 'gif' : 'jpg';
    if (!DRY) {
      await fs.mkdir(imgDir, { recursive: true });
      await fs.writeFile(path.join(imgDir, `${tag}.${ext}`), buf);
    }
    return `images/${tag}.${ext}`;
  } catch {
    return cardImage(x.title || '', tag);
  }
}

/**
 * 没有封面的条目 → 画一张文字卡。
 * 新闻类平台不提供封面，没有图就成了整篇纯文字，用户要「含图文」。
 */
async function cardImage(title, tag, kicker = '小鱼来了 · 每日精选') {
  if (DRY) return '';
  const py = process.env.XYL_PYTHON
    || 'C:/Users/Administrator/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/python/python.exe';
  const script = path.join(ROOT, 'scripts', 'mp-item-card.py');
  const out = path.join(imgDir, `${tag}.png`);
  try {
    await fs.mkdir(imgDir, { recursive: true });
    await execFileAsync(py, ['-X', 'utf8', script, '--title', title, '--kicker', kicker, '--out', out], {
      cwd: ROOT,
      timeout: 60000,
      maxBuffer: 4 * 1024 * 1024,
    });
    await fs.access(out);
    return `images/${tag}.png`;
  } catch {
    return '';
  }
}

/* ---------------------------- 排版 ---------------------------- */
const S = {
  wrap: 'max-width:677px;margin:0 auto;padding:0 4px;font-size:16px;line-height:1.8;color:#2b2b2b;',
  follow: 'margin:0 0 16px;padding:14px 16px;background:linear-gradient(135deg,#1f6feb,#12a05b);border-radius:12px;',
  followT: 'margin:0 0 6px;font-size:17px;font-weight:700;color:#fff;',
  followD: 'margin:0;font-size:14px;line-height:1.75;color:#eaf2ff;',
  kicker: 'font-size:13px;color:#8a8a8a;letter-spacing:1px;margin:0 0 10px;',
  lead: 'margin:0 0 18px;padding:12px 14px;background:#f7f8fa;border-radius:8px;font-size:15px;color:#444;',
  h2: 'margin:28px 0 12px;padding-left:10px;border-left:4px solid #1f6feb;font-size:17px;font-weight:700;color:#111;',
  card: 'margin:0 0 16px;padding:16px;border:1px solid #ececec;border-radius:12px;',
  h3: 'margin:0 0 8px;font-size:16.5px;font-weight:700;line-height:1.6;color:#111;',
  meta: 'margin:0 0 8px;font-size:13px;color:#8a8a8a;line-height:1.7;',
  p: 'margin:0 0 10px;font-size:15px;color:#444;',
  img: 'display:block;width:100%;height:auto;border-radius:8px;margin:0 0 12px;',
  urgent: 'margin:0 0 10px;padding:12px 14px;background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;',
  urgentT: 'margin:0 0 8px;font-size:15px;font-weight:700;color:#c2410c;',
  urgentRow: 'margin:0 0 8px;font-size:14.5px;color:#333;line-height:1.7;',
  item: 'margin:0 0 8px;padding-left:12px;font-size:15px;color:#333;',
  past: 'margin:0 0 8px;padding-left:12px;font-size:14.5px;color:#1f6feb;',
  intro: 'margin:0 0 10px;padding:16px;background:#f6f9ff;border:1px solid #dbe6fb;border-radius:12px;',
  introT: 'margin:0 0 8px;font-size:16px;font-weight:700;color:#1f6feb;',
  introP: 'margin:0 0 8px;font-size:14.5px;color:#3d3d3d;line-height:1.8;',
  foot: 'margin:26px 0 0;padding-top:14px;border-top:1px solid #eee;font-size:12.5px;color:#9a9a9a;line-height:1.7;',
};

function followBlock() {
  return `<section style="${S.follow}">
  <p style="${S.followT}">👆 点上方「关注」，每天早上收一份精选产业信息</p>
  <p style="${S.followD}">
    小鱼来了每天整理两类内容：<strong>还在有效期内的项目与供需</strong>、
    <strong>快到期必须马上动手的招投标</strong>。<br>
    关注后每天早上收到一份，<strong>过期不发、发过的绝不重复</strong>。
  </p>
</section>`;
}

function closingBlock(rows) {
  if (!rows.length) return '';
  return `<p style="${S.h2}">⏰ ${DAYS} 天内投标截止</p>
  <section style="${S.urgent}">
    <p style="${S.urgentT}">错过就没了，要投就这几天</p>
    ${rows
      .map((r) => {
        const d = Math.max(1, Math.ceil(r.left));
        const dl = r.it.bidding?.bidDeadline || '';
        return `<p style="${S.urgentRow}">· <strong>${esc(shortTitle(r.it.title, 32))}</strong><br>
      <span style="color:#9a9a9a;">${esc(cityOf(r.it))}　截止 ${esc(String(dl).replace(/:\d{2}$/, ''))}　<strong style="color:#c2410c;">剩 ${d} 天</strong></span></p>`;
      })
      .join('')}
  </section>`;
}

function monthlyBlock(items) {
  if (!items.length) return '';
  const groups = new Map();
  for (const m of items) {
    if (!groups.has(m.label)) groups.set(m.label, []);
    groups.get(m.label).push(m);
  }
  const body = [...groups.entries()]
    .map(([label, list]) => `<p style="margin:16px 0 8px;font-size:14px;font-weight:700;color:#1f6feb;">${esc(label)}</p>
    ${list
      .slice(0, 4)
      .map((m) => {
        const amt = String(m.it.summary || '').match(/([\d.]+)\s*(亿|万)元?/);
        return `${m._img ? `<img src="${esc(m._img)}" style="${S.img}" alt="${esc(shortTitle(m.it.title, 24))}">` : ''}
      <p style="${S.item}">· ${esc(shortTitle(m.it.title, 40))}${amt ? ` <span style="color:#1f6feb;">${esc(amt[1] + amt[2])}</span>` : ''}</p>`;
      })
      .join('\n    ')}`)
    .join('\n  ');
  return `<p style="${S.h2}">📁 ${Number(month.slice(5))} 月项目与合作</p>
  <p style="${S.p}">本月平台上发布的项目、供需与政策，资质合适可以直接对接：</p>
  ${body}`;
}

function newsBlock(list) {
  if (!list.length) return '';
  return `<p style="${S.h2}">📰 今日行业新闻</p>
  ${list
    .map(
      (n) => `<section style="${S.card}">
    ${n._img ? `<img src="${esc(n._img)}" style="${S.img}" alt="${esc(clip(n.title, 24))}">` : ''}
    <p style="${S.h3}">${esc(clip(n.title, 60))}</p>
    ${n.summary ? `<p style="${S.p}">${esc(clip(n.summary, 120))}</p>` : ''}
    <p style="${S.meta}">${esc(n.sourceName || '')}${n.publishedAt ? ' · ' + esc(String(n.publishedAt).slice(0, 10)) : ''}</p>
  </section>`,
    )
    .join('\n  ')}`;
}

function pastBlock() {
  // 服务号暂时不出现；即使给了数据也不渲染
  if (!WITH_SERVICE) return '';
  const list = (published.service || []).slice(-5).reverse();
  if (!list.length) {
    return `<p style="${S.h2}">往期精选</p>
  <p style="${S.p}">服务号的深度内容正在整理，关注「小鱼来了AI产业平台」不迷路。</p>`;
  }
  return `<p style="${S.h2}">往期精选（服务号）</p>
  ${list.map((p) => `<p style="${S.past}">· ${esc(p.title)}</p>`).join('\n  ')}`;
}

function introBlock() {
  return `<p style="${S.h2}">关于小鱼来了</p>
  <section style="${S.intro}">
    <p style="${S.introT}">小鱼来了 · AI 产业信息平台</p>
    <p style="${S.introP}">把分散在各地公共资源交易网、政府采购网、园区与商协会的项目、招投标、政策、供需信息，用 AI 整理成<strong>能直接判断要不要跟</strong>的要点。</p>
    <p style="${S.introP}">
      ✅ 项目/供需/政策每日更新，AI 提取金额、地区、截止时间<br>
      ✅ 免费发布项目与需求<br>
      ✅ 招投标带投标截止倒计时，快到期单独提醒<br>
      ✅ 信息默认在架 30 天，过期自动下架
    </p>
    <p style="${S.introP}">网站：${esc(BASE.replace(/^https?:\/\//, ''))}　|　公众号：小鱼来了AI</p>
  </section>`;
}

/* 图片：给前 2 条月度内容 + 前 2 条新闻配图 */
const monthlyImgs = [];
for (let i = 0; i < Math.min(monthly.length, 3); i += 1) {
  monthlyImgs.push(DRY ? '' : await downloadCover(monthly[i].it, `m${i + 1}`));
}
const newsImgs = [];
for (let i = 0; i < Math.min(news.length, 3); i += 1) {
  newsImgs.push(DRY ? '' : await downloadCover(news[i], `n${i + 1}`));
}

const html = `<section style="${S.wrap}">
  ${followBlock()}
  <p style="${S.kicker}">小鱼来了 · 本月精选｜${esc(date)}</p>
  <p style="${S.lead}">这一期三块内容：<strong style="color:#c2410c;">${closing.length} 条 ${DAYS} 天内截止的招投标</strong>、
  <strong>${monthly.length} 条本月项目与合作</strong>、<strong>${news.length} 条今日行业新闻</strong>。
  都是没发过的。</p>

  ${closingBlock(closing)}

  ${monthlyBlock(monthly.map((m, i) => ({ ...m, _img: monthlyImgs[i] })))}

  ${newsBlock(news.map((n, i) => ({ ...n, _img: newsImgs[i] })))}

  ${pastBlock()}

  ${introBlock()}

  <p style="${S.foot}">数据来源：小鱼来了 AI 信息发布平台（${esc(BASE.replace(/^https?:\/\//, ''))}）；招投标信息收录自各地公共资源交易网与政府采购网，仅供参考，以官方公告为准。<br>
  本期共 ${closing.length + monthly.length + news.length} 条，已记入台账，后续不再重复推送。</p>
</section>`;

const title = `12月精选｜${closing.length} 条招投标即将截止，附本月项目与行业新闻`;
const digest = clip(
  `${Number(month.slice(5))} 月精选 · ${closing.length} 条招投标 ${DAYS} 天内截止 + ${monthly.length} 条本月项目与合作 + ${news.length} 条今日新闻。`,
  120,
);

if (DRY) {
  console.log('[dry] 快截止', closing.length, '| 本月项目', monthly.length, '| 新闻', news.length);
  monthly.forEach((m) => console.log('  [', m.label, ']', shortTitle(m.it.title, 40)));
  console.log('  标题:', title);
  process.exit(0);
}

await fs.mkdir(outDir, { recursive: true });
const article = {
  date, month,
  generatedAt: new Date().toISOString(),
  title: title.slice(0, 64),
  digest,
  content_source_url: `${BASE}/#/list`,
  html,
  stats: { closing: closing.length, monthly: monthly.length, news: news.length },
  pickedIds: [...monthly.map((m) => m.it.id), ...news.map((n) => n.id), ...closing.map((r) => r.it.id)],
};
await fs.writeFile(path.join(outDir, 'article.json'), JSON.stringify(article, null, 2), 'utf8');
await fs.writeFile(path.join(outDir, 'article.html'), html, 'utf8');
await fs.writeFile(
  path.join(outDir, 'article.paste.html'),
  `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>body{margin:0;padding:24px 0;background:#fff;}p{margin:0;}</style></head><body>
${html}
</body></html>`,
  'utf8',
);
await fs.writeFile(
  path.join(outDir, 'summary.md'),
  `# ${title}

- 日期：${date}（${month}）
- 快截止招投标（${DAYS} 天内）：${closing.length} 条
- 本月项目与合作：${monthly.length} 条
- 今日新闻：${news.length} 条
- 标题 ${title.length}/64　摘要 ${digest.length}/120

## 快截止
${closing.map((r) => `- 剩 ${Math.max(1, Math.ceil(r.left))} 天 · ${r.it.title}`).join('\n') || '（无）'}

## 本月项目与合作
${monthly.map((m) => `- [${m.label}] ${m.it.title}`).join('\n') || '（本月无）'}

## 今日新闻
${news.map((n) => `- ${n.title}`).join('\n') || '（无）'}
`,
  'utf8',
);

if (!argv.includes('--no-ledger')) {
  ledger.ids = [...new Set([...effectiveIds, ...article.pickedIds])];
  ledger.log = [...effectiveLog, { date, at: new Date().toISOString(), ids: article.pickedIds, title, kind: 'sub-monthly' }];
  await fs.mkdir(path.dirname(LEDGER), { recursive: true });
  await fs.writeFile(LEDGER, JSON.stringify(ledger, null, 2), 'utf8');
}

console.log(`已生成：${path.relative(ROOT, outDir)}`);
console.log(`  快截止 ${closing.length} · 本月项目 ${monthly.length} · 新闻 ${news.length}`);
console.log(`  标题 ${title.length}/64：${title}`);
