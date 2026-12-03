#!/usr/bin/env node
/**
 * 小鱼来了 · 每日信息 → 公众号汇总图文（生成器）
 *
 * 作用：把当天在平台上发布的信息，做成一篇「头条 1 条 + 速览清单」的公众号图文：
 *   · 头条：按可解析的合同/预算金额 + 可信度评分挑出来，展开写一段
 *   · 速览：其余按城市分组，一行一条，扫读即完
 *   · 阅读原文：指向站内列表页（公众号正文里外链不可点，只有「阅读原文」能跳站外）
 *
 * 用法：
 *   node scripts/mp-daily-build.mjs                       # 今天（北京时间）
 *   node scripts/mp-daily-build.mjs --date=2026-12-01
 *   node scripts/mp-daily-build.mjs --headline=l_xxxx     # 手动指定头条 id
 *   node scripts/mp-daily-build.mjs --max=24 --out=data/mp/2026-12-01
 *   node scripts/mp-daily-build.mjs --base=http://127.0.0.1:8787   # 打本地
 *
 * 产出（目录下三个文件）：
 *   article.html  微信兼容的内联样式正文（整段粘贴到公众号后台即可）
 *   article.json  标题 / 摘要 / 原文链接 / 正文，可直接喂 draft/add
 *   summary.md    当天数据概览（发之前给人看一眼，1 分钟能判断要不要发）
 *
 * 不做什么：不登录、不发布、不碰公众号密钥。要进草稿箱见配套 SKILL.md 的「推送」一节。
 */

import fs from 'node:fs/promises';
import path from 'node:path';

/* ---------------------------- 参数 ---------------------------- */
const argv = process.argv.slice(2);
const arg = (name, dflt = '') => {
  const hit = argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return dflt;
  const eq = hit.indexOf('=');
  return eq === -1 ? '1' : hit.slice(eq + 1);
};

const BASE = (arg('base') || process.env.XYL_BASE || 'https://www.xiaoyulaile.icu').replace(/\/+$/, '');
const TZ_OFFSET = 8 * 3600 * 1000; // Asia/Shanghai，固定 +08:00，无夏令时
const MAX_ITEMS = Number(arg('max') || 24);      // 速览最多列几条
const MAX_PAGES = Number(arg('pages') || 20);    // 最多翻多少页（每页 100）
const PAGE_SIZE = 100;
const READ_MORE = arg('readmore') || `${BASE}/#/list?category=bidding`;
const HEADLINE_ID = arg('headline');

/* ------------------------- 日期工具 ------------------------- */

/** 北京时间某天的 00:00 与次日 00:00（返回 UTC 毫秒） */
function dayRange(dateStr) {
  let d = dateStr;
  if (!d) {
    const now = new Date(Date.now() + TZ_OFFSET);
    d = now.toISOString().slice(0, 10);
  }
  const start = Date.parse(`${d}T00:00:00+08:00`);
  if (Number.isNaN(start)) throw new Error(`日期格式不对：${d}（要 YYYY-MM-DD）`);
  return { date: d, start, end: start + 24 * 3600 * 1000 };
}

function cnDate(dateStr) {
  const [, m, d] = dateStr.split('-').map(Number);
  return `${m}月${d}日`;
}

/* ---------------------------- 取材 ---------------------------- */

async function getJson(url, tries = 3) {
  let lastErr;
  for (let i = 0; i < tries; i += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 600 * (i + 1)));
    }
  }
  throw new Error(`拉取失败 ${url}：${lastErr?.message || lastErr}`);
}

/** 拉到「发布日期早于当天」为止，返回当天全部已发布信息 */
async function fetchToday({ start, end }) {
  const out = [];
  let total = null;
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const url = `${BASE}/api/listings?status=published&sort=latest&pageSize=${PAGE_SIZE}&page=${page}`;
    const d = await getJson(url);
    const items = d?.data?.items || [];
    if (total == null) total = d?.data?.total ?? null;
    if (!items.length) break;
    let dipBelow = false;
    for (const it of items) {
      const t = Date.parse(it.publishedAt || it.createdAt || 0);
      if (t < start) { dipBelow = true; continue; }
      if (t >= end) continue;
      out.push(it);
    }
    if (dipBelow) break;                       // 已翻过当天，后面只会更旧
    if (items.length < PAGE_SIZE) break;       // 最后一页
  }
  return { items: out, total };
}

/* --------------------------- 选题规则 --------------------------- */

/** 从标题/摘要里抠金额，统一折算成「万元」 */
export function amountWan(text) {
  const s = String(text || '');
  let best = 0;
  for (const m of s.matchAll(/([\d]+(?:\.\d+)?)\s*(亿元|亿|万元|万)/g)) {
    const n = Number(m[1]);
    if (!Number.isFinite(n)) continue;
    const wan = /亿/.test(m[2]) ? n * 10000 : n;
    if (wan > best) best = wan;
  }
  return best;
}

const PRIORITY_CITIES = ['杭州市', '宁波市', '绍兴市', '温州市', '嘉兴市', '台州市'];

/** 头条评分：金额是主信号，可信度和本地城市加权 */
function headlineScore(it) {
  const blob = `${it.title || ''} ${it.subtitle || ''} ${it.summary || ''}`;
  const amount = amountWan(blob);
  const rel = Number(it?.reliability?.score) || 0;
  const city = it?.cities?.[0]?.name || '';
  const local = PRIORITY_CITIES.includes(city) ? 1 : 0;
  return { amount, rel, local, score: amount + rel * 20 + local * 400 };
}

function pickHeadline(items, forcedId) {
  if (forcedId) {
    const hit = items.find((i) => i.id === forcedId);
    if (!hit) throw new Error(`--headline=${forcedId} 在当天数据里没找到`);
    return hit;
  }
  return items
    .map((it) => ({ it, ...headlineScore(it) }))
    .sort((a, b) => b.score - a.score)[0]?.it;
}

function fmtMoney(wan) {
  if (!wan) return '';
  return wan >= 10000 ? `${(wan / 10000).toFixed(2).replace(/\.?0+$/, '')} 亿元` : `${Math.round(wan)} 万元`;
}

function cityOf(it) {
  return it?.cities?.[0]?.name || '未注明地区';
}

/** 速览：排除头条后按城市轮流取，保证城市多样 */
function pickBriefs(items, headline, max) {
  const rest = items.filter((i) => i.id !== headline?.id);
  const byCity = new Map();
  for (const it of rest) {
    const c = cityOf(it);
    if (!byCity.has(c)) byCity.set(c, []);
    byCity.get(c).push(it);
  }
  for (const list of byCity.values()) {
    list.sort((a, b) => (Number(b?.reliability?.score) || 0) - (Number(a?.reliability?.score) || 0));
  }
  // 城市按条数从多到少轮到，未注明地区的垫到最后（放前面会让读者一上来看见一堆没地名的）
  const ordered = [...byCity.entries()].sort((a, b) => {
    if (a[0] === '未注明地区') return 1;
    if (b[0] === '未注明地区') return -1;
    return b[1].length - a[1].length;
  });
  const out = [];
  let round = 0;
  while (out.length < max) {
    let added = 0;
    for (const [city, list] of ordered) {
      if (out.length >= max) break;
      const it = list[round];
      if (!it) continue;
      out.push({ it, city });
      added += 1;
    }
    if (!added) break;
    round += 1;
  }
  return out;
}

/* --------------------------- 出稿 --------------------------- */

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function clip(s, n) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
}

/** 按句号截断，别把头条正文断在半句话上（平台 summary 本身就可能是半截，这里兜住） */
function clipSentence(s, n) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  let head = t.length <= n ? t : t.slice(0, n);
  if (!/[。！？]$/.test(head)) {
    const cut = Math.max(head.lastIndexOf('。'), head.lastIndexOf('！'), head.lastIndexOf('？'));
    if (cut >= 40) head = head.slice(0, cut + 1);
    else if (t.length > n) head = `${head}…`;
  }
  return head;
}

function makeTitle({ date, items, headline }) {
  const total = items.length;
  const amount = headline ? headlineScore(headline).amount : 0;
  const cities = new Set(items.map(cityOf));
  const head = amount
    ? `${fmtMoney(amount)}项目领衔`
    : clip(headline?.title || '今日更新', 18);
  const t = `${cnDate(date)}招投标速览｜${head}，${total} 条新公告（${cities.size} 城）`;
  return t.length > 64 ? t.slice(0, 63) + '…' : t;
}

function makeDigest({ items, headline, briefs }) {
  const cities = [...new Set(items.map(cityOf))];
  const amount = headline ? amountWan(`${headline.title} ${headline.summary}`) : 0;
  const parts = [
    `今日新增 ${items.length} 条招投标信息，覆盖 ${cities.length} 个城市。`,
    headline ? `头条：${clip(headline.title, 28)}${amount ? `（${fmtMoney(amount)}）` : ''}。` : '',
    briefs.length ? `另附 ${briefs.length} 条速览：${[...new Set(briefs.map((b) => b.city))].slice(0, 4).join('、')}等。` : '',
    '原文与联系方式见小鱼来了平台。',
  ];
  const d = parts.filter(Boolean).join('');
  return d.length > 120 ? d.slice(0, 119) + '…' : d;
}

/** 微信正文：只能内联样式，不认 <style>/class/脚本 */
function makeHtml({ date, items, headline, briefs, readMore }) {
  const S = {
    wrap: 'max-width:677px;margin:0 auto;padding:0 4px;font-size:16px;line-height:1.8;color:#2b2b2b;letter-spacing:.4px;',
    kicker: 'font-size:13px;color:#8a8a8a;letter-spacing:1px;margin:0 0 10px;',
    lead: 'margin:0 0 18px;padding:12px 14px;background:#f7f8fa;border-radius:8px;font-size:15px;color:#444;',
    h2: 'margin:26px 0 12px;padding-left:10px;border-left:4px solid #1f6feb;font-size:17px;font-weight:700;color:#111;',
    card: 'margin:0 0 16px;padding:16px;border:1px solid #ececec;border-radius:12px;',
    h3: 'margin:0 0 10px;font-size:17px;font-weight:700;line-height:1.6;color:#111;',
    meta: 'margin:0 0 10px;font-size:13px;color:#8a8a8a;',
    p: 'margin:0 0 10px;font-size:15px;color:#444;',
    row: 'margin:0 0 8px;font-size:15px;color:#333;',
    city: 'margin:18px 0 8px;font-size:14px;font-weight:700;color:#1f6feb;',
    item: 'margin:0 0 8px;padding-left:12px;position:relative;font-size:15px;color:#333;',
    foot: 'margin:28px 0 0;padding-top:14px;border-top:1px solid #eee;font-size:13px;color:#8a8a8a;',
  };
  const headMeta = [
    headline?.sourceName ? `来源 ${esc(headline.sourceName)}` : '',
    headline ? esc(cityOf(headline)) : '',
    headline?.typeName ? esc(headline.typeName) : '',
  ].filter(Boolean).join(' · ');

  const amount = headline ? amountWan(`${headline.title} ${headline.subtitle || ''} ${headline.summary || ''}`) : 0;
  const reliability = headline?.reliability?.label;

  const briefBlocks = [];
  // 按城市归拢输出：同一个城市只出一个标题，避免轮转取到的第 N 条又在下面单开一段
  const grouped = new Map();
  for (const { it, city } of briefs) {
    if (!grouped.has(city)) grouped.set(city, []);
    grouped.get(city).push(it);
  }
  for (const [city, list] of grouped) {
    briefBlocks.push(`<p style="${S.city}">${esc(city)}</p>`);
    for (const it of list) {
      const money = amountWan(`${it.title} ${it.summary || ''}`);
      const tag = money ? ` <span style="color:#1f6feb;">${fmtMoney(money)}</span>` : '';
      briefBlocks.push(`<p style="${S.item}">· ${esc(clip(it.title, 42))}${tag}</p>`);
    }
  }

  const html = `<section style="${S.wrap}">
  <p style="${S.kicker}">小鱼来了 · 每日招投标速览</p>
  <p style="${S.lead}">${esc(cnDate(date))}平台新增 ${items.length} 条招投标信息${briefs.length ? `，这里挑 ${briefs.length + 1} 条给你` : ''}：头条一条看门道，其余按城市扫一眼。</p>

  <p style="${S.h2}">今日头条</p>
  <section style="${S.card}">
    <p style="${S.h3}">${esc(headline ? clip(headline.title, 60) : '今日无新增')}</p>
    <p style="${S.meta}">${headMeta}${amount ? ` · 金额 ${fmtMoney(amount)}` : ''}${reliability ? ` · 可信度${esc(reliability)}` : ''}</p>
    <p style="${S.p}">${esc(clipSentence(headline?.summary || headline?.subtitle || '', 220))}</p>
  </section>

  <p style="${S.h2}">今日速览</p>
  ${briefBlocks.join('\n  ') || `<p style="${S.p}">今日无更多条目。</p>`}

  <p style="${S.row}">完整列表、联系方式与投标文件，点左下角「阅读原文」进平台看。</p>
  <p style="${S.foot}">数据来源：小鱼来了 AI 信息发布平台（${esc(BASE.replace(/^https?:\/\//, ''))}）<br>收录自各地公共资源交易网，仅供参考，以官方公告为准。</p>
</section>`;

  return html;
}

/* ---------------------------- 主流程 ---------------------------- */

const { date, start, end } = dayRange(arg('date'));
const { items, total } = await fetchToday({ start, end });

if (!items.length) {
  console.error(`[${date}] 当天没有已发布信息，不生成文章。`);
  process.exit(2);
}

const headline = pickHeadline(items, HEADLINE_ID);
const briefs = pickBriefs(items, headline, MAX_ITEMS);

const title = makeTitle({ date, items, headline });
const digest = makeDigest({ items, headline, briefs });
const html = makeHtml({ date, items, headline, briefs, readMore: READ_MORE });

const outDir = path.resolve(arg('out') || path.join('data', 'mp', date));
await fs.mkdir(outDir, { recursive: true });

const article = {
  date,
  generatedAt: new Date().toISOString(),
  source: { base: BASE, totalPublishedAtGenerateTime: total },
  stats: {
    count: items.length,
    cities: [...new Set(items.map(cityOf))].length,
    byCity: Object.fromEntries([...new Set(items.map(cityOf))].map((c) => [c, items.filter((i) => cityOf(i) === c).length])),
  },
  title,
  digest,
  content_source_url: READ_MORE,
  headline: headline ? { id: headline.id, title: headline.title, city: cityOf(headline), amountWan: amountWan(`${headline.title} ${headline.summary || ''}`) } : null,
  briefIds: briefs.map((b) => b.it.id),
  html,
};

await fs.writeFile(path.join(outDir, 'article.html'), html, 'utf8');
// 给「浏览器打开 → 全选复制 → 粘到公众号编辑器」用：带白色底和居中留白的完整页面
const pastePage = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>body{margin:0;padding:24px 0;background:#fff;}p{margin:0;}</style>
</head><body>
${html}
</body></html>`;
await fs.writeFile(path.join(outDir, 'article.paste.html'), pastePage, 'utf8');
await fs.writeFile(path.join(outDir, 'article.json'), JSON.stringify(article, null, 2), 'utf8');

const topCities = Object.entries(article.stats.byCity).sort((a, b) => b[1] - a[1]).slice(0, 8);
const md = [
  `# ${title}`,
  '',
  `- 日期：${date}`,
  `- 当日新增：${items.length} 条，覆盖 ${article.stats.cities} 个城市`,
  `- 城市 TOP：${topCities.map(([c, n]) => `${c} ${n}`).join('、')}`,
  `- 头条：${headline?.title || '（无）'}${article.headline?.amountWan ? `（${fmtMoney(article.headline.amountWan)}）` : ''}`,
  `- 速览：${briefs.length} 条`,
  `- 阅读原文：${READ_MORE}`,
  '',
  `摘要（${digest.length} 字）：${digest}`,
  '',
  `标题长度：${title.length} 字（上限 64）`,
].join('\n');
await fs.writeFile(path.join(outDir, 'summary.md'), md, 'utf8');

console.log(md);
console.log(`\n已生成：${outDir}`);
console.log('  article.paste.html  浏览器打开→全选复制→粘到公众号编辑器');
console.log('  article.html        正文片段');
console.log('  article.json        标题/摘要/原文链接/正文（draft/add 直接用）');
console.log('  summary.md          发前速览');
