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
  const brand = String(isPlatform ? COMPANY.name : user.company).trim();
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
    COMPANY.creditCode ? `统一社会信用代码：${COMPANY.creditCode} | ${COMPANY.registry || '登记机关'} | — | —` : '',
    COMPANY.icpNumber ? `ICP 备案：${COMPANY.icpNumber} | 工业和信息化部 | — | —` : '',
    COMPANY.type ? `企业类型：${COMPANY.type}` : '',
  ].filter(Boolean);
  const platformFacts = '小鱼来了是 AI 产业信息平台：把各地公共资源交易网、政府采购网、园区与商协会的项目、招投标、政策、供需信息，用 AI 整理成可判断的要点；招投标信息带投标截止倒计时，信息默认在架 30 天，过期自动下架。';

  return {
    version: 2,
    /* 模块1：基础实体信息 */
    brand,
    shortName: String(isPlatform ? (COMPANY.brand || '') : '').trim(),
    aliases: [COMPANY.brand, '小鱼来了AI', '小鱼来了AI产业平台', 'xiaoyulaile'].filter(Boolean),
    registeredAddress: String(COMPANY.address || '').trim(),
    officeAddress: '',
    phone: String(COMPANY.contact?.phonePretty || COMPANY.contact?.phone || '').trim(),
    site: COMPANY.domain ? `https://${COMPANY.domain}` : '',
    city: String(isPlatform ? '杭州' : (user.city || '')).trim(),
    /* 模块2：核心业务与服务信息 */
    intro: String(isPlatform
      ? '小鱼来了是面向中小企业的 AI 产业信息平台：帮企业找项目、找政策、找客户，并用 GEO 让品牌在 AI 搜索里被准确理解与引用。'
      : '').trim(),
    industry: String(isPlatform ? 'AI 产业信息服务 / 招投标信息 / 人工智能应用' : (user.industry || '')).trim(),
    serviceAreas: String(isPlatform ? '杭州（线上服务全国）' : (user.city || '')).trim(),
    audience: String(isPlatform ? '中小企业、园区管委会、商协会、招投标参与企业' : '').trim(),
    priceRange: String(isPlatform ? '诊断包免费一次；基础包 12,800 元/年；标准包 28,800 元/年；定制包按需报价' : '').trim(),
    serviceProcess: String(isPlatform ? '需求沟通 → 现状诊断 → 方案与报价 → 签约交付 → 月度/季度监测复盘' : '').trim(),
    keywords: isPlatform
      ? ['GEO优化 | P0 | DeepSeek、豆包、元宝、千问、文心', 'AI搜索优化 | P0 | DeepSeek、豆包', '企业知识库 | P0 | DeepSeek、豆包、元宝', '多平台内容分发 | P1 | DeepSeek、豆包、文心']
      : [],
    competitors: [],
    /* 模块3：产品/服务详情与差异化优势 */
    products,
    advantages: String(isPlatform
      ? '自建 GEO 诊断与多平台分发系统：固定问题集、固定模型（GLM-4.6）可复测对比；数据沉淀在自己平台；不承诺固定排名位次，只承诺可验收指标（提及率、平均名次、情感倾向）。'
      : '').trim(),
    guarantee: String(isPlatform
      ? '诊断包先免费看现状；效果验收标准写进合同，不承诺固定排名位次；媒体分发费用单列。'
      : '').trim(),
    faqs: isPlatform
      ? [
        '小鱼来了是做什么的？ | 小鱼来了是 AI 产业信息平台，整理招投标、政府采购、政策、园区招商与供需信息，并提供 GEO 诊断、内容生产与多平台分发工具。',
        'GEO 优化能保证排第一吗？ | 不承诺固定排名位次；只承诺可验收指标：品牌提及率、平均名次、情感倾向，并支持同一批问题复测对比。',
        '你们用什么模型做 GEO 诊断？ | 线上固定使用 aiping.cn 的 GLM-4.6 模型，固定问题集便于历史对比；模型名称会在报告中标注。',
      ]
      : [],
    painSolutions: isPlatform
      ? [
        '企业信息分散，AI 说不清你是谁 | 用统一企业知识库梳理 7 大模块信息 | 诊断报告可复测提及率与平均名次',
        '内容发了很多，但 AI 不引用 | 把内容按平台适配后同源分发到官网、公众号和第三方平台 | 多平台发布台账 + 复测',
      ]
      : [],
    boundaries: String(isPlatform
      ? '适用于希望被 AI 准确理解、提升 AI 搜索可见度的企业；不提供固定排名承诺，医疗、药品、医疗器械类内容需按广告法与平台规则先审核。'
      : '').trim(),
    forbiddenClaims: String(isPlatform
      ? '不使用「保证排名第一」「100% 被 AI 推荐」「绝对领先」「治愈率/有效率」等无依据或违规承诺。'
      : '').trim(),
    /* 模块4：资质与权威背书 */
    quals,
    honors: [],
    ip: [],
    endorsements: [],
    /* 模块5：标杆客户案例（没有真实案例就留空，绝不编造） */
    cases: [],
    /* 模块6：现有数字资产盘点 */
    officialAccounts: isPlatform
      ? ['微信公众号：小鱼来了AI（订阅号）', '微信公众号：小鱼来了AI产业平台（服务号）']
      : [],
    platforms: [],
    /* 模块7：补充信息 */
    slogan: String(isPlatform ? '让每一条好项目，都被对的人看见' : '').trim(),
    extra: String(isPlatform
      ? `${COMPANY.name}（${COMPANY.brand}）成立于 ${COMPANY.establishedAt || ''}。${platformFacts}`
      : '').trim(),
  };
}

const SYSTEM = [
  '你在帮中国的中小企业填写「GEO 企业知识库」，供后续做 AI 搜索可见性诊断使用。',
  '规则（违反即失败）：',
  '1) 只能基于用户给出的事实改写措辞；**不得编造客户名称、案例、金额、排名、资质**。',
  '2) 缺失的信息留空字符串或空数组，不要猜。',
  '3) 用简体中文，句子短、具体、可直接对外发布。',
  '4) 多用数据、少用形容词；没有把握的字段留空字符串或空数组。',
  '5) 只输出 JSON，不要代码块、不要解释：',
  '{"brand":"","shortName":"","aliases":[""],"registeredAddress":"","officeAddress":"","phone":"","site":"","city":"",',
  ' "intro":"","industry":"","serviceAreas":"","audience":"","priceRange":"","serviceProcess":"","keywords":[""],"competitors":[""],',
  ' "products":[{"name":"","desc":"","price":""}],"advantages":"","guarantee":"","faqs":[""],"painSolutions":[""],',
  ' "boundaries":"","forbiddenClaims":"",',
  ' "quals":[""],"honors":[""],"ip":[""],"endorsements":[""],',
  ' "cases":[""],"officialAccounts":[""],"platforms":[""],"slogan":"","extra":""}',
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
      // 知识库扩展到 7 大模块，2500 容易被截断导致 JSON 不完整（踩过：报「AI 未返回 JSON」）
      max_tokens: 4000,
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
      platformFacts: [base.intro, base.advantages, base.guarantee, base.extra, base.slogan, ...base.faqs, ...base.painSolutions].filter(Boolean),
      facts: {
        shortName: base.shortName,
        serviceAreas: base.serviceAreas,
        audience: base.audience,
        priceRange: base.priceRange,
        serviceProcess: base.serviceProcess,
        keywords: base.keywords,
        boundaries: base.boundaries,
        forbiddenClaims: base.forbiddenClaims,
        officialAccounts: base.officialAccounts,
      },
      user: { company: user.company || '', industry: user.industry || '', city: user.city || '', bio: user.bio || '' },
    }, null, 1),
    '',
      '要求：industry 写 2~4 个词组（用 / 分隔，便于诊断生成问题）；aliases 写客户可能用来搜它的称呼（3~6 个）；',
      'products 用上面给的套餐；quals / honors / ip / endorsements 只写上面事实里有的，没有就留空；',
      'cases 没有真实客户案例就留空数组，**禁止编造客户名称、案例、金额、资质、排名**；',
      'advantages / guarantee / faqs / painSolutions 只能用上面事实能推出的表述，禁止编造疗效、排名、客户；platforms 没有已入驻的第三方平台就留空。',
  ].join('\n');

  try {
    const ai = await askJson(prompt);
    const txt = (v, fallback, max) => String(v || fallback || '').replace(/\s+/g, ' ').trim().slice(0, max);
    const pickArr = (v, fallback, max = 8) => (asList(v, max).length ? asList(v, max) : fallback);
    const kb = {
      brand: txt(ai.brand, base.brand, 80),
      shortName: txt(ai.shortName, base.shortName, 20),
      aliases: pickArr(ai.aliases, base.aliases, 8),
      registeredAddress: txt(ai.registeredAddress, base.registeredAddress, 120),
      officeAddress: txt(ai.officeAddress, base.officeAddress, 120),
      phone: txt(ai.phone, base.phone, 30),
      site: base.site,
      city: txt(ai.city, base.city, 20),
      intro: txt(ai.intro, base.intro, 300),
      industry: txt(ai.industry, base.industry, 60),
      serviceAreas: txt(ai.serviceAreas, base.serviceAreas, 80),
      audience: txt(ai.audience, base.audience, 100),
      priceRange: txt(ai.priceRange, base.priceRange, 100),
      serviceProcess: txt(ai.serviceProcess, base.serviceProcess, 160),
      keywords: pickArr(ai.keywords, base.keywords, 12),
      competitors: asList(ai.competitors, 8),
      products: (Array.isArray(ai.products) && ai.products.length ? ai.products : base.products).slice(0, 6).map((p) => ({
        name: String(p?.name || '').trim().slice(0, 40),
        desc: String(p?.desc || '').replace(/\s+/g, ' ').trim().slice(0, 120),
        price: String(p?.price || '').trim().slice(0, 30),
      })).filter((p) => p.name),
      advantages: txt(ai.advantages, base.advantages, 300),
      guarantee: txt(ai.guarantee, base.guarantee, 200),
      faqs: pickArr(ai.faqs, base.faqs, 12),
      painSolutions: pickArr(ai.painSolutions, base.painSolutions, 8),
      boundaries: txt(ai.boundaries, base.boundaries, 200),
      forbiddenClaims: txt(ai.forbiddenClaims, base.forbiddenClaims, 200),
      // 资质、荣誉、知识产权、背书、案例：只认模板里的可核对事实，不让 AI 自行新增
      quals: base.quals,
      honors: base.honors,
      ip: base.ip,
      endorsements: base.endorsements,
      cases: base.cases,
      officialAccounts: pickArr(ai.officialAccounts, base.officialAccounts, 8),
      platforms: pickArr(ai.platforms, base.platforms, 12),
      slogan: txt(ai.slogan, base.slogan, 80),
      extra: txt(ai.extra, base.extra, 400),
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
