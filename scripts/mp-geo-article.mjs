#!/usr/bin/env node
/**
 * 小鱼来了 · GEO 推广 · 公众号获客文生成器
 *
 * 公众号是「GEO 推广平台」的获客渠道，不再是招投标速览：
 *   · 钩子：平台当天的真实数据（新增多少条项目、覆盖多少城、最大一单多大）
 *   · 落点：客户现在问 AI 而不是问你 —— 这就是 GEO 要解决的
 *   · 行动：免费诊断（20 意图词 × 4 平台，7 个工作日出报告）
 *
 * 7 个角度按日期轮换，避免天天同一套话术（用 --angle= 可指定）。
 *
 * 用法：
 *   node scripts/mp-geo-article.mjs                       # 今天 + 自动轮换角度
 *   node scripts/mp-geo-article.mjs --date=2026-12-08
 *   node scripts/mp-geo-article.mjs --angle=cost          # 指定角度
 *   node scripts/mp-geo-article.mjs --list-angles
 *
 * 口径纪律（写死在文案里，别改坏）：
 *   · 行业数据与媒体矩阵口径来自公开材料（含 360 智见产品通案），**不是我们的交付记录**
 *   · 媒体分发、抖音出卡是合作渠道，费用单列，不能说成自有能力
 *   · 不承诺固定排名位次，效果验收以合同为准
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
const GEO_URL = `${BASE}/#/geo`;
const BRAND = '小鱼来了';

/* ------------------------- 日期工具 ------------------------- */
const TZ = 8 * 3600 * 1000;

function todayCn() {
  return new Date(Date.now() + TZ).toISOString().slice(0, 10);
}

function parseDate(s) {
  const d = s || todayCn();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error(`日期格式不对：${d}（要 YYYY-MM-DD）`);
  return d;
}

function dayOfYear(d) {
  const [y, m, day] = d.split('-').map(Number);
  return Math.floor((Date.UTC(y, m - 1, day) - Date.UTC(y, 0, 1)) / 86400000) + 1;
}

function cnDate(d) {
  const [, m, day] = d.split('-').map(Number);
  return `${m}月${day}日`;
}

/* ---------------------------- 取材 ---------------------------- */
async function getJson(url, tries = 3) {
  let last;
  for (let i = 0; i < tries; i += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      last = e;
      await new Promise((r) => setTimeout(r, 600 * (i + 1)));
    }
  }
  throw new Error(`拉取失败：${last?.message || last}`);
}

async function fetchDay(date) {
  const start = Date.parse(`${date}T00:00:00+08:00`);
  const end = start + 86400000;
  const items = [];
  for (let page = 1; page <= 12; page += 1) {
    const d = await getJson(`${BASE}/api/listings?status=published&sort=latest&pageSize=100&page=${page}`);
    const got = d?.data?.items || [];
    if (!got.length) break;
    let below = false;
    for (const it of got) {
      const t = Date.parse(it.publishedAt || it.createdAt || 0);
      if (t < start) { below = true; continue; }
      if (t < end) items.push(it);
    }
    if (below || got.length < 100) break;
  }
  return items;
}

function amountWan(text) {
  let best = 0;
  for (const m of String(text || '').matchAll(/([\d]+(?:\.\d+)?)\s*(亿元|亿|万元|万)/g)) {
    const n = Number(m[1]);
    if (!Number.isFinite(n)) continue;
    const w = /亿/.test(m[2]) ? n * 10000 : n;
    if (w > best) best = w;
  }
  return best;
}

function fmtMoney(wan) {
  if (!wan) return '';
  return wan >= 10000 ? `${(wan / 10000).toFixed(2).replace(/\.?0+$/, '')} 亿元` : `${Math.round(wan)} 万元`;
}

function cityOf(it) {
  const c = it?.cities?.[0];
  return (c && (c.name || c)) || '未注明地区';
}

function digestData(items) {
  const cities = new Set(items.map(cityOf));
  let best = { wan: 0, title: '', city: '' };
  for (const it of items) {
    const w = amountWan(`${it.title || ''} ${it.summary || ''}`);
    if (w > best.wan) best = { wan: w, title: it.title || '', city: cityOf(it) };
  }
  const byCity = {};
  for (const it of items) {
    const c = cityOf(it);
    byCity[c] = (byCity[c] || 0) + 1;
  }
  return { count: items.length, cities: cities.size, best, byCity };
}

/* ---------------------------- 排版 ---------------------------- */
const S = {
  wrap: 'max-width:677px;margin:0 auto;padding:0 4px;font-size:16px;line-height:1.8;color:#2b2b2b;letter-spacing:.4px;',
  kicker: 'font-size:13px;color:#8a8a8a;letter-spacing:1px;margin:0 0 12px;',
  lead: 'margin:0 0 18px;padding:14px 16px;background:#f7f8fa;border-radius:8px;font-size:15px;color:#3d3d3d;',
  h2: 'margin:28px 0 12px;padding-left:10px;border-left:4px solid #1f6feb;font-size:17px;font-weight:700;color:#111;',
  p: 'margin:0 0 12px;font-size:15px;color:#3d3d3d;',
  strong: 'font-weight:700;color:#111;',
  quote: 'margin:0 0 14px;padding:12px 14px;background:#fbfbfc;border-left:3px solid #d8dee9;font-size:14px;color:#5a5a5a;',
  card: 'margin:0 0 16px;padding:16px;border:1px solid #ececec;border-radius:12px;',
  num: 'font-size:13px;color:#1f6feb;font-weight:700;letter-spacing:1px;margin:0 0 6px;',
  li: 'margin:0 0 8px;padding-left:14px;font-size:15px;color:#3d3d3d;',
  stat: 'margin:0 0 10px;font-size:15px;color:#3d3d3d;',
  cta: 'margin:22px 0;padding:18px;border:1px solid #dbe6fb;border-radius:12px;background:#f6f9ff;',
  ctaTitle: 'margin:0 0 8px;font-size:16px;font-weight:700;color:#1f6feb;',
  foot: 'margin:30px 0 0;padding-top:14px;border-top:1px solid #eee;font-size:12px;color:#9a9a9a;line-height:1.7;',
};

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const P = (t, style = S.p) => `<p style="${style}">${t}</p>`;
const H2 = (t) => `<p style="${S.h2}">${esc(t)}</p>`;
const LI = (t) => `<p style="${S.li}">· ${t}</p>`;

function ctaBlock() {
  return `<section style="${S.cta}">
    <p style="${S.ctaTitle}">先花 0 元，看自己在 AI 里是什么样</p>
    <p style="margin:0 0 8px;font-size:14px;color:#3d3d3d;">免费诊断：用豆包、DeepSeek 等 4 个平台，围绕你所在行业的 <b>20 个决策类问题</b>真实提问，出一份报告——</p>
    <p style="margin:0 0 4px;font-size:14px;color:#3d3d3d;">· 品牌提及率、平均推荐排名、情感倾向</p>
    <p style="margin:0 0 4px;font-size:14px;color:#3d3d3d;">· 竞品对比：谁在答案里，你在哪</p>
    <p style="margin:0 0 10px;font-size:14px;color:#3d3d3d;">· 7 个工作日内出报告，不要求先签约</p>
    <p style="margin:0;font-size:14px;color:#1f6feb;">点左下角「阅读原文」进 GEO 推广页，留个联系方式就能约。</p>
  </section>`;
}

function footBlock(date) {
  return `<p style="${S.foot}">数据来源：${esc(BRAND)} AI 信息发布平台当日已发布信息（${esc(BASE.replace(/^https?:\/\//, ''))}）。<br>
文中行业趋势数据与媒体矩阵口径来自公开材料（含 GEO 行业报告、360 智见公开产品资料），用于说明行业量级，<b>非我方交付记录</b>。<br>
${esc(BRAND)} 提供的是 GEO 服务，媒体分发与电商平台侧能力通过合作渠道执行、费用单列；效果验收标准以签约合同为准，不承诺固定排名位次。</p>`;
}

/* ---------------------------- 角度 ---------------------------- */

/** 数据钩子：把当天平台数据讲成一段人话，用不上就返回空 */
function hookBlock(st) {
  if (!st || !st.count) return '';
  const bits = [`今天平台又进来 <b style="color:#111;">${st.count} 条</b>项目信息，覆盖 ${st.cities} 个城市`];
  if (st.best.wan) bits.push(`最大一单在${esc(st.best.city)}，约 <b style="color:#111;">${fmtMoney(st.best.wan)}</b>`);
  return `<p style="${S.lead}">${bits.join('；')}。这些公告你都能搜到。<br>
但真正决定你能不能接到活的，常常不是公告本身，而是甲方在豆包、DeepSeek 里问的那一句话——而他得到的答案里，有没有你。</p>`;
}

const ANGLES = {
  gap: {
    name: '信息差',
    title: (d, st) => `${cnDate(d.c)}：你看得到公告，AI 看不到你`,
    build: (ctx) => [
      H2('同一件事，两种「被找到」'),
      P('招标公告是「看得见的机会」：谁都能搜到，拼的是资质、报价、关系。'),
      P('但还有一类机会是「看不见的」：甲方还没发公告，先在 AI 里问一句「<b>这个项目找哪家做比较靠谱</b>」。AI 给出的那 3–5 个名字，往往就决定了后面谁被约谈。'),
      P('在公告里被搜到，靠的是信息；<b style="color:#111;">在 AI 答案里被提到，靠的是被采信</b>——这是两件完全不同的事。'),
      H2('被 AI 提到的品牌，做对了什么'),
      P('不是写了更多水文，而是让 AI 能读懂、敢引用：'),
      LI('<b>读得懂</b>：企业、产品、参数、资质是结构化的一手信息，不是散落在各个平台互相打架的口径'),
      LI('<b>有信源</b>：能力描述能在可验证的第三方内容里找到对应'),
      LI('<b>能监测</b>：定期用决策类问题去问 AI，看自己有没有被提到、排第几'),
      P('这三件事合起来，就是 GEO（生成式引擎优化）。'),
      ctaBlock(),
      footBlock(),
    ],
  },

  shelf: {
    name: '货架迁移',
    title: (d) => `货架又要换一次：搜索、推荐，现在是 AI 替你挑`,
    build: () => [
      H2('流量分给谁，一直在变'),
      P('第一次变化，人找货：你输入关键词，翻一页页蓝色链接，排在前面的拿走流量。'),
      P('第二次变化，货找人：你刷短视频、看直播，被算法推着种草。'),
      P('第三次变化正在发生：你不再翻链接、不再等推荐，<b>直接问 AI「哪个好、怎么选、帮我挑」</b>，AI 给一个结论，附 3–5 个名字。'),
      P('每一次货架迁移，都会让一批企业掉队，也会让一批企业用更低的成本占住新位置。<b style="color:#111;">现在正是 AI 答案货架刚开门的时候。</b>'),
      H2('这次拼的不是预算，是「能不能被读懂」'),
      P('投放拼的是出价，SEO 拼的是排名，而 AI 答案拼的是：它有没有办法理解你、引用你、信任你。'),
      P('所以顺序很重要：先把「AI 能正确理解你」这件事解决（品牌知识库、结构化页面、口径统一），再谈在多少个问题里出现。顺序反了，写再多内容也进不了答案。'),
      ctaBlock(),
      footBlock(),
    ],
  },

  selfcheck: {
    name: '四问自测',
    title: () => '四个问题，测出你在 AI 里「有没有位子」',
    build: () => [
      H2('不用工具，先自己答一遍'),
      P('把这四个问题在豆包、DeepSeek 里各问一次，看答案里有没有你：'),
      P('<span style="${S.num}">Q1</span>「<b>杭州做 XX 的公司哪家比较靠谱</b>」——答案里有你吗？（对应指标：<b>提及率</b>）', S.stat),
      P('<span style="${S.num}">Q2</span>「<b>XX 和 YY 的区别是什么</b>」——AI 说的卖点，和你的真实强项一致吗？', S.stat),
      P('<span style="${S.num}">Q3</span>「<b>XX 大概多少钱</b>」——AI 报的价，会不会把你的客户劝退？', S.stat),
      P('<span style="${S.num}">Q4</span>「<b>XX 适合什么规模的企业</b>」——AI 说的人群，是不是你想做的客户？', S.stat),
      H2('四种典型症状'),
      LI('<b>不出卡</b>：问了半天，答案里根本没有你（出卡率 = 0）'),
      LI('<b>读不懂</b>：提到了，但说错了卖点或适用人群'),
      LI('<b>信不过</b>：只有你自己网站上说过，别处找不到印证（信源占比低）'),
      LI('<b>测不了</b>：不知道到底有没有变好，效果是黑盒'),
      P('中了两条以上，说明你的 GEO 地基还没打。中了一条，也值得先做一次体检——总比等客户在 AI 里被同行截走之后才发现要好。'),
      ctaBlock(),
      footBlock(),
    ],
  },

  metrics: {
    name: '指标科普',
    title: () => 'AI 里的六个数，你其实只要盯两个',
    build: () => [
      H2('先说这六个数分别是什么'),
      P('做 GEO 一定会遇到一堆指标。常见的是这六个，含义不难：'),
      LI('<b>提及率</b>：你准备好的一批问题里，有多少个答案提到了你。这是「有没有位子」'),
      LI('<b>平均排名</b>：提到你的时候，你排在第几个。这是「位子好不好」'),
      LI('<b>引用数 / 引用份额</b>：AI 引用了多少条关于你的内容；同一个问题下你占了多少引用。这是「你的内容有没有被采信」'),
      LI('<b>出卡率</b>：AI 回答里有没有带出你的商品/服务卡片。这是「能不能直接导流」'),
      LI('<b>曝光</b>：卡片或答案被看过多少次——有的平台还会拆出电话曝光、地址曝光'),
      LI('<b>情感倾向</b>：AI 说你是正面、中性还是有负面表述。这是「它怎么说你」'),
      H2('为什么只要盯两个'),
      P('<b style="color:#111;">先盯提及率和情感倾向。</b>'),
      P('提及率是 0，后面五个数一个都没意义——你没进这场对话。提及率上来了但情感是负面的，那比不出现更糟：AI 正在替你劝退客户。'),
      P('这两个数稳住了，再去抠引用份额和出卡率：引用份额决定你出现得稳不稳，出卡率决定流量能不能直接落到你头上。'),
      H2('一条实操建议'),
      P('把「20 个决策类问题」固定下来，每隔一段时间用同一批问题去问同一批 AI 平台，再对比。'),
      P('<b style="color:#111;">问题换了，数字就没法比。</b>很多企业做了一年 GEO 说不清效果，根子就在这里——每次问的问题都不一样。'),
      ctaBlock(),
      footBlock(),
    ],
  },

  logic: {
    name: '正规做法',
    title: () => '让 AI 推荐你，正规做法只有四步',
    build: () => [
      H2('第一步：深度读懂品牌'),
      P('把企业真实的产品力、服务力，整理成结构化的品牌知识底座——你是谁、做什么、擅长什么、服务过谁、有哪些资质。不是写形容词，是给事实。'),
      H2('第二步：精准洞察意图'),
      P('拆解客户在「对比、决策、推荐」这些高意向场景下会怎么问，找到你该出现的那几个位置。这一步决定了后面所有内容的靶心。'),
      H2('第三步：高质量内容生产'),
      P('按大模型和权威信源共同偏好的结构与逻辑产出内容：FAQ、对比、选型指南。<b style="color:#111;">是让人看完能用，不是让搜索引擎数关键词。</b>'),
      H2('第四步：权威信源分发'),
      P('内容写完了还得发得出去。AI 采信的是可验证的第三方信源，只在自己网站上说自己好，作用有限。'),
      P('这四步里，前三步是能力，第四步是资源。我们的媒体分发是通过合作渠道执行的，费用单列——这一点我们在页面和合同里都写清楚了，不打包成「神秘能力」。'),
      ctaBlock(),
      footBlock(),
    ],
  },

  cost: {
    name: '算账',
    title: () => '同样的钱，投广告和做 GEO 差在哪',
    build: () => [
      H2('先把账摊开'),
      P('广告是「停投即停」：预算一停，流量归零，第二年还得重新买。'),
      P('GEO 是「资产」：知识库、结构化页面、优质内容发出去就留在那儿，AI 每次回答都可能再引用一次。做得越久，被引用的面越宽。'),
      H2('再看要花多少'),
      P('我们把它做成了明码标价，不做「按需面议」的模糊报价：'),
      LI('<b>诊断包</b>：0 元，20 个意图词 × 4 个平台，7 个工作日出报告'),
      LI('<b>基础包</b>：12,800 元 / 年 —— 知识库 + AI 官网 1 套 + 结构化内容 60 篇 + 季度监测 4 次'),
      LI('<b>标准包</b>：28,800 元 / 年 —— 加内容量到 200 篇，月度监测 12 次，词条季度复盘'),
      LI('<b>定制包</b>：指定词条、指定平台，验收标准写进合同'),
      P('媒体分发、电商平台侧代运营不在包内，按需单列报价。效果验收以合同为准，我们不承诺固定排名位次——谁敢承诺，谁大概率在糊弄你。'),
      ctaBlock(),
      footBlock(),
    ],
  },

  chaos: {
    name: '避坑',
    title: () => '做 GEO 之前，先躲开这三种坑',
    build: () => [
      H2('坑一：承诺「包上首页」「保证第一位」'),
      P('AI 的答案每次都可能不同，还随模型版本变化。任何敢写死位次的，要么不懂，要么准备用刷量的方式糊弄过去。正规做法只承诺可验收的指标：提及率、平均排名区间、情感倾向。'),
      H2('坑二：只发水文，不建底座'),
      P('批量铺几千篇同质化文章，短期可能骗过收录，但 AI 采信看的是内容与信源的一致性。底座没建好，铺得越多，口径越乱。'),
      H2('坑三：只做内容，不管分发'),
      P('内容躺在自己网站上，AI 抓不到也引用不了。第四步「信源分发」缺了，前三步等于白做。'),
      H2('怎么判断一家是不是真在做 GEO'),
      LI('先做诊断、拿数据说话，而不是上来就卖套餐'),
      LI('讲得清「知识库、意图、内容、信源」四步，而不是只会说「帮你在 AI 里曝光」'),
      LI('敢把交付标准和验收口径写进合同'),
      LI('不把别人的案例说成自己的——这一点我们自己也在页面上标注了来源'),
      ctaBlock(),
      footBlock(),
    ],
  },

  diagnose: {
    name: '诊断说明',
    title: (d) => `免费诊断到底做什么：20 个问题，7 天，一份能看的报告`,
    build: () => [
      H2('诊断不是问卷，是真的去问 AI'),
      P('我们会围绕你所在行业，整理出 20 个客户真的会问的决策类问题，然后在 4 个主流 AI 平台上真实提问、逐条记录。'),
      H2('报告里有什么'),
      LI('<b>品牌提及率</b>：20 个问题里，有几个答案提到了你'),
      LI('<b>平均排名</b>：提到你的时候，你排在第几个'),
      LI('<b>引用数与引用份额</b>：关于你的内容被引用了多少条、在同一问题下占多少'),
      LI('<b>情感倾向</b>：AI 说你是正面、中性，还是有负面表述'),
      LI('<b>竞品对比</b>：同样的 20 个问题，谁在答案里，你差在哪'),
      P('这些指标不是我们自己造的，是行业里通用的口径——你在任何一家做 GEO 的服务商那里，看到的都应该是这几个数。'),
      H2('数据在哪看'),
      P('诊断跑在我们自己的平台上：20 个问题逐条去问、逐条记录，不是给你一张好看的总分图。'),
      P('结果会留档，过一段时间用同一批问题再跑一次，两次摆在一起看才有意义。<b style="color:#111;">数据能复查，比报告做得漂亮更重要。</b>'),
      H2('为什么免费'),
      P('因为绝大多数企业做完诊断会发现：不是「排得低」，而是<b style="color:#111;">根本没被看见</b>。这个结论用数据说话最有说服力，也省得我们互相猜。'),
      P('诊断不要求先签约。看完觉得位置值得抢，再谈怎么做；觉得不急，至少你知道自己现在在哪。'),
      ctaBlock(),
      footBlock(),
    ],
  },
};

const ANGLE_IDS = Object.keys(ANGLES);

/* ---------------------------- 出稿 ---------------------------- */

/* 数据太少时别硬当钩子 —— 「今天新增 1 条项目」只会露怯，退化成纯干货 */
const HOOK_MIN = 20;

function buildArticle({ date, angleId, st }) {
  const angle = ANGLES[angleId];
  const hooked = st && st.count >= HOOK_MIN ? st : null;
  const title = angle.title({ c: date }, hooked);
  const body = angle.build({ date, st: hooked, cnDate }).join('\n  ');

  const kicker = `${esc(BRAND)} · AI 获客笔记`;

  const html = `<section style="${S.wrap}">
  <p style="${S.kicker}">${kicker}｜${esc(cnDate(date))}</p>
  ${hookBlock(hooked)}
  ${body}
</section>`;

  const digest = hooked
    ? `今天平台新增 ${hooked.count} 条项目，覆盖 ${hooked.cities} 个城市。但客户正在问 AI，而不是问你。免费诊断看你在 AI 答案里的位置。`
    : '客户正在问 AI，而不是问你。免费诊断，看你在 AI 答案里的位置。';

  return {
    date,
    angle: angleId,
    angleName: angle.name,
    title,
    digest: digest.length > 120 ? digest.slice(0, 119) + '…' : digest,
    content_source_url: GEO_URL,
    html,
    stats: st,
  };
}

async function main() {
  if (argv.includes('--list-angles')) {
    for (const id of ANGLE_IDS) console.log(`${id.padEnd(10)} ${ANGLES[id].name}`);
    return;
  }

  const date = parseDate(arg('date'));
  const items = await fetchDay(date);
  const st = digestData(items);

  let angleId = arg('angle');
  if (angleId && !ANGLES[angleId]) throw new Error(`没有这个角度：${angleId}（可选：${ANGLE_IDS.join('/')}）`);
  if (!angleId) angleId = ANGLE_IDS[(dayOfYear(date) - 1) % ANGLE_IDS.length];

  const art = buildArticle({ date, angleId, st });

  const outDir = path.resolve(arg('out') || path.join('data', 'mp-geo', date));
  await fs.mkdir(outDir, { recursive: true });

  const pastePage = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(art.title)}</title>
<style>body{margin:0;padding:24px 0;background:#fff;}p{margin:0;}</style>
</head><body>
${art.html}
</body></html>`;

  await fs.writeFile(path.join(outDir, 'article.json'), JSON.stringify(art, null, 2), 'utf8');
  await fs.writeFile(path.join(outDir, 'article.html'), art.html, 'utf8');
  await fs.writeFile(path.join(outDir, 'article.paste.html'), pastePage, 'utf8');

  const md = [
    `# ${art.title}`,
    '',
    `- 日期：${date}`,
    `- 角度：${art.angle}（${art.angleName}）`,
    `- 标题长度：${art.title.length} / 64`,
    `- 摘要长度：${art.digest.length} / 120`,
    `- 正文长度：${art.html.length} 字符`,
    `- 数据钩子：${st.count >= HOOK_MIN ? `${st.count} 条、${st.cities} 城${st.best.wan ? `、最大 ${fmtMoney(st.best.wan)}` : ''}` : `未启用（当天 ${st.count} 条，低于 ${HOOK_MIN} 条阈值，走纯干货）`}`,
    `- 阅读原文：${GEO_URL}`,
    '',
    `摘要：${art.digest}`,
  ].join('\n');
  await fs.writeFile(path.join(outDir, 'summary.md'), md, 'utf8');

  console.log(md);
  console.log(`\n已生成：${outDir}`);
}

main().catch((e) => {
  console.error('失败：', e.message);
  process.exit(1);
});
