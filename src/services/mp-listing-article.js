/**
 * 单条信息 → 公众号图文
 *
 * 和 mp-article.js 的区别：
 *   mp-article.js  是把「当天所有信息」汇总成一篇日报（头条 + 城市速览）
 *   本文件         是把「某一条信息」单独做成一篇文章
 *
 * 微信侧硬约束（踩过的坑，别改）：
 *   · 正文只认**内联 style**，<style>/class/脚本/外链 CSS 全被清掉
 *   · 正文里的站外链接**不可点**，href 会被去掉 —— 唯一出口是 content_source_url
 *   · 正文图片必须是微信自己的域名，所以正文不放图片
 *   · 标题 ≤64 字，摘要 ≤120 字，正文 ≤20000 字
 */
import db from '../store/db.js';
import { config } from '../config.js';
import { CITIES, CATEGORIES } from '../data/taxonomy.js';
import { httpError } from '../http/app.js';

/* ---------------- 基础工具 ---------------- */

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function clean(s) {
  return String(s || '')
    .replace(/\s+/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

function clip(s, n) {
  const t = clean(s);
  return t.length > n ? `${t.slice(0, n)}…` : t;
}

/** 按句号截断，别断在半句话上 */
function clipSentence(s, n) {
  const t = clean(s);
  if (t.length <= n) return t;
  const head = t.slice(0, n);
  const cut = Math.max(head.lastIndexOf('。'), head.lastIndexOf('！'), head.lastIndexOf('？'), head.lastIndexOf('；'));
  return cut >= n * 0.5 ? head.slice(0, cut + 1) : `${head}…`;
}

/**
 * 取数组里第一项的显示名。
 * cities / industries / tags 这些字段是 [{id, name}] 对象数组，
 * 直接 String(o) 会拼成 [object Object]（踩过）。
 */
function nameOf(v) {
  if (v == null) return '';
  if (typeof v === 'string') return clean(v);
  if (typeof v === 'object') return clean(v.name || v.title || v.label || '');
  return clean(String(v));
}

function namesOf(arr) {
  return (Array.isArray(arr) ? arr : []).map(nameOf).filter(Boolean);
}

/* 一次性建「城市名 → 标准名」索引，19% 的招投标没有 cities 字段，靠标题兜底 */
let _cityIndex = null;
function cityIndex() {
  if (_cityIndex) return _cityIndex;
  const city = new Map();   // 杭州 → 杭州市
  const prov = new Map();   // 浙江 → 浙江省
  try {
    for (const p of CITIES) {
      if (p?.short) prov.set(p.short, p.name || p.short);
      if (p?.name) prov.set(p.name, p.name);
      for (const c of p?.cities || []) {
        const n = clean(c?.name);
        if (!n) continue;
        city.set(n, n);
        const shortName = n.replace(/[市区县旗盟]$/, '');
        if (shortName.length >= 2) city.set(shortName, n);
      }
    }
  } catch {
    /* 拿不到行政区表就退化成只用正则 */
  }
  _cityIndex = { city, prov };
  return _cityIndex;
}

function cityOf(l) {
  const c = namesOf(l.cities);
  if (c.length) return c[0];

  const hay = clean(`${l.title || ''} ${l.subtitle || ''}`);

  // ① 先用行政区表匹配（长的优先，避免「南京」被「京」这类短词抢先）
  const { city, prov } = cityIndex();
  const hits = [];
  for (const [k, v] of city) {
    if (k.length >= 2 && hay.includes(k)) hits.push([k.length, v]);
  }
  if (hits.length) {
    hits.sort((a, b) => b[0] - a[0]);
    return hits[0][1];
  }

  // ② 省名兜底
  for (const [k, v] of prov) {
    if (k.length >= 2 && hay.includes(k)) return v;
  }

  // ③ 最后用正则
  const m = hay.match(/([\u4e00-\u9fa5]{2,6}?(?:市|县|区|镇))/);
  return m ? m[1] : '';
}

/** 从标题/摘要里抠金额（元），返回「1,234.56 万元」这种 */
function amountText(l) {
  const src = clean(`${l.title || ''} ${l.ai?.summary || ''} ${l.text || ''}`.slice(0, 600));
  let best = 0;
  // 亿元
  for (const m of src.matchAll(/([\d,]+(?:\.\d+)?)\s*亿元/g)) {
    const v = Number(m[1].replace(/,/g, '')) * 10000;
    if (Number.isFinite(v) && v > best) best = v;
  }
  // 万元
  for (const m of src.matchAll(/([\d,]+(?:\.\d+)?)\s*万元/g)) {
    const v = Number(m[1].replace(/,/g, ''));
    if (Number.isFinite(v) && v > best) best = v;
  }
  // 结构化的 budget 字段优先
  const b = clean(l.budget);
  if (b) return b;
  if (!best) return '';
  if (best >= 10000) return `${(best / 10000).toFixed(2).replace(/\.00$/, '')} 亿元`;
  return `${best.toLocaleString('zh-CN')} 万元`;
}

/* ---------------- 正文 ---------------- */

const S = {
  wrap: 'max-width:677px;margin:0 auto;padding:0 4px;font-size:16px;line-height:1.8;color:#2b2b2b;letter-spacing:.4px;',
  kicker: 'font-size:13px;color:#8a8a8a;letter-spacing:1px;margin:0 0 10px;',
  lead: 'margin:0 0 18px;padding:14px 16px;background:#f7f8fa;border-radius:8px;font-size:15px;color:#3d3d3d;line-height:1.85;',
  h2: 'margin:26px 0 12px;padding-left:10px;border-left:4px solid #1f6feb;font-size:17px;font-weight:700;color:#111;',
  table: 'margin:0 0 16px;border:1px solid #ececec;border-radius:10px;overflow:hidden;',
  tr: 'display:flex;border-bottom:1px solid #f0f0f0;font-size:15px;',
  trLast: 'display:flex;font-size:15px;',
  tdK: 'flex:0 0 88px;padding:11px 12px;background:#fafbfc;color:#7a7a7a;font-size:14px;',
  tdV: 'flex:1;padding:11px 12px;color:#222;word-break:break-all;',
  p: 'margin:0 0 12px;font-size:15px;color:#3d3d3d;line-height:1.9;',
  note: 'margin:18px 0 0;padding:12px 14px;background:#fbfbfb;border-radius:8px;font-size:13px;color:#8a8a8a;line-height:1.75;',
  cta: 'margin:22px 0 0;padding:16px;border:1px dashed #d6e4ff;background:#f5f9ff;border-radius:10px;text-align:center;',
  ctaT: 'margin:0 0 6px;font-size:16px;font-weight:700;color:#1f6feb;',
  ctaS: 'margin:0;font-size:13px;color:#6b7c95;line-height:1.7;',
  tag: 'display:inline-block;margin:0 6px 6px 0;padding:2px 9px;background:#eef4ff;border-radius:999px;font-size:12px;color:#1f6feb;',
  hr: 'margin:22px 0;border:0;border-top:1px solid #f0f0f0;',
};

/** 关键信息表：只放有值的行 */
function makeInfoTable(l) {
  const rows = [];
  const typeName = l.typeName || '';
  const city = cityOf(l);
  const amount = amountText(l);

  if (typeName) rows.push(['信息类型', typeName]);
  if (city) rows.push(['所在地区', city]);
  if (l.tenderer) rows.push(['招标 / 采购人', clean(l.tenderer)]);
  if (l.agency) rows.push(['代理机构', clean(l.agency)]);
  if (amount) rows.push(['预算 / 金额', amount]);
  if (l.tenderNo) rows.push(['项目编号', clean(l.tenderNo)]);
  if (l.bidDeadline) rows.push(['投标截止', clean(l.bidDeadline)]);
  if (l.sourceName) rows.push(['信息来源', clean(l.sourceName)]);

  if (!rows.length) return '';

  const body = rows
    .map(([k, v], i) => {
      const trStyle = i === rows.length - 1 ? S.trLast : S.tr;
      return `<div style="${trStyle}"><div style="${S.tdK}">${esc(k)}</div><div style="${S.tdV}">${esc(clip(v, 60))}</div></div>`;
    })
    .join('');

  return `<section style="${S.table}">${body}</section>`;
}

/** 正文段落：优先用抓回来的原文，没有就用 AI 摘要 */
function makeBody(l) {
  const raw = String(l.text || '');
  // 采集器拼的「来源：…/公告标题：…」元信息头去掉，那些在信息表里已经有了
  const stripped = raw
    .replace(/^[\s\S]{0,400}?(?=一、|二、|招标公告|采购公告|项目概况|1[、.])/, '')
    .replace(/^(来源|公告标题|公告类型|发布平台|发布时间|预算\/限价|截止时间|招标\/采购人|原文链接)[^\n]*\n/gm, '');

  const lines = stripped
    .split('\n')
    .map((s) => clean(s))
    .filter((s) => s && s.length >= 6)
    .filter((s) => !/^(原文链接|详情请点击|免责声明)/.test(s));

  let paras = [];
  if (lines.length >= 3) {
    paras = lines.slice(0, 12).map((s) => clipSentence(s, 260));
  }

  const parasHtml = paras.map((s) => `<p style="${S.p}">${esc(s)}</p>`).join('');

  // 正文太短就退回 AI 摘要
  if (parasHtml.length < 120) {
    const ai = clean(l.ai?.summary || '');
    if (ai) {
      return ai
        .split(/[。；]/)
        .filter((s) => clean(s).length >= 8)
        .slice(0, 6)
        .map((s) => `<p style="${S.p}">${esc(clean(s))}。</p>`)
        .join('');
    }
    return `<p style="${S.p}">${esc(clipSentence(raw || '暂无详细内容，请点击阅读原文查看来源页面。', 300))}</p>`;
  }
  return parasHtml;
}

function makeHtml({ listing, siteHost }) {
  const l = listing;
  const city = cityOf(l);
  const kicker = [clean(l.typeName), city, clean(l.sourceName)].filter(Boolean).join(' · ');
  const lead = clean(l.ai?.summary || '') || clipSentence(String(l.text || ''), 160);

  const tags = namesOf(l.industries)
    .concat(namesOf(l.tags))
    .slice(0, 5)
    .map((t) => `<span style="${S.tag}">${esc(t)}</span>`)
    .join('');

  const detailUrl = `https://${siteHost}/#/detail/${l.id}`;

  return `<section style="${S.wrap}">
  ${kicker ? `<p style="${S.kicker}">${esc(kicker)}</p>` : ''}
  ${lead ? `<section style="${S.lead}">${esc(lead)}</section>` : ''}

  <h2 style="${S.h2}">关键信息</h2>
  ${makeInfoTable(l)}

  <h2 style="${S.h2}">详情</h2>
  ${makeBody(l)}

  ${tags ? `<section style="margin:16px 0 0">${tags}</section>` : ''}

  <hr style="${S.hr}">

  <section style="${S.note}">
    以上内容由「小鱼来了」整理自${esc(clean(l.sourceName) || '公开渠道')}，
    仅供参考。项目的最终要求、时间节点与资格条件，请以来源机构发布的原始文件为准。
    平台不对信息的完整性与时效性作出保证，也不承担由此产生的任何责任。
  </section>

  <section style="${S.cta}">
    <p style="${S.ctaT}">小鱼来了 · 免费发布产业信息</p>
    <p style="${S.ctaS}">项目 / 投资 / 招投标 / 活动赛事 / 贸易采供 / 科技成果转化<br>AI 自动生成标题与解析，按行业和城市推给对的人</p>
  </section>
</section>`;
}

/* ---------------- 对外接口 ---------------- */

/**
 * 生成某条信息的公众号图文
 * @param {object} opts { listingId, siteHost, readMore }
 */
export async function getListingArticle({ listingId, siteHost, readMore } = {}) {
  const id = String(listingId || '').trim();
  if (!id) throw httpError(400, '缺少信息 ID');

  const l = db.collection('listings').findOne((x) => x.id === id && !x.deletedAt);
  if (!l) throw httpError(404, '信息不存在或已删除');

  const host = String(siteHost || config.siteDomain).replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const detailUrl = `https://${host}/#/detail/${l.id}`;

  // 标题：带城市前缀更像本地号，但超 64 字就只剩原标题
  const rawTitle = clean(l.title);
  const city = cityOf(l);
  let title = city && !rawTitle.startsWith(city) ? `${city}｜${rawTitle}` : rawTitle;
  if (title.length > 64) title = rawTitle.slice(0, 64);
  if (title.length > 64) title = title.slice(0, 63) + '…';

  const digest = clip(clean(l.ai?.summary || '') || clipSentence(String(l.text || ''), 108), 118);

  return {
    listingId: l.id,
    generatedAt: new Date().toISOString(),
    title: title || '小鱼来了 · 产业信息',
    digest,
    content_source_url: readMore || detailUrl,
    detailUrl,
    listing: {
      id: l.id,
      title: rawTitle,
      type: l.type || '',
      typeName: l.typeName || '',
      city,
      sourceName: l.sourceName || '',
      publishedAt: l.publishedAt || '',
      shortVideoUrl: l.shortVideoUrl || '',
    },
    stats: {
      titleLen: (title || '').length,
      digestLen: digest.length,
      htmlLen: 0, // 下面补
    },
    html: makeHtml({ listing: l, siteHost: host }),
  };
}

/**
 * 视频号文案（视频号没有对外发布 API，只能人工上传，这里把文案备好）
 *
 * 视频号的习惯：
 *   · 标题短、带钩子，突出「哪里·多少钱·什么项目」
 *   · 简介 1~2 句讲清楚对谁有用
 *   · 话题标签 3~5 个，#城市 #行业 #项目
 */
/* 中文类型名映射
 * 背景：listing.typeName 大部分是中文（招标公告 / 供应 / EPC），
 * 但采集来的数据里混了英文 id（project / trade / activity / trade-supply），
 * 直接拼成话题会出现 #activity 这种，不适合对外发布。
 * 用 taxonomy 的 CATEGORIES（含各自的 types 子表）建 id→中文 表。 */
const CN_TYPE = (() => {
  const m = new Map();
  for (const c of CATEGORIES || []) {
    if (c && c.id) m.set(c.id, c.name);
    for (const t of c.types || []) if (t && t.id) m.set(t.id, t.name);
  }
  return m;
})();

/** typeName 可能是中文也可能是英文 id，统一成中文 */
function cnTypeName(raw, category) {
  const t = clean(raw);
  if (t && /[\u4e00-\u9fa5]/.test(t)) return t;
  return CN_TYPE.get(t) || CN_TYPE.get(clean(category)) || '产业信息';
}

export async function getShortCaption({ listingId } = {}) {
  const id = String(listingId || '').trim();
  if (!id) throw httpError(400, '缺少信息 ID');

  const l = db.collection('listings').findOne((x) => x.id === id && !x.deletedAt);
  if (!l) throw httpError(404, '信息不存在或已删除');

  const city = cityOf(l);
  const amount = amountText(l);
  const typeName = cnTypeName(l.typeName, l.category);
  const title = clean(l.title);

  // 标题：视频号标题短一点更好，40 字内
  const parts = [];
  if (city) parts.push(city);
  if (amount) parts.push(amount);
  const head = parts.length ? `${parts.join('·')}｜` : '';
  let vTitle = `${head}${title}`;
  if (vTitle.length > 40) vTitle = vTitle.slice(0, 39) + '…';

  const intro =
    clipSentence(l.ai?.summary, 120) ||
    `${city || ''}${typeName}：${title}。完整信息在小鱼来了。`;

  // 话题标签
  const tags = new Set();
  if (city) tags.add(`#${city.replace(/[市县区]$/, '')}`);
  tags.add(`#${typeName.replace(/\s/g, '')}`);
  for (const t of namesOf(l.industries).concat(namesOf(l.tags))) {
    if (t && tags.size < 5) tags.add(`#${t.replace(/\s/g, '')}`);
  }
  tags.add('#小鱼来了');
  tags.add('#产业信息');

  const host = String(config.siteDomain || '').replace(/^https?:\/\//, '').replace(/\/+$/, '');

  return {
    listingId: l.id,
    hasVideo: Boolean(l.shortVideoUrl),
    videoUrl: l.shortVideoUrl || '',
    title: vTitle,
    titleLen: vTitle.length,
    intro,
    tags: [...tags].slice(0, 6),
    // 一键复制用的整段文案
    plain: [vTitle, '', intro, '', [...tags].slice(0, 6).join(' ')].join('\n'),
    siteHost: host,
  };
}

export default { getListingArticle, getShortCaption };
