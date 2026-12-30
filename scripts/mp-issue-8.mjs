#!/usr/bin/env node
/**
 * 一次 8 篇：每条信息独立成文（公众号多图文）
 *
 * 用户 2026-12-20：「每次可以发布 8 条信息，不要放在一起」
 *   → 不是把 8 条塞进一篇长文，而是 8 篇各自独立，微信一次群发最多 8 篇。
 *
 * 组稿结构（按紧迫度）：
 *   快截止招投标（投标截止 ≤N 天） + 本月项目/合作 + 今日新闻，凑满 8 篇
 *
 * 每篇产出：标题 / 摘要 / 正文（含图）/ 阅读原文（该条详情页）/ 封面图
 *
 * 用法：
 *   node scripts/mp-issue-8.mjs --date=2026-12-20 [--owner=use_xxx] [--force] [--days=7]
 *   node scripts/mp-issue-8.mjs --date=2026-12-20 --dry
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
const DAY = 86400000;
const SLOTS = 8;

const argv = process.argv.slice(2);
const arg = (n, d = '') => {
  const hit = argv.find((a) => a === `--${n}` || a.startsWith(`--${n}=`));
  if (!hit) return d;
  const i = hit.indexOf('=');
  return i === -1 ? '1' : hit.slice(i + 1);
};
const DRY = argv.includes('--dry');
const FORCE = argv.includes('--force');
const todayCn = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const date = arg('date') || todayCn;
/*
 * --tag：输出目录后缀。
 * 服务号（每周一期）和订阅号（每天一期）共用同一套选品与台账，
 * 但产物要分开放，否则后出的会覆盖前出的。
 *   data/mp-8/2026-12-22            订阅号
 *   data/mp-8/2026-12-22-service    服务号
 */
const tag = arg('tag');
const outName = tag ? `${date}-${tag}` : date;
const month = date.slice(0, 7);
const DAYS = Number(arg('days') || 7);
const OWNER = arg('owner') || '';
/*
 * Python 运行器：Windows 上指向 DSH 自带的 python，Linux（服务器）上就是 python3。
 * 用 XYL_PYTHON 可覆盖。
 */
const PY = process.env.XYL_PYTHON
  || (process.platform === 'win32'
    ? 'C:/Users/Administrator/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/python/python.exe'
    : 'python3');

/* ---------------------------- 小工具 ---------------------------- */
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clip = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};
const cityOf = (x) => x?.cities?.[0]?.name || '';
const money = (text) => {
  let best = 0;
  for (const m of String(text || '').matchAll(/([\d]+(?:\.\d+)?)\s*(亿元|亿|万元|万)/g)) {
    const n = Number(m[1]);
    if (Number.isFinite(n)) best = Math.max(best, /亿/.test(m[2]) ? n * 10000 : n);
  }
  return best;
};
const fmtMoney = (w) => (!w ? '' : w >= 10000 ? `${(w / 10000).toFixed(2).replace(/\.?0+$/, '')} 亿元` : `${Math.round(w)} 万元`);

function shortTitle(s, n = 999) {
  let t = String(s || '').replace(/^关于/, '').trim();
  const at = Math.max(t.lastIndexOf('['), t.lastIndexOf('【'));
  if (at > 4 && (t.endsWith(']') || t.endsWith('】'))) t = t.slice(0, at).trim();
  t = t
    .replace(/(公开招标公告|招标公告|中标结果公告|采购公告|更正公告|成交公告|候选人公示|结果公告|公示)\s*$/, '')
    .replace(/的\s*$/, '')
    .replace(/[，,、。；;：:]\s*$/, '');
  return t.length > n ? `${t.slice(0, n)}…` : t;
}

function badTitle(t) {
  const s = String(t || '').trim();
  if (s.length < 8) return true;
  if (/从链接导入|未命名|无标题|测试|占位|undefined|null/.test(s)) return true;
  if (!/[\u4e00-\u9fa5]{4,}/.test(s)) return true;
  return false;
}

/*
 * 新闻的行业相关性筛选。
 *
 * 用户 2026-12-20 要求去掉「马斯克…」「华为阔直屏…」这类稿子。
 * 根因不是这两条本身，而是原来按时间抓新闻，消费电子/娱乐八卦都会进来。
 * 平台是产业信息+招投标，读者要的是「跟我生意有关」的内容：
 *   · 产业侧：园区、招商、开工、投产、扩产、融资、产业链、政策补贴
 *   · 硬科技：半导体、储能、光伏、氢能、智能制造、新材料、工程
 *   · 消费电子、手机新品、游戏、明星八卦、车企交付 → 剔除或降权
 */
const NEWS_BLOCK = /(马斯克|李飞飞|齐刷屏|补货|次日达|京东|阔直板|阔直屏|手机|新机|游戏|明星|吃瓜|综艺|电影|票房|球赛|夺冠|罗宾汉|Robinhood|交付突破|新车|车型|试驾|降价|促销|双十一|双十二)/;
const NEWS_PREFER = /(产业园|经开区|高新区|开发区|招商|落地|签约|开工|投产|扩产|增资|融资|IPO|上市|产值|产业链|供应链|半导体|芯片|储能|光伏|氢能|风电|锂电|智能制造|机器人|新材料|环保|水务|市政|工程|项目|政策|补贴|专项|申报|EPC|招标|采购|中标|国资|并购|重组|产能)/g;

/** 新闻与业务的相关性分；≤0 直接不要 */
function newsScore(n) {
  const blob = `${n.title || ''} ${n.summary || ''}`;
  if (NEWS_BLOCK.test(blob)) return -10;
  const hits = blob.match(NEWS_PREFER);
  let s = hits ? hits.length * 2 : 0;
  if (n.hot) s += 1;
  return s;
}

/**
 * 标题前缀表：每类内容一个固定前缀。
 * 原文标题里常自带「招商｜」「供应｜」，先剥掉再按分类重新加，避免出现「招商｜招商｜…」。
 */
const TITLE_PREFIX = {
  bidding: '招投标',
  project: '项目',
  invest: '招商',
  trade: '供需',
  event: '活动',
  tech: '科技',
  subsidy: '政策',
  contest: '赛事',
  news: '资讯',
  /* 2026-12-28 新增：场景项目（百度场景广场等）单独一个前缀 */
  scene: '场景',
};

function withPrefix(category, kind, raw) {
  const label = TITLE_PREFIX[category] || (kind === 'news' ? '资讯' : '');
  let t = String(raw || '').trim();
  // 剥掉原文自带的前缀（2~6 个汉字 + 竖线）
  t = t.replace(/^[\u4e00-\u9fa5]{1,6}[｜|]\s*/, '').replace(/^[\u4e00-\u9fa5]{1,6}[｜|]\s*/, '');
  if (!label) return t.slice(0, 64);
  const prefix = `${label}｜`;
  const room = 64 - prefix.length;
  if (t.length > room) t = `${t.slice(0, room - 1)}…`;
  return `${prefix}${t}`;
}

async function getJson(p) {
  const r = await fetch(BASE + p, { signal: AbortSignal.timeout(30000) });
  const t = await r.text();
  try { return JSON.parse(t); } catch { return null; }
}

/* ------------------------ 公告原文解析 ------------------------ */
/*
 * 平台抓下来的 text 是公告页正文（约 1000~1400 字），长这样：
 *   「首页 通知公告 交易信息 主体资信 曝光台 首页 > 小额及产权交易 > … 招标公告
 *     工程名称 X 建设单位 Y 项目编号 Z 提疑截止时间 … 竞标截止时间（开标时间）… 资质要求 …」
 * 之前只用了 AI 摘要（「所属…行业；位于…；金额未披露」），所以文章显得很空。
 * 这里按字段名切段，还原成「事实清单 + 剩余说明」。
 */
const NAV_STRIP = /(首页|通知公告|交易信息|主体资信|曝光台|政策文件|当前位置|小额电子标|小额及产权交易|返回顶部|打印本页|关闭窗口)/g;

const BID_LABELS = [
  '工程名称', '项目名称', '建设单位', '招标人', '采购人', '发包人',
  '项目编号', '招标编号', '标段编号',
  '提疑截止时间', '竞标截止时间（开标时间）', '竞标截止时间', '开标时间', '投标截止时间', '报名截止时间',
  '发包人联系人', '发包人联系电话', '联系人', '联系电话', '联系方式',
  '所属乡镇（街道）', '所属乡镇', '建设地点', '项目地点', '工程地点',
  '代理公司', '代理机构', '代理联系人', '代理联系电话',
  '资质要求', '投标人资格要求', '资格要求',
  '建设规模', '工程规模', '项目规模', '预算金额', '招标控制价', '合同估算价',
  '工期', '服务期', '质量要求', '交易方式', '交易组织形式', '评标办法',
  '是否需要到场答辩', '资金来源', '公告期限', '保证金', '投标保证金', '备注',
  /* 这些是页面上的“下一段”标记：值遇到它们就该停，否则会把登记表整段吞进来 */
  '是否支持联合体交易', '交易中标价', '资格审查方式', '工程内容和规模', '获取交易文件',
  '设为', '加入收藏', '联系我们', '网站地图', '主办单位', '签章版', '公告期限',
];

/** 把公告原文切成 { fields:[[k,v]], rest:'…' } */
function parseAnnouncement(raw) {
  let t = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!t) return { fields: [], rest: '' };

  // 去掉面包屑：「首页 > A > B > 招标公告」（含残留的 "> >"）
  t = t.replace(NAV_STRIP, ' ');
  t = t.replace(/^(?:\s*>+\s*|\s*[^<>]{0,24}\s*>\s*)+/, ' ');
  t = t.replace(/\s{2,}/g, ' ').trim();

  // 开头常把标题重复两三次，去掉重复部分
  const head = t.slice(0, 120);
  for (let n = 0; n < 2; n += 1) {
    const first = head.split(' ')[0];
    if (first && first.length >= 6) t = t.replace(new RegExp(`${first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`, 'g'), '').trim();
  }

  // 找出所有标签出现位置
  const hits = [];
  for (const label of BID_LABELS) {
    let from = 0;
    for (;;) {
      const i = t.indexOf(label, from);
      if (i === -1) break;
      /*
       * 跳过「【联系方式已隐藏】」这类被平台脱敏包起来的内容：
       * 里面的「联系方式」是值的一部分，不是字段名，否则会把值切成两半。
       */
      const prev = i > 0 ? t[i - 1] : '';
      if (prev === '【' || prev === '「' || prev === '（') { from = i + label.length; continue; }
      hits.push({ label, at: i });
      from = i + label.length;
    }
  }
  if (!hits.length) return { fields: [], rest: clip(t, 900) };
  hits.sort((a, b) => a.at - b.at);

  // 重叠标签只保留最靠前的那个
  const kept = [];
  for (const h of hits) {
    if (kept.length && h.at < kept[kept.length - 1].at + kept[kept.length - 1].label.length) continue;
    kept.push(h);
  }

  const fields = [];
  const seen = new Set();
  for (let i = 0; i < kept.length; i += 1) {
    const cur = kept[i];
    const start = cur.at + cur.label.length;
    const end = i + 1 < kept.length ? kept[i + 1].at : t.length;
    const val = t.slice(start, end).replace(/^[:：\s]+/, '').trim();
    if (!val) continue;
    if (seen.has(cur.label)) continue; // 同一字段出现两次只留第一次
    seen.add(cur.label);
    // 值太长说明切歪了（吞了下一段正文），截断
    fields.push([cur.label, clip(val, 120)]);
  }

  // 第一个标签之前的内容 = 前言/剩余说明
  let rest = t.slice(0, kept[0].at).replace(/^[:：\s]+/, '').trim();
  // 前言里常常只是面包屑+重复标题+日期，这种没信息量，直接丢掉
  if (rest.length < 40 || /^[^。]{0,80}\d{4}年\d{1,2}月\d{1,2}日\s*$/.test(rest)) rest = '';
  return { fields, rest: clip(rest, 400) };
}

/**
 * 正文渲染：**原文照发**，不挑字段、不摘要。
 * 优先级：原文页全文 → 平台收录的 text → （都没有才）字段清单 → 摘要。
 */
function renderBody(p, isNews, parsed, facts) {
  const source = maskPhones(p.sourceText || '');
  if (source && source.length >= 80) return toParagraphs(source);

  const platformText = maskPhones((p.detail && p.detail.text) || '');
  if (!isNews && platformText && platformText.length >= 80) return toParagraphs(platformText);

  if (isNews) {
    return `<p style="margin:0 0 12px;font-size:15px;line-height:1.9;color:#3d3d3d;">${esc(clip(p.item.summary || p.item.title || '', 400))}</p>`;
  }
  if (parsed.fields.length) {
    return `<section style="${S.card}">
    ${orderFields(parsed.fields).slice(0, 16)
      .map(([k, v]) => `<p style="${S.meta}"><b style="color:#3d3d3d;">${esc(k)}</b>　${esc(v)}</p>`)
      .join('')}
  </section>`;
  }
  return `<section style="${S.card}">
    ${(facts || []).map(([k, v]) => `<p style="${S.meta}"><b style="color:#3d3d3d;">${esc(k)}</b>　${esc(v)}</p>`).join('')}
  </section>`;
}

/** 字段展示优先级：先把「能不能投、投给谁、什么时候开」摆出来 */
const FIELD_ORDER = [
  '建设单位', '招标人', '采购人', '发包人', '项目编号', '招标编号',
  '建设地点', '项目地点', '工程地点', '所属乡镇（街道）', '所属乡镇',
  '资质要求', '投标人资格要求', '资格要求',
  '建设规模', '工程规模', '项目规模', '预算金额', '招标控制价', '合同估算价',
  '提疑截止时间', '竞标截止时间（开标时间）', '竞标截止时间', '开标时间', '投标截止时间',
  '工期', '服务期', '质量要求', '交易方式', '交易组织形式', '评标办法',
  '是否需要到场答辩', '资金来源', '保证金', '投标保证金',
  '发包人联系人', '发包人联系电话', '联系人', '联系电话',
  '代理公司', '代理联系人', '代理联系电话', '公告期限', '备注',
];

function orderFields(fields) {
  const rank = (k) => {
    const i = FIELD_ORDER.indexOf(k);
    return i === -1 ? 999 : i;
  };
  return [...fields].sort((a, b) => rank(a[0]) - rank(b[0]));
}

/**
 * 要点表格（微信认内联样式，不能用 class）。
 * 用户 2026-12-20：「招投标做成表格+图片，现在文字全堆一起太乱」
 * → 左列字段名、右列值，手机上一眼扫完。
 */
function fieldsTable(fields, maxRows = 18) {
  const rows = orderFields(fields).slice(0, maxRows);
  if (!rows.length) return '';
  return `<table style="width:100%;border-collapse:collapse;margin:0 0 14px;font-size:14px;">
    ${rows
      .map(
        ([k, v]) => `<tr>
      <td style="width:100px;padding:8px 10px;background:#f5f8fc;border:1px solid #e6ecf4;color:#6b7686;font-size:13px;vertical-align:top;line-height:1.6;">${esc(k)}</td>
      <td style="padding:8px 10px;border:1px solid #e6ecf4;color:#2b2b2b;line-height:1.7;">${esc(v)}</td>
    </tr>`,
      )
      .join('')}
  </table>`;
}

/** 招投标要点卡图片（三秒看懂：什么项目、谁招的、什么时候截止） */
async function bidCard(p, imgTag) {
  if (DRY) return '';
  const fields = p.mergedFields || [];
  const get = (labels) => {
    for (const l of labels) {
      const hit = fields.find((f) => f[0] === l);
      if (hit && hit[1]) return hit[1];
    }
    return '';
  };
  const lines = [
    ['建设单位', get(['建设单位', '招标人', '采购人', '发包人'])],
    ['项目编号', get(['项目编号', '招标编号'])],
    ['投标截止', get(['竞标截止时间（开标时间）', '投标截止时间', '竞标截止时间']) || p.item?.bidding?.bidDeadline || ''],
    ['开标时间', get(['开标时间'])],
    ['资质要求', get(['资质要求', '资格要求', '投标人资格要求'])],
    ['代理公司', get(['代理公司', '代理机构'])],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}|${String(v).slice(0, 42)}`);

  if (!lines.length) return '';
  const out = path.join(imgDir, `${imgTag}-card.png`);
  try {
    await execFileAsync(
      PY,
      ['-X', 'utf8', path.join(ROOT, 'scripts', 'mp-bid-card.py'),
        '--out', out,
        '--title', shortTitle(p.item.title, 26),
        '--kicker', `招投标${p.left != null ? ` · 剩余 ${Math.max(1, Math.ceil(p.left))} 天` : ''}`,
        '--lines', ...lines],
      { cwd: ROOT, timeout: 60000, maxBuffer: 4e6 },
    );
    await fs.access(out);
    return `images/${imgTag}-card.png`;
  } catch {
    return '';
  }
}

/**
 * 文章底部：公司介绍 + 代理业务 + 服务商/主理人入驻入口
 * （用户 2026-12-20 要求）
 */
function companyBlock() {
  const box = 'margin:0 0 14px;padding:16px;background:#f7faff;border:1px solid #dbe6fb;border-radius:12px;';
  const h = 'margin:0 0 8px;font-size:15px;font-weight:700;color:#1f6feb;';
  const p = 'margin:0 0 8px;font-size:14px;line-height:1.8;color:#3d3d3d;';
  const li = 'margin:0 0 6px;font-size:14px;line-height:1.8;color:#3d3d3d;';
  const cta = 'margin:0 0 10px;padding:12px 14px;background:#fff;border:1px solid #e6ecf4;border-radius:10px;';
  return `<p style="margin:28px 0 10px;padding-left:10px;border-left:4px solid #1f6feb;font-size:17px;font-weight:700;color:#111;">关于小鱼来了</p>
  <section style="${box}">
    <p style="${h}">🐟 小鱼来了 · AI 产业信息平台</p>
    <p style="${p}">杭州硕鱼科技有限公司（品牌「小鱼来了」），位于杭州滨江。把分散在各地公共资源交易网、
    政府采购网、园区与商协会的项目、招投标、政策、供需信息，用 AI 整理成
    「能直接判断要不要跟」的要点，按行业与城市推给对的人。</p>

    <p style="${h}">我们代理的项目与服务</p>
    <p style="${li}">· <b>政府采购与招投标</b>：信息代理、标书代写、投标陪跑</p>
    <p style="${li}">· <b>项目对接与招商代理</b>：园区 / 地方 / 商协会的项目招引与落地</p>
    <p style="${li}">· <b>广告设计与代理发布</b>：品牌视觉、投放代理</p>
    <p style="${li}">· <b>GEO 推广</b>：让客户在 AI 里搜到你、推荐你</p>
    <p style="${li}">· <b>短视频与视频号</b>：内容制作、账号代运营</p>
    <p style="${li}">· <b>会议展览与活动策划</b>：沙龙、路演、招商会</p>

    <p style="${h}">欢迎加入我们</p>
    <section style="${cta}">
      <p style="margin:0 0 4px;font-size:14.5px;font-weight:700;color:#111;">① 注册成为服务商</p>
      <p style="margin:0;font-size:13.5px;color:#4a5568;line-height:1.8;">能接活的公司和个人：EPC、设计、施工、设备、咨询、监理…<br>
      入驻后可参与平台项目对接，展示服务与案例。<br>
      <span style="color:#1f6feb;">${esc(BASE.replace(/^https?:\/\//, ''))}/#/provider</span></p>
    </section>
    <section style="${cta}">
      <p style="margin:0 0 4px;font-size:14.5px;font-weight:700;color:#111;">② 成为城市 / 行业 / 渠道主理人</p>
      <p style="margin:0;font-size:13.5px;color:#4a5568;line-height:1.8;">在一个城市、一个行业或一条渠道里帮平台张罗事：组织活动、对接本地项目与资源。<br>
      平台给身份、给线索、给分成。<br>
      <span style="color:#1f6feb;">${esc(BASE.replace(/^https?:\/\//, ''))}/#/steward</span></p>
    </section>

    <p style="margin:10px 0 0;font-size:12.5px;color:#8a97a8;line-height:1.8;">
      官网 ${esc(BASE.replace(/^https?:\/\//, ''))}　|　合作邮箱 service@xiaoyulaile.icu　|　浙ICP备2026106644号-1
    </p>
  </section>`;
}

/** 拉单条详情（拿公告原文 text） */
async function fetchDetail(id) {
  const j = await getJson(`/api/listings/${encodeURIComponent(id)}`);
  return (j && j.data && j.data.listing) || null;
}

/**
 * 一次性拉最近的短视频，建「条目 → 视频」映射（2026-12-30 用户要求：
 * 发布时如果这条信息配了视频，也要放进去）。
 *
 * 微信的限制：图文正文**不能内嵌可播放视频**（素材上传只返回 media_id，
 * 没有可播放地址/vid，编辑器的"插入视频"是后台行为）。
 * 所以落地方式是：正文放视频封面 + 明确入口，「阅读原文」直接指向播放页。
 */
async function fetchVideoMap() {
  const map = new Map();
  try {
    const j = await getJson('/api/feeds?limit=500');
    for (const f of ((j && j.data && j.data.items) || [])) {
      if (!f || !f.listingId || !f.videoUrl) continue;
      if (!map.has(f.listingId)) map.set(f.listingId, f);
    }
  } catch { /* 没取到就当没有视频 */ }
  return map;
}

/**
 * 直接抓原文页面（比平台收录的更全：完整项目编号、联系方式等）。
 *
 * 为什么要抓：平台入库时把「联系方式」脱敏成了「【联系方式已隐藏】」，
 * 项目编号也被截断（M3301…）。原文页有完整值。
 *
 * ⚠️ 合规：抓到的**手机号一律打码**再展示。
 *    招标公告虽属公开信息，但公众号是对外发布、会被搜索引擎收录，
 *    公开个人手机号有《个人信息保护法》风险。姓名保留，电话遮中间四位。
 */
async function fetchSourceText(url) {
  if (!url || !/^https?:\/\//.test(url)) return '';
  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131' },
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) return '';
    let t = await r.text();
    t = t
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim();
    /*
     * 只清「页面导航」，不动公告正文：
     *   · 面包屑链（首页 > A > B > 招标公告）
     *   · 顶部/侧栏栏目名（首页、交易信息、主体资信、曝光台…）
     *   · 页面时间戳、注释符号
     * 其余逐字保留 —— 用户要求「直接用链接内的东西，不要简化」。
     */
    t = t
      .replace(/当前时间[:：][^。]{0,60}?(星期[一二三四五六日]\s*\d{2}:\d{2}:\d{2})/g, ' ')
      .replace(/首页\s*>[^。]{0,180}?(招标公告|交易公告|采购公告|结果公告|中标公告|变更公告)/g, ' ')
      .replace(/(?:首页|交易信息|主体资信|曝光台|下载专区|新闻动态|通知公告|政策法规|办事指南|返回列表|打印本页|关闭窗口|-->)/g, ' ')
      .replace(/\s*>\s*(?=>)/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();

    /*
     * 侧栏/推荐位残留：页面右下角常挂「相关公告」「常见问题…」列表，
     * 里面是别的公告标题和几年前的老日期，跟本篇无关，清掉。
     */
    t = t
      .replace(/([^\s，。；]{6,40})\s*>\s*\1/g, '$1')                    // 标题重复：A > A
      .replace(/[^\s，。；]{0,40}常见问题及解决办法[^\s。；]{0,20}/g, ' ')
      .replace(/\b20(?:1\d|2[0-3])-\d{2}-\d{2}\b/g, ' ')                // 2020-09-14 这类旧日期
      .replace(/\s{2,}/g, ' ')
      .trim();
    return t;
  } catch {
    return '';
  }
}

/** 手机号打码：138****8888 */
function maskPhones(s) {
  return String(s || '').replace(/\b(1[3-9]\d)\d{4}(\d{4})\b/g, '$1****$2');
}

/**
 * 把整段原文按标点切成 HTML 段落。
 *
 * 用户 2026-12-20：「就直接用链接内的东西，不需要调整简化」
 *   → 不再挑字段、不再摘要，原文照发；这里只做「切段」这一件排版的事，
 *     不删内容、不改写、不重排顺序。
 */
function toParagraphs(raw, per = 160) {
  const t = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  const out = [];
  let buf = '';
  // 先按句末标点切成句子，再攒成小段，避免出现一屏一行的长条
  const sentences = t.split(/(?<=[。！？；])/);
  for (const s of sentences) {
    if (!s.trim()) continue;
    if ((buf + s).length > per && buf) {
      out.push(buf.trim());
      buf = '';
    }
    buf += s;
    // 极长无标点的段（公告里的表格文字）按 per 硬切，只为可读性，不改字
    while (buf.length > per * 3) {
      out.push(buf.slice(0, per * 2).trim());
      buf = buf.slice(per * 2);
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out.map((p) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.9;color:#3d3d3d;">${esc(p)}</p>`).join('\n  ');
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
let ids = [...(ledger.ids || [])];
let log = [...(ledger.log || [])];
if (FORCE) {
  const prev = log.filter((x) => x.date === date);
  if (prev.length) {
    const others = new Set(log.filter((x) => x.date !== date).flatMap((x) => x.ids || []));
    for (const id of new Set(prev.flatMap((x) => x.ids || []))) if (!others.has(id)) ids = ids.filter((x) => x !== id);
    log = log.filter((x) => x.date !== date);
    console.log(`[force] 释放 ${date} 上一版占用的条目`);
  }
}
const used = new Set(ids);

/* ---------------------------- 选题 ---------------------------- */
const picks = []; // { kind, item, label, left? }

// 1) 快截止招投标：最多 4 篇，最紧迫优先
const all = [];
for (let p = 1; p <= 8; p += 1) {
  const d = await getJson(`/api/listings?status=published&sort=latest&pageSize=100&page=${p}`);
  const items = (d && d.data && d.data.items) || [];
  all.push(...items);
  if (items.length < 100) break;
}

/*
 * 场景项目（2026-12-28 用户要求「增加 场景项目」）：
 * 平台上的场景广场（百度场景广场抓取）不在 listings 里，单独取一次，
 * 归一成「伪 listings」混进候选池，后面的分组/去重/排版逻辑都不用改。
 */
const sceneRaw = await getJson('/api/hangzhou/baidu-scenes?pageSize=60');
const sceneItems = ((sceneRaw && sceneRaw.data && sceneRaw.data.items) || [])
  .map((s) => ({
    id: `scene_${s.id}`,
    category: 'scene',
    title: String(s.title || '').trim(),
    summary: String(s.summary || s.detail || '').slice(0, 300),
    text: String(s.detail || s.summary || '').replace(/\s+/g, ' ').trim(),
    link: String(s.url || ''),
    sourceName: '百度场景广场',
    publishedAt: String(s.updateTime || s.publishBegin || ''),
    /* 场景专属字段：做成「关键信息」表格，别只给一段介绍 */
    scene: {
      kindName: String(s.kindName || '').trim(),
      status: String(s.status || '').trim(),
      expectBegin: String(s.expectBegin || '').trim(),
      expectEnd: String(s.expectEnd || '').trim(),
      deadline: String(s.deadline || '').trim(),
      needSample: s.needSample === true,
      needMessage: s.needMessage === true,
      files: Array.isArray(s.files) ? s.files.length : 0,
      subs: Array.isArray(s.subs) ? s.subs : [],
    },
    _scene: true,
  }))
  .filter((s) => s.title && s.text);
all.push(...sceneItems);
console.log(`  场景项目 ${sceneItems.length} 条（来自场景广场）`);
/*
 * 选题主规则（用户 2026-12-21）：
 *   ① 以「新发的」为主 —— 当天发布的优先，按发布时间倒序
 *   ② 当天不够，就补「以前没发过的」—— 仍然按发布时间倒序，不挑旧的凑数
 *   ③ 发过的一律不再发（台账 used）
 * 快截止的招投标仍然保留倒计时显示，但不再单独抢位。
 */
const pubOf = (x) => Date.parse(x.publishedAt || x.createdAt || '') || 0;
const isAlive = (x) => {
  const exp = Date.parse(x.expiresAt || '');
  return !Number.isFinite(exp) || exp > Date.now();
};
const dayOf = (x) => String(x.publishedAt || x.createdAt || '').slice(0, 10);

/*
 * 同一批公告常出现「第 246 期 / 248 期 /…合同公告」这种同款连发，
 * 8 篇里占 5 篇读者就烦了。这里做一个"归一化标题"用来去重：
 *   · 去掉括号里的期数/编号
 *   · 去掉末尾的公告类型
 *   · 去掉数字与字母编号
 */
function normTitle(t) {
  return String(t || '')
    .replace(/[（(][^）)]{0,24}[）)]/g, '')
    .replace(/(合同公告|成交公告|中标结果公告|中标公告|采购公告|招标公告|竞争性磋商公告|竞争性谈判公告|磋商公告|询价公告|竞价公告|更正公告|变更公告|候选人公示|结果公告|公示)/g, '')
    .replace(/[0-9A-Za-z\-_]/g, '')
    .replace(/\s+/g, '')
    .trim();
}

/**
 * 机会类优先：招标/采购/磋商/询价是「还能投」的；中标/成交/合同是「已经结束了」。
 * 用户要的是找活，所以同类里先把还能投的排前面。
 */
function typeRank(x) {
  /*
   * 注意：招投标条目的 typeName 统一是「招标公告」，拿它判断没有区分度（踩过）。
   * 只能看标题末尾的公告类型：正式公告里「合同公告/中标/成交」都是已经结束的，
   * 对读者没有行动价值。
   */
  const t = String(x.title || '');
  if (/(更正|变更公告|终止|废标|流标|澄清)/.test(t)) return 0;
  if (/(合同公告|中标结果|中标公告|成交公告|成交结果|结果公告|候选人公示|验收)/.test(t)) return 1;
  if (/(招标公告|采购公告|磋商|谈判|询价|竞价|比选|公开招标)/.test(t)) return 3;
  return 2;
}

/**
 * 汇总篇的「主题词」：保留年份、项目名，只去掉括号期数和末尾公告类型。
 * （normTitle 会把数字也去掉用来做分组键，那个不能直接当标题，会变成「年杭州市…」）
 */
function themeOf(title) {
  return String(title || '')
    .replace(/[（(][^）)]{0,24}[）)]/g, '')
    .replace(/\[[^\]]{0,40}\]/g, '')
    .replace(/(合同公告|成交公告|中标结果公告|中标公告|采购公告|招标公告|竞争性磋商公告|竞争性谈判公告|磋商公告|询价公告|竞价公告|更正公告|变更公告|候选人公示|结果公告|公示|征求意见稿|验收)\s*$/, '')
    .replace(/(的|关于)\s*$/, '')
    .trim();
}

const pool = all.filter((x) => isAlive(x) && !used.has(x.id) && !badTitle(x.title));
const seenId = new Set();
const seenTitle = new Set();
const rankedPool = [...pool]
  /*
   * 用户 2026-12-21：「以新发的为主」——所以主排序就是发布时间倒序。
   * 公告类型（还能投 / 已结束）只作为同一时刻的次序参考，不再压过发布时间，
   * 否则合同公告永远进不来，「差不多的整合」也就没机会发生。
   */
  .sort((a, b) => {
    const d = pubOf(b) - pubOf(a);
    return d !== 0 ? d : typeRank(b) - typeRank(a);
  })
  // 只按 id 去重；同款标题留给下面的「分组」去合并，否则会把同批公告删成一条
  .filter((x) => (seenId.has(x.id) ? false : (seenId.add(x.id), true)));

/*
 * 两个号的定位不同（用户 2026-12-23）：
 *   订阅号（sub）     = 追每天新增的项目 + 快到期的提醒  → 看「今天」
 *   服务号（service） = 本周精选、深度汇总              → 看「近 7 天」
 * 所以「新」的窗口由 profile 决定，而不是写死当天。
 */
const PROFILE = arg('profile', 'sub') === 'service' ? 'service' : 'sub';
const NEW_WINDOW_DAYS = PROFILE === 'service' ? 7 : 0;   // 0 = 当天
const newWindowFloor = Date.now() - NEW_WINDOW_DAYS * DAY;
const isNewEnough = (x) => {
  const at = pubOf(x);
  if (Number.isFinite(at) && at >= newWindowFloor) return true;
  return dayOf(x) === date;
};

const todayNew = rankedPool.filter((x) => isNewEnough(x));
const olderUnsent = rankedPool.filter((x) => !isNewEnough(x));
/** 快到期的：投标截止在 3 天内的招投标 —— 订阅号要单独提醒 */
const EXPIRING_DAYS = Number(arg('expiring-days') || (PROFILE === 'service' ? 7 : 3));
const expiringSoon = rankedPool
  .filter((x) => x.category === 'bidding')
  .map((x) => ({ x, left: deadlineLeft(x) }))
  .filter((r) => r.left != null && r.left >= 0 && r.left <= EXPIRING_DAYS)
  .sort((a, b) => a.left - b.left);

/*
 * 选题规则（用户 2026-12-23）：
 *   ① 招投标每天**最多 MAX_BID 篇**（默认 4）——「不能超过 4 篇」
 *   ② 其余名额给其他分类（项目/招商/供需/活动/科技/政策/赛事/资讯）
 *       ——「其他也要发布的」
 *   ③ 未发过的招投标要**整合分类**：
 *      · 同主题（标题归一化后相同）≥2 条 → 合成一篇汇总
 *      · 同地区的散条 ≥4 条 → 合成一篇「【地区】招投标汇总」
 *   ④ 新发的优先，不够补以前没发过的；发过的（台账）一律不发
 */
const MAX_BID = Math.max(0, Number(arg('max-bid') || 4));
const GROUP_MAX_MEMBERS = 10;   // 地区汇总篇幅大，多列几条
const SCAN = Math.min(200, rankedPool.length);
const ordered = [...todayNew, ...olderUnsent].slice(0, SCAN);
const isBidding = (x) => x.category === 'bidding';

/** 按「同主题」分组（归一化标题前 16 字） */
function groupByTopic(list) {
  const m = new Map();
  for (const x of list) {
    const key = (normTitle(x.title) || x.id).slice(0, 16);
    if (!m.has(key)) m.set(key, []);
    m.get(key).push(x);
  }
  return [...m.values()];
}

/** 同地区的零散招投标，凑够 min 条合并成一篇（这就是「整合分类」） */
function groupByCity(list, min = 4) {
  const m = new Map();
  for (const x of list) {
    const key = cityOf(x) || '其他地区';
    if (!m.has(key)) m.set(key, []);
    m.get(key).push(x);
  }
  return [...m.entries()].filter(([, v]) => v.length >= min).map(([city, v]) => ({ city, members: v }));
}

function toCandidate(members, themeOverride) {
  const first = members[0];
  if (members.length >= 2) {
    return {
      kind: 'group',
      item: first,
      members: members.slice(0, GROUP_MAX_MEMBERS),
      moreCount: Math.max(0, members.length - GROUP_MAX_MEMBERS),
      theme: (themeOverride || themeOf(first.title)).slice(0, 26),
      label: TITLE_PREFIX[first.category] || '信息',
      bidding: isBidding(first),
      at: Math.max(...members.map(pubOf)),
      rank: Math.max(...members.map(typeRank)),
    };
  }
  const left = deadlineLeft(first);
  return {
    kind: isBidding(first) ? 'bidding' : 'delta',
    item: first,
    label: TITLE_PREFIX[first.category] || (first.categoryName || '信息'),
    left: left != null && left >= 0 && left <= DAYS ? left : undefined,
    bidding: isBidding(first),
    at: pubOf(first),
    rank: typeRank(first),
  };
}

/* 招投标：先按同主题合并，再把「同地区零散条」并成地区汇总，剩余单发 */
const bidAll = ordered.filter(isBidding);
const bidCands = [];
const claimed = new Set();
for (const cityGroup of groupByCity(bidAll, 4).sort((a, b) => b.members.length - a.members.length)) {
  if (cityGroup.members.length < 4) continue;
  for (const x of cityGroup.members) claimed.add(x.id);
  bidCands.push(toCandidate(cityGroup.members, `${cityGroup.city} · 本月招投标汇总`));
}
for (const topic of groupByTopic(bidAll)) {
  const rest = topic.filter((x) => !claimed.has(x.id));
  if (!rest.length) continue;
  for (const x of rest) claimed.add(x.id);
  bidCands.push(toCandidate(rest));
}

/* 其他分类：同主题 ≥2 条才合并，否则单发 */
const nonBidCands = groupByTopic(ordered.filter((x) => !isBidding(x))).map((g) => toCandidate(g));

/*
 * 订阅号专属：把「快到期的」单独做成一篇提醒，并排在最前面。
 * 用户对订阅号的定位是「追每天新增的项目 + 快到期的提醒」，
 * 所以截止提醒不是附注，而是一篇独立的文章。
 */
const expCands = [];
if (PROFILE === 'sub' && expiringSoon.length) {
  const members = expiringSoon.map((r) => r.x).slice(0, GROUP_MAX_MEMBERS);
  const pickedAlready = new Set(picks.flatMap((p) => (p.members || [p.item]).map((x) => x.id)));
  const fresh = members.filter((x) => !pickedAlready.has(x.id));
  // 只有 1 条时不做「汇总」——单条自己就是一篇，硬套汇总反而更单薄
  if (fresh.length >= 2) {
    expCands.push({
      kind: 'group',
      item: fresh[0],
      members: fresh,
      moreCount: Math.max(0, expiringSoon.length - fresh.length),
      theme: `${EXPIRING_DAYS} 天内截止提醒`,
      label: '招投标',
      bidding: true,
      // 用一个大数把它排到最前（排序按 at 倒序）
      at: Date.now() + 1e12,
      rank: 9,
    });
    console.log(`  [提醒] ${EXPIRING_DAYS} 天内截止 ${expiringSoon.length} 条 → 单独成篇`);
  } else if (fresh.length === 1) {
    console.log(`  [提醒] ${EXPIRING_DAYS} 天内只有 1 条，不单独成篇（会作为普通招投标篇出现）`);
  }
}

const candidates = [...expCands, ...bidCands, ...nonBidCands]
  .sort((a, b) => (b.at !== a.at ? b.at - a.at : b.rank - a.rank));

/*
 * 装配（两套玩法）
 *
 * 订阅号 sub：其他分类优先占位，招投标严格压在 MAX_BID 以内（原来那套）
 *
 * 服务号 service：周刊式四板块（用户 2026-12-23 定）
 *   ① 最新政策    最多 4 篇（政策补贴/申报通知）
 *   ② 代理项目    2 篇（项目/招商/供需，我们能帮对接的那类）
 *   ③ 主理人      1 篇固定招募篇
 *   ④ 服务商      1 篇固定入驻篇
 * 服务号不再塞招投标流水，它的价值在「政策 + 我们能代理什么 + 招谁进来」。
 */
/*
 * 服务号 8 篇的配额（2026-12-28 用户要求增加两个板块）：
 *   政策 3 + 代理项目 1 + 代理业务介绍 1 + 介绍小鱼来了 1 + 主理人 1 + 服务商 1 = 8
 * 四个固定篇（代理业务/介绍/主理人/服务商）内容写死，不依赖当天数据。
 */
const SECTION_QUOTA = { policy: 3, agency: 1, biz: 1, about: 1, host: 1, provider: 1 };
const FIXED_SECTIONS = ['biz', 'about', 'host', 'provider'];
const isPolicyItem = (x) => {
  const t = `${x.categoryName || ''} ${x.title || ''}`;
  return x.category === 'subsidy' || /政策|补贴|专项|申报|通知|征求意见|指南|扶持|奖励/.test(t);
};
const isAgencyItem = (x) => ['project', 'invest', 'trade'].includes(x.category);

if (PROFILE === 'service') {
  const policyCands = candidates.filter((c) => c.item && isPolicyItem(c.item) && !c.bidding);
  const agencyCands = candidates.filter((c) => c.item && isAgencyItem(c.item) && !c.bidding);

  for (const c of policyCands) {
    if (picks.filter((p) => p.section === 'policy').length >= SECTION_QUOTA.policy) break;
    picks.push({ ...c, section: 'policy' });
  }
  for (const c of agencyCands) {
    if (picks.filter((p) => p.section === 'agency').length >= SECTION_QUOTA.agency) break;
    if (picks.some((p) => (p.members || [p.item]).some((x) => (c.members || [c.item]).some((y) => y.id === x.id)))) continue;
    picks.push({ ...c, section: 'agency' });
  }
  /*
   * 政策/代理不够时补位：优先补「可代理的项目类型」（项目/招商/供需），
   * 补出来的也归到「代理项目」板块——不然四个板块的名额会互相串味。
   */
  for (const c of candidates) {
    if (picks.length >= SLOTS - FIXED_SECTIONS.length) break;
    if (c.bidding) continue;
    if (picks.includes(c)) continue;
    if (picks.some((p) => p.section && (p.members || [p.item]).some((x) => (c.members || [c.item]).some((y) => y.id === x.id)))) continue;
    picks.push({ ...c, section: c.item && isAgencyItem(c.item) ? 'agency' : 'policy' });
  }
  /*
   * 四篇固定篇（2026-12-28 增加「代理业务介绍」「介绍小鱼来了」）：
   * 内容写死、不依赖当天数据，所以永远能出，不受数据多少影响。
   */
  picks.push({ kind: 'cta', cta: 'biz', label: '代理业务', section: 'biz', title: '', at: 0, rank: 0 });
  picks.push({ kind: 'cta', cta: 'about', label: '关于小鱼来了', section: 'about', title: '', at: 0, rank: 0 });
  picks.push({ kind: 'cta', cta: 'host', label: '主理人', section: 'host', title: '', at: 0, rank: 0 });
  picks.push({ kind: 'cta', cta: 'provider', label: '服务商', section: 'provider', title: '', at: 0, rank: 0 });

  // 依然不够 8 篇时，才允许补招投标（且受 MAX_BID 约束）
  for (const c of candidates) {
    if (picks.length >= SLOTS) break;
    if (!c.bidding) continue;
    if (picks.filter((p) => p.bidding).length >= MAX_BID) break;
    picks.push(c);
  }
  const cnt = (s) => picks.filter((p) => p.section === s).length;
  console.log(`  服务号六板块：政策 ${cnt('policy')} / 代理项目 ${cnt('agency')} / 代理业务 ${cnt('biz')} / 介绍 ${cnt('about')} / 主理人 ${cnt('host')} / 服务商 ${cnt('provider')}｜共 ${picks.length} 篇`);
} else {
  /*
   * 订阅号固定版式（2026-12-30 用户指定，7 类共 8 篇）：
   *   ① 招投标集合 ×2（截止提醒 + 地区汇总）
   *   ② 场景具体项目 ×1
   *   ③ 代理项目 ×1
   *   ④ 大厂入驻咨询 ×1（要详细 → 取正文最长的那条）
   *   ⑤ 昨日新发（项目或新闻）×1
   *   ⑥ 科技成果项目 ×1
   *   ⑦ 招商引资或政策 ×1
   * 固定版式而不是「按新发时间填 8 篇」：读者每天知道第几篇是什么，
   * 编辑也能一眼看出哪一类断了供。
   */
  const SECTIONS = [
    { key: 'bidExpire', label: '招投标·3天内截止' },
    { key: 'bidCity', label: '招投标·地区汇总' },
    { key: 'scene', label: '场景项目' },
    { key: 'agencyProject', label: '代理项目' },
    { key: 'bigCo', label: '大厂入驻咨询' },
    { key: 'yesterday', label: '昨日新发' },
    { key: 'tech', label: '科技成果' },
    { key: 'investPolicy', label: '招商引资/政策' },
  ];
  const takenIds = new Set(picks.flatMap((q) => (q.members || (q.item ? [q.item] : [])).map((x) => x.id)));
  const takeIt = (x) => { if (x) takenIds.add(x.id); return x; };
  const pushPick = (cand, section, note) => {
    if (!cand) { console.log(`  [${section}] 缺：当天没有可用条目`); return false; }
    picks.push({ ...cand, section });
    (cand.members || (cand.item ? [cand.item] : [])).forEach((x) => takenIds.add(x.id));
    console.log(`  [${section}] ${String(note || (cand.item && cand.item.title) || '').slice(0, 34)}`);
    return true;
  };

  /* ① 招投标集合 A：3 天内截止（≥2 条才合并成一篇） */
  const shortBids = expiringSoon.map((r) => r.x).filter((x) => !takenIds.has(x.id));
  if (shortBids.length >= 2) {
    const members = shortBids.slice(0, GROUP_MAX_MEMBERS);
    pushPick({
      kind: 'group', item: members[0], members,
      moreCount: Math.max(0, shortBids.length - members.length),
      theme: `${EXPIRING_DAYS} 天内截止提醒`, label: '招投标', bidding: true, at: 0, rank: 9,
    }, 'bidExpire', `${shortBids.length} 条截止提醒`);
  } else {
    /*
     * 兜底（2026-12-30）：某天没有 3 天内截止的标，也不能让「招投标集合」少一篇。
     * 改用「最近发布 + 还能投」的标做一篇集合，标题按实际口径写，不硬说"即将截止"。
     */
    const recentBids = all
      .filter((x) => x.category === 'bidding' && !takenIds.has(x.id) && !used.has(x.id) && !badTitle(x.title))
      .filter((x) => {
        const left = deadlineLeft(x);
        return left == null || left >= 0;
      })
      .sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')))
      .slice(0, GROUP_MAX_MEMBERS);
    if (recentBids.length) {
      pushPick({
        kind: 'group', item: recentBids[0], members: recentBids,
        moreCount: 0, theme: '最新招投标（还能投）', label: '招投标', bidding: true, at: 0, rank: 9,
      }, 'bidExpire', `${recentBids.length} 条最新标（无临期标，改发最新）`);
    }
  }

  /* ① 招投标集合 B：地区汇总（取条目最多的城市，避开已被 A 用的） */
  const cityGroups = groupByCity(
    all.filter((x) => x.category === 'bidding' && !used.has(x.id) && !takenIds.has(x.id) && !badTitle(x.title)),
    4,
  ).sort((a, b) => b.members.length - a.members.length);
  if (cityGroups.length) {
    const g = cityGroups[0];
    pushPick(toCandidate(g.members, `${g.city} · 本月招投标汇总`), 'bidCity', `${g.city} ${g.members.length} 条`);
  }

  /* ② 场景具体项目：取需求说明最长的一条（内容最实的） */
  const scenes = all
    .filter((x) => x.category === 'scene' && !takenIds.has(x.id) && !badTitle(x.title))
    .sort((a, b) => (b.text || '').length - (a.text || '').length);
  if (scenes.length) pushPick(toCandidate([scenes[0]]), 'scene', scenes[0].title);

  /* ③ 代理项目：项目/招商/供需里我们能帮对接的，取正文最长（信息最全） */
  const agencyPool = all
    .filter((x) => ['project', 'invest', 'trade'].includes(x.category) && !takenIds.has(x.id) && !badTitle(x.title))
    .sort((a, b) => (b.text || '').length - (a.text || '').length);
  if (agencyPool.length) pushPick(toCandidate([agencyPool[0]]), 'agencyProject', agencyPool[0].title);

  /* ④ 大厂入驻咨询：园区/招商/企业入驻类，优先含大厂关键词，且要详细 → 按正文长度排 */
  const BIGCO = /(大厂|龙头|头部|世界 ?500|500 ?强|央企|国企|上市|总部|集团|选址|入驻|落地|扩产|新建基地|产业园|经开区|高新区)/;
  /*
   * 大厂入驻咨询（2026-12-30）：平台上几乎没有「大厂入驻」这类挂牌信息，
   * 拿产业园的采购需求去顶会被一眼看穿。所以：
   *   · 有真实入驻/选址类信息（标题命中 入驻|选址|总部|集团|扩产）→ 用真实的
   *   · 没有 → 用固定咨询篇（介绍平台能给大厂做什么、入驻流程、联系方式），保证「详细」
   */
  /*
   * 一律用固定咨询篇：这是「咨询服务介绍」，不是新闻。
   * 曾经想「有真实入驻类信息就优先用真实的」，但正则太容易误命中
   * （"浙江省商务厅电商选品中心…" 里的"中心"就中招），
   * 结果该位置冒出一条招投标公告，读者会莫名其妙。
   */
  /*
   * 大厂/园区项目·按行业讲入驻（2026-12-30 用户要求）：
   * 「一个一个介绍如何入驻，或者按行业分类」——所以不再是一段通用说明，
   * 而是从项目/招商池里挑 4~6 条，按行业分组，逐条写「谁、在哪、谁能入驻、怎么入驻」。
   * 池子空了才退回通用咨询篇（保证这一格永远有内容）。
   */
  const bigPool = all
    .filter((x) => ['invest', 'project'].includes(x.category) && !takenIds.has(x.id) && !badTitle(x.title))
    /*
     * 只取「两天前及更早」的项目：最近两天的要留给「昨日新发」和「代理项目」，
     * 否则这一篇一次吃掉 6 条新数据，别的格子就断供了（踩过：昨日新发变成 fill）。
     */
    .filter((x) => {
      const d = String(x.publishedAt || '').slice(0, 10);
      if (!d) return true;
      const cutoff = new Date(Date.parse(`${date}T00:00:00+08:00`) - 1 * 86400000).toISOString().slice(0, 10);
      return d < cutoff;
    })
    .sort((a, b) => (b.text || '').length - (a.text || '').length)
    .slice(0, 6);
  if (bigPool.length) {
    bigPool.forEach((x) => takenIds.add(x.id));
    picks.push({ kind: 'cta', cta: 'bigco', bigcoItems: bigPool, label: '大厂入驻', section: 'bigCo', at: 0, rank: 0 });
    console.log(`  [bigCo] 按行业讲入驻：${bigPool.length} 个项目`);
  } else {
    picks.push({ kind: 'cta', cta: 'bigco', label: '大厂入驻', section: 'bigCo', at: 0, rank: 0 });
    console.log('  [bigCo] 无可用项目，退回通用咨询篇');
  }

  /* ⑤ 昨日新发（项目或新闻）：先找昨日发布的项目类，没有再找昨日新闻 */
  const yDate = new Date(Date.parse(`${date}T00:00:00+08:00`) - 86400000).toISOString().slice(0, 10);
  const yProj = all
    .filter((x) => String(x.publishedAt || '').slice(0, 10) === yDate && !takenIds.has(x.id) && !badTitle(x.title))
    .filter((x) => ['project', 'invest', 'tech', 'event', 'trade'].includes(x.category));
  if (yProj.length) {
    pushPick(toCandidate([yProj[0]]), 'yesterday', `项目 ${yProj[0].title}`);
  } else {
    const nws = await getJson('/api/news?pageSize=60&page=1');
    const yNews = ((nws && nws.data && nws.data.items) || [])
      .filter((n) => String(n.publishedAt || n.createdAt || '').slice(0, 10) === yDate && !badTitle(n.title));
    if (yNews.length) {
      picks.push({ kind: 'news', item: yNews[0], label: '行业新闻', section: 'yesterday' });
      console.log(`  [yesterday] 新闻 ${String(yNews[0].title).slice(0, 30)}`);
    } else {
      /*
       * 兜底（2026-12-30）：周末/节假日平台不采集，昨天可能一条都没有。
       * 放宽到「最近 3 天」；再没有就用最近发布的项目，标题仍按「昨日新发」写会误导，
       * 所以这里只在 3 天内找到时才标 yesterday，否则让后面 fill 兜。
       */
      const floor = new Date(Date.parse(`${date}T00:00:00+08:00`) - 3 * 86400000).toISOString().slice(0, 10);
      const recentProj = all
        .filter((x) => !takenIds.has(x.id) && !badTitle(x.title))
        .filter((x) => ['project', 'invest', 'tech', 'event', 'trade'].includes(x.category))
        .filter((x) => {
          const d = String(x.publishedAt || '').slice(0, 10);
          return d >= floor && d < date;
        })
        .sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')));
      if (recentProj.length) {
        pushPick(toCandidate([recentProj[0]]), 'yesterday', `近 3 天 ${String(recentProj[0].publishedAt || '').slice(0, 10)} ${recentProj[0].title}`);
      } else {
        console.log('  [yesterday] 缺：近 3 天也没有可用的项目或新闻');
      }
    }
  }

  /* ⑥ 科技成果项目 */
  const techs = all
    .filter((x) => x.category === 'tech' && !takenIds.has(x.id) && !badTitle(x.title))
    .sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')));
  if (techs.length) pushPick(toCandidate([techs[0]]), 'tech', techs[0].title);

  /* ⑦ 招商引资或政策：优先招商(invest)，没有政策(subsidy)顶上 */
  const investPool = all.filter((x) => x.category === 'invest' && !takenIds.has(x.id) && !badTitle(x.title));
  const policyPool = all.filter((x) => x.category === 'subsidy' && !takenIds.has(x.id) && !badTitle(x.title));
  const lastPick = investPool.length ? investPool[0] : policyPool[0];
  if (lastPick) pushPick(toCandidate([lastPick]), 'investPolicy', lastPick.title);

  /* 兜底：某类断供时用「新发优先」补满 8 篇，并标注是哪一类补的 */
  for (const c of candidates) {
    if (picks.length >= SLOTS) break;
    if (c.item && takenIds.has(c.item.id)) continue;
    if (c.members && c.members.some((m) => takenIds.has(m.id))) continue;
    picks.push({ ...c, section: 'fill' });
    (c.members || (c.item ? [c.item] : [])).forEach((x) => takenIds.add(x.id));
    console.log(`  [fill] 补位 ${String(c.item && c.item.title).slice(0, 30)}`);
  }

  const got = SECTIONS.filter((s) => picks.some((q) => q.section === s.key)).length;
  console.log(`  订阅号固定版式：${got}/${SECTIONS.length} 类到位，共 ${picks.length} 篇`);
}

function c2bid(p) { return p.bidding ? 1 : 0; }
// 名额没用满，且招投标还有额度 → 用「快截止」补（这类即使不是今天发的也值得提醒）
if (picks.length < SLOTS) {
  const bidCount = picks.filter((p) => p.bidding).length;
  const room = Math.min(SLOTS - picks.length, Math.max(0, MAX_BID - bidCount));
  const pickedIds = new Set(picks.flatMap((p) => (p.members || [p.item]).map((x) => x.id)));
  const closing = all
    .filter((x) => isBidding(x))
    .map((x) => ({ x, left: deadlineLeft(x) }))
    .filter((r) => r.left != null && r.left >= 0 && r.left <= DAYS
      && !used.has(r.x.id) && !badTitle(r.x.title) && !pickedIds.has(r.x.id))
    .sort((a, b) => a.left - b.left)
    .slice(0, room);
  for (const r of closing) picks.push({ kind: 'bidding', item: r.x, label: '招投标', bidding: true, left: r.left, at: pubOf(r.x), rank: typeRank(r.x) });
}
console.log(`  今日新发 ${todayNew.length} 条可用｜候选 ${candidates.length} 篇（招投标 ${bidCands.length}，其他 ${nonBidCands.length}）`);
console.log(`  已选 ${picks.length} 篇：招投标 ${picks.filter((p) => p.bidding).length} 篇（上限 ${MAX_BID}），其他 ${picks.filter((p) => !p.bidding).length} 篇`);

/*
 * 最后一种补位：把「同批公告」合并成一篇汇总（用户 2026-12-21）。
 * 这类多是合同/中标公告（已经结束），单发没意思，但合起来能看出一个采购人的整批动作，
 * 所以只在 8 篇没填满时补上，且每一条都带具体内容 + 原文链接。
 */
if (picks.length < SLOTS) {
  const pickedIds = new Set(picks.flatMap((p) => (p.members || [p.item]).map((x) => x.id)));
  const biggerWindow = rankedPool.slice(0, 120);
  const gm = new Map();
  for (const x of biggerWindow) {
    if (pickedIds.has(x.id) || used.has(x.id)) continue;
    const key = (normTitle(x.title) || x.id).slice(0, 16);
    if (!gm.has(key)) gm.set(key, []);
    gm.get(key).push(x);
  }
  const mergeCandidates = [...gm.values()]
    .filter((v) => v.length >= 2)
    .sort((a, b) => b.length - a.length);

  for (const members of mergeCandidates) {
    if (picks.length >= SLOTS) break;
    // 招投标配额同样适用（用户 2026-12-23：每天不超过 4 篇）
    if (members[0].category === 'bidding'
      && picks.filter((p) => p.bidding).length >= MAX_BID) continue;
    const list = members.slice(0, GROUP_MAX_MEMBERS);
    picks.push({
      kind: 'group',
      item: list[0],
      members: list,
      moreCount: members.length - list.length,
      theme: themeOf(list[0].title).slice(0, 26),
      label: '招投标',
      bidding: members[0].category === 'bidding',
    });
    console.log(`  [合并] ${members.length} 条同批公告 → 1 篇汇总`);
  }
}

// 2) 本月项目与合作：填到 6 篇
const CATS = [['project', '项目'], ['invest', '招商投资'], ['trade', '供需'], ['event', '活动服务'], ['tech', '科技成果'], ['subsidy', '政策补贴']];
for (const [cat, label] of CATS) {
  if (picks.length >= SLOTS) break;
  const q = OWNER ? `&ownerId=${encodeURIComponent(OWNER)}` : '';
  const d = await getJson(`/api/listings?status=published&category=${cat}&sort=latest&pageSize=100&page=1${q}`);
  for (const x of (d && d.data && d.data.items) || []) {
    if (picks.length >= SLOTS) break;
    if (!String(x.publishedAt || x.createdAt || '').startsWith(month)) continue;
    const exp = Date.parse(x.expiresAt || '');
    if (Number.isFinite(exp) && exp < Date.now()) continue;
    if (used.has(x.id) || badTitle(x.title)) continue;
    if (picks.some((p) => p.item.id === x.id)) continue;
    picks.push({ kind: 'delta', item: x, label });
  }
}

// 3) 今日新闻：补满 8 篇
if (picks.length < SLOTS) {
  const nws = await getJson('/api/news?pageSize=60&page=1');
  const pool = ((nws && nws.data && nws.data.items) || [])
    .filter((n) => {
      const p = String(n.publishedAt || n.createdAt || '');
      if (!p.startsWith(date)) return false;
      if (used.has(n.id) || badTitle(n.title)) return false;
      return newsScore(n) > 0; // 与产业无关的直接不要
    })
    .map((n) => ({ n, s: newsScore(n) }))
    // 相关性优先，其次保持原顺序（接口已按时间倒序）
    .sort((a, b) => b.s - a.s);

  for (const { n } of pool) {
    if (picks.length >= SLOTS) break;
    picks.push({ kind: 'news', item: n, label: '产业新闻' });
  }
}

/*
 * 4) 兜底补位：新闻筛完不够 8 篇时，用「其他招投标」补。
 * 与其凑不相关的消费电子新闻，不如多给一条能投的公告 —— 读者的目的就是找活。
 */
if (picks.length < SLOTS) {
  const pickedIds = new Set(picks.map((p) => p.item.id));
  const extra = all
    .filter((x) => x.category === 'bidding')
    .filter((x) => !pickedIds.has(x.id) && !used.has(x.id) && !badTitle(x.title))
    .map((x) => ({ x, left: deadlineLeft(x) }))
    // 有截止时间的优先，且越近越先；没有截止时间的按发布时间
    .sort((a, b) => {
      const av = a.left == null ? 999 : a.left;
      const bv = b.left == null ? 999 : b.left;
      if (av !== bv) return av - bv;
      return Date.parse(b.x.publishedAt || '') - Date.parse(a.x.publishedAt || '');
    });

  for (const { x, left } of extra) {
    if (picks.length >= SLOTS) break;
    picks.push({ kind: 'bidding', item: x, label: '招投标', left: left != null && left >= 0 ? left : undefined });
  }
}

if (!picks.length) {
  console.error('没有可用条目');
  process.exit(2);
}

/* ---------------------------- 图片 ---------------------------- */
const outDir = path.join(ROOT, 'data', 'mp-8', outName);
const imgDir = path.join(outDir, 'images');

async function makeCard(title, tag, kicker) {
  if (DRY) return '';
  const out = path.join(imgDir, `${tag}.png`);
  try {
    await fs.mkdir(imgDir, { recursive: true });
    await execFileAsync(PY, ['-X', 'utf8', path.join(ROOT, 'scripts', 'mp-item-card.py'),
      '--title', title, '--kicker', kicker, '--out', out], { cwd: ROOT, timeout: 60000, maxBuffer: 4e6 });
    await fs.access(out);
    return `images/${tag}.png`;
  } catch {
    return '';
  }
}

async function coverFor(p, idx) {
  const tag = `a${idx + 1}`;
  const raw = p.item.coverUrl || (p.item.cover && p.item.cover.url) || '';
  if (raw) {
    const url = raw.startsWith('http') ? raw : BASE + raw;
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (r.ok) {
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length > 1024) {
          const ext = /\.png$/i.test(raw) ? 'png' : /\.gif$/i.test(raw) ? 'gif' : 'jpg';
          await fs.mkdir(imgDir, { recursive: true });
          const src = path.join(imgDir, `${tag}-src.${ext}`);
          await fs.writeFile(src, buf);
          // 平台封面比例五花八门（1200×630、1707×1280…），统一裁成 900×383
          const fitted = await fitCover(src, path.join(imgDir, `${tag}.png`));
          await fs.rm(src, { force: true });
          if (fitted) return `images/${tag}.png`;
        }
      }
    } catch { /* 落到卡片 */ }
  }
  // 没有可用封面 → 画一张 900×383 的公众号封面（注意：草稿封面要 2.35:1）
  return makeCard(`${p.label}｜${shortTitle(p.item.title, 22)}`, tag, '小鱼来了 · 每日精选');
}

/** 把任意图裁成 900×383（2.35:1） */
async function fitCover(src, dst) {
  if (DRY) return true;
  try {
    await execFileAsync(PY, ['-X', 'utf8', path.join(ROOT, 'scripts', 'mp-fit-cover.py'),
      '--in', src, '--out', dst], { cwd: ROOT, timeout: 60000, maxBuffer: 4e6 });
    await fs.access(dst);
    return true;
  } catch {
    return false;
  }
}

/* ---------------------------- 单篇正文 ---------------------------- */
const S = {
  wrap: 'max-width:677px;margin:0 auto;padding:0 4px;font-size:16px;line-height:1.8;color:#2b2b2b;',
  /* 每篇第一行的关注引导（用户 2026-12-20 要求） */
  followBar: 'margin:0 0 12px;padding:10px 14px;background:#eef5ff;border-left:3px solid #1f6feb;border-radius:8px;font-size:14px;font-weight:600;color:#1f6feb;line-height:1.6;',
  h2: 'margin:24px 0 10px;padding-left:10px;border-left:4px solid #1f6feb;font-size:17px;font-weight:700;color:#111;',
  p: 'margin:0 0 12px;font-size:15px;color:#3d3d3d;',
  card: 'margin:0 0 14px;padding:14px 16px;border:1px solid #ececec;border-radius:12px;background:#fbfcfd;',
  img: 'display:block;width:100%;height:auto;border-radius:10px;margin:0 0 14px;',
  meta: 'margin:0 0 8px;font-size:13px;color:#8a8a8a;line-height:1.7;',
  urg: 'margin:0 0 14px;padding:12px 14px;background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;',
  foot: 'margin:26px 0 0;padding-top:14px;border-top:1px solid #eee;font-size:12.5px;color:#9a9a9a;line-height:1.7;',
};

function factsOf(p) {
  const x = p.item;
  const amt = money(`${x.title || ''} ${x.summary || ''}`);
  const rows = [];
  const c = cityOf(x);
  if (c) rows.push(['地区', c]);
  if (x.typeName) rows.push(['类型', x.typeName]);
  const t = (x.industries || []).map((i) => i.name).filter(Boolean).join(' / ');
  if (t) rows.push(['行业', t]);
  if (amt) rows.push(['金额', fmtMoney(amt)]);
  if (p.left != null) rows.push(['投标截止', `${x.bidding?.bidDeadline || ''}（剩 ${Math.max(1, Math.ceil(p.left))} 天）`]);
  if (x.bidding?.tenderer) rows.push(['招标人', x.bidding.tenderer]);
  if (x.sourceName) rows.push(['来源', x.sourceName]);
  return rows;
}

/**
 * 汇总篇：把「差不多的」几条合成一篇，但每条都要有具体内容 + 链接。
 * （用户 2026-12-21）
 */
/**
 * 服务号的两篇固定招募篇（用户 2026-12-23：服务号板块含「主理人」「服务商」）。
 * 这两篇不是流水信息，是「招人进来」的落地页，所以内容写死、不依赖当天数据。
 */
function ctaArticle(kind, img, p = {}) {
  const host = BASE.replace(/^https?:\/\//, '');
  const wrap = (inner) => `<section style="${S.wrap}">
  <p style="${S.followBar}">👆 关注小鱼来了，获取更多信息</p>
  ${img ? `<img src="${esc(img)}" style="${S.img}" alt="小鱼来了">` : ''}
  ${inner}
  <p style="${S.foot}">杭州硕鱼科技有限公司 · 小鱼来了 AI 产业信息平台<br>
  官网 ${esc(host)}　|　合作邮箱 service@xiaoyulaile.icu</p>
</section>`;

  /* 大厂入驻咨询（2026-12-30 用户要求，订阅号固定一篇，要详细） */
  if (kind === 'bigco') {
    /* 有具体项目 → 按行业分组、一条一条讲怎么入驻（用户 2026-12-30 的要求） */
    const items = Array.isArray(p.bigcoItems) ? p.bigcoItems.filter(Boolean) : [];
    if (items.length) {
      const industryOf = (x) => {
        const n = (x.industries || []).map((i) => i.name).filter(Boolean)[0];
        return n || '其他';
      };
      const whoCanEnter = (x) => {
        const t = `${x.title || ''} ${x.summary || ''}`;
        if (/招募|入围|入围后|合作商/.test(t)) return '能承接该业务、有对应资质与团队的服务商（入围后签协议）';
        if (/招商|招引|园区|经开区|高新区/.test(t)) return '符合该园区主导产业方向、有意落地设厂/设点/设研发中心的企业';
        if (/需求|寻|征集|采购/.test(t)) return '有对应产能、案例与资质的团队，可直接报名对接';
        return '从事该行业、能提供对应产品/服务的企业';
      };
      const groups = new Map();
      for (const x of items) {
        const k = industryOf(x);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(x);
      }
      const body = [...groups.entries()].slice(0, 4).map(([ind, list]) => `
    <p style="${S.h2}">${esc(ind)} · ${list.length} 个项目</p>
    ${list.slice(0, 3).map((x, i) => {
    const city = cityOf(x);
    const link = x.link || `${BASE}/#/detail/${x.id}`;
    return `<section style="margin:0 0 14px;padding:14px 16px;border:1px solid #e9eef5;border-radius:12px;background:#fbfcfe;">
      <p style="margin:0 0 8px;font-size:15.5px;font-weight:700;line-height:1.6;color:#111;">${i + 1}. ${esc(shortTitle(x.title, 46))}</p>
      <p style="margin:0 0 6px;font-size:13px;color:#5a6573;line-height:1.8;">${city ? `📍 ${esc(city)}　` : ''}${x.typeName && /[\u4e00-\u9fa5]/.test(String(x.typeName)) ? `🏷 ${esc(String(x.typeName).slice(0, 12))}　` : ''}${x.publishedAt ? `🗓 ${esc(String(x.publishedAt).slice(0, 10))}` : ''}</p>
      ${x.summary ? `<p style="margin:0 0 8px;font-size:14px;color:#3d3d3d;line-height:1.8;">${esc(clip(String(x.summary).replace(/\s+/g, ' '), 130))}</p>` : ''}
      <p style="margin:0 0 4px;font-size:13.5px;color:#333;line-height:1.7;"><b>谁能入驻</b>：${esc(whoCanEnter(x))}</p>
      <p style="margin:0 0 4px;font-size:13.5px;color:#333;line-height:1.7;"><b>怎么入驻</b>：先在平台看详情（含联系人/附件），报名或把资料发到 service@xiaoyulaile.icu，我们按项目转给对应方</p>
      <p style="margin:0;font-size:12.5px;color:#8a97a8;line-height:1.7;word-break:break-all;">详情：${esc(link)}</p>
    </section>`;
  }).join('\n    ')}`).join('\n  ');

      const title = `大厂与园区项目｜按行业看谁能入驻、怎么入驻（${items.length} 个）`.slice(0, 64);
      const digest = clip(`按行业整理 ${items.length} 个正在招募/招商的大厂与园区项目：谁在做、在哪、谁能入驻、怎么对接。`, 120);
      const html = wrap(`
  <p style="${S.p}">这一篇按行业分类，把平台在跟的<b>大厂与园区项目</b>一个一个列出来：
  项目方是谁、在哪个城市、什么样的企业能进去、具体怎么对接。
  不是泛泛讲「怎么找机会」，是可以直接照着报名的。</p>
  ${body}
  <p style="${S.h2}">通用入驻流程（三步）</p>
  <p style="${S.p}">1. 看详情：项目页里有联系人、资质要求、截止时间与附件<br>
  2. 备资料：营业执照、相关资质、近三年同类案例（3 个即可）<br>
  3. 对接：平台把资料转给项目方，或按项目页说明直接报名</p>
  <p style="${S.p}">资料不齐也能先来问：service@xiaoyulaile.icu（注明「项目入驻 + 公司名」）。</p>`);
      return { title, digest, html, content_source_url: `${BASE}/#/invest`, kind: 'cta', label: '大厂入驻', cover: img };
    }

    const title = '大厂入驻｜龙头企业入驻平台，发布需求与对接供应商'.slice(0, 64);
    const digest = clip('面向大型企业与龙头企业的入驻咨询：平台能提供什么、入驻要什么材料、多久能上线、后续怎么对接。', 120);
    const html = wrap(`
  <p style="${S.h2}">为什么大厂需要一个「产业信息入口」</p>
  <p style="${S.p}">大企业的需求往往不是「找不到供应商」，而是<b>找不到足够多、足够对口的供应商</b>：
  一个数据采集项目、一次设备集采、一个新基地的配套，动辄要同时对接几十家。
  逐个找、逐个谈，周期长、还不一定谈得下来。</p>
  <p style="${S.p}">小鱼来了把这类需求标准化成一条「需求卡」：
  做什么、什么标准、什么时候要、怎么报价。发出去之后由平台上的服务商主动来报，
  企业只需要看方案和报价。</p>

  <p style="${S.h2}">平台能给大厂做什么</p>
  <p style="${S.p}">· <strong>需求发布与撮合</strong>：数据采集、设备采购、工程分包、软件外包、场地与服务采购<br>
  · <strong>供应商池</strong>：EPC / 设计 / 施工 / 设备 / 咨询 / 监理 / 数据服务商，按区域与资质筛<br>
  · <strong>品牌与招商曝光</strong>：入驻信息同步到公众号与资讯流，本地园区与服务商都能看到<br>
  · <strong>数据与复盘</strong>：多少家看了、多少家报了、报价区间，事后能拿到一份对接清单</p>

  <p style="${S.h2}">入驻流程（通常 3 个工作日）</p>
  <p style="${S.p}">1. 提交企业资料：营业执照、主营业务、对接人<br>
  2. 我们做一次 20 分钟沟通：需求类型、预算区间、期望周期<br>
  3. 开通企业账号，配置需求模板与可见范围（公开 / 仅认证服务商可见）<br>
  4. 首条需求由我们协助起草并发布<br>
  5. 对接过程有专人跟进，避免"发完没人管"</p>

  <p style="${S.h2}">适合哪些企业</p>
  <p style="${S.p}">需要批量采购或外包的大型企业、在多地建基地/扩产的集团、
  园区与地方平台（代园区企业统一发布）、以及需要供应商准入与比价的采购部门。</p>

  <p style="${S.h2}">收费与边界</p>
  <p style="${S.p}">发布需求本身<strong>免费</strong>；需要平台代做供应商筛选、比价与尽调的，按项目收费。
  我们不承诺「一定能找到」，也不代替企业做准入决策——我们负责把可选的人凑齐、把信息摆清楚。</p>

  <p style="${S.h2}">怎么咨询</p>
  <p style="${S.p}">发邮件到 service@xiaoyulaile.icu（标题写「大厂入驻 + 公司名」），
  或打开 ${esc(host)} 查看平台已发布的需求样例。我们 1 个工作日内回。</p>`);
    return { title, digest, html, content_source_url: `${BASE}/#/provider`, kind: 'cta', label: '大厂入驻咨询', cover: img };
  }

  /* 代理业务介绍（2026-12-28 用户要求） */
  if (kind === 'biz') {
    const title = '代理业务｜政府采购与招投标、项目对接与招商、GEO 推广'.slice(0, 64);
    const digest = clip('我们替企业做四类事：招投标信息与投标陪跑、项目对接与招商代理、GEO 推广、内容与活动。明码、可验收。', 120);
    const html = wrap(`
  <p style="${S.h2}">我们替企业做哪四类事</p>
  <p style="${S.p}"><strong>① 政府采购与招投标</strong><br>
  信息代理（按行业与城市筛出还能投的公告）、标书代写与合规检查、投标陪跑（从报名到开标）。
  知道「哪些能投」和「怎么投得中」是两件事，我们两件都做。</p>
  <p style="${S.p}"><strong>② 项目对接与招商代理</strong><br>
  园区、地方平台、商协会的项目招引与落地：从项目包装、目标企业清单，到实地对接与跟进。
  我们有每天的产业信息流，知道谁在扩产、谁在选址。</p>
  <p style="${S.p}"><strong>③ GEO 推广（让 AI 推荐你）</strong><br>
  客户现在先问 AI 再找人。我们做的是：诊断你在豆包/DeepSeek/千问/Kimi/智谱里的可见度，
  再用结构化内容 + 信源分发把「被提到」这件事做成可监测的工程。</p>
  <p style="${S.p}"><strong>④ 内容与活动</strong><br>
  短视频与视频号内容制作、公众号代运营、沙龙路演与供需对接会的策划执行。</p>

  <p style="${S.h2}">怎么合作</p>
  <p style="${S.p}">· <strong>按项目</strong>：单个标书、单个项目对接、单次活动<br>
  · <strong>按年</strong>：信息代理 + GEO 推广 + 内容，适合要持续获客的企业<br>
  · <strong>先小后大</strong>：可以先从一次免费 GEO 诊断或一份标书开始，跑通了再续</p>

  <p style="${S.h2}">适合谁</p>
  <p style="${S.p}">在浙江及周边做工程、设备、环保、能源、信息化的中小企业；
  以及需要「找项目、找供应商、找合作方」的园区与地方平台。</p>

  <p style="${S.h2}">联系我们</p>
  <p style="${S.p}">打开 ${esc(host)} 看平台能做什么，
  或发邮件到 service@xiaoyulaile.icu（注明「代理业务 + 你的行业」），我们 1 个工作日内回。</p>`);
    return { title, digest, html, content_source_url: `${BASE}/#/services`, kind: 'cta', label: '代理业务', cover: img };
  }

  /* 介绍小鱼来了（2026-12-28 用户要求） */
  if (kind === 'about') {
    const title = '关于小鱼来了｜AI 产业信息平台，把公告整理成能判断的要点'.slice(0, 64);
    const digest = clip('每天从公共资源交易网、政府采购网、园区与商协会收集项目、招投标、政策、供需，用 AI 整理成要点，按行业与城市推送。', 120);
    const html = wrap(`
  <p style="${S.h2}">一句话说清</p>
  <p style="${S.p}">小鱼来了把<b>分散在各地官网的项目、招投标、政策、供需信息</b>收集起来，
  用 AI 整理成「能直接判断要不要跟」的要点，按行业和城市推给对的人。</p>

  <p style="${S.h2}">解决什么问题</p>
  <p style="${S.p}">企业找项目，现在的做法是：盯十几个官网、加几个群、靠人转发。
  问题是<b>看不全、看不清、看不及时</b>——公告里全是格式化的字段，读完还不知道要不要投。</p>
  <p style="${S.p}">我们把公告拆成：谁在招、招什么、什么资质能投、多少钱、什么时候截止。
  快截止的单独提醒，发过的不再重复推。</p>

  <p style="${S.h2}">平台里有什么</p>
  <p style="${S.p}">· <b>项目与供需</b>：EPC、融资、转让、采购、招商，含联系人<br>
  · <b>招投标</b>：按地区与行业整理，带投标截止倒计时<br>
  · <b>政策与补贴</b>：申报条件、截止时间、原文链接<br>
  · <b>企业与服务商</b>：能接活的公司在这里建档，项目方可以直接找<br>
  · <b>GEO 推广</b>：诊断你在各大 AI 里的可见度，并给出改进方案</p>

  <p style="${S.h2}">数据从哪来、边界在哪</p>
  <p style="${S.p}">信息来自各地公共资源交易网、政府采购网、园区与商协会的公开渠道，
  <b>以官方公告为准</b>；我们做整理与提醒，不代替官方发布。
  行业数据与案例来自公开材料，不是我们的交付记录；不承诺任何固定排名位次。</p>

  <p style="${S.h2}">谁在用</p>
  <p style="${S.p}">找项目的中小企业主、要接活的服务商（EPC/设计/施工/设备/咨询/监理）、
  以及需要招商与产业运营的园区和地方平台。</p>

  <p style="${S.h2}">来看看</p>
  <p style="${S.p}">官网 ${esc(host)}　|　合作邮箱 service@xiaoyulaile.icu</p>`);
    return { title, digest, html, content_source_url: `${BASE}/#/about`, kind: 'cta', label: '关于小鱼来了', cover: img };
  }

  if (kind === 'host') {
    const title = '主理人｜城市 / 行业 / 渠道主理人招募'.slice(0, 64);
    const digest = clip('在一个城市、一个行业或一条渠道里，帮平台张罗事：组织活动、对接本地项目与资源，平台给身份、给线索、给分成。', 120);
    const html = wrap(`
  <p style="${S.h2}">我们在找什么样的人</p>
  <p style="${S.p}">小鱼来了把各地公共资源交易网、政府采购网、园区与商协会的项目、招投标、政策、供需，
  用 AI 整理成「能直接判断要不要跟」的要点。信息我们自己会整理，
  但<strong>在地的关系、活动的组织、服务的落地</strong>，需要本地的人来做。</p>

  <p style="${S.h2}">主理人具体做什么</p>
  <p style="${S.p}">· 在自己负责的城市 / 行业 / 渠道里，把平台信息变成实际对接<br>
  · 组织小规模活动（沙龙、路演、供需对接会）<br>
  · 维护本地的服务商网络（EPC、设计、施工、设备、咨询、监理）<br>
  · 把本地真实需求反馈给平台，我们补内容和数据</p>

  <p style="${S.h2}">平台给什么</p>
  <p style="${S.p}">· <strong>身份</strong>：区域/行业主理人（对外可署名）<br>
  · <strong>线索</strong>：本条线的新增项目、招投标、政策第一时间给你<br>
  · <strong>分成</strong>：项目对接成功、活动与会员服务，按约定分成<br>
  · <strong>工具</strong>：账号、素材、内容模板、数据看板</p>

  <p style="${S.h2}">适合谁</p>
  <p style="${S.p}">在当地有产业资源的人：园区招商、商协会、行业媒体、咨询/中介、工程与设备销售，
  或者本来就靠「撮合项目」吃饭的团队。不需要坐班。</p>

  <p style="${S.h2}">怎么申请</p>
  <p style="${S.p}">打开 ${esc(host)}/#/steward 填写意向（城市 / 行业 / 渠道，以及你手上的资源），
  我们 3 个工作日内联系你聊一次。</p>`);
    return { title, digest, html, content_source_url: `${BASE}/#/steward`, kind: 'cta', label: '主理人', cover: img };
  }

  const title = '服务商｜入驻开放：EPC / 设计 / 施工 / 设备 / 咨询 / 监理'.slice(0, 64);
  const digest = clip('平台每天新增大量项目与招投标信息，需要能实际干活的团队。入驻后可参与项目对接、展示案例。', 120);
  const html = wrap(`
  <p style="${S.h2}">为什么现在入驻</p>
  <p style="${S.p}">平台每天收录上千条项目与招投标信息，其中相当一部分需要<strong>能落地执行的团队</strong>。
  我们不做「信息二传手」——看到合适的机会，需要有资质、有案例的人接得住。</p>

  <p style="${S.h2}">入驻能得到什么</p>
  <p style="${S.p}">· <strong>项目对接</strong>：匹配到与你资质、区域相符的项目与招投标<br>
  · <strong>案例展示</strong>：在平台建立服务商主页，展示资质、业绩、团队<br>
  · <strong>平台背书</strong>：以平台合作服务商身份对外沟通<br>
  · <strong>内容曝光</strong>：你的能力会写进我们的政策/项目解读内容里</p>

  <p style="${S.h2}">适合谁</p>
  <p style="${S.p}">EPC 总包、设计院、施工与安装、设备厂商、咨询与监理、检测认证、
  以及做财税/法律/知识产权等企业服务的团队。</p>

  <p style="${S.h2}">入驻要什么材料</p>
  <p style="${S.p}">营业执照、相关资质证书、近三年代表性案例（3 个即可）、联系人。
  资料齐全的话，1–3 个工作日完成审核。</p>

  <p style="${S.h2}">怎么入驻</p>
  <p style="${S.p}">打开 ${esc(host)}/#/provider 提交入驻申请，
  或发邮件到 service@xiaoyulaile.icu（注明「服务商入驻 + 你的专长」）。</p>`);
  return { title, digest, html, content_source_url: `${BASE}/#/provider`, kind: 'cta', label: '服务商', cover: img };
}

function groupArticle(p, img) {
  const members = p.members || [];
  const total = members.length + (p.moreCount || 0);
  const theme = p.theme || '同类公告';
  const title = `招投标｜${theme}（${total} 条）`.slice(0, 64);
  const digest = clip(`本篇汇总 ${total} 条同类公告：${theme}。逐条列出招标人、截止时间、金额与原文链接。`, 120);

  const blocks = members
    .map((x, i) => {
      const d = (p.details || [])[i] || {};
      const f = d.fields || [];
      const get = (labels) => {
        for (const l of labels) {
          const hit = f.find((row) => row[0] === l);
          if (hit && hit[1]) return hit[1];
        }
        return '';
      };
      const tenderer = String(get(['建设单位', '招标人', '采购人', '发包人']) || x.bidding?.tenderer || '')
        .split(/(采购方式|公告|地址|联系人|电话|邮编)/)[0]
        .trim();
      // 「见公告」「详见附件」这种等于没写，直接当没有
      const cleanDeadline = (v) => {
        const s = String(v || '').trim();
        if (!s || /见公告|详见|待定|另行通知|无$/.test(s)) return '';
        const p2 = (n2) => String(n2).padStart(2, '0');
        // ① 值里混着毫秒/秒时间戳（如「1797471000000 发布时间：…」）→ 抽出来格式化
        const epoch = s.match(/\b(1\d{12}|1\d{9})\b/);
        if (epoch) {
          const n = Number(epoch[1]);
          const ms = epoch[1].length === 13 ? n : n * 1000;
          const d2 = new Date(ms + 8 * 3600e3);
          if (Number.isFinite(d2.getTime())) {
            return `${d2.getUTCFullYear()}/${p2(d2.getUTCMonth() + 1)}/${p2(d2.getUTCDate())} ${p2(d2.getUTCHours())}:${p2(d2.getUTCMinutes())}`;
          }
        }
        // ② 值里混着正常日期 → 只留日期（可带时间）
        const md = s.match(/(\d{4})[/\-年](\d{1,2})[/\-月](\d{1,2})日?(?:[ T](\d{1,2}):(\d{2}))?/);
        if (!md) return '';
        const tm = md[4] && md[5] ? ` ${p2(md[4])}:${p2(md[5])}` : '';
        return `${md[1]}/${p2(md[2])}/${p2(md[3])}${tm}`;
      };
      const deadline = cleanDeadline(get(['竞标截止时间（开标时间）', '投标截止时间', '竞标截止时间', '开标时间']))
        || cleanDeadline(x.bidding?.bidDeadline);
      const no = String(get(['项目编号', '招标编号']) || '')
        .replace(/【[^】]*】/g, '')
        .split(/[\s、，。；]/)[0]
        .trim();
      const amt = money(`${x.title || ''} ${d.text || ''}`);
      /*
       * 摘要优先取「清洗过的正文」，而不是平台 AI 摘要 ——
       * 后者是「所属…行业；位于…；金额未披露；合作方式待明确」这种套话，** 没有信息量。
       */
      /*
       * 简报：把原文里的「网站名、标题重复、字段标签」都洗掉，只留一句人话。
       * 平台 text 常以「浙江政府采购网（杭州市） <标题> <标题> 采购人：…」开头，直接截前 110 字很难看。
       */
      const stripNoise = (s) => String(s || '')
        .replace(/(浙江政府采购网|中国政府采购网|杭州市政府采购网|公共资源交易网|招标网)(（[^）]*）|\([^)]*\))?/g, ' ')
        .replace(new RegExp(String(x.title || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), ' ')
        .replace(/(来源|公告标题|项目名称|原文链接|采购方式|发布时间|所属|核心内容|金额未披露|合作方式待明确|采购人|招标人|建设单位)[:：]?/g, ' ')
        .replace(/[（(][^）)]{0,20}[）)]/g, ' ')
        .replace(/[；;、,]{2,}/g, '；')
        .replace(/\s+/g, ' ')
        .trim();
      /*
       * 简报再筛一次：洗完之后如果只剩「见公告 / 金额未披露 / 公告类型」这种空话，
       * 宁可不写，也别占两行。
       */
      const usableBrief = (s) => {
        const t2 = String(s || '').trim();
        if (t2.length < 24) return '';
        const hollow = (t2.match(/见公告|未披露|待明确|公开招标|公告类型|预算金额|开标时间/g) || []).length;
        if (hollow >= 3) return '';
        return t2;
      };
      const brief = maskPhones(clip(usableBrief(stripNoise(x.summary)) || usableBrief(stripNoise(d.text)), 110));
      const link = `${BASE}/#/detail/${x.id}`;
      const city = cityOf(x);

      return `<section style="margin:0 0 16px;padding:14px 16px;border:1px solid #e9eef5;border-radius:12px;background:#fbfcfe;">
    <p style="margin:0 0 8px;font-size:15.5px;font-weight:700;line-height:1.6;color:#111;">${i + 1}. ${esc(shortTitle(x.title, 44))}</p>
    <p style="margin:0 0 6px;font-size:13.5px;color:#5a6573;line-height:1.8;">
      ${city ? `📍 ${esc(city)}　` : ''}${tenderer ? `🏢 ${esc(clip(tenderer, 22))}` : ''}${deadline ? `<br>⏰ 截止 ${esc(String(deadline).replace(/:\d{2}$/, ''))}` : ''}${amt ? `　💰 ${esc(fmtMoney(amt))}` : ''}${no ? `<br>🔢 ${esc(no)}` : ''}
    </p>
    ${brief ? `<p style="margin:0 0 6px;font-size:14px;color:#3d3d3d;line-height:1.8;">${esc(brief)}</p>` : ''}
    <p style="margin:0;font-size:12.5px;color:#8a97a8;line-height:1.7;word-break:break-all;">原文链接：${esc(link)}</p>
  </section>`;
    })
    .join('\n  ');

  const html = `<section style="${S.wrap}">
  <p style="${S.followBar}">👆 关注小鱼来了，获取更多信息</p>
  ${img ? `<img src="${esc(img)}" style="${S.img}" alt="${esc(theme)}">` : ''}
  <p style="${S.h2}">本篇汇总 ${total} 条同类公告</p>
  <p style="${S.p}">同一批的公告放在一起，方便比较。每条都附了招标人、截止时间、金额与原文链接，
  点不开就复制链接到浏览器。</p>
  ${blocks}
  ${p.moreCount ? `<p style="${S.p}">另有 ${p.moreCount} 条同类公告未一一列出，点左下角「阅读原文」查看完整列表。</p>` : ''}
  ${companyBlock()}
  <p style="${S.foot}">来源：小鱼来了 AI 信息发布平台（${esc(BASE.replace(/^https?:\/\//, ''))}）<br>
  招投标信息收录自各地公共资源交易网与政府采购网，以官方公告为准。</p>
</section>`;

  return {
    title,
    digest,
    html,
    content_source_url: `${BASE}/#/detail/${members[0].id}`,
    kind: 'group',
    label: '招投标',
    cover: img,
  };
}

function articleFor(p, idx, img) {
if (p.kind === 'group') return groupArticle(p, img);
if (p.kind === 'cta') return ctaArticle(p.cta, img, p);
  const x = p.item;
  const isNews = p.kind === 'news';
  const isScene = p.kind === 'scene' || x.category === 'scene';
  const facts = factsOf(p);
  /*
   * 场景的「具体内容」：需求说明在 detail 里（含量级/职责/审核标准），
   * 但只有这一段仍然像介绍，所以把结构化字段做成表格放前面。
   */
  const sceneRows = (isScene && x.scene)
    ? [
      ['场景类型', x.scene.kindName],
      ['当前状态', x.scene.status],
      ['期望周期', [x.scene.expectBegin, x.scene.expectEnd].filter(Boolean).join(' ~ ')],
      ['询价截止', x.scene.deadline],
      ['需寄样', x.scene.needSample ? '需要' : '不需要'],
      ['需报价/留言', x.scene.needMessage ? '需要' : '不需要'],
      ['附件', x.scene.files ? `${x.scene.files} 个` : ''],
      ['规格 / 量级', (x.scene.subs || [])
        .map((s) => [s.dimension, s.quantity, s.unit].filter(Boolean).join(' '))
        .filter(Boolean).slice(0, 3).join('；')],
    ].filter(([, v]) => v)
    : [];
  const isBid = p.kind === 'bidding';
  /*
   * 场景项目没有站内详情页（数据来自场景广场），阅读原文直接指原场景页；
   * 拿不到原始链接时退回站内场景广场。
   */
  const detail = isNews
    ? (x.url || `${BASE}/#/news/${x.id}`)
    : isScene
      ? (x.link || `${BASE}/#/hangzhou`)
      : `${BASE}/#/detail/${x.id}`;
  /* 这条配了视频 → 「阅读原文」直达播放页（微信正文放不了可播视频，这是唯一能看的地方） */
  const video = p.video || null;
  const sourceUrl = video ? `${BASE}/#/shorts?id=${video.id}` : detail;
  /*
   * 标题前缀（用户 2026-12-20）：
   *   每一篇都要带「对应类型」的前缀，不依赖原文标题里本来有没有。
   *   读者在话题列表里一眼分出内容类型。
   */
  const title = withPrefix(x.category || (isNews ? 'news' : ''), p.kind, shortTitle(x.title, 60));

  // 招投标/项目类：原文页解析优先（更全），平台收录的字段兜底
  const parsedPlatform = isNews ? { fields: [], rest: '' } : parseAnnouncement(p.detail && p.detail.text);
  const parsedSource = (!isNews && p.sourceParsed) ? p.sourceParsed : { fields: [], rest: '' };
  const parsed = { fields: [], rest: '' };
  {
    const seenKey = new Set();
    for (const [k, v] of [...parsedSource.fields, ...parsedPlatform.fields]) {
      if (seenKey.has(k)) continue;
      seenKey.add(k);
      parsed.fields.push([k, maskPhones(v)]);
    }
    parsed.rest = maskPhones(parsedSource.rest || parsedPlatform.rest || '');
  }

  /* 摘要优先用原文里的硬信息（建设单位 / 开标时间 / 资质） */
  const digestParts = [];
  if (isNews) {
    digestParts.push(x.summary || x.title);
  } else {
    const pick = (label) => (parsed.fields.find((f) => f[0] === label) || [])[1] || '';
    const tder = pick('建设单位') || pick('招标人') || pick('采购人') || pick('发包人') || x.bidding?.tenderer || '';
    const open = pick('竞标截止时间（开标时间）') || pick('开标时间') || x.bidding?.bidDeadline || '';
    if (tder) digestParts.push(`招标人 ${tder}`);
    if (open) digestParts.push(`开标 ${open}`);
    const qual = pick('资质要求');
    if (qual) digestParts.push(`资质 ${qual}`);
    if (!digestParts.length) digestParts.push(facts.map((f) => f.join('：')).join(' · '));
  }
  const digest = clip(digestParts.filter(Boolean).join(' · '), 120);

  const html = `<section style="${S.wrap}">
  <p style="${S.followBar}">👆 关注小鱼来了，获取更多信息</p>
  ${img ? `<img src="${esc(img)}" style="${S.img}" alt="${esc(title)}">` : ''}
  ${video ? `<section style="margin:0 0 14px;padding:12px 14px;background:#fff8f0;border:1px solid #ffe0c2;border-radius:10px;">
    <p style="margin:0 0 6px;font-size:15px;font-weight:700;color:#c2410c;">▶ 本条配有短视频${video.durationSec ? `（${Math.round(video.durationSec)} 秒）` : ''}</p>
    <p style="margin:0;font-size:13.5px;color:#8a5a00;line-height:1.8;">微信图文不能内嵌播放，点左下角「<b>阅读原文</b>」直接看视频；或复制链接到浏览器打开。</p>
  </section>` : ''}
  ${p.left != null ? `<section style="${S.urg}">
    <p style="margin:0 0 6px;font-size:15px;font-weight:700;color:#c2410c;">⏰ 距投标截止 ${Math.max(1, Math.ceil(p.left))} 天</p>
    <p style="margin:0;font-size:13.5px;color:#8a5a00;">截止 ${esc(x.bidding?.bidDeadline || '')}，要投的抓紧准备材料</p>
  </section>` : ''}

  ${isBid && parsed.fields.length ? `<p style="${S.h2}">关键信息</p>\n  ${fieldsTable(parsed.fields)}` : ''}
  ${isBid && p.cardImg ? `<img src="${esc(p.cardImg)}" style="${S.img}" alt="要点卡">` : ''}

    ${isScene && sceneRows.length ? `<p style="${S.h2}">场景关键信息</p>\n  ${fieldsTable(sceneRows)}` : ''}

    <p style="${S.h2}">${isNews ? '新闻正文' : isScene ? '需求说明（原文）' : '公告原文'}</p>
  ${renderBody(p, isNews, parsed, facts)}

  ${x.link ? `<p style="${S.meta}">原文出处：${esc(x.sourceName || '')}${x.link ? `　${esc(x.link)}` : ''}</p>` : ''}

  <p style="${S.p}">完整内容、联系方式与附件，点左下角「阅读原文」查看。</p>

  ${companyBlock()}

  <p style="${S.foot}">来源：小鱼来了 AI 信息发布平台（${esc(BASE.replace(/^https?:\/\//, ''))}）<br>
  ${isNews ? '资讯来自公开渠道整理，仅供参考。' : '招投标信息收录自各地公共资源交易网与政府采购网，以官方公告为准。'}</p>
</section>`;

  return {
    title: title.slice(0, 64),
    digest,
    html,
    content_source_url: sourceUrl,
    kind: p.kind,
    label: p.label,
    cover: img,
    /* 附带的视频信息：给「视频插入清单」用（后台手动插入时按这个找素材） */
    video: video ? {
      feedId: video.id,
      videoUrl: video.videoUrl,
      coverUrl: video.coverUrl || '',
      durationSec: video.durationSec || null,
      playPage: `${BASE}/#/shorts?id=${video.id}`,
    } : null,
  };
}

/* ---------------------------- 生成 ---------------------------- */
/* 先建「条目 → 视频」映射：这一期哪些篇目配了短视频 */
const videoMap = await fetchVideoMap();
let videoHits = 0;

const articles = [];
for (let i = 0; i < picks.length; i += 1) {
  /* 给这一篇挂上视频（如果有）：正文放封面+入口，阅读原文指向播放页 */
  const firstItem = picks[i].item || (picks[i].members || [])[0];
  const vid = firstItem ? videoMap.get(firstItem.id) : null;
  if (vid) {
    picks[i].video = vid;
    videoHits += 1;
  }
  // 汇总篇：逐条拉详情，每一条都要有具体内容可写
  if (picks[i].kind === 'group') {
    const details = [];
    for (const m of picks[i].members) {
      const d = await fetchDetail(m.id);
      const fields = parseAnnouncement(d && d.text).fields;
      details.push({ fields, text: (d && (d.textFromFiles || d.text)) || '' });
    }
    picks[i].details = details;
    console.log(`  [汇总] ${picks[i].theme}（${picks[i].members.length} 条，已拉详情）`);
  }
  // 招投标/项目：先拉详情拿公告原文，正文才有料
  // cta 是固定招募篇，没有原始条目，别去拉详情
  /*
   * 场景项目不走「详情接口」：它不是 listings，没有 /api/listings/:id。
   * 正文直接用抓下来的场景说明（item.text），原文页可尝试再抓一次。
   */
  if (picks[i].kind === 'scene' || (picks[i].item && picks[i].item.category === 'scene')) {
    const it = picks[i].item;
    picks[i].kind = 'scene';
    picks[i].detail = { text: it.text || it.summary || '', link: it.link || '' };
    /*
     * 不要抓原文页（2026-12-29 踩过）：场景页在百度侧要登录，
     * 抓回来是一段空壳，而正文优先用「原文」→ 文章就只剩一句介绍。
     * 场景的具体内容本来就在接口的 detail 字段里，直接用。
     */
  } else if (picks[i].kind !== 'news' && picks[i].kind !== 'group' && picks[i].kind !== 'cta') {
    picks[i].detail = await fetchDetail(picks[i].item.id);
    // 再尝试抓原文页（平台把联系方式脱敏、项目编号截断了，原文更全）
    const srcUrl = picks[i].item.link || (picks[i].detail && picks[i].detail.link) || '';
    const srcText = await fetchSourceText(srcUrl);
    if (srcText) {
      picks[i].sourceText = srcText;                     // 原文全文（正文照发用）
      picks[i].sourceParsed = parseAnnouncement(srcText); // 字段清单（兜底用）
    }
    // 合并字段（原文页优先）→ 表格与要点卡都用它
    const pf = parseAnnouncement(picks[i].detail && picks[i].detail.text);
    const merged = [];
    const seenKey = new Set();
    for (const [k, v] of [...((picks[i].sourceParsed && picks[i].sourceParsed.fields) || []), ...pf.fields]) {
      if (seenKey.has(k)) continue;
      seenKey.add(k);
      merged.push([k, maskPhones(v)]);
    }
    picks[i].mergedFields = merged;
  }
  // 固定招募篇没有原始条目，直接画一张卡当封面
  let img = '';
  if (!DRY) {
    if (picks[i].kind === 'cta') {
      const isHost = picks[i].cta === 'host';
      img = await makeCard(
        isHost ? '城市 / 行业 / 渠道主理人招募' : '服务商入驻开放',
        `a${i + 1}`,
        isHost ? '小鱼来了 · 主理人' : '小鱼来了 · 服务商',
      );
    } else {
      img = await coverFor(picks[i], i);
    }
  }
  if (picks[i].kind === 'bidding') picks[i].cardImg = await bidCard(picks[i], `a${i + 1}`);
  articles.push(articleFor(picks[i], i, img));
}

if (DRY) {
  console.log(`[dry] 共 ${articles.length} 篇：`);
  articles.forEach((a, i) => console.log(`  ${i + 1}. [${a.label}] ${a.title}  (${a.title.length}/64)`));
  process.exit(0);
}

console.log(`  本期配视频：${videoHits} 篇`);
await fs.mkdir(outDir, { recursive: true });
const payload = {
  date,
  month,
  generatedAt: new Date().toISOString(),
  count: articles.length,
  articles,
};
await fs.writeFile(path.join(outDir, 'articles.json'), JSON.stringify(payload, null, 2), 'utf8');
await fs.writeFile(
  path.join(outDir, 'summary.md'),
  `# ${date} · 一次 ${articles.length} 篇（公众号多图文）

${articles.map((a, i) => `${i + 1}. [${a.label}] ${a.title}
   标题 ${a.title.length}/64　摘要 ${a.digest.length}/120
   封面 ${a.cover || '（无）'}
   原文 ${a.content_source_url}`).join('\n\n')}
`,
  'utf8',
);

if (!argv.includes('--no-ledger')) {
  // cta（主理人/服务商）是固定招募篇，没有原始条目，不进台账
  const picked = picks.flatMap((p) => (p.members || (p.item ? [p.item] : [])).map((x) => x.id));
  ledger.ids = [...new Set([...ids, ...picked])];
  ledger.log = [...log, {
    date, at: new Date().toISOString(), ids: picked,
    kind: PROFILE === 'service' ? 'weekly-service' : 'multi-8', count: articles.length,
  }];
  await fs.mkdir(path.dirname(LEDGER), { recursive: true });
  await fs.writeFile(LEDGER, JSON.stringify(ledger, null, 2), 'utf8');
}

console.log(`已生成 ${articles.length} 篇：${path.relative(ROOT, outDir)}`);
articles.forEach((a, i) => console.log(`  ${i + 1}. [${a.label}] ${a.title.slice(0, 40)}  ${a.cover || '无图'}`));
