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

import { config } from '../config.js';
const listingsCol = () => db.collection('listings');
const issuesCol = () => db.collection('wechat_issues');

export const SITE = `https://${config.siteDomain}`;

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

/* ------------------------------------------------------------------ */
/* 月度主题（方案 B：服务号每月只有 4 次群发，必须主题化）              */
/* ------------------------------------------------------------------ */

/**
 * 服务号一个月只有 4 次推送机会，这是稀缺资源。
 * 如果每次都是「随机 8 条」，读者看不出规律，也不会形成期待。
 * 所以固定成 4 个主题、固定在每月的几个时间窗发，让读者养成习惯。
 */
export const ISSUE_THEMES = [
  {
    key: 'policy',
    no: 1,
    name: '政策月报',
    subtitle: '本月可申报的补贴与扶持政策',
    dayHint: '每月 1—5 日',
    categories: ['subsidy', 'project'],
    why: '企业最关心「能拿多少钱」。月初发，正好对上申报窗口期。',
  },
  {
    key: 'business',
    no: 2,
    name: '商机速递',
    subtitle: '本月招投标精选与贸易供需',
    dayHint: '每月 8—12 日',
    categories: ['bidding', 'trade'],
    why: '招标金额、截止时间一目了然，帮企业找订单。',
  },
  {
    key: 'project',
    no: 3,
    name: '项目精选',
    subtitle: '优质项目与融资需求',
    dayHint: '每月 15—20 日',
    categories: ['project', 'tech'],
    why: '有融资需求的项目 + 找合作的项目，吸引投资人和服务商。',
  },
  {
    key: 'review',
    no: 4,
    name: '月末盘点',
    subtitle: '科技成果 · 活动 · 平台动态',
    dayHint: '每月 22—28 日',
    categories: ['tech', 'event', 'bounty', 'subsidy', 'project', 'trade', 'bidding'],
    balanced: true,
    why: '本月值得关注的成果与活动，展示平台生态与专业度。',
  },
];

export function themeByKey(key) {
  return ISSUE_THEMES.find((t) => t.key === key) || null;
}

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

/**
 * 已经推过的 listing id。
 * @param {number} days 只算最近 N 天；**传 0 表示不限时间（发过就永不再发）**
 */
function recentlyPushedIds(days = 7) {
  const cutoff = days > 0 ? new Date(nowMs() - days * DAY).toISOString() : '';
  const ids = new Set();
  for (const issue of issuesCol().all()) {
    if (cutoff && String(issue.date || '') < cutoff.slice(0, 10)) continue;
    for (const it of issue.items || []) if (it.id) ids.add(it.id);
  }
  return ids;
}

/**
 * 快到期的加权。
 *
 * 为什么要给「快到期」加分：信息默认 30 天到期自动下架，
 * 一条还剩 3 天的信息，再过几天就永远没机会被看到了；
 * 一条刚发的还能活 30 天。同样的曝光位，给快到期的那条价值更高。
 *
 * @param {object} item
 * @param {number} expiringDays 0 = 关闭该加权
 */
function expiringBonus(item, expiringDays) {
  if (!expiringDays) return 0;
  const exp = Date.parse(item.expiresAt || '');
  if (!Number.isFinite(exp)) return 0;
  const leftDays = (exp - nowMs()) / DAY;
  if (leftDays < 0 || leftDays > expiringDays) return 0;
  // 越临近到期加得越多：7 天内 +20，3 天内 +45，1 天内 +70
  if (leftDays <= 1) return 70;
  if (leftDays <= 3) return 45;
  return 20;
}

/** 单条打分 */
function scoreItem(item, dayStart, expiringDays = 0) {
  let s = 0;
  const created = Date.parse(item.createdAt || item.publishedAt || '') || 0;

  s += expiringBonus(item, expiringDays);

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
 * 主题模式的选品。
 *
 * 与常规模式的区别：
 *   · 候选池先按主题类型切分，主题内的优先
 *   · 头条强制取主题的第一类型（如政策月报的头条必须是补贴/政策类）
 *   · 主题内单类型上限放松到 3，避免只有一两类时凑不满
 *   · 主题内不够才用主题外补位，并在返回里标注补位数量
 */
function selectThemedIssue({ candidates, themeCfg, size, d }) {
  const CAT_CAP_RELAXED = 3;
  const cats = themeCfg.categories;
  const primary = cats[0];

  const inTheme = candidates.filter((c) => cats.includes(c.item.category));
  const outTheme = candidates.filter((c) => !cats.includes(c.item.category));

  const picked = [];
  const ids = new Set();
  const catCount = {};

  const take = (c, cap) => {
    const cat = c.item.category;
    if ((catCount[cat] || 0) >= cap) return false;
    picked.push(c);
    ids.add(c.item.id);
    catCount[cat] = (catCount[cat] || 0) + 1;
    return true;
  };

  // ① 头条：严格取主题第一类型
  const head = inTheme.find((c) => c.item.category === primary) || inTheme[0] || outTheme[0];
  if (head) take(head, 9);

  /*
   * ② 主题内取货。
   *
   * 两种模式：
   *   balanced（月末盘点）—— 在主题覆盖的所有类型之间轮取，追求多样性
   *   其它 —— 主类型封顶 5 条、副类型 3 条。
   *
   * 主类型为什么是 5 而不是不限：政策月报的「政策补贴」全库只有 9 条，
   * 放开会被同一类占满；但也不能只给 3 条，否则会变成「政策月报里只有
   * 2 条政策、其余全是补位的招投标」，名不副实。5 是两种失败中间的取值。
   */
  const PRIMARY_CAP = 5;
  if (themeCfg.balanced) {
    const byCat = {};
    for (const c of inTheme) (byCat[c.item.category] = byCat[c.item.category] || []).push(c);
    const cursor = {};
    const catList = Object.keys(byCat);
    let guard = 0;
    while (picked.length < size && guard++ < 50) {
      let progressed = false;
      for (const cat of catList) {
        if (picked.length >= size) break;
        const list = byCat[cat];
        const idx = cursor[cat] || 0;
        if (idx >= list.length) continue;
        cursor[cat] = idx + 1;
        if (take(list[idx], 9)) progressed = true;
      }
      if (!progressed) break;
    }
  } else {
    for (const c of inTheme) {
      if (picked.length >= size) break;
      if (ids.has(c.item.id)) continue;
      const cap = c.item.category === primary ? PRIMARY_CAP : CAT_CAP_RELAXED;
      take(c, cap);
    }
  }

  // ③ 主题内不够才补位
  let filled = 0;
  for (const c of outTheme) {
    if (picked.length >= size) break;
    if (ids.has(c.item.id)) continue;
    if (take(c, CAT_CAP_RELAXED)) filled++;
  }

  const items = picked.slice(0, size);
  return {
    date: d,
    theme: {
      key: themeCfg.key, no: themeCfg.no, name: themeCfg.name,
      subtitle: themeCfg.subtitle, dayHint: themeCfg.dayHint,
    },
    size: items.length,
    headline: items[0] || null,
    others: items.slice(1),
    items,
    stats: {
      candidates: candidates.length,
      themeCandidates: inTheme.length,
      filledFromOutside: filled,
      byCategory: Object.fromEntries(
        Object.entries(
          candidates.reduce((acc, c) => {
            acc[c.item.category] = (acc[c.item.category] || 0) + 1;
            return acc;
          }, {}),
        ),
      ),
    },
  };
}

/**
 * 选出一期内容。
 * @param {object} opts
 *   size      每期条数（默认 8）
 *   date      期号日期 YYYY-MM-DD（默认今天）
 *   dryRun    不去重（预览用）
 */
export function selectIssue({ size = 8, date = '', dryRun = false, theme = '', excludeIds = null,
  onceOnly = false, expiringDays = 0 } = {}) {
  const d = date || new Date().toISOString().slice(0, 10);
  const dayStart = Date.parse(d + 'T00:00:00Z') || nowMs();
  // 按月排产时同一主题的相邻期可能隔 7 天以上，去重窗口放宽到 20 天
  // onceOnly=true：不限时间窗口，**发过的永不再发**（用户 2026-12-20 要求）
  const pushed = dryRun ? new Set() : recentlyPushedIds(onceOnly ? 0 : theme ? 20 : 7);
  // 每日排产时，前面几天已经排掉的条目也要排除，避免同一周反复推同一条
  if (excludeIds && excludeIds.size) for (const id of excludeIds) pushed.add(id);
  const themeCfg = themeByKey(theme);
  const themeCats = themeCfg ? themeCfg.categories : null;

  const candidates = listingsCol()
    .all()
    .filter((x) => x.status === 'published')
    .filter((x) => !pushed.has(x.id))
    .filter((x) => {
      const exp = Date.parse(x.expiresAt || '');
      return !Number.isFinite(exp) || exp > nowMs();
    })
    .filter((x) => CATEGORY_META[x.category])
    .map((x) => {
      let sc = scoreItem(x, dayStart, expiringDays);
      // 主题优先：命中本期主题类型的加权，其余降权
      if (themeCats) sc += themeCats.includes(x.category) ? 120 : -80;
      return { item: x, score: sc };
    })
    .sort((a, b) => b.score - a.score);

  // 主题模式：走独立路径。主题不是「加权」而是「限定候选池」，
  // 否则「政策月报」里会混进一堆招投标，读者看不出这是一期政策专题。
  if (themeCfg) {
    return selectThemedIssue({ candidates, themeCfg, size, d });
  }

  const byCat = {};
  for (const c of candidates) {
    (byCat[c.item.category] = byCat[c.item.category] || []).push(c);
  }

  const picked = [];
  const pickedIds = new Set();

  // ① 头条：按优先级找分最高的（有主题时先走主题内的类型）
  let headline = null;
  const headOrder = themeCats ? [...themeCats, ...HEADLINE_ORDER] : HEADLINE_ORDER;
  for (const cat of headOrder) {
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
    theme: themeCfg ? { key: themeCfg.key, no: themeCfg.no, name: themeCfg.name, subtitle: themeCfg.subtitle, dayHint: themeCfg.dayHint } : null,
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
  return `${SITE}/#/detail/${item.id}`;
}

/**
 * 微信页面抓下来的正文里常见的界面垃圾行 —— 发公众号文章前必须过滤掉：
 * 比如「在小说阅读器读本章 / 去阅读 / 预览时标签不可点 / 微信扫一扫 / 轻点两下取消赞…」
 * （「商务部创投中国」那条信息的 text 就是一串这种界面文字）
 */
const DETAIL_JUNK =
  /小说阅读器|沉浸阅读|预览时标签不可点|不喜欢|微信扫一扫|关注该公众号|知道了|使用小程序|使用完整服务|轻点两下|取消赞|^推荐$|^分享$|^留言$|^收藏$|^听过$|^视频$|^小程序$|^取消$|^允许$|^分析$|^赞$|^×$|^[：，。、；\s]+$/;

/** 正文详情：去掉界面垃圾行，最多 max 字（按行切段） */
function detailLines(item, max = 1400) {
  /*
   * 两个来源都要用：
   *   · item.text         抓取/粘贴的正文（有的条目是一串微信界面垃圾，比如「商务部创投中国」那条）
   *   · item.textFromFiles 附件（图片/PDF）OCR 出来的正文 —— 上面那条的「2027 路演征集」细则就在这里
   * 先合在一起再清洗；【图片 1】【网页图片-1.png】（图片） 这类图片占位行直接删掉。
   */
  const raw = [item.text, item.textFromFiles]
    .filter(Boolean)
    .join('\n')
    .replace(/\r/g, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/【[^】]{0,20}图片[^】]{0,20}】/g, '')
    .replace(/【图片\s*\d+】/g, '');
  const lines = raw
    .split(/\n+/)
    .map((s) => s.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .filter((l) => l.length >= 4 && !DETAIL_JUNK.test(l));
  const seen = new Set();
  const out = [];
  let len = 0;
  for (const l of lines) {
    if (len >= max) break;
    const key = l.replace(/\s+/g, '');
    if (seen.has(key)) continue;
    seen.add(key);
    const seg = l.length > max - len ? l.slice(0, max - len) + '…' : l;
    out.push(seg);
    len += seg.length;
  }
  return out;
}

/** 是不是「报名 / 申报」类信息（阅读原文要引导去平台报名） */
function isSignupItem(item, title) {
  return (
    /^(报名|申报)/.test(String(title || '').trim()) ||
    /^(报名|申报)/.test(String(item.title || '').trim()) ||
    /报名|申报/.test(String(item.typeName || ''))
  );
}

/** 开头关注引导（每篇图文都放在最前面） */
export const FOLLOW_LINE =
  '👆 点击上方蓝字「小鱼来了」关注 · 每天收到最新产业信息';

/** 结尾阅读原文引导（微信正文外链不可点，唯一出口是每篇的「阅读原文」） */
export function readMoreLine(signup = false) {
  return `👉 点左下角「阅读原文」进入小鱼来了，查看完整信息${signup ? '并报名' : '与联系方式'}。`;
}

/**
 * 是不是「原文来自外部链接」的信息（招投标、带原文链接的转载/报名等）：
 * 2026-12-20 用户要求：链接招投标、新闻的，不要 AI 分析，以原文为主。
 * 这类信息标题一律用原文标题、摘要用原文开头，不出「AI 摘要」。
 */
function isOriginalFirst(item) {
  if (!item) return false;
  // 招投标 / 赛事 / 活动（含赛事类）—— 2026-12-20 用户要求「发布赛事信息，也要按照原文展现」
  if (item.category === 'bidding' || item.category === 'contest' || item.category === 'event') return true;
  if (String(item.link || '').trim()) return true;
  return false;
}

/** 原文里的元信息行（摘要不要从这些行里取，要从正文里取） */
const DIGEST_META =
  /^(项目名称|项目编号|公告类型|发布单位|发布时间|采购人|采购方式|预算金额|开标时间|招标方|来源|原文链接|地\s*址|联系方式|供应商|中标|成交|代理机构|联系人|招标人|传\s*真|名\s*称|电\s*话|原公告|采购项目|合同编号|合同名称|项目联系方式|项目联系人|质疑|投诉|[一二三四五六七八九十]+、\s*(合同编号|合同名称|项目编号|项目名称))/;

/** 原文摘要：取清理后的原文正文里第一段像样的正文（不用 AI 摘要） */
function originalDigest(item, max = 120) {
  const lines = detailLines(item, 1500);

  /*
   * 中标/成交类公告：原文里最有用的是那张结果表 ——
   *   「1 | 总价：736000（元） | 杭州纳泰贸易有限公司 | 地址 | 90.1」
   * 直接把原文表格里的「金额 + 供应商」抠出来当摘要（纯抽取，不是 AI 写的）。
   */
  for (const l of lines) {
    if (!/[|｜]/.test(l)) continue;
    const cells = l.split(/[|｜]/).map((x) => x.trim()).filter(Boolean);
    const moneyCell = cells.find((c) => /(总价|金额|中标价|成交价)/.test(c) && /\d/.test(c));
    const supplierCell = cells.find((c) => /(公司|中心|研究院|大学|医院|事务所|合伙企业)/.test(c));
    if (moneyCell && supplierCell) {
      return truncate(`中标/成交金额：${moneyCell}；供应商：${supplierCell}`, max);
    }
  }

  const prose = lines.filter(
    (l) =>
      !DIGEST_META.test(l) &&
      !/[|｜]/.test(l) &&
      !/[：:]$/.test(l) &&
      !/^[一二三四五六七八九十]+、/.test(l) &&
      !/^(规格型号|服务范围|主要标的|标项名称|货物类|服务类|数量|单价)/.test(l) &&
      !/\.(pdf|docx?|xlsx?|zip|rar|png|jpe?g)$/i.test(l) &&
      l.length >= 20,
  );
  const text = String(prose[0] || '').replace(/\s+/g, ' ').trim();
  if (text) return truncate(text, max);
  /* 没有像样的正文段（合同/更正这类基本是表格）→ 用原文开头一段，仍是原文 */
  const raw = lines.join(' ').replace(/\s+/g, ' ').trim();
  return truncate(raw || String(item.subtitle || item.title || ''), max);
}

/** 单条图文正文（HTML，内联样式，公众号可直接粘贴） */
export function buildArticle(item) {
  const cat = CATEGORY_META[item.category] || { name: '信息', icon: '📌', color: '#1a6dff' };
  const originalFirst = isOriginalFirst(item);
  const title = originalFirst ? String(item.title || '').trim() : displayTitle(item);
  const sub = originalFirst ? String(item.subtitle || '').trim() : displaySubtitle(item);
  const digest = originalFirst ? originalDigest(item) : displayDigest(item, 120);
  const facts = keyFacts(item);
  const url = articleUrl(item);
  const signup = isSignupItem(item, title);
  const aiSummary = originalFirst ? '' : String(item.ai?.summary || '').replace(/\s+/g, ' ').trim();
  const detail = detailLines(item, 1400);

  const factRows = facts
    .map(
      ([k, v]) =>
        `<tr><td style="padding:6px 10px;background:#f6f8fb;color:#7a8798;font-size:13px;white-space:nowrap;border-radius:6px 0 0 6px;">${escapeHtml(k)}</td>` +
        `<td style="padding:6px 10px;color:#16202e;font-size:13px;border-radius:0 6px 6px 0;">${escapeHtml(v)}</td></tr>`,
    )
    .join('');

  const summaryHtml =
    aiSummary && aiSummary.length > digest.length
      ? `<p style="margin:0 0 12px;padding:12px 14px;background:#f6f8fb;border-radius:8px;font-size:14px;line-height:1.85;color:#44526b;"><b>AI 摘要：</b>${escapeHtml(aiSummary)}</p>`
      : '';
  const detailHtml = detail.length
    ? `<p style="margin:0 0 10px;font-size:15px;font-weight:bold;color:#0d2b4e;">📄 详细内容</p>\n` +
      detail
        .map((l) => `<p style="margin:0 0 10px;font-size:15px;line-height:1.9;color:#333d4d;">${escapeHtml(l)}</p>`)
        .join('\n')
    : '';

  const html = `
<section style="margin:0 0 20px;">
  <p style="margin:0 0 12px;padding:9px 12px;background:#eef5ff;border-radius:8px;font-size:13px;color:#1f6feb;line-height:1.7;">${escapeHtml(FOLLOW_LINE)}</p>
  <p style="margin:0 0 8px;">
    <span style="display:inline-block;padding:2px 10px;border-radius:4px;background:${cat.color};color:#fff;font-size:12px;font-weight:bold;">${cat.icon} ${cat.name}</span>
  </p>
  <h2 style="margin:0 0 10px;font-size:19px;line-height:1.5;color:#16202e;font-weight:bold;">${escapeHtml(title)}</h2>
  ${sub ? `<p style="margin:0 0 14px;font-size:14px;line-height:1.7;color:#7a8798;">${escapeHtml(sub)}</p>` : ''}
  ${factRows ? `<table style="width:100%;border-collapse:separate;border-spacing:0 4px;margin:0 0 14px;">${factRows}</table>` : ''}
  <p style="margin:0 0 16px;font-size:15px;line-height:1.85;color:#333d4d;">${escapeHtml(digest)}</p>
  ${summaryHtml}
  ${detailHtml}
  <p style="margin:16px 0 0;padding:12px 14px;background:#f0f7ff;border-radius:8px;font-size:14px;line-height:1.8;color:#0d2b4e;">${escapeHtml(readMoreLine(signup))}</p>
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
    theme: sel.theme,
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
    themeKey: meta.themeKey || '',
    themeName: meta.themeName || '',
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

/* ------------------------------------------------------------------ */
/* 每日排产（订阅号用：每天 1 次群发 × 8 篇）                          */
/* ------------------------------------------------------------------ */

function addDays(isoDate, n) {
  const t = Date.parse(isoDate + 'T00:00:00Z');
  return new Date(t + n * DAY).toISOString().slice(0, 10);
}

/**
 * 订阅号每日排产：从 startDate 起连续 days 天，每天 8 条，类型均衡。
 *
 * 与服务号月度规划的区别：
 *   · 不做主题（每天都发，主题化反而重复）
 *   · 必须保证「同一周内不重复推同一条」——否则读者第二天又看到一样的内容
 *   · 状态按日期判断：过去=错过，今天=待发，未来=计划中
 */
export function buildDailyPlan({ startDate = '', days = 7 } = {}) {
  const today = new Date().toISOString().slice(0, 10);
  const start = startDate || today;
  const n = Math.max(1, Math.min(days, 14));

  const published = issuesCol()
    .all()
    .filter((x) => x.channel !== 'service' && String(x.date || '') >= addDays(start, -30));

  const publishedDates = new Set(published.map((p) => String(p.date || '')));
  const usedIds = new Set(recentlyPushedIds(30));

  const out = [];
  for (let i = 0; i < n; i++) {
    const d = addDays(start, i);
    let status;
    if (publishedDates.has(d)) status = 'done';
    else if (d < today) status = 'missed';
    else if (d === today) status = 'due';
    else status = 'planned';

    let preview = null;
    if (status !== 'done') {
      try {
        const sel = selectIssue({ size: 8, date: d, dryRun: true, excludeIds: usedIds });
        for (const x of sel.items) usedIds.add(x.item.id);
        preview = {
          size: sel.size,
          headline: sel.headline
            ? {
                id: sel.headline.item.id,
                title: displayTitle(sel.headline.item),
                category: sel.headline.item.category,
              }
            : null,
          others: sel.others.map((x) => ({
            id: x.item.id,
            title: displayTitle(x.item),
            category: x.item.category,
            categoryName: (CATEGORY_META[x.item.category] || {}).name || x.item.category,
          })),
          byCategory: sel.items.reduce((acc, x) => {
            const k = (CATEGORY_META[x.item.category] || {}).name || x.item.category;
            acc[k] = (acc[k] || 0) + 1;
            return acc;
          }, {}),
        };
      } catch {
        preview = null;
      }
    }

    out.push({
      date: d,
      weekday: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][new Date(d + 'T00:00:00Z').getUTCDay()],
      status,
      preview,
    });
  }

  return {
    account: 'subscription',
    startDate: start,
    days: n,
    items: out,
    summary: {
      total: out.length,
      done: out.filter((x) => x.status === 'done').length,
      due: out.filter((x) => x.status === 'due').length,
      planned: out.filter((x) => x.status === 'planned').length,
      missed: out.filter((x) => x.status === 'missed').length,
      articlesPerDay: 8,
    },
  };
}

/* ------------------------------------------------------------------ */
/* 月度规划（方案 B 核心）                                             */
/* ------------------------------------------------------------------ */

function monthRange(year, month) {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));
  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
    days: end.getUTCDate(),
  };
}

/** 每期的建议发送日：取该主题时间窗的中间那天 */
function suggestedDate(year, month, theme) {
  const map = { 1: 3, 2: 10, 3: 18, 4: 25 };
  const day = map[theme.no] || 1;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.toISOString().slice(0, 10);
}

/**
 * 生成某月的 4 期规划（不含正文 HTML，只有主题与选品概要）。
 * 同时对照 wechat_issues 里已发布的记录，标出每期是「待发布 / 已发布 / 已过期」。
 */
export function buildMonthlyPlan(year, month) {
  const { startDate, endDate } = monthRange(year, month);
  const published = issuesCol()
    .all()
    .filter((x) => String(x.date || '') >= startDate && String(x.date || '') <= endDate);

  const today = new Date().toISOString().slice(0, 10);

  const issues = ISSUE_THEMES.map((theme) => {
    const date = suggestedDate(year, month, theme);
    const done = published.filter((p) => p.themeKey === theme.key);
    let status = 'pending'; // pending | done | overdue
    if (done.length) status = 'done';
    else if (date < today) status = 'overdue';

    let preview = null;
    if (status !== 'done') {
      try {
        const sel = selectIssue({ size: 8, date, theme: theme.key, dryRun: true });
        preview = {
          size: sel.size,
          candidates: sel.stats.candidates,
          headline: sel.headline
            ? {
                id: sel.headline.item.id,
                title: displayTitle(sel.headline.item),
                category: sel.headline.item.category,
                score: sel.headline.score,
              }
            : null,
          others: sel.others.map((x) => ({
            id: x.item.id,
            title: displayTitle(x.item),
            category: x.item.category,
            categoryName: (CATEGORY_META[x.item.category] || {}).name || x.item.category,
          })),
        };
      } catch {
        preview = null;
      }
    }

    return {
      theme: {
        key: theme.key, no: theme.no, name: theme.name, subtitle: theme.subtitle,
        dayHint: theme.dayHint, why: theme.why, categories: theme.categories,
      },
      suggestedDate: date,
      status,
      publishedAt: done.length ? done[0].publishedAt : '',
      publishedItems: done.length ? (done[0].items || []).length : 0,
      preview,
    };
  });

  return {
    year,
    month,
    startDate,
    endDate,
    issues,
    summary: {
      total: issues.length,
      done: issues.filter((i) => i.status === 'done').length,
      pending: issues.filter((i) => i.status === 'pending').length,
      overdue: issues.filter((i) => i.status === 'overdue').length,
      articlesPerIssue: 8,
      monthlyCapacity: 32,
    },
  };
}

/* ------------------------------------------------------------------ */
/* 排产提醒                                                            */
/* ------------------------------------------------------------------ */

/** 提醒去重：同一期同一天只提醒一次 */
const remindCol = () => db.collection('wechat_remind_log');

function alreadyReminded(key) {
  const today = new Date().toISOString().slice(0, 10);
  return Boolean(remindCol().findOne((x) => x.key === key && x.date === today));
}

function markReminded(key, title) {
  try {
    remindCol().insert({ id: newId('wrl'), key, date: new Date().toISOString().slice(0, 10), title });
    db.flush();
  } catch { /* 忽略 */ }
}

/**
 * 检查有没有「该发还没发」的期，给管理员发站内通知。
 *
 * 为什么需要：服务号一个月只有 4 次额度，错过一期等于这个月的内容节奏断了。
 * 靠人记不靠谱，所以让系统在时间窗内反复提醒，直到标记已发布为止。
 */
export function remindDueIssues() {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  const today = now.toISOString().slice(0, 10);
  const dayOfMonth = now.getUTCDate();

  const out = { service: [], subscription: [] };

  // ① 服务号：本月 4 期里，已过建议日但还没发的
  try {
    const plan = buildMonthlyPlan(year, month);
    for (const it of plan.issues || []) {
      if (it.status !== 'overdue') continue;
      const key = `svc:${year}-${month}:${it.theme.key}`;
      if (alreadyReminded(key)) continue;
      out.service.push({
        key,
        title: `公众号「${it.theme.name}」逾期未发`,
        body: `建议发送日 ${it.suggestedDate}（${it.theme.dayHint}），已过 ${dayOfMonth - Number(it.suggestedDate.slice(8, 10))} 天。`
          + `本月还有 ${plan.summary.pending + plan.summary.overdue} 期待发。`,
      });
      markReminded(key, it.theme.name);
    }
  } catch { /* 忽略 */ }

  // ② 订阅号：今天该发但还没发（如果配了订阅号才提醒）
  try {
    const dp = buildDailyPlan({ days: 1 });
    const todayItem = (dp.items || [])[0];
    if (todayItem && todayItem.status === 'due') {
      const key = `sub:${today}`;
      if (!alreadyReminded(key)) {
        out.subscription.push({
          key,
          title: '订阅号今日 8 条待发布',
          body: `今天（${today}）的每日内容还没发，进「公众号排产」生成即可。`,
        });
        markReminded(key, '今日每日内容');
      }
    }
  } catch { /* 忽略 */ }

  return out;
}

export default {
  CATEGORY_META,
  ISSUE_THEMES,
  themeByKey,
  selectIssue,
  buildMonthlyPlan,
  buildDailyPlan,
  remindDueIssues,
  buildArticle,
  getArticle,
  buildIssue,
  buildCta,
  markIssuePublished,
  listIssues,
};
