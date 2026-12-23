/**
 * 多平台分发引擎（纯函数 + 轻量数据读取）
 *
 * 目标：把站内所有已发布内容（信息/项目、新闻、政策/公告）按 8 个平台的规则
 * 转成可直接使用的「分发包」：标题、正文、话题标签、摘要、封面提示与注意事项。
 *
 * 如实说明：只有微信公众号有可用的官方发布 API（建草稿箱）；
 * 其余平台没有官方图文发布 API，本模块只负责生成适配稿与台账，不模拟登录、不代发。
 */
import db from '../store/db.js';
import { config } from '../config.js';

const PHONE_RE = /\b(1[3-9]\d)\d{4}(\d{4})\b/g;

export function maskPhones(text) {
  return String(text == null ? '' : text).replace(PHONE_RE, '$1****$2');
}

export function siteOrigin() {
  if (config.publicBaseUrl) return config.publicBaseUrl.replace(/\/+$/, '');
  return 'https://' + String(config.siteDomain || 'www.xiaoyulaile.icu').replace(/^https?:\/\//, '').replace(/\/+$/, '');
}

export const PLATFORMS = [
  {
    id: 'wechat', name: '微信公众号', order: 1, mode: 'draft-api', canApi: true,
    titleMax: 64, bodyMax: 20000, digestMax: 120, tagMax: 0,
    entryUrl: 'https://mp.weixin.qq.com/',
    tips: '通过 API 推送草稿箱（需管理员账号）；推完到公众号后台确认后手动点发表。',
  },
  {
    id: 'toutiao', name: '今日头条', order: 2, mode: 'manual', canApi: false,
    titleMax: 30, bodyMax: 30000, digestMax: 120, tagMax: 5,
    entryUrl: 'https://mp.toutiao.com/profile_v4/graphic/publish',
    tips: '无官方发布 API：复制标题和正文到头条号后台发布；正文外链通常会被过滤。',
  },
  {
    id: 'baijiahao', name: '百家号', order: 3, mode: 'manual', canApi: false,
    titleMax: 30, bodyMax: 20000, digestMax: 120, tagMax: 3,
    entryUrl: 'https://baijiahao.baidu.com/builder/rc/edit?type=news',
    tips: '无官方发布 API：复制到百家号后台发布；标题建议 8-30 字，正文外链会被过滤。',
  },
  {
    id: 'zhihu', name: '知乎', order: 4, mode: 'manual', canApi: false,
    titleMax: 100, bodyMax: 20000, digestMax: 120, tagMax: 5,
    entryUrl: 'https://zhuanlan.zhihu.com/write',
    tips: '无官方发布 API：复制到知乎「写文章」发布；也可用于回答对应问题。',
  },
  {
    id: 'sohu', name: '搜狐号', order: 5, mode: 'manual', canApi: false,
    titleMax: 30, bodyMax: 20000, digestMax: 120, tagMax: 5,
    entryUrl: 'https://mp.sohu.com/mpfe/v3/main/news/add',
    tips: '无官方发布 API：复制到搜狐号后台发布。',
  },
  {
    id: 'xiaohongshu', name: '小红书', order: 6, mode: 'manual', canApi: false,
    titleMax: 20, bodyMax: 1000, digestMax: 120, tagMax: 10,
    entryUrl: 'https://creator.xiaohongshu.com/publish/publish',
    tips: '无官方发布 API：已按小红书规则压缩到 20 字标题 + 1000 字正文；正文不放外链，需配图后人工发布。',
  },
  {
    id: 'douyin', name: '抖音', order: 7, mode: 'manual', canApi: false,
    titleMax: 30, bodyMax: 1000, digestMax: 120, tagMax: 5,
    entryUrl: 'https://creator.douyin.com/creator-micro/content/upload',
    tips: '无官方图文发布 API：复制文案到抖音创作者中心，配封面/图片或视频后人工发布。',
  },
  {
    id: 'shipinhao', name: '视频号', order: 8, mode: 'manual', canApi: false,
    titleMax: 16, bodyMax: 1000, digestMax: 120, tagMax: 5,
    entryUrl: 'https://channels.weixin.qq.com/platform/post/create',
    tips: '视频号没有内容发布接口：复制短标题和描述，到视频号助手配视频/图片后人工发表。',
  },
];

const PLATFORM_MAP = new Map(PLATFORMS.map((p) => [p.id, p]));
const TYPE_LABELS = {
  listings: '信息/项目',
  news: '新闻资讯',
  hz_notices: '政策公告',
  kfq_news: '开发区动态',
};

export function platformList() {
  return PLATFORMS.map((p) => ({ ...p }));
}

function cleanText(s) {
  return maskPhones(String(s == null ? '' : s)
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n'))
    .trim();
}

function clip(text, max) {
  const s = String(text == null ? '' : text);
  if (!max || s.length <= max) return { text: s, truncated: false };
  return { text: s.slice(0, Math.max(0, max - 1)).trimEnd() + '…', truncated: true };
}

/** 新闻正文清洗：去掉抓取页面留下的导航/作者/栏目噪声，保留正文逐字内容 */
function cleanNewsBody(text, title) {
  const NOISE = /^(主题色|RSS订阅|收藏IT之家|软媒应用|App客户端|要知App|软媒魔方|iPhone|Win10|Win11|首页 >|作者：|责编：|编辑：|责任编辑：|发布时间|文章来源|本文来源|原标题：|点击|分享到|返回顶部|上一篇|下一篇|相关阅读|推荐阅读)/;
  const titleClean = cleanText(title || '');
  const lines = cleanText(text).split(/\n+/);
  const out = [];
  for (const raw of lines) {
    const s = raw.trim();
    if (!s) continue;
    if (NOISE.test(s)) continue;
    if (titleClean && s === titleClean) continue;
    out.push(s);
  }
  return out.join('\n');
}

function firstNonEmpty(...vals) {
  for (const v of vals) {
    const s = String(v == null ? '' : v).trim();
    if (s) return s;
  }
  return '';
}

function normalizeTags(arr) {
  const out = [];
  for (const raw of arr || []) {
    const t = String(raw || '').replace(/^#/, '').trim();
    if (t && t.length <= 20 && !out.includes(t)) out.push(t);
  }
  return out;
}

function openUrl(url) {
  const u = String(url || '').trim();
  if (!u) return '';
  if (/^https?:\/\//i.test(u)) return u;
  if (u.startsWith('/')) return 'https://kfq.lishui.gov.cn' + u;
  return u;
}

/** 读取全部已发布内容，统一成同一套结构 */
export function loadPublishedItems() {
  const items = [];

  for (const x of db.collection('listings').all()) {
    if (x.status && x.status !== 'published' && x.status !== 'active') continue;
    const body = cleanText(firstNonEmpty(x.text, x.subtitle, x.title));
    items.push({
      type: 'listings', typeLabel: TYPE_LABELS.listings, id: x.id,
      title: cleanText(x.title || ''),
      summary: cleanText(firstNonEmpty(x.subtitle, body.slice(0, 160))),
      body,
      sourceName: cleanText(firstNonEmpty(x.sourceName, x.ownerSnapshot?.nickname, '小鱼来了')),
      sourceUrl: siteOrigin() + '/#/detail/' + encodeURIComponent(x.id),
      originUrl: cleanText(x.link || ''),
      publishedAt: x.publishedAt || x.createdAt || '',
      tags: normalizeTags([...(Array.isArray(x.tags) ? x.tags : []), ...(Array.isArray(x.keywords) ? x.keywords : []), x.typeName, ...(Array.isArray(x.cities) ? x.cities : [])]),
      category: cleanText(firstNonEmpty(x.typeName, x.category, '')),
      region: cleanText((Array.isArray(x.cities) ? x.cities : []).join(' / ')),
      coverUrl: '',
    });
  }

  for (const x of db.collection('news').all()) {
    let body = cleanNewsBody(firstNonEmpty(x.text, x.summary, x.title), x.title);
    if (!body) body = cleanText(firstNonEmpty(x.summary, x.title));
    items.push({
      type: 'news', typeLabel: TYPE_LABELS.news, id: x.id,
      title: cleanText(x.title || ''),
      summary: cleanText(firstNonEmpty(x.summary, body.slice(0, 160))),
      body,
      sourceName: cleanText(firstNonEmpty(x.sourceName, '网络公开信息')),
      sourceUrl: siteOrigin() + '/#/news/' + encodeURIComponent(x.id),
      originUrl: cleanText(x.url || ''),
      publishedAt: x.publishedAt || x.fetchedAt || x.createdAt || '',
      tags: normalizeTags([...(Array.isArray(x.tags) ? x.tags : []), x.sourceCategory]),
      category: cleanText(firstNonEmpty(x.sourceCategory, '')),
      region: '',
      coverUrl: cleanText(x.coverUrl || ''),
    });
  }

  for (const x of db.collection('hz_notices').all()) {
    if (x.enabled === false) continue;
    const meta = [x.dept, x.date, x.tag].filter(Boolean).join(' · ');
    items.push({
      type: 'hz_notices', typeLabel: TYPE_LABELS.hz_notices, id: x.id,
      title: cleanText(x.title || ''),
      summary: cleanText(meta || x.title || ''),
      body: cleanText([x.title, meta ? `发布单位 / 时间 / 类型：${meta}` : '', x.url ? `原文链接：${x.url}` : ''].filter(Boolean).join('\n')),
      sourceName: cleanText(firstNonEmpty(x.dept, '杭州市')),
      sourceUrl: cleanText(x.url || ''),
      originUrl: cleanText(x.url || ''),
      publishedAt: x.date || x.createdAt || '',
      tags: normalizeTags([x.tag, x.dept, '政策']),
      category: cleanText(firstNonEmpty(x.tag, '通知公告')),
      region: '杭州',
      coverUrl: '',
    });
  }

  for (const x of db.collection('kfq_news').all()) {
    const url = openUrl(x.url);
    items.push({
      type: 'kfq_news', typeLabel: TYPE_LABELS.kfq_news, id: x.id,
      title: cleanText(x.title || ''),
      summary: cleanText([x.colName, x.date].filter(Boolean).join(' · ') || x.title || ''),
      body: cleanText([x.title, x.colName ? `栏目：${x.colName}` : '', x.date ? `发布日期：${x.date}` : '', url ? `原文链接：${url}` : ''].filter(Boolean).join('\n')),
      sourceName: cleanText('丽水经济技术开发区'),
      sourceUrl: url,
      originUrl: url,
      publishedAt: x.date || x.firstSeenAt || x.createdAt || '',
      tags: normalizeTags([x.colName, '丽水经开区']),
      category: cleanText(firstNonEmpty(x.colName, '')),
      region: '丽水',
      coverUrl: '',
    });
  }

  items.sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
  return items;
}

export function getPublishedItem(type, id) {
  const t = String(type || '');
  const i = String(id || '');
  return loadPublishedItems().find((x) => x.type === t && x.id === i) || null;
}

export function filterItems(items, { type = '', q = '' } = {}) {
  let out = items;
  if (type) out = out.filter((x) => x.type === type);
  const kw = String(q || '').trim().toLowerCase();
  if (kw) {
    out = out.filter((x) => (x.title + ' ' + x.summary + ' ' + x.sourceName + ' ' + x.body).toLowerCase().includes(kw));
  }
  return out;
}

function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function paragraphs(text) {
  return String(text || '').split(/\n+/).map((s) => s.trim()).filter(Boolean);
}

export function buildWeChatArticle(item) {
  const body = cleanText(item.body || item.summary || item.title);
  const parts = paragraphs(body);
  const lead = cleanText(item.summary || parts[0] || item.title);
  const S = {
    wrap: 'max-width:677px;margin:0 auto;padding:0 4px;font-size:16px;line-height:1.8;color:#2b2b2b;',
    lead: 'margin:0 0 18px;padding:14px 16px;background:#f7f8fa;border-radius:8px;font-size:15px;color:#3d3d3d;',
    h2: 'margin:24px 0 10px;padding-left:10px;border-left:4px solid #1f6feb;font-size:17px;font-weight:700;color:#111;',
    p: 'margin:0 0 12px;font-size:15px;color:#3d3d3d;',
    foot: 'margin:28px 0 0;padding-top:14px;border-top:1px solid #eee;font-size:12.5px;color:#9a9a9a;line-height:1.7;',
  };
  const bodyHtml = parts.length
    ? parts.map((p) => `<p style="${S.p}">${escHtml(p)}</p>`).join('')
    : `<p style="${S.p}">${escHtml(lead)}</p>`;
  const html = `<section style="${S.wrap}">
  <p style="${S.lead}">${escHtml(lead)}</p>
  <p style="${S.h2}">详细信息</p>
  ${bodyHtml}
  <p style="${S.foot}">来源：${escHtml(item.sourceName || '小鱼来了')}${item.publishedAt ? ' · ' + escHtml(String(item.publishedAt).slice(0, 10)) : ''}<br>
  ${item.type === 'listings' ? '信息由小鱼来了平台用户发布，交易前请自行核实对方资质与信息真实性。' : '信息来源于公开渠道，仅供参考；如有侵权或内容异议请联系删除。'}<br>
  —— 小鱼来了 · AI 信息发布平台</p>
</section>`;
  const title = clip(cleanText(item.title || ''), 64);
  const digest = clip(cleanText(firstNonEmpty(item.summary, item.body, item.title)), 120);
  return {
    title: title.text,
    digest: digest.text,
    html,
    content_source_url: item.sourceUrl || '',
    date: String(item.publishedAt || new Date().toISOString()).slice(0, 10),
    coverKey: 'dist-' + item.type + '-' + item.id,
    author: '小鱼来了',
    warnings: [
      title.truncated ? '标题超过 64 字，已截断' : '',
      digest.truncated ? '摘要超过 120 字，已截断' : '',
      '推草稿后不会自动发表，请到公众号后台确认内容与封面再点发表。',
    ].filter(Boolean),
  };
}

function isShortPlatform(id) {
  return id === 'xiaohongshu' || id === 'douyin' || id === 'shipinhao';
}

/** 生成某条内容在某个平台的分发包 */
export function buildPack(item, platformId) {
  const p = PLATFORM_MAP.get(String(platformId || ''));
  if (!p) throw Object.assign(new Error('未知平台：' + platformId), { code: 'bad_platform' });
  if (!item) throw Object.assign(new Error('内容不存在'), { code: 'not_found' });

  const warnings = [];
  if (p.id === 'wechat') {
    const art = buildWeChatArticle(item);
    return {
      platform: p.id, name: p.name, mode: p.mode, canApi: p.canApi, entryUrl: p.entryUrl,
      title: art.title, body: cleanText(item.body || item.summary || item.title),
      html: art.html, digest: art.digest, contentSourceUrl: item.sourceUrl || '',
      tags: [], titleCount: art.title.length, bodyCount: String(item.body || '').length,
      titleMax: p.titleMax, bodyMax: p.bodyMax, digestMax: p.digestMax, tagMax: p.tagMax,
      warnings: Array.from(new Set([...(art.warnings || []), ...warnings])), tips: p.tips,
    };
  }

  const titleClip = clip(cleanText(item.title || ''), p.titleMax);
  if (titleClip.truncated) warnings.push(`标题超过 ${p.titleMax} 字，已截断（完整标题请放正文首行）`);

  const cleanBody = cleanText(item.body || item.summary || item.title);
  const cleanSummary = cleanText(item.summary || '');
  const baseTags = normalizeTags([...item.tags, item.typeLabel]).slice(0, p.tagMax);
  const tagLine = baseTags.length
    ? (isShortPlatform(p.id) ? baseTags.map((t) => '#' + t.replace(/\s+/g, '')).join(' ') : baseTags.join('、'))
    : '';

  let body = '';
  if (isShortPlatform(p.id)) {
    const header = cleanSummary && cleanSummary !== titleClip.text ? '\n' + cleanSummary : '';
    const head = titleClip.text + header;
    const core = paragraphs(cleanBody).filter((x) => x !== titleClip.text).join('\n');
    const limit = p.bodyMax;
    const footParts = ['来源：' + (item.sourceName || '小鱼来了'), '—— 小鱼来了 · AI 信息发布平台'];
    const foot = '\n\n' + footParts.join('\n');
    const tagsPart = tagLine ? '\n' + tagLine : '';
    const budget = Math.max(80, limit - head.length - foot.length - tagsPart.length - 2);
    const coreClip = clip(core || cleanBody, budget);
    if (coreClip.truncated) warnings.push(`正文超过平台 ${p.bodyMax} 字上限，已压缩，请按需补充`);
    body = (head + '\n\n' + coreClip.text + foot + tagsPart).slice(0, limit).trim();
    if (p.id === 'xiaohongshu') {
      warnings.push('小红书正文不放外链，已省略原文链接；可配图后人工发布。');
    } else if (p.id === 'douyin') {
      warnings.push('抖音需在创作者中心配封面/图片或视频后发布。');
    } else if (p.id === 'shipinhao') {
      warnings.push('视频号没有内容发布接口，需在视频号助手人工上传。');
    }
  } else {
    const full = cleanBody || titleClip.text;
    const srcLine = [item.sourceName ? '来源：' + item.sourceName : '', item.publishedAt ? '时间：' + String(item.publishedAt).slice(0, 10) : ''].filter(Boolean).join(' · ');
    const linkLine = item.sourceUrl ? '原文：' + item.sourceUrl : '';
    const foot = '\n\n' + [srcLine, linkLine, '—— 小鱼来了 · AI 信息发布平台'].filter(Boolean).join('\n');
    const core = clip(full, Math.max(100, p.bodyMax - foot.length - (tagLine ? tagLine.length + 2 : 0) - 4));
    if (core.truncated) warnings.push(`正文超过 ${p.bodyMax} 字上限，已截断`);
    body = [core.text, tagLine ? '话题：' + tagLine : '', foot].filter(Boolean).join('\n').slice(0, p.bodyMax).trim();
    if (p.id === 'toutiao' || p.id === 'baijiahao' || p.id === 'sohu') {
      warnings.push('正文中的外链可能被平台过滤，原文链接可放「来源」或评论区。');
    }
    if (p.id === 'zhihu') warnings.push('知乎可直接发文章；若作为回答，请把标题改成问题形式。');
  }

  const digest = clip(cleanText(firstNonEmpty(cleanSummary, cleanBody, item.title)), p.digestMax || 120);

  return {
    platform: p.id, name: p.name, mode: p.mode, canApi: p.canApi, entryUrl: p.entryUrl,
    title: titleClip.text, body, html: '', digest: digest.text,
    contentSourceUrl: item.sourceUrl || '',
    tags: baseTags,
    titleCount: titleClip.text.length, bodyCount: body.length,
    titleMax: p.titleMax, bodyMax: p.bodyMax, digestMax: p.digestMax, tagMax: p.tagMax,
    warnings: Array.from(new Set(warnings)), tips: p.tips,
  };
}

export function buildAllPacks(item) {
  return PLATFORMS.slice().sort((a, b) => a.order - b.order).map((p) => buildPack(item, p.id));
}

/* ------------------------------ 分发台账 ------------------------------ */
const recordsCol = () => db.collection('geo_distribution');

export function recordKey(type, id, platform) {
  return `${type}:${id}:${platform}`;
}

export function listRecords() {
  return recordsCol().all();
}

export function recordsForItem(type, id) {
  const out = {};
  for (const r of recordsCol().all()) {
    if (r.itemType === type && r.itemId === id) out[r.platform] = r;
  }
  return out;
}

export function setRecord({ type, id, platform, status, url = '', note = '', by = '', itemTitle = '' }) {
  if (!PLATFORM_MAP.has(platform)) throw Object.assign(new Error('未知平台'), { code: 'bad_platform' });
  const allowed = ['pending', 'draft', 'published', 'failed'];
  if (!allowed.includes(status)) throw Object.assign(new Error('状态不合法'), { code: 'bad_status' });
  const key = recordKey(type, id, platform);
  const col = recordsCol();
  const patch = {
    itemType: type, itemId: id, platform,
    status, url: String(url || '').slice(0, 500), note: String(note || '').slice(0, 500),
    by: String(by || '').slice(0, 60),
    itemTitle: String(itemTitle || '').slice(0, 200),
    at: new Date().toISOString(),
  };
  if (status === 'pending') {
    const cur = col.get(key);
    if (cur) { col.update(key, { ...patch, status: 'pending', url: '', note: '' }); db.flush(); }
    return col.get(key) || null;
  }
  const cur = col.get(key);
  const saved = cur ? col.update(key, patch) : col.insert({ id: key, ...patch });
  db.flush();
  return saved;
}

export function overview() {
  const items = loadPublishedItems();
  const records = listRecords();
  const byStatus = {};
  const byPlatform = {};
  for (const p of PLATFORMS) byPlatform[p.id] = { draft: 0, published: 0, failed: 0, pending: 0, total: 0 };
  for (const r of records) {
    if (!r.platform) continue;
    byStatus[r.status] = (byStatus[r.status] || 0) + 1;
    if (!byPlatform[r.platform]) byPlatform[r.platform] = { draft: 0, published: 0, failed: 0, pending: 0, total: 0 };
    if (r.status !== 'pending') byPlatform[r.platform][r.status] = (byPlatform[r.platform][r.status] || 0) + 1;
    byPlatform[r.platform].total++;
  }
  const counts = { all: items.length, listings: 0, news: 0, hz_notices: 0, kfq_news: 0 };
  for (const it of items) counts[it.type] = (counts[it.type] || 0) + 1;
  return {
    counts, platforms: platformList(), byPlatform,
    stats: {
      totalItems: items.length,
      platforms: PLATFORMS.length,
      published: (byStatus.published || 0),
      drafts: (byStatus.draft || 0),
      distributed: records.filter((r) => r.status === 'published' || r.status === 'draft').length,
    },
  };
}

export function itemProgressMap() {
  const map = {};
  for (const r of listRecords()) {
    const key = r.itemType + ':' + r.itemId;
    if (!map[key]) map[key] = {};
    if (r.status && r.status !== 'pending') map[key][r.platform] = r.status;
  }
  return map;
}

export function listItems({ type = '', q = '', page = 1, pageSize = 20 } = {}) {
  const all = filterItems(loadPublishedItems(), { type, q });
  const ps = Math.max(1, Math.min(100, Number(pageSize) || 20));
  const pg = Math.max(1, Number(page) || 1);
  const progress = itemProgressMap();
  const slice = all.slice((pg - 1) * ps, pg * ps).map((it) => ({
    type: it.type, typeLabel: it.typeLabel, id: it.id, title: it.title,
    summary: it.summary, sourceName: it.sourceName, sourceUrl: it.sourceUrl,
    publishedAt: it.publishedAt, tags: it.tags, category: it.category, region: it.region,
    distribution: progress[it.type + ':' + it.id] || {},
  }));
  return { items: slice, total: all.length, page: pg, pageSize: ps };
}

export default {
  PLATFORMS, platformList, loadPublishedItems, getPublishedItem, filterItems,
  buildPack, buildAllPacks, buildWeChatArticle, maskPhones, overview, listItems,
  itemProgressMap, recordsForItem, setRecord, listRecords, siteOrigin, recordKey,
};
