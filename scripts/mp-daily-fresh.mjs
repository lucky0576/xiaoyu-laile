#!/usr/bin/env node
/**
 * 每日公众号内容 · 不重复 + 优先快到期
 *
 * 两条硬规则（用户 2026-12-20 要求）：
 *   1. **发过的永不再发**：用 data/mp-ledger.json 记台账，写过的一律排除
 *   2. **快到期的优先上**：信息默认 30 天到期下架，剩得越少越优先
 *      （7 天内 +20 / 3 天内 +45 / 1 天内 +70）
 *
 * 数据从线上接口取（不依赖本地库，本地库通常是旧的）。
 *
 * 用法：
 *   node scripts/mp-daily-fresh.mjs                    # 今天
 *   node scripts/mp-daily-fresh.mjs --date=2026-12-20
 *   node scripts/mp-daily-fresh.mjs --expiring=14      # 快到期窗口（天），0 关闭
 *   node scripts/mp-daily-fresh.mjs --max=24 --dry     # 只看会选哪些，不落盘不记台账
 *
 * 产出：data/mp-fresh/<日期>/（article.json / article.paste.html / cover.png / summary.md）
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.env.XYL_BASE || 'https://www.xiaoyulaile.icu').replace(/\/+$/, '');
const LEDGER = path.join(ROOT, 'data', 'mp-ledger.json');
const DAY = 86400000;

const argv = process.argv.slice(2);
const arg = (n, d = '') => {
  const hit = argv.find((a) => a === `--${n}` || a.startsWith(`--${n}=`));
  if (!hit) return d;
  const i = hit.indexOf('=');
  return i === -1 ? '1' : hit.slice(i + 1);
};
const DRY = argv.includes('--dry');

const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const date = arg('date') || today;
const MAX = Number(arg('max') || 24);
const EXPIRING = Number(arg('expiring') || 7);

/* ---------------- 台账 ---------------- */
async function readLedger() {
  try {
    const j = JSON.parse(await fs.readFile(LEDGER, 'utf8'));
    return { ids: Array.isArray(j.ids) ? j.ids : [], log: Array.isArray(j.log) ? j.log : [] };
  } catch {
    return { ids: [], log: [] };
  }
}
async function writeLedger(l) {
  await fs.mkdir(path.dirname(LEDGER), { recursive: true });
  await fs.writeFile(LEDGER, JSON.stringify(l, null, 2), 'utf8');
}

/* ---------------- 取材 ---------------- */
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clip = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};
const cityOf = (it) => it?.cities?.[0]?.name || '未注明地区';
function money(text) {
  let best = 0;
  for (const m of String(text || '').matchAll(/([\d]+(?:\.\d+)?)\s*(亿元|亿|万元|万)/g)) {
    const n = Number(m[1]);
    if (!Number.isFinite(n)) continue;
    best = Math.max(best, /亿/.test(m[2]) ? n * 10000 : n);
  }
  return best;
}
const fmtMoney = (w) => (!w ? '' : w >= 10000 ? `${(w / 10000).toFixed(2).replace(/\.?0+$/, '')} 亿元` : `${Math.round(w)} 万元`);

async function fetchPublished(limit = 600) {
  const out = [];
  for (let page = 1; page <= Math.ceil(limit / 100); page += 1) {
    const r = await fetch(`${BASE}/api/listings?status=published&sort=latest&pageSize=100&page=${page}`, {
      signal: AbortSignal.timeout(25000),
    });
    const j = await r.json();
    const items = j?.data?.items || [];
    if (!items.length) break;
    out.push(...items);
    if (items.length < 100) break;
  }
  return out;
}

/** 快到期加权：越临近到期越高 */
function expiringBonus(it, days) {
  if (!days) return { bonus: 0, left: null };
  const exp = Date.parse(it.expiresAt || '');
  if (!Number.isFinite(exp)) return { bonus: 0, left: null };
  const left = (exp - Date.now()) / DAY;
  if (left < 0 || left > days) return { bonus: 0, left };
  return { bonus: left <= 1 ? 70 : left <= 3 ? 45 : 20, left };
}

function score(it, dayStart, days) {
  let s = 0;
  const created = Date.parse(it.publishedAt || it.createdAt || '') || 0;
  if (created >= dayStart) s += 40;
  else if (created >= dayStart - DAY) s += 25;
  else if (created >= dayStart - 3 * DAY) s += 12;

  const { bonus } = expiringBonus(it, days);
  s += bonus;

  const blob = `${it.title || ''} ${it.summary || ''}`;
  const amt = money(blob);
  if (amt) s += Math.min(6 + Math.log10(amt + 1) * 4, 20);
  const rel = Number(it?.reliability?.score) || 0;
  s += rel / 10;
  if (/杭州/.test(cityOf(it))) s += 18;
  else if (/宁波|温州|绍兴|嘉兴|金华|台州|湖州|衢州|丽水|舟山/.test(cityOf(it))) s += 12;
  if (it.coverUrl) s += 4;
  return s;
}

/* ---------------- 排版 ---------------- */
const S = {
  wrap: 'max-width:677px;margin:0 auto;padding:0 4px;font-size:16px;line-height:1.8;color:#2b2b2b;letter-spacing:.4px;',
  kicker: 'font-size:13px;color:#8a8a8a;letter-spacing:1px;margin:0 0 10px;',
  lead: 'margin:0 0 18px;padding:12px 14px;background:#f7f8fa;border-radius:8px;font-size:15px;color:#444;',
  h2: 'margin:26px 0 12px;padding-left:10px;border-left:4px solid #1f6feb;font-size:17px;font-weight:700;color:#111;',
  card: 'margin:0 0 16px;padding:16px;border:1px solid #ececec;border-radius:12px;',
  h3: 'margin:0 0 10px;font-size:17px;font-weight:700;line-height:1.6;color:#111;',
  meta: 'margin:0 0 10px;font-size:13px;color:#8a8a8a;',
  p: 'margin:0 0 10px;font-size:15px;color:#444;',
  city: 'margin:18px 0 8px;font-size:14px;font-weight:700;color:#1f6feb;',
  item: 'margin:0 0 8px;padding-left:12px;font-size:15px;color:#333;',
  foot: 'margin:28px 0 0;padding-top:14px;border-top:1px solid #eee;font-size:13px;color:#8a8a8a;',
  soon: 'margin:0 0 8px;padding-left:12px;font-size:15px;color:#b45309;',
};

const shortTitle = (s, n) => {
  let t = String(s || '').replace(/^关于/, '').replace(/[\[【][^\]】]{0,40}[\]】]\s*$/, '').trim();
  t = t.replace(/(公开招标公告|招标公告|中标结果公告|采购公告|更正公告|成交公告|公示)\s*$/, '').replace(/的\s*$/, '');
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

function buildHtml({ date, headline, soon, briefs, stats }) {
  const groups = new Map();
  for (const b of briefs) {
    if (!groups.has(b.city)) groups.set(b.city, []);
    groups.get(b.city).push(b);
  }
  const briefHtml = [...groups.entries()]
    .map(([city, list]) => `<p style="${S.city}">${esc(city)}</p>\n    ${list
      .map((b) => `<p style="${S.item}">· ${esc(shortTitle(b.title, 42))}${b.amt ? ` <span style="color:#1f6feb;">${fmtMoney(b.amt)}</span>` : ''}</p>`)
      .join('\n    ')}`)
    .join('\n  ');

  const soonHtml = soon.length
    ? `<p style="${S.h2}">即将到期（抓紧联系）</p>
  ${soon.map((s) => `<p style="${S.soon}">· ${esc(shortTitle(s.title, 40))} <span style="color:#9a9a9a;">剩 ${s.leftDays} 天</span></p>`).join('\n  ')}
  <p style="${S.p}">以上信息快到期了，联系人还在平台上，趁早对接。</p>`
    : '';

  const amt = headline?.amt || 0;
  return `<section style="${S.wrap}">
  <p style="${S.kicker}">小鱼来了 · 每日精选｜${esc(date)}</p>
  <p style="${S.lead}">今天平台在架信息 ${stats.available} 条，这里挑 ${briefs.length + (headline ? 1 : 0)} 条没发过的；另有 ${soon.length} 条快到期，建议优先看。</p>

  <p style="${S.h2}">今日头条</p>
  <section style="${S.card}">
    <p style="${S.h3}">${esc(shortTitle(headline?.title || '今日精选', 60))}</p>
    <p style="${S.meta}">${esc(headline?.city || '')}${amt ? ` · ${fmtMoney(amt)}` : ''}${headline?.leftDays != null ? ` · 剩 ${headline.leftDays} 天` : ''}</p>
    <p style="${S.p}">${esc(clip(headline?.summary || '', 200))}</p>
  </section>

  ${soonHtml}

  <p style="${S.h2}">今日速览</p>
  ${briefHtml || `<p style="${S.p}">今日无更多条目。</p>`}

  <p style="${S.p}">完整列表与联系方式，点左下角「阅读原文」。</p>
  <p style="${S.foot}">数据来源：小鱼来了 AI 信息发布平台（${esc(BASE.replace(/^https?:\/\//, ''))}）<br>收录自各地公共资源交易网与政府采购网，仅供参考，以官方公告为准。</p>
</section>`;
}

/* ---------------- 主流程 ---------------- */
const ledger = await readLedger();
const usedIds = new Set(ledger.ids);

const all = await fetchPublished();
const now = Date.now();
const alive = all.filter((it) => {
  const exp = Date.parse(it.expiresAt || '');
  return !Number.isFinite(exp) || exp > now;
});
const fresh = alive.filter((it) => !usedIds.has(it.id));

const dayStart = Date.parse(`${date}T00:00:00+08:00`);
const ranked = fresh
  .map((it) => {
    const { bonus, left } = expiringBonus(it, EXPIRING);
    return {
      it,
      score: score(it, dayStart, EXPIRING),
      bonus,
      leftDays: Number.isFinite(left) ? Math.max(0, Math.ceil(left)) : null,
    };
  })
  .sort((a, b) => b.score - a.score);

const headline = ranked[0] || null;

// 快到期清单：独立列出，哪怕已经进了头条/速览
const soonList = ranked
  .filter((r) => r.bonus > 0 && r.leftDays != null)
  .filter((r) => r !== headline)
  .slice(0, 6)
  .map((r) => ({ title: r.it.title, leftDays: r.leftDays }));

// 速览：排除头条后按城市轮流取
const rest = ranked.filter((r) => r !== headline);
const byCity = new Map();
for (const r of rest) {
  const c = cityOf(r.it);
  if (!byCity.has(c)) byCity.set(c, []);
  byCity.get(c).push(r);
}
const ordered = [...byCity.entries()].sort((a, b) => (a[0] === '未注明地区' ? 1 : b[0] === '未注明地区' ? -1 : b[1].length - a[1].length));
const briefs = [];
let round = 0;
while (briefs.length < MAX) {
  let added = 0;
  for (const [city, list] of ordered) {
    if (briefs.length >= MAX) break;
    const r = list[round];
    if (!r) continue;
    briefs.push({ id: r.it.id, title: r.it.title, city, amt: money(`${r.it.title} ${r.it.summary || ''}`) });
    added += 1;
  }
  if (!added) break;
  round += 1;
}

if (!headline) {
  console.error(`没有可用信息（在架 ${alive.length} 条，全在台账里已发过）。`);
  console.error('要允许重复发，加 --allow-repeat（会忽略台账）。');
  process.exit(2);
}

const pickedIds = [headline.it.id, ...briefs.map((b) => b.id)];
const stats = { available: alive.length, alreadySent: alive.length - fresh.length, picked: pickedIds.length };

const html = buildHtml({
  date,
  headline: {
    title: headline.it.title,
    city: cityOf(headline.it),
    summary: headline.it.summary || '',
    amt: money(`${headline.it.title} ${headline.it.summary || ''}`),
    leftDays: headline.leftDays,
  },
  soon: soonList,
  briefs,
  stats,
});

const title = `每日精选｜${shortTitle(headline.it.title, 22)}，另 ${briefs.length} 条（${new Set(briefs.map((b) => b.city)).size} 城）`;
const digest = clip(
  `今日在架 ${alive.length} 条，挑 ${pickedIds.length} 条没发过的。头条：${shortTitle(headline.it.title, 26)}。另有 ${soonList.length} 条快到期。`,
  120,
);

const outDir = path.join(ROOT, 'data', 'mp-fresh', date);
const article = {
  date,
  generatedAt: new Date().toISOString(),
  title: title.slice(0, 64),
  digest,
  content_source_url: `${BASE}/#/list`,
  html,
  stats,
  pickedIds,
  soonList,
};

if (DRY) {
  console.log(`[dry] 在架 ${alive.length} 条，已发过 ${stats.alreadySent} 条，可选 ${fresh.length} 条`);
  console.log(`头条：${headline.it.title}${headline.leftDays != null ? `（剩 ${headline.leftDays} 天）` : ''}`);
  console.log(`快到期：${soonList.length} 条`);
  console.log(`速览：${briefs.length} 条（${new Set(briefs.map((b) => b.city)).size} 城）`);
  console.log(`标题：${title}`);
  process.exit(0);
}

await fs.mkdir(outDir, { recursive: true });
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

- 日期：${date}
- 在架 ${alive.length} 条 / 已发过 ${stats.alreadySent} 条 / 本次选 ${pickedIds.length} 条
- 快到期（${EXPIRING} 天内）：${soonList.length} 条
- 标题 ${title.length}/64　摘要 ${digest.length}/120
- 头条：${headline.it.title}${headline.leftDays != null ? `（剩 ${headline.leftDays} 天）` : ''}

## 快到期清单
${soonList.map((s) => `- ${s.title}（剩 ${s.leftDays} 天）`).join('\n') || '（无）'}

## 已记入台账
${pickedIds.length} 条，下次不会再被选中。
`,
  'utf8',
);

// 台账：只有真正生成成功才记账（--dry 不记）
if (!argv.includes('--no-ledger')) {
  ledger.ids.push(...pickedIds);
  ledger.log.push({ date, at: new Date().toISOString(), ids: pickedIds, title });
  await writeLedger(ledger);
}

console.log(`已生成：${path.relative(ROOT, outDir)}`);
console.log(`  在架 ${alive.length} / 已发过 ${stats.alreadySent} / 本次 ${pickedIds.length}`);
console.log(`  快到期 ${soonList.length} 条`);
console.log(`  标题 ${title.length}/64：${title}`);
console.log(`  台账累计 ${ledger.ids.length} 条（下次不再选）`);
console.log('\n下一步：生成封面 → 打开 article.paste.html 复制粘贴');
