/**
 * 公众号文章生成服务（进程内实现，不依赖子进程）
 *
 * 把平台当天已发布的全部信息做成一篇公众号图文：
 * 头条 1 条展开 + 城市速览 + 阅读原文回站内。
 *
 * 选题与成稿规则沿用 scripts/mp-daily-build.mjs（那个脚本仍然可以用来离线/补发），
 * 这里改成直接读本地库，避免 spawn 子进程（部分环境沙箱会 EPERM）。
 *
 * 生成全自动；「发出去」仍然要人点（复制粘贴或 draft/add）。
 */
import db from '../store/db.js';

import { config } from '../config.js';
const TZ_OFFSET = 8 * 3600 * 1000; // Asia/Shanghai

const PRIORITY_CITIES = ['杭州市', '宁波市', '绍兴市', '温州市', '嘉兴市', '台州市'];
const MAX_BRIEFS = 24;

const listings = () => db.collection('listings');

/* --------------------------- 日期工具 --------------------------- */

export function shanghaiToday() {
  const now = new Date(Date.now() + TZ_OFFSET);
  return now.toISOString().slice(0, 10);
}

function dayRange(dateStr) {
  const d = dateStr || shanghaiToday();
  const start = Date.parse(`${d}T00:00:00+08:00`);
  if (Number.isNaN(start)) throw new Error(`日期格式不对：${d}（要 YYYY-MM-DD）`);
  return { date: d, start, end: start + 24 * 3600 * 1000 };
}

function cnDate(dateStr) {
  const [, m, d] = dateStr.split('-').map(Number);
  return `${m}月${d}日`;
}

/* ---------------------------- 取材 ---------------------------- */

function publishedAtMs(it) {
  return Date.parse(it.publishedAt || it.createdAt || 0) || 0;
}

function fetchDay({ start, end }) {
  const all = listings().all();
  const items = [];
  let totalPublished = 0;
  for (const it of all) {
    if (it.status !== 'published') continue;
    totalPublished += 1;
    const t = publishedAtMs(it);
    if (t >= start && t < end) items.push(it);
  }
  // 新的在前
  items.sort((a, b) => publishedAtMs(b) - publishedAtMs(a));
  return { items, totalPublished };
}

/* --------------------------- 选题规则 --------------------------- */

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
    if (!hit) throw new Error(`指定的头条在当天数据里没找到`);
    return hit;
  }
  return items
    .map((it) => ({ it, ...headlineScore(it) }))
    .sort((a, b) => b.score - a.score)[0]?.it;
}

function fmtMoney(wan) {
  if (!wan) return '';
  return wan >= 10000
    ? `${(wan / 10000).toFixed(2).replace(/\.?0+$/, '')} 亿元`
    : `${Math.round(wan)} 万元`;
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
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function clip(s, n) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
}

/** 按句号截断，别把头条正文断在半句话上 */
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
  const prefix = `${cnDate(date)}招投标速览｜`;

  /*
   * 标题优先级（微信上限 64 字，超了会被硬切在半句话上，很难看）：
   *   1. 有金额 → 「XX亿元项目领衔，N 条新公告（M 城）」
   *   2. 没金额但头条标题短 → 用头条标题
   *   3. 都放不下 → 直接「N 条新公告，覆盖 M 城」，宁短勿断
   * 之前是拼完再 slice，结果出来「…中药材种质创新与…，140」这种半截标题。
   */
  const tail = `${total} 条新公告（${cities.size} 城）`;
  const candidates = [];

  if (amount) candidates.push(`${fmtMoney(amount)}项目领衔，${tail}`);
  // 不要 tail + 「覆盖 M 个城市」，那样会把城市数说两遍
  candidates.push(`${total} 条新公告，覆盖 ${cities.size} 个城市`);
  if (headline?.title) {
    candidates.push(`${clip(headline.title, 24)}，${tail}`);
    candidates.push(`${clip(headline.title, 16)}，${total} 条新公告`);
  }

  for (const c of candidates) {
    const t = prefix + c;
    if (t.length <= 64) return t;
  }
  // 兜底：最短的那条再压一压
  const shortest = prefix + `${total} 条新公告`;
  return shortest.length > 64 ? shortest.slice(0, 63) + '…' : shortest;
}

function makeDigest({ items, headline, briefs }) {
  const cities = [...new Set(items.map(cityOf))];
  const amount = headline ? amountWan(`${headline.title} ${headline.summary}`) : 0;
  const parts = [
    `今日新增 ${items.length} 条招投标信息，覆盖 ${cities.length} 个城市。`,
    headline ? `头条：${clip(headline.title, 28)}${amount ? `（${fmtMoney(amount)}）` : ''}。` : '',
    briefs.length
      ? `另附 ${briefs.length} 条速览：${[...new Set(briefs.map((b) => b.city))].slice(0, 4).join('、')}等。`
      : '',
    '原文与联系方式见小鱼来了平台。',
  ];
  const d = parts.filter(Boolean).join('');
  return d.length > 120 ? d.slice(0, 119) + '…' : d;
}

/** 微信正文：只能内联样式，不认 <style>/class/脚本 */
function makeHtml({ date, items, headline, briefs, readMore, siteHost }) {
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
  ]
    .filter(Boolean)
    .join(' · ');

  const amount = headline
    ? amountWan(`${headline.title} ${headline.subtitle || ''} ${headline.summary || ''}`)
    : 0;
  const reliability = headline?.reliability?.label;

  /*
   * 每条项目名都做成链接，点名字直达平台详情页。
   *
   * 链接基址用 siteHost（config.siteDomain），与文章「阅读原文」同一个域名；
   * 详情页地址是站内 hash 路由 /#/detail/<id>。
   * 微信正文里外链能不能点由微信决定（部分场景会去掉 href），
   * 但链接本身先放进去：站内预览 / 复制到公众号编辑器 / 平台页都能用。
   */
  const site = String(siteHost || config.siteDomain || 'www.xiaoyulaile.icu')
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
  const detailHref = (id) => `https://${site}/#/detail/${encodeURIComponent(String(id || ''))}`;

  const briefBlocks = [];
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
      const label = esc(clip(it.title, 42));
      const titleHtml = it.id
        ? `<a href="${esc(detailHref(it.id))}" style="color:#1f6feb;text-decoration:none;">${label}</a>`
        : label;
      briefBlocks.push(`<p style="${S.item}">· ${titleHtml}${tag}</p>`);
    }
  }

  return `<section style="${S.wrap}">
  <p style="margin:0 0 12px;padding:9px 12px;background:#eef5ff;border-radius:8px;font-size:13px;color:#1f6feb;line-height:1.7;">👆 点击上方蓝字「小鱼来了」关注 · 每天收到最新招投标速览</p>
  <p style="${S.kicker}">小鱼来了 · 每日招投标速览</p>
  <p style="${S.lead}">${esc(cnDate(date))}平台新增 ${items.length} 条招投标信息${
    briefs.length ? `，这里挑 ${briefs.length + 1} 条给你` : ''
  }：头条一条看门道，其余按城市扫一眼。</p>

  <p style="${S.h2}">今日头条</p>
  <section style="${S.card}">
    <p style="${S.h3}">${
      headline && headline.id
        ? `<a href="${esc(detailHref(headline.id))}" style="color:#111;text-decoration:none;">${esc(clip(headline.title, 60))}</a>`
        : esc(headline ? clip(headline.title, 60) : '今日无新增')
    }</p>
    <p style="${S.meta}">${headMeta}${amount ? ` · 金额 ${fmtMoney(amount)}` : ''}${
      reliability ? ` · 可信度${esc(reliability)}` : ''
    }</p>
    <p style="${S.p}">${esc(clipSentence(headline?.summary || headline?.subtitle || '', 220))}</p>
  </section>

  <p style="${S.h2}">今日速览</p>
  ${briefBlocks.join('\n  ') || `<p style="${S.p}">今日无更多条目。</p>`}

  <p style="${S.row}">每条的完整信息、联系方式与投标文件，点左下角「阅读原文」进平台查看。</p>
  <p style="${S.foot}">数据来源：小鱼来了 AI 信息发布平台（${esc(siteHost)}）<br>收录自各地公共资源交易网，仅供参考，以官方公告为准。</p>
</section>`;
}

/* ---------------------------- 对外 ---------------------------- */

/**
 * 生成某天的公众号图文
 *
 * @param {object} opts
 * @param {string} [opts.date]      YYYY-MM-DD，默认北京时间今天
 * @param {string} [opts.headlineId] 手动指定头条
 * @param {string} [opts.readMore]  阅读原文链接
 * @param {string} [opts.siteHost]  落款用的域名
 */
export async function getDailyArticle({ date, headlineId, readMore, siteHost } = {}) {
  const { date: day, start, end } = dayRange(date);
  const { items, totalPublished } = fetchDay({ start, end });

  if (!items.length) {
    return { date: day, empty: true, reason: '当天没有已发布信息', stats: { count: 0, cities: 0 } };
  }

  const headline = pickHeadline(items, headlineId);
  const briefs = pickBriefs(items, headline, MAX_BRIEFS);

  const host = siteHost || config.siteDomain;
  const more = readMore || `https://${host}/#/list?category=bidding`;

  const title = makeTitle({ date: day, items, headline });
  const digest = makeDigest({ items, headline, briefs });
  const html = makeHtml({ date: day, items, headline, briefs, readMore: more, siteHost: host });

  const cityNames = [...new Set(items.map(cityOf))];
  const byCity = {};
  for (const c of cityNames) byCity[c] = items.filter((i) => cityOf(i) === c).length;

  return {
    date: day,
    generatedAt: new Date().toISOString(),
    source: { totalPublishedAtGenerateTime: totalPublished },
    stats: { count: items.length, cities: cityNames.length, byCity },
    title,
    digest,
    content_source_url: more,
    headline: headline
      ? {
          id: headline.id,
          title: headline.title,
          city: cityOf(headline),
          amountWan: amountWan(`${headline.title} ${headline.summary || ''}`),
        }
      : null,
    briefIds: briefs.map((b) => b.it.id),
    html,
  };
}

export default { getDailyArticle, shanghaiToday };
