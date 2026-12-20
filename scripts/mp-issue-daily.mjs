#!/usr/bin/env node
/**
 * 公众号每日内容生成器（2026-12-20 按需求重写）
 *
 * 四条硬要求：
 *   ① 开头加「关注公众号」引导 —— 目标：快速涨到 100 粉
 *   ② 结尾带上「服务号已发内容 + 链接」做互推
 *   ③ 正文要详细、含图文 —— 不能只给一个标题
 *   ④ 最后加「小鱼来了介绍」
 *
 * 两条选品规则（上一轮定的）：
 *   · 发过的永不再发（data/mp-ledger.json 台账）
 *   · 快到期的优先：投标截止 ≤4 天单独成板块并置顶提示
 *
 * 用法：
 *   node scripts/mp-issue-daily.mjs                     # 今天
 *   node scripts/mp-issue-daily.mjs --date=2026-12-20
 *   node scripts/mp-issue-daily.mjs --detail=5 --max=20 --dry
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.env.XYL_BASE || 'https://www.xiaoyulaile.icu').replace(/\/+$/, '');
const LEDGER = path.join(ROOT, 'data', 'mp-ledger.json');
const PUBLISHED = path.join(ROOT, 'data', 'mp-published.json'); // 服务号已发内容（互推用）
const DAY = 86400000;

const argv = process.argv.slice(2);
const arg = (n, d = '') => {
  const hit = argv.find((a) => a === `--${n}` || a.startsWith(`--${n}=`));
  if (!hit) return d;
  const i = hit.indexOf('=');
  return i === -1 ? '1' : hit.slice(i + 1);
};
const DRY = argv.includes('--dry');
/*
 * 服务号内容暂时下线（用户 2026-12-20 要求）。
 * 恢复时加 --with-service，不用改代码。
 */
const WITH_SERVICE = argv.includes('--with-service');
const todayCn = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const date = arg('date') || todayCn;
const DETAIL = Number(arg('detail') || 4); // 详细展开几条
const MAX = Number(arg('max') || 20); // 速览最多几条
const DEADLINE_DAYS = Number(arg('deadline') || 4); // 投标截止提醒窗口

/* ---------------------------- 工具 ---------------------------- */
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clip = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};
const cityOf = (it) => it?.cities?.[0]?.name || '';
const industryOf = (it) => (it?.industries || []).map((x) => x.name).filter(Boolean).join(' / ');
const typeOf = (it) => it?.typeName || it?.categoryName || '';
const srcOf = (it) => it?.sourceName || (it?.bidding && it.bidding.sourceSite) || '';

function money(text) {
  let best = 0;
  for (const m of String(text || '').matchAll(/([\d]+(?:\.\d+)?)\s*(亿元|亿|万元|万|元)/g)) {
    const n = Number(m[1]);
    if (!Number.isFinite(n)) continue;
    const u = m[2];
    best = Math.max(best, u.includes('亿') ? n * 10000 : u === '元' ? n / 10000 : n);
  }
  return best;
}
const fmtMoney = (w) => (!w ? '' : w >= 10000 ? `${(w / 10000).toFixed(2).replace(/\.?0+$/, '')} 亿元` : `${Math.round(w)} 万元`);

function shortTitle(s, n = 999) {
  let t = String(s || '').replace(/^关于/, '').replace(/[\[【][^\]】]{0,40}[\]】]\s*$/, '').trim();
  t = t
    .replace(/(公开招标公告|招标公告|中标结果公告|中标公告|采购公告|更正公告|成交公告|候选人公示|结果公告|公示)\s*$/, '')
    .replace(/的\s*$/, '')
    .replace(/[，,、。；;：:]\s*$/, '');
  return t.length > n ? `${t.slice(0, n)}…` : t;
}

/** 拉单条详情（详情里有公告原文 text，比列表里的 AI 摘要实在得多） */
async function fetchDetail(id) {
  try {
    const r = await fetch(`${BASE}/api/listings/${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(20000) });
    const j = await r.json();
    return j?.data?.listing || null;
  } catch {
    return null;
  }
}

/**
 * 抓到的值经常「串到下一个字段」：
 *   资质要求：… 三级  从业人员资格要求：…二级  提醒 本项目不需要到场答辩 …
 * 所以在下一个字段名处截断，否则要点会越写越长、还夹着无关内容。
 */
const NEXT_LABEL = /(交易方式|交易组织形式|评标办法|资金来源|提疑截止|项目编号|工程名称|从业人员资格|提醒|是否需要到场答辩|公告期限|联系方式|报名时间|竞价|开标地点)/;
function cutAtNextLabel(s) {
  const t = String(s || '').trim();
  const i = t.search(NEXT_LABEL);
  // 只要出现下一个字段名就截断（哪怕位置很靠前，如「环山乡 交易方式 …」）
  const cut = i > 0 ? t.slice(0, i) : t;
  return cut.replace(/[，,、；;：:\s]+$/, '').trim();
}

/**
 * 从公告原文里抠「人话要点」。
 *
 * 为什么要抠：列表里的 summary 是 AI 生成的套话（「所属…行业；位于…；金额未披露」），
 * 通篇在重复标题。公告原文反而有建设单位、资质要求、工期、开标时间这些硬信息。
 */
function extractPoints(full) {
  const txt = String(full?.text || '').replace(/\s+/g, ' ').trim();
  const b = full?.bidding || {};
  const out = [];
  const push = (k, v) => {
    const val = cutAtNextLabel(v);
    if (!val) return;
    if (out.some((x) => x.startsWith(`${k}：`))) return;
    out.push(`${k}：${val}`);
  };

  push('建设单位', b.tenderer);
  if (!b.tenderer) {
    const m = txt.match(/(?:建设单位|招标人|采购人|发包人)[:：]?\s*([^\s，。；]{4,40})/);
    if (m) push('建设单位', m[1]);
  }
  push('项目区域', b.region);
  push('项目类型', b.projectType);
  push('投标截止', b.bidDeadline);
  push('开标时间', b.bidOpenAt);
  push('招标编号', b.tenderNo);

  // 原文里的关键项（有就写，没有不硬凑）；先掐掉尾部的下一个字段
  const grab = (label, re) => {
    const m = txt.match(re);
    if (m && m[1]) push(label, m[1]);
  };
  grab('资质要求', /(?:资质要求|投标人资格要求|资格要求)[:：]?\s*([^。]{6,110})/);
  grab('工期/服务期', /(?:工期|服务期|监理服务期)[:：]?\s*([^。]{2,40})/);
  grab('建设规模', /(?:建设规模|项目规模|工程规模)[:：]?\s*([^。]{6,100})/);
  grab('预算/金额', /(?:预算金额|合同估算价|招标控制价|投资额)[:：]?\s*([^。]{4,40})/);
  grab('地点', /(?:建设地点|项目地点|工程地点)[:：]?\s*([^。]{4,60})/);
  return out.slice(0, 7);
}

/**
 * 去重后的「一句概述」。
 *
 * 公告原文开头往往是一串网页导航（「首页 通知公告 交易信息 …」），
 * 直接截前 160 字会把垃圾当正文。这里先洗掉噪音，再挑第一句人话；
 * 洗不干净就返回空 —— 宁可只显示要点，也不把导航当内容。
 */
const NAV_WORDS = /(首页|通知公告|交易信息|主体资信|曝光台|政策文件|当前位置|小额交易|小额电子标|招标公告\(新\)|小额工程（施工、监理）|交易公告|签章版|\.pdf)/g;

function leadParagraph(full, fallback, title = '') {
  const txt = String(full?.text || '').replace(/\s+/g, ' ').trim();
  if (txt) {
    // 面包屑导航（首页 > 小额交易 > 招标公告 …）整段丢掉
    let cleaned = txt.replace(NAV_WORDS, ' ').replace(/\s+/g, ' ').trim();
    cleaned = cleaned.replace(/^(?:[^<>]{0,30}>\s*)+/, ' ').replace(/\s+/g, ' ').trim();
    // 标题常在开头重复两三次，去掉
    const t = String(title || full?.title || '').trim();
    if (t) {
      for (let i = 0; i < 3; i += 1) {
        cleaned = cleaned.replace(t, ' ').replace(/\s+/g, ' ').trim();
      }
    }
    const segs = cleaned
      .split(/(?<=[。；])/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 24);
    // 仍带字段标签/日期的片段不是正文，跳过
    const LABELS = /(工程名称|项目编号|提疑截止|交易方式|评标办法|资金来源|公告期限|从业人员资格|签章版|\.pdf)/;
    const good = segs.find((s) => !LABELS.test(s) && !/^[\d\s/年月日：:]+$/.test(s));
    if (good) return clip(good, 150);
  }
  const fb = String(fallback || '').replace(/\s+/g, ' ').trim();
  // 套话摘要（「所属…行业；位于…；金额未披露」）不如不要
  if (fb && !/^(所属|核心内容)/.test(fb)) return clip(fb, 150);
  return '';
}

/** 投标截止还剩几天 */
function deadlineLeft(it) {
  const raw = it?.bidding?.bidDeadline || it?.bidding?.bidOpenAt || '';
  if (!raw) return null;
  const t = Date.parse(String(raw).replace(/\//g, '-').replace(/\s+/, 'T'));
  if (!Number.isFinite(t)) return null;
  return (t - Date.now()) / DAY;
}

function deadlineText(it) {
  const raw = it?.bidding?.bidDeadline || '';
  return raw ? String(raw).replace(/:\d{2}$/, '').trim() : '';
}

/* ---------------------------- 台账 ---------------------------- */
async function readJson(p, fallback) {
  try {
    return JSON.parse(await fs.readFile(p, 'utf8'));
  } catch {
    return fallback;
  }
}
const ledger = await readJson(LEDGER, { ids: [], log: [] });
const published = await readJson(PUBLISHED, { service: [], sub: [] });

/*
 * --force：同一天重新生成。
 * 语义是「替换今天这一期」，不是「再发一期」——
 * 所以要先把今天上一版占用的 id 从台账里释放，否则重跑会跳过错过的条目，
 * 越重跑内容越差。只释放「仅被今天用过」的 id，别的日期的记录不动。
 */
const FORCE = argv.includes('--force');
let effectiveIds = [...(ledger.ids || [])];
let effectiveLog = [...(ledger.log || [])];
if (FORCE) {
  const prev = effectiveLog.filter((x) => x.date === date);
  if (prev.length) {
    const usedByOthers = new Set(
      effectiveLog.filter((x) => x.date !== date).flatMap((x) => x.ids || []),
    );
    const release = new Set(prev.flatMap((x) => x.ids || []));
    for (const id of release) if (!usedByOthers.has(id)) effectiveIds = effectiveIds.filter((x) => x !== id);
    effectiveLog = effectiveLog.filter((x) => x.date !== date);
    console.log(`[force] 释放 ${date} 上一版占用的 ${release.size} 条（其余日期不受影响）`);
  }
}
const usedIds = new Set(effectiveIds);

/* ---------------------------- 取材 ---------------------------- */
async function fetchAll(limit = 800) {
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

const all = await fetchAll();
const now = Date.now();
const alive = all.filter((it) => {
  const exp = Date.parse(it.expiresAt || '');
  return !Number.isFinite(exp) || exp > now;
});
const fresh = alive.filter((it) => !usedIds.has(it.id));

/* 打分：新鲜 + 快截止 + 金额 + 本地 */
const dayStart = Date.parse(`${date}T00:00:00+08:00`);
function score(it) {
  let s = 0;
  const created = Date.parse(it.publishedAt || it.createdAt || '') || 0;
  if (created >= dayStart) s += 40;
  else if (created >= dayStart - DAY) s += 25;
  else if (created >= dayStart - 3 * DAY) s += 12;

  const dl = deadlineLeft(it);
  if (dl != null && dl >= 0 && dl <= DEADLINE_DAYS) {
    s += dl <= 1 ? 90 : dl <= 2 ? 70 : 45; // 快截止最值钱：错过就没了
  }

  const amt = money(`${it.title || ''} ${it.summary || ''}`);
  if (amt) s += Math.min(8 + Math.log10(amt + 1) * 4, 22);

  const c = cityOf(it);
  if (/杭州/.test(c)) s += 18;
  else if (/宁波|温州|绍兴|嘉兴|金华|台州|湖州|衢州|丽水|舟山/.test(c)) s += 12;

  s += (Number(it?.reliability?.score) || 0) / 10;
  if (it.coverUrl) s += 5;
  if ((it.summary || '').length >= 60) s += 6; // 有料可写才选中
  return s;
}

const ranked = fresh.map((it) => ({ it, score: score(it), dl: deadlineLeft(it) })).sort((a, b) => b.score - a.score);

/* 「即将截止」板块：投标截止在窗口内，独立于头条 */
const closing = ranked
  .filter((r) => r.dl != null && r.dl >= 0 && r.dl <= DEADLINE_DAYS)
  .filter((r) => r !== ranked[0]) // 头条已经单独展示，别在下面重复一遍
  .sort((a, b) => a.dl - b.dl)
  .slice(0, 8);

const headline = ranked[0] || null;
if (!headline) {
  console.error(`没有可用信息（在架 ${alive.length} 条，全部已在台账里）。`);
  process.exit(2);
}

/* 详细展开：头条 + 接下来几条（快截止的已在上面板块里，这里不重复） */
const closingIds = new Set(closing.map((c) => c.it.id));
const detailPool = ranked.filter((r) => r !== headline && !closingIds.has(r.it.id));
const details = [];
for (const r of detailPool) {
  if (details.length >= DETAIL) break;
  details.push(r);
}
const detailIds = new Set(details.map((d) => d.it.id));

/* 速览：剩下的按城市轮流取 */
const rest = ranked.filter((r) => r !== headline && !detailIds.has(r.it.id) && !closingIds.has(r.it.id));
const byCity = new Map();
for (const r of rest) {
  const c = cityOf(r.it) || '其他地区';
  if (!byCity.has(c)) byCity.set(c, []);
  byCity.get(c).push(r);
}
const ordered = [...byCity.entries()].sort((a, b) => (a[0] === '其他地区' ? 1 : b[0] === '其他地区' ? -1 : b[1].length - a[1].length));
const briefs = [];
let round = 0;
while (briefs.length < MAX) {
  let added = 0;
  for (const [city, list] of ordered) {
    if (briefs.length >= MAX) break;
    const r = list[round];
    if (!r) continue;
    briefs.push({ id: r.it.id, title: shortTitle(r.it.title, 46), city, amt: money(`${r.it.title} ${r.it.summary || ''}`) });
    added += 1;
  }
  if (!added) break;
  round += 1;
}

const pickedIds = [...new Set([headline.it.id, ...details.map((d) => d.it.id), ...closing.map((c) => c.it.id), ...briefs.map((b) => b.id)])];
const stats = { available: alive.length, alreadySent: alive.length - fresh.length, picked: pickedIds.length, closing: closing.length };

/* ---------------------------- 图片 ---------------------------- */
const outDir = path.join(ROOT, 'data', 'mp-issue', date);
const imgDir = path.join(outDir, 'images');

/** 把条目封面下载到本地（相对路径补全站点域名） */
async function downloadCover(it, tag) {
  const raw = it.coverUrl || it.cover?.url || '';
  if (!raw) return '';
  const url = raw.startsWith('http') ? raw : BASE + raw;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) return '';
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 1024) return '';
    const ext = /\.png$/i.test(raw) ? 'png' : 'jpg';
    const name = `${tag}.${ext}`;
    if (!DRY) {
      await fs.mkdir(imgDir, { recursive: true });
      await fs.writeFile(path.join(imgDir, name), buf);
    }
    return `images/${name}`;
  } catch {
    return '';
  }
}

/* ---------------------------- 排版 ---------------------------- */
const S = {
  wrap: 'max-width:677px;margin:0 auto;padding:0 4px;font-size:16px;line-height:1.8;color:#2b2b2b;letter-spacing:.4px;',
  follow: 'margin:0 0 16px;padding:14px 16px;background:linear-gradient(135deg,#1f6feb,#12a05b);border-radius:12px;color:#fff;',
  followT: 'margin:0 0 6px;font-size:17px;font-weight:700;color:#fff;',
  followD: 'margin:0;font-size:14px;line-height:1.75;color:#eaf2ff;',
  kicker: 'font-size:13px;color:#8a8a8a;letter-spacing:1px;margin:0 0 10px;',
  lead: 'margin:0 0 18px;padding:12px 14px;background:#f7f8fa;border-radius:8px;font-size:15px;color:#444;',
  h2: 'margin:28px 0 12px;padding-left:10px;border-left:4px solid #1f6feb;font-size:17px;font-weight:700;color:#111;',
  card: 'margin:0 0 18px;padding:16px;border:1px solid #ececec;border-radius:12px;',
  h3: 'margin:0 0 10px;font-size:17px;font-weight:700;line-height:1.6;color:#111;',
  meta: 'margin:0 0 10px;font-size:13px;color:#8a8a8a;line-height:1.7;',
  p: 'margin:0 0 10px;font-size:15px;color:#444;',
  img: 'display:block;width:100%;height:auto;border-radius:8px;margin:0 0 12px;',
  city: 'margin:18px 0 8px;font-size:14px;font-weight:700;color:#1f6feb;',
  item: 'margin:0 0 8px;padding-left:12px;font-size:15px;color:#333;',
  urgent: 'margin:0 0 10px;padding:12px 14px;background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;',
  urgentT: 'margin:0 0 8px;font-size:15px;font-weight:700;color:#c2410c;',
  urgentRow: 'margin:0 0 8px;font-size:14.5px;color:#333;line-height:1.7;',
  past: 'margin:0 0 8px;padding-left:12px;font-size:14.5px;color:#1f6feb;',
  intro: 'margin:0 0 10px;padding:16px;background:#f6f9ff;border:1px solid #dbe6fb;border-radius:12px;',
  introT: 'margin:0 0 8px;font-size:16px;font-weight:700;color:#1f6feb;',
  introP: 'margin:0 0 8px;font-size:14.5px;color:#3d3d3d;line-height:1.8;',
  foot: 'margin:26px 0 0;padding-top:14px;border-top:1px solid #eee;font-size:12.5px;color:#9a9a9a;line-height:1.7;',
};

/** ① 开头关注引导（涨粉用） */
function followBlock() {
  return `<section style="${S.follow}">
  <p style="${S.followT}">👆 点上方「关注」，每天早上收一份精选产业信息</p>
  <p style="${S.followD}">
    小鱼来了每天从各地公共资源交易网、政府采购网、园区与商协会渠道，
    整理出<strong>还在有效期内</strong>的项目、招投标、政策补贴与供需信息。<br>
    关注后你会在每天早上收到一份，<strong>过期的一条都不发，发过的绝不重复</strong>。<br>
    公众号：<strong>小鱼来了AI</strong>
  </p>
</section>`;
}

/** 单条详细信息（含图 + 公告原文里的要点） */
function detailCard({ it, full, img, emphasize = false }) {
  const src0 = full || it;
  const amt = money(`${src0.title || it.title || ''} ${src0.summary || it.summary || ''} ${src0.text || ''}`);
  const c = cityOf(src0) || cityOf(it);
  const ind = industryOf(src0) || industryOf(it);
  const tp = typeOf(src0) || typeOf(it);
  const src = srcOf(src0) || srcOf(it);
  const dl = deadlineLeft(src0) ?? deadlineLeft(it);

  const facts = [
    c ? `📍 ${esc(c)}` : '',
    tp ? `🏷 ${esc(tp)}` : '',
    ind ? `🏭 ${esc(ind)}` : '',
    amt ? `💰 ${fmtMoney(amt)}` : '',
    dl != null && dl >= 0 ? `⏰ 距投标截止 ${Math.max(1, Math.ceil(dl))} 天` : '',
  ].filter(Boolean).join('　');

  const lead = leadParagraph(src0, it.summary || it.subtitle || '', it.title);
  const points = extractPoints(src0);

  return `<section style="${S.card}">
    ${img ? `<img src="${esc(img)}" style="${S.img}" alt="${esc(shortTitle(it.title, 30))}">` : ''}
    <p style="${S.h3}">${esc(shortTitle(it.title, 60))}</p>
    <p style="${S.meta}">${facts}</p>
    ${points.length >= 3 ? '' : (lead ? `<p style="${S.p}">${esc(lead)}</p>` : '')}
    ${points.length ? `<section style="margin:0 0 10px;padding:10px 12px;background:#fbfcfd;border:1px solid #eef1f5;border-radius:8px;">
      ${points.map((p) => `<p style="margin:0 0 6px;font-size:14.5px;color:#333;line-height:1.75;">· ${esc(p)}</p>`).join('\n      ')}
    </section>` : (lead ? `<p style="${S.p}">${esc(lead)}</p>` : '')}
    ${src ? `<p style="${S.meta}">来源：${esc(src)}${src0.bidding?.publishAt ? ` · 发布于 ${esc(src0.bidding.publishAt)}` : ''}</p>` : ''}
    <p style="${S.meta}">完整公告与联系方式，点左下角「阅读原文」。</p>
  </section>`;
}

/** ② 即将截止板块 */
function closingBlock(rows) {
  if (!rows.length) return '';
  return `<p style="${S.h2}">⏰ ${DEADLINE_DAYS} 天内投标截止</p>
  <section style="${S.urgent}">
    <p style="${S.urgentT}">这些马上就不能投了，要投就这几天</p>
    ${rows
      .map((r) => {
        const d = Math.max(1, Math.ceil(r.dl));
        return `<p style="${S.urgentRow}">· <strong>${esc(shortTitle(r.it.title, 34))}</strong><br>
      <span style="color:#9a9a9a;">${esc(cityOf(r.it) || '')}　截止 ${esc(deadlineText(r.it))}　<strong style="color:#c2410c;">剩 ${d} 天</strong></span></p>`;
      })
      .join('')}
  </section>`;
}

/** ② 服务号往期互推 */
function pastBlock() {
  if (!WITH_SERVICE) return '';
  const list = (published.service || []).slice(-5).reverse();
  if (!list.length) {
    return `<p style="${S.h2}">往期精选</p>
  <p style="${S.p}">服务号的深度内容正在整理，关注「小鱼来了AI产业平台」不迷路。</p>`;
  }
  return `<p style="${S.h2}">往期精选（服务号）</p>
  ${list.map((p) => `<p style="${S.past}">· ${esc(p.title)}</p>`).join('\n  ')}
  <p style="${S.p}">完整阅读：${esc(BASE)}/#/list</p>`;
}

/** ④ 小鱼来了介绍 */
function introBlock() {
  return `<p style="${S.h2}">关于小鱼来了</p>
  <section style="${S.intro}">
    <p style="${S.introT}">小鱼来了 · AI 产业信息平台</p>
    <p style="${S.introP}">把分散在各地公共资源交易网、政府采购网、园区与商协会的项目、招投标、政策、供需信息，用 AI 整理成<strong>能直接判断要不要跟</strong>的要点。</p>
    <p style="${S.introP}">
      ✅ 每天更新招投标与项目信息，附金额、地区、截止时间<br>
      ✅ 免费发布项目 / 需求 / 供应，AI 自动生成标题与摘要<br>
      ✅ 按行业和城市筛选，只推你关心的<br>
      ✅ 信息默认在架 30 天，过期自动下架，不发僵尸信息
    </p>
    <p style="${S.introP}">网站：${esc(BASE.replace(/^https?:\/\//, ''))}　|　公众号：小鱼来了AI</p>
  </section>`;
}

/* ---------------------------- 生成 ---------------------------- */
// 详情（公告原文）逐条抓：列表里的 summary 是套话，详情才有建设单位/资质要求
const fullMap = new Map();
if (!DRY) {
  const targets = [headline, ...details];
  const got = await Promise.all(targets.map((r) => fetchDetail(r.it.id)));
  targets.forEach((r, i) => { if (got[i]) fullMap.set(r.it.id, got[i]); });
}

const headlineImg = DRY ? '' : await downloadCover(fullMap.get(headline.it.id) || headline.it, 'headline');
const detailImgs = [];
for (let i = 0; i < details.length; i += 1) {
  detailImgs.push(DRY ? '' : await downloadCover(fullMap.get(details[i].it.id) || details[i].it, `d${i + 1}`));
}

const groupHtml = (() => {
  const g = new Map();
  for (const b of briefs) {
    if (!g.has(b.city)) g.set(b.city, []);
    g.get(b.city).push(b);
  }
  return [...g.entries()]
    .map(
      ([city, list]) => `<p style="${S.city}">${esc(city)}</p>\n    ${list
        .map((b) => `<p style="${S.item}">· ${esc(b.title)}${b.amt ? ` <span style="color:#1f6feb;">${fmtMoney(b.amt)}</span>` : ''}</p>`)
        .join('\n    ')}`,
    )
    .join('\n  ');
})();

const headlineCard = detailCard({ it: headline.it, full: fullMap.get(headline.it.id), img: headlineImg, emphasize: true });
const detailsHtml = details
  .map((d, i) => detailCard({ it: d.it, full: fullMap.get(d.it.id), img: detailImgs[i] }))
  .join('\n  ');

const html = `<section style="${S.wrap}">
  ${followBlock()}
  <p style="${S.kicker}">小鱼来了 · 每日精选｜${esc(date)}</p>
  <p style="${S.lead}">今天在架 <strong>${stats.available}</strong> 条有效信息，这一期挑出 <strong>${pickedIds.length}</strong> 条——
  都是没发过的；其中 <strong style="color:#c2410c;">${stats.closing} 条 ${DEADLINE_DAYS} 天内投标截止</strong>，要投的抓紧。</p>

  ${closingBlock(closing)}

  <p style="${S.h2}">今日头条</p>
  ${headlineCard}

  ${detailsHtml ? `<p style="${S.h2}">值得关注的还有</p>\n  ${detailsHtml}` : ''}

  ${briefs.length ? `<p style="${S.h2}">其他在架信息（速览）</p>\n  ${groupHtml}` : ''}

  ${pastBlock()}

  ${introBlock()}

  <p style="${S.foot}">数据来源：小鱼来了 AI 信息发布平台（${esc(BASE.replace(/^https?:\/\//, ''))}），收录自各地公共资源交易网、政府采购网与园区渠道；仅供参考，以官方公告为准。<br>
  本期共 ${pickedIds.length} 条，已记入台账，后续不再重复推送。</p>
</section>`;

const title = `每日精选｜${shortTitle(headline.it.title, 20)}${stats.closing ? `，附 ${stats.closing} 条即将截止` : ''}`;
const digest = clip(
  `今天在架 ${stats.available} 条有效信息，挑 ${pickedIds.length} 条没发过的；${stats.closing ? `其中 ${stats.closing} 条 ${DEADLINE_DAYS} 天内投标截止，` : ''}头条：${shortTitle(headline.it.title, 26)}。`,
  120,
);

if (DRY) {
  console.log(`[dry] 在架 ${alive.length} / 已发过 ${stats.alreadySent} / 本期入选 ${pickedIds.length}`);
  console.log(`即将截止 ${closing.length} 条：`);
  closing.forEach((c) => console.log(`   ${Math.max(1, Math.ceil(c.dl))} 天  ${shortTitle(c.it.title, 40)}`));
  console.log(`头条：${shortTitle(headline.it.title, 50)}`);
  console.log(`详细展开 ${details.length + 1} 条 / 速览 ${briefs.length} 条`);
  console.log(`标题(${title.length}/64)：${title}`);
  process.exit(0);
}

await fs.mkdir(outDir, { recursive: true });
const article = {
  date,
  generatedAt: new Date().toISOString(),
  title: title.slice(0, 64),
  digest,
  content_source_url: `${BASE}/#/list`,
  html,
  stats,
  pickedIds,
  closing: closing.map((c) => ({ id: c.it.id, title: shortTitle(c.it.title, 40), leftDays: Math.max(1, Math.ceil(c.dl)), deadline: deadlineText(c.it) })),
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

const imgCount = [headlineImg, ...detailImgs].filter(Boolean).length;
await fs.writeFile(
  path.join(outDir, 'summary.md'),
  `# ${title}

- 日期：${date}
- 在架 ${stats.available} 条 / 已发过 ${stats.alreadySent} 条 / 本期 ${stats.picked} 条
- 即将截止（${DEADLINE_DAYS} 天内）：${stats.closing} 条
- 配图：${imgCount} 张（images/ 目录）
- 标题 ${title.length}/64　摘要 ${digest.length}/120

## 即将截止
${closing.map((c) => `- 剩 ${Math.max(1, Math.ceil(c.dl))} 天 · ${c.it.title}`).join('\n') || '（本期无）'}

## 本期包含
- ① 开头关注引导
- ② 即将截止板块
- ③ 头条 + ${details.length} 条详细信息（含图 ${imgCount} 张）
- ④ 速览 ${briefs.length} 条
- ⑤ 服务号往期互推
- ⑥ 小鱼来了介绍
`,
  'utf8',
);

/* 台账 */
if (!argv.includes('--no-ledger')) {
  ledger.ids = [...new Set([...effectiveIds, ...pickedIds])];
  ledger.log = [...effectiveLog, { date, at: new Date().toISOString(), ids: pickedIds, title }];
  await fs.mkdir(path.dirname(LEDGER), { recursive: true });
  await fs.writeFile(LEDGER, JSON.stringify(ledger, null, 2), 'utf8');
}

console.log(`已生成：${path.relative(ROOT, outDir)}`);
console.log(`  在架 ${stats.available} / 已发过 ${stats.alreadySent} / 本期 ${stats.picked}`);
console.log(`  即将截止 ${stats.closing} 条 · 配图 ${imgCount} 张`);
console.log(`  标题 ${title.length}/64：${title}`);
console.log(`  台账累计 ${ledger.ids.length} 条`);
