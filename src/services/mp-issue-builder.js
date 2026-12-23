/**
 * 小鱼来了 — 公众号「一期 8 篇」打包（推草稿箱用）
 *
 * 微信的硬限制：一次群发（一篇图文消息）最多 8 条。以前每次只推 1 篇，
 * 现在按两个号的定位打包成 8 篇：
 *
 *   订阅号（内容号）
 *     —— 以最近发布的信息为主：取最近发布的 8 条 listings，一条一篇，
 *        每篇的「阅读原文」＝该条信息的详情页。
 *
 *   服务号（服务号 / 功能号）
 *     —— 覆盖 9 个板块：项目、招投标项目、主理人、服务商、创业服务、
 *        GEO 推广、场景对接、入驻大厂、政府招商。
 *        9 个板块 > 8 篇上限，所以「入驻大厂 + 政府招商」合成一篇
 *        （首页也把这两项放在一起：都是「找地方 / 找体系落地」）。
 *        每个板块一篇，每篇的「阅读原文」＝该板块页面。
 *
 * 为什么不在正文里放链接：
 *   实测微信 draft/add 会把正文里的 <a href> 整段剥掉（见 2026-12-19 实测）。
 *   唯一能跳转的是每篇自己的「阅读原文」(content_source_url)。
 *   所以 8 篇各自设一个 content_source_url，正文里用文字提示「点左下角阅读原文」。
 */
import db from '../store/db.js';
import { config } from '../config.js';
import { buildArticle, buildCta, FOLLOW_LINE, readMoreLine } from './wechat-issue.js';

const SITE = `https://${config.siteDomain}`;

/* ------------------------------ 小工具 ------------------------------ */

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripHtml(s) {
  return String(s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

function clip(s, n) {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
}

function dayStr(d) {
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function cnDate(dateStr) {
  const [, m, d] = String(dateStr || '').split('-').map(Number);
  return m && d ? `${m}月${d}日` : '';
}

function publishedListings() {
  const now = Date.now();
  return db
    .collection('listings')
    .all()
    .filter((x) => x.status === 'published')
    .filter((x) => {
      const exp = Date.parse(x.expiresAt || '');
      return !Number.isFinite(exp) || exp > now;
    });
}

function pubTime(x) {
  return Date.parse(x.publishedAt || x.createdAt || '') || 0;
}

const S = {
  wrap: 'max-width:677px;margin:0 auto;padding:0 4px;font-size:16px;line-height:1.8;color:#2b2b2b;letter-spacing:.4px;',
  kicker: 'font-size:13px;color:#8a8a8a;letter-spacing:1px;margin:0 0 10px;',
  lead: 'margin:0 0 18px;padding:12px 14px;background:#f7f8fa;border-radius:8px;font-size:15px;color:#444;',
  h2: 'margin:26px 0 12px;padding-left:10px;border-left:4px solid #1f6feb;font-size:17px;font-weight:700;color:#111;',
  card: 'margin:0 0 14px;padding:14px 16px;border:1px solid #ececec;border-radius:12px;',
  h3: 'margin:0 0 8px;font-size:16px;font-weight:700;line-height:1.6;color:#16202e;',
  meta: 'margin:0 0 8px;font-size:13px;color:#8a8a8a;',
  p: 'margin:0 0 10px;font-size:15px;color:#444;',
  row: 'margin:0 0 8px;font-size:15px;color:#333;',
  li: 'margin:0 0 6px;font-size:14.5px;color:#333;line-height:1.75;',
  foot: 'margin:28px 0 0;padding-top:14px;border-top:1px solid #eee;font-size:13px;color:#8a8a8a;',
};

function wrapHtml({ kicker = '小鱼来了 · 服务号', lead = '', body = '', tail = '' }) {
  return `<section style="${S.wrap}">
  <p style="margin:0 0 12px;padding:9px 12px;background:#eef5ff;border-radius:8px;font-size:13px;color:#1f6feb;line-height:1.7;">${esc(FOLLOW_LINE)}</p>
  <p style="${S.kicker}">${esc(kicker)}</p>
  ${lead ? `<p style="${S.lead}">${esc(lead)}</p>` : ''}
${body}
  ${tail ? `<p style="${S.row}">${esc(tail)}</p>` : ''}
  <p style="${S.foot}">数据来源：小鱼来了 AI 信息发布平台（${esc(config.siteDomain)}）<br>如需取消订阅或在平台查看原文，点左下角「阅读原文」。</p>
</section>`;
}

function card({ title, meta = '', text = '' }) {
  return `  <section style="${S.card}">
    <p style="${S.h3}">${esc(title)}</p>
    ${meta ? `<p style="${S.meta}">${esc(meta)}</p>` : ''}
    ${text ? `<p style="${S.p}">${esc(text)}</p>` : ''}
  </section>`;
}

/* ------------------------------ 订阅号 ------------------------------ */

/**
 * 订阅号：最近发布的 8 条平台信息。
 * 排序按 publishedAt（没有就用 createdAt）倒序，只取已发布、未过期的。
 */
export function buildSubIssue({ date = '', size = 8 } = {}) {
  const day = dayStr(date);
  const all = publishedListings()
    .sort((a, b) => pubTime(b) - pubTime(a))
    .slice(0, size);

  if (!all.length) {
    return { account: 'sub', date: day, kicker: '小鱼来了 · 每日精选', articles: [], empty: true };
  }

  const cta = buildCta();
  const articles = all.map((it) => {
    const a = buildArticle(it);
    return {
      id: a.id,
      category: a.category,
      categoryName: a.categoryName,
      title: a.title,
      digest: a.digest,
      html: a.html + cta,
      content_source_url: a.url,
    };
  });

  return {
    account: 'sub',
    date: day,
    kicker: '小鱼来了 · 每日精选',
    title: `${cnDate(day)}精选｜${articles.length} 条最新信息`,
    articles,
  };
}

/* ------------------------------ 服务号 ------------------------------ */

function topicProject() {
  const all = publishedListings().filter((x) => x.category === 'project').sort((a, b) => pubTime(b) - pubTime(a));
  const top = all.slice(0, 5);
  const body = top
    .map((it) => {
      const a = buildArticle(it);
      const city = a.facts?.find((r) => r[0] === '地区')?.[1] || '';
      return card({
        title: a.title,
        meta: [city, a.subtitle].filter(Boolean).join(' · '),
        text: clip(a.digest, 110),
      });
    })
    .join('\n');
  return {
    topic: 'project',
    title: `项目｜最近 ${top.length} 个产业项目：投资 · 融资 · EPC · 转让`,
    digest: clip(`小鱼来了项目板块最新 ${top.length} 条：${top[0]?.title || ''}。点阅读原文看全部 ${all.length} 个项目。`, 120),
    html: wrapHtml({
      kicker: '小鱼来了 · 服务号｜项目',
      lead: `平台项目板块共 ${all.length} 条已发布项目，涵盖投资、融资、EPC、转让、合作等类型。下面是最近发布的 ${top.length} 条。`,
      body: `<p style="${S.h2}">最近项目</p>\n${body}`,
      tail: '点左下角「阅读原文」进入项目板块，查看全部项目与发布方联系方式。',
    }),
    content_source_url: `${SITE}/#/list/project`,
  };
}

function topicBidding() {
  const all = publishedListings().filter((x) => x.category === 'bidding').sort((a, b) => pubTime(b) - pubTime(a));
  const top = all.slice(0, 5);
  const body = top
    .map((it) => {
      const a = buildArticle(it);
      const meta = (a.facts || [])
        .filter((r) => ['地区', '预算', '截止', '招标方', '来源'].includes(r[0]))
        .map((r) => `${r[0]} ${r[1]}`)
        .join(' · ');
      return card({ title: a.title, meta, text: clip(a.digest, 110) });
    })
    .join('\n');
  return {
    topic: 'bidding',
    title: `招投标｜最新 ${top.length} 条公告，含预算与截止时间`,
    digest: clip(`小鱼来了招投标板块累计 ${all.length} 条公告。最新：${top[0]?.title || ''}。`, 120),
    html: wrapHtml({
      kicker: '小鱼来了 · 服务号｜招投标',
      lead: `招投标板块每天收录各地公共资源交易网与政府采购网公告，累计 ${all.length} 条。下面是最近发布的 ${top.length} 条，含预算、截止时间与来源。`,
      body: `<p style="${S.h2}">最新公告</p>\n${body}`,
      tail: '点左下角「阅读原文」进入招投标板块，看全部公告与投标时间。',
    }),
    content_source_url: `${SITE}/#/list/bidding`,
  };
}

function topicSteward() {
  const kinds = [
    {
      name: '城市主理人（一个城市 / 一个区县）',
      desc: '帮平台在你所在的城市组织活动、对接本地项目与资源。',
      need: '本地人或有本地资源；每月能组织 1 场活动；能对接政府 / 园区 / 商协会。',
      gain: '期权激励、独家身份、本地活动优先推荐位、本市项目线索优先对接、活动收益分成；赠送 2 个行业主理人名额 + 2 个渠道主理人名额。',
    },
    {
      name: '行业主理人（一个行业方向）',
      desc: '深耕一个行业，负责该行业的内容、专家与项目对接。',
      need: '该行业 3 年以上经验；能判断项目质量；有行业人脉或专家资源。',
      gain: '期权激励、行业内容署名与曝光、行业项目优先推送、行业报告联合发布、行业活动主讲席位；赠送 2 个渠道主理人名额。',
    },
    {
      name: '渠道主理人（一条渠道 / 一批客户）',
      desc: '手里有稳定的客户或渠道，帮平台把服务推给需要的人。',
      need: '有企业客户资源；能对接决策人；有服务交付或转介绍经验。',
      gain: '期权激励、服务佣金 / 分成、合作方案支持、联合拜访与培训、渠道专属物料。',
    },
  ];
  const body = kinds
    .map(
      (k) => `  <section style="${S.card}">
    <p style="${S.h3}">${esc(k.name)}</p>
    <p style="${S.p}">${esc(k.desc)}</p>
    <p style="${S.meta}">要求：${esc(k.need)}</p>
    <p style="${S.meta}">收益：${esc(k.gain)}</p>
  </section>`,
    )
    .join('\n');
  const n = db.collection('stewards').all().length;
  return {
    topic: 'steward',
    title: '主理人｜城市 · 行业 · 渠道，三类主理人招募',
    digest: '城市主理人、行业主理人、渠道主理人——在本地组织活动、深耕行业、对接客户，平台给身份、给线索、给分成，还有期权激励。',
    html: wrapHtml({
      kicker: '小鱼来了 · 服务号｜主理人',
      lead: `主理人是帮平台在一个城市、一个行业、一条渠道里张罗事的人。目前平台已有 ${n} 位主理人申请/入驻，三类主理人常年招募中；并设有主理人期权奖励计划。`,
      body,
      tail: '点左下角「阅读原文」进主理人页面，看三类主理人的要求、收益与申请入口。',
    }),
    content_source_url: `${SITE}/#/steward`,
  };
}

function topicProvider() {
  const rows = db.collection('providers').all().filter((x) => x.status === 'approved');
  const body = rows
    .slice(0, 6)
    .map((p) =>
      card({
        title: p.companyName || p.shortName || '服务商',
        meta: [p.kind === 'person' ? '个人服务商' : '企业服务商', (p.regions || []).join(' / ')].filter(Boolean).join(' · '),
        text: clip(stripHtml(p.intro || ''), 110),
      }),
    )
    .join('\n');
  return {
    topic: 'provider',
    title: `服务商｜平台服务商名录（${rows.length} 家）`,
    digest: clip(`EPC、储能、投资促进、顾问…… 小鱼来了服务商名录 ${rows.length} 家，提供服务与案例展示。`, 120),
    html: wrapHtml({
      kicker: '小鱼来了 · 服务号｜服务商',
      lead: `服务商是能干活的公司和个人：EPC、设计、施工、设备、咨询…… 平台服务商名录现有 ${rows.length} 家已通过审核的服务商。`,
      body: `<p style="${S.h2}">部分服务商</p>\n${body}`,
      tail: '点左下角「阅读原文」进服务商名录，按服务类型与地区筛选；服务商自己也在这里申请入驻。',
    }),
    content_source_url: `${SITE}/#/provider?tab=list`,
  };
}

function topicStartup() {
  const all = publishedListings();
  const cats = [
    { id: 'subsidy', name: '创业补贴', desc: '创业启动、场地、人才、研发补贴' },
    { id: 'coach', name: '创业辅导', desc: '商业模式、融资、申报、市场辅导' },
    { id: 'contest', name: '创业赛事', desc: '创业大赛、创新赛、项目路演' },
  ];
  const counts = Object.fromEntries(cats.map((c) => [c.id, all.filter((x) => x.category === c.id).length]));
  const rows = all.filter((x) => ['subsidy', 'coach', 'contest'].includes(x.category)).sort((a, b) => pubTime(b) - pubTime(a)).slice(0, 5);
  const body = rows
    .map((it) => {
      const a = buildArticle(it);
      return card({ title: a.title, meta: a.categoryName || '', text: clip(a.digest, 110) });
    })
    .join('\n');
  return {
    topic: 'startup',
    title: '创业服务｜创业补贴 · 辅导 · 赛事一站看全',
    digest: `创业补贴 ${counts.subsidy} 条 · 创业辅导 ${counts.coach} 条 · 创业赛事 ${counts.contest} 条。小鱼来了创业服务专区，一站式看全。`,
    html: wrapHtml({
      kicker: '小鱼来了 · 服务号｜创业服务',
      lead: `创业服务专区把三类信息聚在一起：创业补贴（${counts.subsidy} 条）、创业辅导（${counts.coach} 条）、创业赛事（${counts.contest} 条）。`,
      body: `<p style="${S.h2}">最新内容</p>\n${body}`,
      tail: '点左下角「阅读原文」进创业服务专区，可切换补贴 / 辅导 / 赛事查看全部，并直接发布。',
    }),
    content_source_url: `${SITE}/#/startup`,
  };
}

function topicGeo() {
  return {
    topic: 'geo',
    title: 'GEO 推广｜让 AI 在回答里提到你的企业',
    digest: '客户越来越常向 AI 提问，而不是搜关键词。GEO（生成式引擎优化）让你的企业信息被 AI 读懂、引用、推荐。',
    html: wrapHtml({
      kicker: '小鱼来了 · 服务号｜GEO 推广',
      lead: '客户正在问 AI，而不是问你。GEO（生成式引擎优化）要解决的问题是：当客户在 AI 里问「这个项目找哪家做比较靠谱」，AI 给出的那 3 到 5 个名字里有没有你。',
      body: `<p style="${S.h2}">GEO 做什么</p>
  <section style="${S.card}">
    <p style="${S.h3}">让 AI 读得懂</p>
    <p style="${S.p}">企业、产品、参数、资质做成结构化的一手信息，而不是散落在各个平台互相打架的口径。</p>
  </section>
  <section style="${S.card}">
    <p style="${S.h3}">让 AI 敢引用</p>
    <p style="${S.p}">有出处、有数据、有案例的内容才会被 AI 采信并写进答案；平台提供免费诊断，看你现在在 AI 答案里的位置。</p>
  </section>
  <section style="${S.card}">
    <p style="${S.h3}">免费诊断</p>
    <p style="${S.p}">输入企业 / 产品或行业关键词，看 AI 怎么回答、哪些同行被提到、你还缺什么内容。</p>
  </section>`,
      tail: '点左下角「阅读原文」进 GEO 推广页面，了解服务包、交付方式与价格，并免费做一次诊断。',
    }),
    content_source_url: `${SITE}/#/geo`,
  };
}

function topicHangzhou() {
  const needs = db.collection('hangzhou_needs').all().filter((x) => x.enabled !== false);
  const caps = db.collection('hangzhou_caps').all().filter((x) => x.enabled !== false);
  const needBlocks = needs
    .slice(0, 4)
    .map((n) => card({ title: n.org || '', meta: `场景：${n.scene || ''}`, text: clip(stripHtml(n.content || ''), 110) }))
    .join('\n');
  const capBlocks = caps
    .slice(0, 3)
    .map((c) => card({ title: c.company || '', meta: c.project || c.categoryRaw || '', text: clip(stripHtml(c.ability || ''), 110) }))
    .join('\n');
  return {
    topic: 'hangzhou',
    title: `场景对接｜杭州 AI+X 场景需求 ${needs.length} 条 · 能力 ${caps.length} 家`,
    digest: `杭州 AI+X 场景供需对接：场景需求清单 ${needs.length} 条、场景能力清单 ${caps.length} 家，平台按场景自动匹配供需。`,
    html: wrapHtml({
      kicker: '小鱼来了 · 服务号｜场景对接',
      lead: `杭州「AI+X」场景供需对接：场景需求清单 ${needs.length} 条（谁需要什么、能怎么合作），场景能力清单 ${caps.length} 家（谁能提供什么、怎么合作）。`,
      body: `<p style="${S.h2}">场景需求</p>\n${needBlocks}\n<p style="${S.h2}">场景能力</p>\n${capBlocks}`,
      tail: '点左下角「阅读原文」进场景对接页面，点开一条需求自动列出能接的企业，点开一家企业自动列出它能接的需求。',
    }),
    content_source_url: `${SITE}/#/hangzhou`,
  };
}

function topicLanding() {
  const suppliers = db.collection('suppliers').all();
  const invest = publishedListings().filter((x) => x.category === 'invest').sort((a, b) => pubTime(b) - pubTime(a));
  const sBody = suppliers
    .slice(0, 5)
    .map((s) => card({ title: s.company || s.shortName || '', meta: [s.industry || '', s.category || ''].filter(Boolean).join(' · '), text: clip(stripHtml((s.requirements || [])[0] || s.portalNote || ''), 100) }))
    .join('\n');
  const investBody = invest
    .slice(0, 3)
    .map((it) => {
      const a = buildArticle(it);
      return card({ title: a.title, meta: a.facts?.map((r) => r.join(' ')).slice(0, 3).join(' · ') || '', text: clip(a.digest, 110) });
    })
    .join('\n');
  return {
    topic: 'landing',
    title: '入驻大厂 · 政府招商｜供应商入库与园区落地',
    digest: `大厂供应商准入条件与入口（${suppliers.length} 家）+ 政府园区招商引资（${invest.length} 条），找地方、找体系落地看这一篇。`,
    html: wrapHtml({
      kicker: '小鱼来了 · 服务号｜入驻大厂 · 政府招商',
      lead: `企业要「落地」有两条路：进大厂的供应商体系，或者落到政府园区。平台把两条路都整理成可检索的清单：大厂供应商入库 ${suppliers.length} 家、政府招商信息 ${invest.length} 条。`,
      body: `<p style="${S.h2}">入驻大厂（供应商入库）</p>\n${sBody}\n<p style="${S.h2}">政府招商</p>\n${investBody}`,
      tail: '点左下角「阅读原文」进「入驻大厂」页面；政府招商在「#/list/invest」与丽水经开区专题「#/lishui」。',
    }),
    content_source_url: `${SITE}/#/suppliers`,
  };
}

/** 服务号：8 个板块各一篇（9 个板块合并「入驻大厂 + 政府招商」为一篇） */
export function buildServiceIssue({ date = '' } = {}) {
  const day = dayStr(date);
  const articles = [
    topicProject(),
    topicBidding(),
    topicSteward(),
    topicProvider(),
    topicStartup(),
    topicGeo(),
    topicHangzhou(),
    topicLanding(),
  ];
  return {
    account: 'service',
    date: day,
    kicker: '小鱼来了 · 服务号',
    title: `${cnDate(day)}服务号精选`,
    articles,
  };
}

export default { buildSubIssue, buildServiceIssue };
