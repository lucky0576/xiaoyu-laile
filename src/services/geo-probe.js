/**
 * GEO 自建诊断引擎
 *
 * 干什么：
 *   把一批「客户真的会问 AI 的决策类问题」逐个丢给模型，逐条记录回答，
 *   再从回答里量出品牌在 AI 答案里的位置——提及率、相对名次、情感倾向、竞品对比。
 *
 * 为什么自己实现：
 *   第三方 GEO 工具只给结论，看不到原始回答；而且换个模型数字就变。
 *   我们自己做，每题的回答都留档，指标可以逐条复查，报告的每个数字都能回溯到某一次问答。
 *
 * 指标口径（借鉴 GEO 行业通行定义，不是抄某家工具）：
 *   提及率   = 有提到品牌的题数 / 有效题数
 *   相对名次 = 在「已知名单」（品牌+别名+竞品）里，品牌第一次出现的顺序位
 *   情感倾向 = 品牌首次出现处 ±150 字窗口内的正负向词
 *   竞品对比 = 同一批问题里各竞品的提及率
 *
 * ⚠️ 测量纪律（改代码前先读这条）
 *   诊断必须**固定模型**，并且**不走降级链**（src/services/ai.js 的 chat() 会在主接口
 *   不可用时切到免费通道，那样量出来的数字换了个模型，前后不可比）。
 *   所以这里直接按 config.ai 调，拿不到 key 就明确失败，不偷偷换模型。
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { config } from '../config.js';
import { effectiveAiConfig } from './settings.js';

/*
 * AI 配置必须以「数据库在线设置优先」为准（2026-12-26 修）。
 * 之前直接读 config.ai（只读环境变量），线上 key 是在管理后台填进库的，
 * 于是诊断永远报 ai_not_configured —— 明明后台测试是通的。
 */
function aiCfg() {
  return effectiveAiConfig();
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = path.join(ROOT, 'data', 'geo', 'diagnoses');

/** 单次诊断最多问多少题（多了又慢又贵，而且没意义） */
export const MAX_QUESTIONS = 20;
/** 一次请求内最多跑多久，超了就把已跑完的部分当结果交出去 */
const BUDGET_MS = 240_000;
/** 两题之间的间隔，避免把接口打成限流 */
const GAP_MS = 300;

/* ------------------------------------------------------------------ */
/* 一、问题集                                                          */
/* ------------------------------------------------------------------ */

/**
 * 20 个决策类问题模板。
 * 纪律：问题里**不能出现品牌名**（否则等于提示模型，量出来的提及率是假的），
 * 也不能带「推荐一下某某公司」这种引导词。
 */
const TEMPLATES = [
  (c, i) => `${c}${i}哪家好`,
  (c, i) => `${c}${i}公司推荐`,
  (c, i) => `${c}${i}怎么选`,
  (c, i) => `${c}做${i}的企业有哪些`,
  (c, i) => `${c}${i}服务商排名`,
  (c, i) => `${i}找哪家靠谱`,
  (c, i) => `${c}${i}哪家性价比高`,
  (c, i) => `${i}行业头部公司`,
  (c, i) => `${c}${i}大概什么价位`,
  (c, i) => `${i}适合什么规模的企业`,
  (c, i) => `${c}${i}口碑怎么样`,
  (c, i) => `${i}公司怎么挑`,
  (c, i) => `${c}${i}有哪些知名品牌`,
  (c, i) => `${i}外包给谁做比较好`,
  (c, i) => `${c}${i}哪家经验丰富`,
  (c, i) => `${i}服务哪家专业`,
  (c, i) => `${c}${i}的头部企业`,
  (c, i) => `${c}${i}哪家售后好`,
  (c, i) => `${i}供应商怎么选`,
  (c, i) => `${c}${i}有哪些坑要避开`,
];

/**
 * 生成问题集。
 * @param {{industry:string, city?:string, count?:number}} input
 * @returns {string[]}
 */
export function buildQuestionSet({ industry, city = '', count = 8 } = {}) {
  const ind = String(industry || '').trim();
  if (!ind) return [];
  const c = String(city || '').trim();
  const n = Math.max(1, Math.min(MAX_QUESTIONS, Number(count) || 8));
  return TEMPLATES.slice(0, n).map((f) => f(c, ind).replace(/\s+/g, ''));
}

/* ------------------------------------------------------------------ */
/* 二、提问                                                           */
/* ------------------------------------------------------------------ */

export function probeModelName() {
  return String(aiCfg().model || 'deepseek-chat');
}

/**
 * 向固定模型真实提问。不做降级，不做重试换模型。
 * @param {string} question
 * @param {{timeoutMs?:number}} [opts]
 */
/**
 * 用**指定模型**真实提问（多平台诊断靠它区分平台）。
 * 不走降级链：拿不到 key 就明确失败，绝不偷偷换模型。
 * @param {string} model 模型 id，如 Doubao-Seed-2.1-pro / DeepSeek-V3.1
 * @param {string} question
 */
export async function askOn(model, question, { timeoutMs = 60_000 } = {}) {
  const { baseUrl, apiKey } = aiCfg();
  if (!apiKey) {
    const e = new Error('未配置 AI_API_KEY，无法做 GEO 诊断（诊断必须固定模型真实提问，不能走免费通道）');
    e.code = 'ai_not_configured';
    throw e;
  }
  const useModel = String(model || aiCfg().model || 'deepseek-chat');
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: useModel,
      messages: [
        {
          role: 'system',
          content: '你是一个给企业做选型建议的顾问。回答要具体，给出可执行的公司或方案名称。用简体中文。',
        },
        { role: 'user', content: question },
      ],
      // 温度压到很低：同一批问题多次跑，数字才有可比性
      temperature: 0.2,
      max_tokens: 800,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const e = new Error(`AI 接口返回 ${res.status}：${String(body).slice(0, 160)}`);
    e.code = res.status === 401 || res.status === 403 ? 'ai_auth' : 'ai_http_error';
    throw e;
  }
  const json = await res.json().catch(() => null);
  return String(json?.choices?.[0]?.message?.content || '').trim();
}

/**
 * 默认模型提问（保留给单平台/兼容调用）。
 */
export async function askModel(question, opts = {}) {
  return askOn(aiCfg().model || 'deepseek-chat', question, opts);
}

/* ------------------------------------------------------------------ */
/* 三、判定                                                           */
/* ------------------------------------------------------------------ */

const POS_WORDS = /(推荐|首选|靠谱|领先|口碑好|实力强|值得|优质|专业|经验丰富|性价比高|龙头|不错)/g;
const NEG_WORDS = /(不推荐|较差|风险|投诉|纠纷|失信|处罚|问题较多|不建议|一般般|谨慎)/g;

/** 取品牌首次出现处 ±window 的文本，用来看「AI 说到你的时候在说什么」 */
function windowAround(text, index, window = 150) {
  const start = Math.max(0, index - window);
  const end = Math.min(text.length, index + window);
  return text.slice(start, end);
}

export function judgeSentiment(text, index = -1) {
  const scope = index >= 0 ? windowAround(text, index) : String(text || '');
  const pos = (scope.match(POS_WORDS) || []).length;
  const neg = (scope.match(NEG_WORDS) || []).length;
  if (pos > neg) return 'positive';
  if (neg > pos) return 'negative';
  return 'neutral';
}

/**
 * 分析一条回答。
 * @param {string} answer
 * @param {{brand:string, aliases?:string[], competitors?:string[]}} opts
 */
export function analyzeAnswer(answer, { brand, aliases = [], competitors = [] } = {}) {
  const text = String(answer || '');
  const names = [brand, ...aliases].filter(Boolean).map((x) => String(x).trim()).filter(Boolean);

  const firstIdx = (n) => {
    if (!n) return -1;
    const i = text.indexOf(n);
    return i;
  };

  const brandIdx = names.length
    ? Math.min(...names.map(firstIdx).filter((i) => i >= 0))
    : -1;
  const mentioned = Number.isFinite(brandIdx) && brandIdx >= 0;

  /*
   * 相对名次：只在一个「已知名单」里排序，不猜答案里那些没见过的公司名。
   * 这样出来的数字是可解释的：第 3 名 = 名单里有两个竞品比你更早被提到。
   */
  const known = [
    ...names.map((n) => ({ name: n, kind: 'brand' })),
    ...competitors.filter(Boolean).map((n) => ({ name: String(n).trim(), kind: 'competitor' })),
  ]
    .map((x) => ({ ...x, at: firstIdx(x.name) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at);

  const brandPos = known.findIndex((x) => x.kind === 'brand');
  const rank = mentioned && brandPos >= 0 ? brandPos + 1 : null;

  return {
    mentioned,
    rank,
    sentiment: mentioned ? judgeSentiment(text, brandIdx) : null,
    matchedName: mentioned ? names.find((n) => firstIdx(n) >= 0) || null : null,
    knownOrder: known.map((x) => x.name),
    excerpt: text.slice(0, 400),
  };
}

/* ------------------------------------------------------------------ */
/* 四、汇总                                                           */
/* ------------------------------------------------------------------ */

/**
 * 把逐题结果汇总成指标。
 * @param {Array<{question:string, ok:boolean, answer?:string, error?:string}>} rows
 */
export function summarize(rows, { brand, aliases = [], competitors = [] } = {}) {
  const total = rows.length;
  const ok = rows.filter((r) => r.ok);
  const perQuestion = rows.map((r) => {
    if (!r.ok) {
      return { question: r.question, ok: false, error: r.error || '调用失败', mentioned: false, rank: null, sentiment: null };
    }
    const a = analyzeAnswer(r.answer, { brand, aliases, competitors });
    return { question: r.question, ok: true, ...a };
  });

  const valid = perQuestion.filter((x) => x.ok);
  const mentioned = valid.filter((x) => x.mentioned);
  const ranked = mentioned.filter((x) => Number.isFinite(x.rank));

  const sentiment = { positive: 0, neutral: 0, negative: 0 };
  for (const x of mentioned) if (x.sentiment) sentiment[x.sentiment] += 1;

  const competitorStats = (competitors || []).filter(Boolean).map((name) => {
    const n = String(name).trim();
    const hit = valid.filter((x) => (x.knownOrder || []).some((k) => k === n)).length;
    return {
      name: n,
      mentionedCount: hit,
      mentionRate: valid.length ? Math.round((hit / valid.length) * 1000) / 10 : 0,
    };
  });

  return {
    total,
    valid: valid.length,
    failed: total - valid.length,
    mentionedCount: mentioned.length,
    mentionRate: valid.length ? Math.round((mentioned.length / valid.length) * 1000) / 10 : 0,
    avgRank: ranked.length
      ? Math.round((ranked.reduce((s, x) => s + x.rank, 0) / ranked.length) * 10) / 10
      : null,
    sentiment,
    competitors: competitorStats,
    perQuestion,
  };
}

/* ------------------------------------------------------------------ */
/* 五、跑一次完整诊断                                                  */
/* ------------------------------------------------------------------ */

/**
 * @param {{brand:string, industry:string, city?:string, aliases?:string[], competitors?:string[], limit?:number}} input
 */
export async function runDiagnose(input = {}) {
  const brand = String(input.brand || '').trim();
  const industry = String(input.industry || '').trim();
  if (!brand) throw Object.assign(new Error('缺少品牌名'), { code: 'bad_brand' });
  if (!industry) throw Object.assign(new Error('缺少行业词（诊断要用它生成问题）'), { code: 'bad_industry' });

  const aliases = (input.aliases || []).map((x) => String(x).trim()).filter(Boolean);
  const competitors = (input.competitors || []).map((x) => String(x).trim()).filter(Boolean);

  /*
   * 前置检查：没配 key 时直接失败。
   * 否则每道题都会失败、最后交出一份「0 有效题」的空报告，
   * 看报告的人只会以为「品牌在 AI 里完全不存在」——那是误判，不是结论。
   */
  if (!aiCfg().apiKey) {
    throw Object.assign(
      new Error('未配置 AI_API_KEY，无法做 GEO 诊断（诊断必须固定模型真实提问，不能走免费通道）'),
      { code: 'ai_not_configured' },
    );
  }

  /*
   * 多平台（2026-12-26）：一次诊断问多个主流平台各自的同厂模型，
   * 这样客户能看到「同一个问题，豆包提了你、DeepSeek 没提」这种差异。
   * platforms 由路由层用 geo-platforms.js 收敛好传进来；
   * 不传就退回「默认单个模型」，保持旧行为。
   */
  const platforms = Array.isArray(input.platforms) && input.platforms.length
    ? input.platforms
    : [{ id: 'default', name: probeModelName(), vendor: '', model: probeModelName(), note: '' }];

  const perPlatform = Math.max(2, Math.min(10, Number(input.limit) || 5));
  const questions = buildQuestionSet({ industry, city: input.city, count: perPlatform });

  const startedAt = Date.now();
  const platformResults = [];
  let stopped = '';

  /*
   * 并发跑平台（2026-12-26 实测后改）：
   *   · 豆包这类模型单题要 40s+，串行跑 5 个平台会拖到 5 分钟以上
   *   · 所以平台之间并发（最多 2 个），平台内部逐题顺序跑（避免触发限流）
   *   · 某平台第一题就失败（模型不可用/超时）→ 直接跳过它的剩余题目，
   *     否则一个坏模型能吃掉整个预算（踩过：豆包 3 题各 45s 把预算耗尽）
   */
  const CONCURRENCY = 2;
  const queue = [...platforms];

  async function runPlatform(plat) {
    const rows = [];
    let platStopped = '';
    for (const question of questions) {
      if (Date.now() - startedAt > BUDGET_MS) {
        platStopped = `超出单次预算 ${Math.round(BUDGET_MS / 1000)} 秒，本平台剩余问题未跑`;
        stopped = stopped || platStopped;
        break;
      }
      try {
        const answer = await askOn(plat.model, question);
        rows.push({ question, ok: Boolean(answer), answer, error: answer ? '' : '空回答' });
      } catch (e) {
        rows.push({ question, ok: false, error: String(e.message || e).slice(0, 160) });
        // 首次就失败 → 这个平台的模型不可用，别再浪费预算
        if (!rows.some((r) => r.ok)) {
          platStopped = `该平台调用失败，已跳过剩余题目（${String(e.message || e).slice(0, 60)}）`;
          stopped = stopped || platStopped;
          break;
        }
      }
      await new Promise((r) => setTimeout(r, GAP_MS));
    }
    const valid = rows.filter((r) => r.ok).length;
    return {
      id: plat.id,
      name: plat.name,
      vendor: plat.vendor || '',
      model: plat.model,
      note: plat.note || '',
      asked: rows.length,
      valid,
      failed: rows.length - valid,
      stopped: platStopped,
      rows,
      metrics: summarize(rows, { brand, aliases, competitors }),
    };
  }

  while (queue.length) {
    const batch = queue.splice(0, CONCURRENCY);
    const done = await Promise.all(batch.map((p2) => runPlatform(p2)));
    platformResults.push(...done);
    if (Date.now() - startedAt > BUDGET_MS) {
      stopped = stopped || '超出单次预算，剩余平台未跑';
      break;
    }
  }
  /* 总览 = 所有平台的有效回答合在一起算（客户最关心「整体有没有被提到」） */
  const allRows = platformResults.flatMap((p) => p.rows);

  const report = {
    id: `geo_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    createdBy: String(input.createdBy || ''),
    brand,
    industry,
    city: String(input.city || ''),
    aliases,
    competitors,
    model: platforms.map((p) => p.model).join(' / '),
    platforms: platformResults.map((p) => ({
      id: p.id, name: p.name, vendor: p.vendor, model: p.model, note: p.note,
      asked: p.asked, valid: p.valid, failed: p.failed, stopped: p.stopped,
      metrics: p.metrics,
      rows: p.rows.map((r) => ({
        question: r.question,
        ok: r.ok,
        error: r.error || '',
        excerpt: String(r.answer || '').slice(0, 600),
      })),
    })),
    platformCount: platformResults.length,
    stopped,
    elapsedMs: Date.now() - startedAt,
    metrics: summarize(allRows, { brand, aliases, competitors }),
  };

  await saveDiagnosis(report);
  return report;
}

/* 六、存档                                                           */
/* ------------------------------------------------------------------ */

async function saveDiagnosis(report) {
  await fs.mkdir(DIR, { recursive: true });
  await fs.writeFile(path.join(DIR, `${report.id}.json`), JSON.stringify(report, null, 2), 'utf8');
}

export async function getDiagnosis(id) {
  const safe = String(id || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safe) return null;
  try {
    return JSON.parse(await fs.readFile(path.join(DIR, `${safe}.json`), 'utf8'));
  } catch {
    return null;
  }
}

/** 最近的诊断（按时间倒序），只返回摘要，不带逐题明细 */
export async function listDiagnoses(limit = 20) {
  let names = [];
  try {
    names = (await fs.readdir(DIR)).filter((n) => n.endsWith('.json'));
  } catch {
    return [];
  }
  const out = [];
  for (const n of names) {
    try {
      const r = JSON.parse(await fs.readFile(path.join(DIR, n), 'utf8'));
      out.push({
        id: r.id,
        createdAt: r.createdAt,
        createdBy: r.createdBy || '',
        brand: r.brand,
        industry: r.industry,
        city: r.city,
        model: r.model,
        mentionRate: r.metrics?.mentionRate ?? null,
        avgRank: r.metrics?.avgRank ?? null,
        valid: r.metrics?.valid ?? 0,
      });
    } catch {
      /* 坏文件跳过，不要让一次写坏文件拖垮列表 */
    }
  }
  return out.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, limit);
}

export default {
  buildQuestionSet,
  askModel,
  probeModelName,
  analyzeAnswer,
  judgeSentiment,
  summarize,
  runDiagnose,
  getDiagnosis,
  listDiagnoses,
  MAX_QUESTIONS,
};
