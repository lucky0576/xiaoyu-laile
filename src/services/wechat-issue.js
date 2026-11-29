/**
 * 小鱼来了 — 公众号内容排产引擎
 *
 * 做什么：
 *   每天从平台库里挑出 N 条最值得推的信息，按类型均衡编排成「一期」，
 *   并生成可直接粘贴进公众号后台的图文（标题 / 摘要 / 正文 HTML / 封面）。
 *
 * 为什么先做「生成」而不是「自动发布」：
 *   微信的硬限制（2026-11 核对）：
 *     · 服务号群发（推送给全体粉丝）每个自然月只有 4 次，每次最多 8 篇
 *     · 「发布」接口（不推送、只进历史消息）自 2025-07 起对企业未认证账号收回
 *     · 我们当前公众号未认证，群发接口也用不了
 *   所以「每天自动推 8 条」在服务号上不可实现。内容引擎与渠道解耦：
 *   现在生成 + 后台一键复制（手动发），等认证完成或换订阅号后直接接 API。
 *
 * 选品逻辑：
 *   1. 只取已发布、未过期、7 天内没推过的
 *   2. 打分：新鲜度 + 信息完整度 + 地域相关 + 类型稀缺
 *   3. 按配额编排：1 条头条 + (N-1) 条次条，类型尽量不重复
 */

import db, { newId } from '../store/db.js';

const listingsCol = () => db.collection('listings');
const issuesCol = () => db.collection('wechat_issues');

export const SITE = 'https://xiaoyulaile.online';

/* ------------------------------------------------------------------ */
/* 类型配置                                                            */
/* ------------------------------------------------------------------ */

export const CATEGORY_META = {
  project: { name: '项目', icon: '📁', color: '#1a6dff', quota: 1 },
  bidding: { name: '招投标', icon: '📑', color: '#0f7b8a', quota: 2 },
  trade: { name: '贸易', icon: '🤝', color: '#b45309', quota: 1 },
  event: { name: '活动', icon: '📅', color: '#7c5cf0', quota: 1 },
  tech: { name: '科技成果', icon: '🔬', color: '#12a05a', quota: 1 },
  subsidy: { name: '政策补贴', icon: '💰', color: '#e0518f', quota: 1 },
  bounty: { name: '悬赏', icon: '🎯', color: '#f59e0b', quota: 1 },
};

/** 编排顺序：头条优先从这些类型里挑 */
const HEADLINE_ORDER = ['project', 'subsidy', 'trade', 'tech', 'bidding', 'event', 'bounty'];

/* ------------------------------------------------------------------ */
/* 工具                                                                */
/* ------------------------------------------------------------------ */

const DAY = 86400_000;

function nowMs() {
  return Date.now();
}

function stripHtml(s) {
  return String(s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

function truncate(s, n) {
  s = String(s || '');
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

function cityNames(item) {
  return (item.cities || []).map((c) => c.name || c).filter(Boolean);
}

function industryNames(item) {
  return (item.industries || []).map((i) => i.name || i).filter(Boolean);
}

/** 取展示用标题：AI 优化过的优先 */
function displayTitle(item) {
  const ai = item.ai && item.ai.titles;
  if (ai && ai.main) return ai.main;
  return item.title || '';
}

function displaySubtitle(item) {
  const ai = item.ai && item.ai.titles;
  if (ai && ai.subtitle) return ai.subtitle;
  return item.subtitle || '';
}

/**
 * 摘要：优先 AI 摘要，退回副标题，再退回正文首段。
 *
 * 必须过滤一类脏数据：AI 对「正文为空、只有图片附件」的条目会生成
 * 「正文为空，附件仅为两张图片」这种内部备注。这类文字是给运营看的，
 * 直接推到公众号会显得很业余，所以命中就跳过，用副标题兜底。
 */
const META_NOISE = /正文为空|附件仅|附件为|无法识别|内容为空|仅有图片|图片内容|无法提取|未提取到|OCR/i;

function displayDigest(item, max = 110) {
  const ai = item.ai || {};
  const cand = [
    ai.summary,
    ai.digest,
    ai.abstract,
    item.subtitle,
    stripHtml(item.text),
  ];
  for (const c of cand) {
    const t = stripHtml(c);
    if (!t || t.length < 12) continue;
    if (META_NOISE.test(t)) continue;
    return truncate(t, max);
  }
  return truncate(stripHtml(displayTitle(item)), max);
}

/** 关键信息行（按类型取不同字段） */
function keyFacts(item) {
  const rows = [];
  const c = cityNames(item);
  if (c.length) rows.push(['地区', c.join(' / ')]);
  const ind = industryNames(item);
  if (ind.length) rows.push(['行业', ind.slice(0, 3).join(' / ')]);

  if (item.category === 'bidding' && item.bidding) {
    const b = item.bidding;
    if (b.budget) rows.push(['预算', b.budget]);
    if (b.bidDeadline) rows.push(['截止', String(b.bidDeadline).slice(0, 10)]);
    if (b.tenderer) rows.push(['招标方', b.tenderer]);
    if (b.sourceSite) rows.push(['来源', b.sourceSite]);
  } else if (item.category === 'trade' && item.trade) {
    const t = item.trade;
    if (t.tradeType) rows.push(['类型', t.tradeType]);
    if (t.price) rows.push(['价格', t.price]);
    if (t.deliveryPlace) rows.push(['交货地', t.deliveryPlace]);
    if (t.deadline) rows.push(['截止', String(t.deadline).slice(0, 10)]);
  } else if (item.category === 'event' && item.event) {
    const e = item.event;
    if (e.startAt) rows.push(['时间', String(e.startAt).replace('T', ' ')]);
    if (e.address) rows.push(['地点', e.address]);
    if (e.fee) rows.push(['费用', e.fee + ' 元']);
  } else if (item.category === 'subsidy') {
    if (item.sourceName) rows.push(['来源', item.sourceName]);
  }

  if (item.company && item.company.name) rows.push(['发布方', item.company.name]);
  if (item.sourceName && !rows.some((r) => r[0] === '来源')) rows.push(['来源', item.sourceName]);
  return rows;
}

/* ------------------------------------------------------------------ */
/* 选品                                                                */
/* ------------------------------------------------------------------ */

/** 最近 N 天内已经推过的 listing id */
function recentlyPushedIds(days = 7) {
  const cutoff = new Date(nowMs() - days * DAY).toISOString();
  const ids = new Set();
  for (const issue of issuesCol().all()) {
    if (String(issue.date || '') < cutoff.slice(0, 10)) continue;
    for (const it of issue.items || []) if (it.id) ids.add(it.id);
  }
  return ids;
}

/** 单条打分 */
function scoreItem(item, dayStart) {
  let s = 0;
  const created = Date.parse(item.createdAt || item.publishedAt || '') || 0;

  // 新鲜度：今天发布的 +40，昨天 +25，3 天内 +12
  if (created >= dayStart) s += 40;
  else if (created >= dayStart - DAY) s += 25;
  else if (created >= dayStart - 3 * DAY) s += 12;

  // 信息完整度
  if (item.ai && item.ai.titles && item.ai.titles.main) s += 8;
  if (displayDigest(item, 999).length >= 20) s += 8;
  if (item.coverUrl) s += 6;
  const facts = keyFacts(item).length;
  s += Math.min(facts * 2, 12);

  // 地域相关：杭州 / 浙江 优先
  const cs = cityNames(item).join(' ');
  if (/杭州/.test(cs)) s += 18;
  else if (/浙江|宁波|温州|绍兴|嘉兴|金华|台州|湖州|衢州|丽水|舟山/.test(cs)) s += 12;
  else s += 2;

  // 金额类信息更容易点开
  const factsText = keyFacts(item).map((r) => r.join('')).join(' ');
  if (/[0-9]+\s*万|\$|元/.test(factsText)) s += 6;

  // 标题长度适中更好（公众号标题 20—40 字最舒服）
  const tl = displayTitle(item).length;
  if (tl >= 16 && tl <= 48) s += 6;
  else if (tl > 60) s -= 6;

  return s;
}

/**
 * 选出一期内容。
 * @param {object} opts
 *   size      每期条数（默认 8）
 *   date      期号日期 YYYY-MM-DD（默认今天）
 *   dryRun    不去重（预览用）
 */
export function selectIssue({ size = 8, date = '', dryRun = false } = {}) {
  const d = date || new Date().toISOString().slice(0, 10);
  const dayStart = Date.parse(d + 'T00:00:00Z') || nowMs();
  const pushed = dryRun ? new Set() : recentlyPushedIds(7);

  const candidates = listingsCol()
    .all()
    .filter((x) => x.status === 'published')
    .filter((x) => !pushed.has(x.id))
    .filter((x) => {
      const exp = Date.parse(x.expiresAt || '');
      return !Number.isFinite(exp) || exp > nowMs();
    })
    .filter((x) => CATEGORY_META[x.category])
    .map((x) => ({ item: x, score: scoreItem(x, dayStart) }))
    .sort((a, b) => b.score - a.score);

  const byCat = {};
  for (const c of candidates) {
    (byCat[c.item.category] = byCat[c.item.category] || []).push(c);
  }

  const picked = [];
  const pickedIds = new Set();

  // ① 头条：按优先级找分最高的
  let headline = null;
  for (const cat of HEADLINE_ORDER) {
    const list = byCat[cat];
    if (list && list.length) {
      headline = list[0];
      break;
    }
  }
  if (headline) {
    picked.push(headline);
    pickedIds.add(headline.item.id);
  }

  // ② 次条：按类型配额轮流取，保证类型均衡
  const CAT_CAP = { bidding: 3, project: 2, trade: 2, event: 2, tech: 2, subsidy: 2, bounty: 1 };
  const catCount = {};
  if (headline) catCount[headline.item.category] = 1;
  const need = Math.max(0, size - picked.length);
  const quotas = {};
  for (const [cat, meta] of Object.entries(CATEGORY_META)) {
    quotas[cat] = meta.quota;
  }
  // 头条占掉的那类扣 1
  if (headline) quotas[headline.item.category] = Math.max(0, (quotas[headline.item.category] || 0) - 1);

  // 轮流取多轮，直到满额
  for (let round = 0; round < 6 && picked.length < size; round++) {
    for (const cat of Object.keys(CATEGORY_META)) {
      if (picked.length >= size) break;
      if (quotas[cat] <= 0) continue;
      if ((catCount[cat] || 0) >= (CAT_CAP[cat] || 2)) continue;
      const list = (byCat[cat] || []).filter((c) => !pickedIds.has(c.item.id));
      if (!list.length) continue;
      picked.push(list[0]);
      pickedIds.add(list[0].item.id);
      quotas[cat] -= 1;
      catCount[cat] = (catCount[cat] || 0) + 1;
    }
  }

  // ③ 还不够就按分数补
  if (picked.length < size) {
    for (const c of candidates) {
      if (picked.length >= size) break;
      if (pickedIds.has(c.item.id)) continue;
      const cat = c.item.category;
      if ((catCount[cat] || 0) >= (CAT_CAP[cat] || 2)) continue;
      picked.push(c);
      pickedIds.add(c.item.id);
      catCount[cat] = (catCount[cat] || 0) + 1;
    }
  }

  const items = picked.slice(0, size);
  return {
    date: d,
    size: items.length,
    headline: items[0] || null,
    others: items.slice(1),
    items,
    stats: {
      candidates: candidates.length,
      byCategory: Object.fromEntries(
        Object.entries(byCat).map(([k, v]) => [k, v.length]),
      ),
    },
  };
}

/* ------------------------------------------------------------------ */
/* 图文生成                                                            */
/* ------------------------------------------------------------------ */

function articleUrl(item) {
  return `${SITE}/#/listing/${item.id}`;
}

/** 单条图文正文（HTML，内联样式，公众号可直接粘贴） */
export function buildArticle(item) {
  const cat = CATEGORY_META[item.category] || { name: '信息', icon: '📌', color: '#1a6dff' };
  const title = displayTitle(item);
  const sub = displaySubtitle(item);
  const digest = displayDigest(item, 120);
  const facts = keyFacts(item);
  const url = articleUrl(item);

  const factRows = facts
    .map(
      ([k, v]) =>
        `<tr><td style="padding:6px 10px;background:#f6f8fb;color:#7a8798;font-size:13px;white-space:nowrap;border-radius:6px 0 0 6px;">${escapeHtml(k)}</td>` +
        `<td style="padding:6px 10px;color:#16202e;font-size:13px;border-radius:0 6px 6px 0;">${escapeHtml(v)}</td></tr>`,
    )
    .join('');

  const html = `
<section style="margin:0 0 20px;">
  <p style="margin:0 0 8px;">
    <span style="display:inline-block;padding:2px 10px;border-radius:4px;background:${cat.color};color:#fff;font-size:12px;font-weight:bold;">${cat.icon} ${cat.name}</span>
  </p>
  <h2 style="margin:0 0 10px;font-size:19px;line-height:1.5;color:#16202e;font-weight:bold;">${escapeHtml(title)}</h2>
  ${sub ? `<p style="margin:0 0 14px;font-size:14px;line-height:1.7;color:#7a8798;">${escapeHtml(sub)}</p>` : ''}
  ${factRows ? `<table style="width:100%;border-collapse:separate;border-spacing:0 4px;margin:0 0 14px;">${factRows}</table>` : ''}
  <p style="margin:0 0 16px;font-size:15px;line-height:1.85;color:#333d4d;">${escapeHtml(digest)}</p>
  <p style="margin:0 0 4px;">
    <a href="${url}" style="display:inline-block;padding:9px 22px;background:${cat.color};color:#fff;font-size:14px;font-weight:bold;text-decoration:none;border-radius:6px;">查看完整信息 →</a>
  </p>
</section>`.trim();

  return {
    id: item.id,
    category: item.category,
    categoryName: cat.name,
    title: truncate(title, 60),
    digest: truncate(digest, 100),
    subtitle: sub,
    html,
    url,
    coverUrl: item.coverUrl ? (item.coverUrl.startsWith('http') ? item.coverUrl : SITE + item.coverUrl) : '',
    facts,
  };
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 按 listing id 取单条图文 */
export function getArticle(id) {
  const col = listingsCol();
  const item = col.all().find((x) => x.id === String(id || ''));
  return item ? buildArticle(item) : null;
}

/** 文末引流 CTA（每期统一） */
export function buildCta() {
  return `
<section style="margin:26px 0 0;padding:18px 16px;background:#f0f7ff;border-radius:10px;border-left:4px solid #1a6dff;">
  <p style="margin:0 0 10px;font-size:15px;font-weight:bold;color:#0d2b4e;">📌 关于小鱼来了</p>
  <p style="margin:0 0 12px;font-size:14px;line-height:1.85;color:#333d4d;">
    小鱼来了是 AI 驱动的产业信息与场景对接平台。每天更新招投标、项目、贸易、政策、场景供需信息，
    用 AI 自动整理成可读要点，按行业和城市精准推给你。
  </p>
  <p style="margin:0 0 12px;font-size:14px;line-height:1.9;color:#333d4d;">
    ✅ 免费发布项目 / 需求 / 供应<br>
    ✅ AI 自动生成标题与摘要，不用自己写<br>
    ✅ 招投标每日更新 1,500+ 条<br>
    ✅ 政策资格自测：算得出你能申报哪些补贴
  </p>
  <p style="margin:0 0 4px;">
    <a href="${SITE}" style="display:inline-block;padding:10px 26px;background:#1a6dff;color:#fff;font-size:15px;font-weight:bold;text-decoration:none;border-radius:6px;">立即入驻 →</a>
  </p>
  <p style="margin:12px 0 0;font-size:12px;color:#8a9bb5;">
    关注「小鱼来了AI」公众号，每天获取精选产业信息。
  </p>
</section>`.trim();
}

/** 生成一期完整的图文包 */
export function buildIssue(opts = {}) {
  const sel = selectIssue(opts);
  const headline = sel.headline ? buildArticle(sel.headline.item) : null;
  const others = sel.others.map((x) => buildArticle(x.item));
  const cta = buildCta();

  return {
    date: sel.date,
    size: sel.size,
    headline: headline ? { ...headline, html: headline.html + cta } : null,
    others: others.map((a) => ({ ...a, html: a.html + cta })),
    stats: sel.stats,
    cta,
  };
}

/** 记录某期已推送（用于 7 天去重） */
export function markIssuePublished(issue, meta = {}) {
  const col = issuesCol();
  const doc = {
    id: newId('wxi'),
    date: issue.date,
    publishedAt: new Date().toISOString(),
    channel: meta.channel || 'manual',
    items: issue.items.map((x) => ({
      id: x.item ? x.item.id : x.id,
      category: x.item ? x.item.category : x.category,
      title: x.item ? displayTitle(x.item) : x.title,
    })),
  };
  col.insert(doc);
  db.flush();
  return doc;
}

/** 历史期数 */
export function listIssues(limit = 30) {
  const all = issuesCol().all();
  all.sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
  return all.slice(0, limit);
}

export default {
  CATEGORY_META,
  selectIssue,
  buildArticle,
  getArticle,
  buildIssue,
  buildCta,
  markIssuePublished,
  listIssues,
};
