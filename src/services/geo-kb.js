/**
 * GEO · 企业知识库自动草稿
 *
 * 为什么要有它：知识库是 GEO 诊断的地基（诊断用它生成问题、内容用它写卖点），
 * 但让客户从零填 9 个字段，八成的人填两行就走了。所以给一个「一键按小鱼来了生成」。
 *
 * 两条保证：
 *   ① **永远能出结果**：AI 没配 / 调不通时，退回确定性模板（只写平台真实事实），
 *      不让按钮变成"点了没反应"。
 *   ② **不许编造**：模板里只放营业执照、备案号、GEO 套餐这类可核对的事实；
 *      AI 只允许改写措辞、补通用行业描述，**明确禁止编造客户案例、金额与排名**。
 *      （口径纪律：行业数据与案例不能说成"我们服务过的客户"）
 */

import { COMPANY } from '../../public/static/company.js';
import { GEO_PACKAGES } from '../data/geo.js';
import config from '../config.js';
import { effectiveAiConfig } from './settings.js';

/** 平台自身可核对的事实 → 知识库模板 */
export function templateKb(user = {}) {
  /*
   * 取值优先级：管理员 / 没填公司的人 → 用「小鱼来了」自己的材料；
   * 普通客户 → 用他自己的公司与行业（否则会拿到平台的资料，完全对不上）。
   */
  const isPlatform = Boolean(user.isAdmin) || !String(user.company || '').trim();
  const brand = String(isPlatform ? (COMPANY.brand || COMPANY.name) : user.company).trim();
  const products = (GEO_PACKAGES || []).slice(0, 4).map((p) => ({
    name: String(p.name || '').trim(),
    desc: String(p.desc || p.note || p.summary || '').replace(/\s+/g, ' ').slice(0, 90),
    // 价格与时长的拼接：数据里 price 常已带「/元」，别再叠一个斜杠
    price: (() => {
      const price = String(p.price || '').replace(/\s+/g, '');
      const unit = String(p.priceUnit || '').replace(/\s+/g, '');
      if (!price) return unit;
      if (!unit) return price;
      if (price.includes(unit)) return price;
      // 数据里 unit 常写成「元 / 年」：金额是「12,800」，中间不该再插斜杠
      if (unit.startsWith('元')) return `${price}${unit}`;
      // 「12,800/元」+「年」→「12,800元/年」
      if (price.includes('/元')) return `${price.replace('/元', '元/')}${unit}`;
      return `${price}/${unit}`;
    })(),
  })).filter((p) => p.name);

  const quals = [
    COMPANY.creditCode ? `统一社会信用代码 ${COMPANY.creditCode}` : '',
    COMPANY.icpNumber ? `${COMPANY.icpNumber}（ICP 备案）` : '',
    COMPANY.type ? `${COMPANY.type}` : '',
  ].filter(Boolean);

  return {
    brand,
    industry: String(isPlatform ? 'AI 产业信息服务 / 招投标信息 / 人工智能应用' : (user.industry || '')).trim(),
    city: String(isPlatform ? '杭州' : (user.city || '')).trim(),
    site: COMPANY.domain ? `https://${COMPANY.domain}` : '',
    aliases: [COMPANY.brand, '小鱼来了AI', '小鱼来了AI产业平台', 'xiaoyulaile'].filter(Boolean),
    competitors: [],
    products,
    quals,
    cases: [
      '小鱼来了是 AI 产业信息平台：把各地公共资源交易网、政府采购网、园区与商协会的项目、招投标、政策、供需信息，用 AI 整理成可判断的要点。',
      '平台按行业与城市推送，招投标带投标截止倒计时，快到期单独提醒；信息默认在架 30 天，过期自动下架。',
    ],
  };
}

const SYSTEM = [
  '你在帮中国的中小企业填写「GEO 企业知识库」，供后续做 AI 搜索可见性诊断使用。',
  '规则（违反即失败）：',
  '1) 只能基于用户给出的事实改写措辞；**不得编造客户名称、案例、金额、排名、资质**。',
  '2) 缺失的信息留空字符串或空数组，不要猜。',
  '3) 用简体中文，句子短、具体、可直接对外发布。',
  '4) 只输出 JSON，不要代码块、不要解释：',
  '{"brand":"","industry":"","city":"","aliases":[""],"competitors":[""],',
  ' "products":[{"name":"","desc":"","price":""}],"quals":[""],"cases":[""]}',
].join('\n');

/** 调一次固定模型（不走降级链），失败抛错由调用方兜底 */
async function askJson(prompt, { timeoutMs = 60_000 } = {}) {
  // 以「数据库在线设置」为准：线上 AI key 是在管理后台填进库的，不在环境变量里
  const { baseUrl, apiKey, model } = effectiveAiConfig();
  if (!apiKey) {
    const e = new Error('未配置 AI_API_KEY');
    e.code = 'ai_not_configured';
    throw e;
  }
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: model || 'deepseek-chat',
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: prompt },
      ],
      temperature: 0.3,
      // 知识库有 9 个字段，1200 容易被截断导致 JSON 不完整（踩过：报「AI 未返回 JSON」）
      max_tokens: 2500,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const e = new Error(`AI 接口返回 ${res.status}：${String(body).slice(0, 120)}`);
    e.code = 'ai_http_error';
    throw e;
  }
  const json = await res.json().catch(() => null);
  const text = String(json?.choices?.[0]?.message?.content || '').trim();
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('AI 未返回 JSON');

  /*
   * 解析容错：模型常见毛病是「尾逗号」「中文引号」「多写了说明」。
   * 先严格解析，失败再做最小修复；都失败才抛错（由上层退回模板）。
   */
  const raw = m[0];
  const attempts = [
    raw,
    raw.replace(/[\u201c\u201d]/g, '"').replace(/[\u2018\u2019]/g, "'"),
    raw.replace(/[\u201c\u201d]/g, '"').replace(/,\s*([}\]])/g, '$1'),
    // 截断补救：补齐未闭合的括号
    raw.replace(/[\u201c\u201d]/g, '"').replace(/,\s*([}\]])/g, '$1') + '}}}',
  ];
  for (const a of attempts) {
    try { return JSON.parse(a); } catch { /* 继续下一档 */ }
  }
  throw new Error(`AI 返回的 JSON 无法解析（前 80 字：${raw.slice(0, 80).replace(/\s+/g, ' ')}）`);
}

function asList(v, max = 8) {
  if (!Array.isArray(v)) return [];
  return v.map((x) => String(x || '').trim()).filter(Boolean).slice(0, max);
}

/**
 * 生成草稿：模板打底，AI 只做「扩写与润色」，且字段逐个校验。
 * @returns {{kb:object, ai:boolean, model:string, note:string}}
 */
export async function buildKbDraft(user = {}) {
  const base = templateKb(user);
  const isPlatform = Boolean(user.isAdmin) || !String(user.company || '').trim();
  const prompt = [
    '以下是这家公司/平台已经核实的事实，请据此补全知识库字段（只扩写、不新增事实）：',
    JSON.stringify({
      company: isPlatform ? COMPANY.name : String(user.company || ''),
      brand: base.brand,
      creditCode: COMPANY.creditCode,
      scope: String(COMPANY.scope || '').slice(0, 200),
      address: COMPANY.address,
      establishedAt: COMPANY.establishedAt,
      packages: base.products,
      platformFacts: base.cases,
      user: { company: user.company || '', industry: user.industry || '', city: user.city || '', bio: user.bio || '' },
    }, null, 1),
    '',
    '要求：industry 写 2~4 个词组（用 / 分隔，便于诊断生成问题）；',
    'aliases 写客户可能用来搜它的称呼（3~6 个）；products 用上面给的套餐；',
    'quals 只写执照/备案类事实；cases 写平台能力描述，**不要写任何客户案例**。',
  ].join('\n');

  try {
    const ai = await askJson(prompt);
    const kb = {
      brand: String(ai.brand || base.brand).trim().slice(0, 60),
      industry: String(ai.industry || base.industry).trim().slice(0, 60),
      city: String(ai.city || base.city).trim().slice(0, 20),
      site: base.site,
      aliases: asList(ai.aliases, 8).length ? asList(ai.aliases, 8) : base.aliases,
      competitors: asList(ai.competitors, 8),
      products: (Array.isArray(ai.products) ? ai.products : base.products).slice(0, 6).map((p) => ({
        name: String(p?.name || '').trim().slice(0, 40),
        desc: String(p?.desc || '').replace(/\s+/g, ' ').trim().slice(0, 100),
        price: String(p?.price || '').trim().slice(0, 20),
      })).filter((p) => p.name),
      quals: asList(ai.quals, 6).length ? asList(ai.quals, 6) : base.quals,
      cases: asList(ai.cases, 6).length ? asList(ai.cases, 6) : base.cases,
    };
    // 兜底：AI 把必填写空了就用模板值
    if (!kb.brand) kb.brand = base.brand;
    if (!kb.industry) kb.industry = base.industry;
    if (!kb.city) kb.city = base.city;
    if (!kb.products.length) kb.products = base.products;
    if (!kb.cases.length) kb.cases = base.cases;
    return { kb, ai: true, model: String(effectiveAiConfig().model || ''), note: 'AI 已按平台事实生成，请核对后保存' };
  } catch (e) {
    return {
      kb: base,
      ai: false,
      model: '',
      note: e.code === 'ai_not_configured'
        ? '未配置 AI_API_KEY，已用平台模板生成（内容同样是真实事实，可直接用）'
        : `AI 暂不可用（${String(e.message || '').slice(0, 60)}），已用平台模板生成`,
    };
  }
}

export default { templateKb, buildKbDraft };
