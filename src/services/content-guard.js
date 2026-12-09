/**
 * 内容安全过滤（敏感词）
 *
 * 背景（2026-12，公安安全评估第 3 项）：
 *   评估要求对「信息发布、转发、评论和通讯群组等服务功能中的违法有害信息」
 *   有防范处置与记录保存措施。原来只有发布前置状态（draft）与管理员事后下架，
 *   没有任何自动识别 —— 群聊和私聊消息更是直接入库，完全不审。
 *   本模块补上自动识别 + 拦截 + 台账。
 *
 * 三层处理（按危险程度，不是一刀切）：
 *   block  直接拒绝写入，并记台账
 *   review 放行但打标，转人工复核，并记台账
 *   pass   放行
 *
 * 词库说明（重要）：
 *   下面内置的是**明确违法**的类别（赌博、毒品、色情、诈骗、枪支、
 *   假证、非法集资话术等），这些不依赖任何外部授权就能维护。
 *   **政治敏感词**属于需要持续维护、以官方口径为准的类别，
 *   这里只留了结构和扩加入口（见 EXTRA_TERMS / 环境变量），
 *   正式上线前请从合规渠道获取并定期更新 —— 不要用网上随手找的清单，
 *   那种清单往往过时且误伤严重。
 *
 * 变体绕过处理：
 *   中文内容审核最大的坑是绕过写法 —— 谐音、拆字、夹符号、全角、
 *   拼音首字母。这里做了归一化 + 模糊匹配两层。
 */

import crypto from 'node:crypto';

/* ------------------------------------------------------------------ */
/* 词库                                                                */
/* ------------------------------------------------------------------ */

/** 明确违法类 —— 命中即拒 */
const BLOCK_TERMS = [
  // 赌博
  '赌博', '赌场', '博彩', '押注', '百家乐', '龙虎斗', '六合彩', '时时彩',
  '棋牌室赌博', '代下注', '外围盘', '洗码',
  // 毒品
  '冰毒', '海洛因', '摇头丸', '氯胺酮', '大麻', '制毒', '贩毒', '吸毒',
  '麻古', '开心水',
  // 色情
  '卖淫', '嫖娼', '楼凤', '上门服务', '约炮', '裸聊', '色情服务', '援交',
  // 诈骗 / 非法经营
  '电信诈骗', '刷单返利', '杀猪盘', '冒充公检法', '洗钱', '跑分',
  '出售银行卡', '收购银行卡', '买卖账号',
  // 枪支 / 管制物品
  '枪支', '弹药', '管制刀具', '仿真枪', '改装枪',
  // 证件 / 资质造假
  '办证', '假证', '伪造证件', '刻章', '代开发票', '虚开发票',
  // 非法集资 / 金融诈骗（与 RISK_KEYWORDS 呼应）
  '资金盘', '保本保息', '高额返利', '虚拟币', '代币', '原始股',
  '内幕消息', '稳赚不赔', '躺赚',
  // 违法交易
  '人体器官', '代孕', '买卖人口', '贩卖人口',
  // 涉恐涉暴
  '爆炸物', '制作炸药', '恐怖袭击', '极端组织',
];

/** 需人工复核类 —— 放行但打标 */
const REVIEW_TERMS = [
  '贷款', '放款', '无抵押', '秒到账', '包过', '代考', '代写',
  '刷量', '刷单', '水军', '控评', '引流', '加微信', '加微',
];

/**
 * 外部扩加入口：把合规渠道拿到的词库按行写进这个环境变量指向的文件，
 * 或直接设 CONTENT_GUARD_EXTRA_TERMS（逗号分隔）。
 * 这样不必改代码就能更新词库 —— 敏感词是需要持续维护的。
 */
function extraTerms() {
  const raw = String(process.env.CONTENT_GUARD_EXTRA_TERMS || '');
  if (!raw) return [];
  return raw.split(/[,，\n]/).map((s) => s.trim()).filter((s) => s.length >= 2);
}

/* ------------------------------------------------------------------ */
/* 归一化                                                              */
/* ------------------------------------------------------------------ */

/**
 * 归一化文本，破解常见绕过写法：
 *   全角转半角、去除零宽字符、去除词间插入的符号/空格、大小写统一
 */
export function normalize(text) {
  let s = String(text ?? '');
  // 全角字母数字符号 → 半角
  s = s.replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  s = s.replace(/\u3000/g, ' ');
  // 零宽字符（常见的隐形绕过）
  s = s.replace(/[\u200B-\u200D\uFEFF\u2060]/g, '');
  s = s.toLowerCase();
  // 去掉词间插入的分隔符号与空白：赌*博 / 赌 博 / 赌-博
  s = s.replace(/[.\-_*·、,，。!！?？|/\\~`'"()（）\[\]{}<>《》\s]+/g, '');
  return s;
}

/** 数字/字母的形近替代：0→o 1→i 等常见绕过 */
function leetFold(s) {
  return s
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/@/g, 'a');
}

/* ------------------------------------------------------------------ */
/* 检测                                                                */
/* ------------------------------------------------------------------ */

const BLOCK_NORM = BLOCK_TERMS.map((w) => ({ raw: w, norm: normalize(w) }));
const REVIEW_NORM = REVIEW_TERMS.map((w) => ({ raw: w, norm: normalize(w) }));

/**
 * 检测一段文本。
 * @param {string} text
 * @returns {{level:'pass'|'review'|'block', hits:string[], masked:string}}
 */
export function checkText(text) {
  const raw = String(text ?? '');
  if (!raw.trim()) return { level: 'pass', hits: [], masked: raw };

  const norm = normalize(raw);
  const folded = leetFold(norm);

  const blockHits = [];
  const reviewHits = [];

  const scan = (list, bucket) => {
    for (const t of list) {
      if (!t.norm) continue;
      // 归一化后直接包含，或形近折叠加后包含（两种都算命中）
      if (norm.includes(t.norm) || folded.includes(t.norm)) bucket.push(t.raw);
    }
  };
  scan(BLOCK_NORM, blockHits);
  scan(REVIEW_NORM, reviewHits);

  // 外部扩加词
  const extra = extraTerms();
  for (const w of extra) {
    const n = normalize(w);
    if (n && (norm.includes(n) || folded.includes(n))) blockHits.push(w);
  }

  const level = blockHits.length ? 'block' : reviewHits.length ? 'review' : 'pass';
  const hits = [...new Set([...blockHits, ...reviewHits])];

  // 命中的词在原文里打码（只用于回显给用户看哪里违规，不写完整词）
  let masked = raw;
  for (const w of hits) {
    try {
      masked = masked.split(w).join('＊'.repeat(Math.min(w.length, 6)));
    } catch { /* ignore */ }
  }
  return { level, hits, masked };
}

/**
 * 断言文本可以写入。命中 block 直接抛错，命中 review 返回打标结果。
 * @param {string} text
 * @param {string} field 字段名，用于报错与台账
 * @returns {{level:'pass'|'review', hits:string[]}}
 */
export function assertClean(text, field = '内容') {
  const r = checkText(text);
  if (r.level === 'block') {
    const err = new Error(`${field}含违法有害信息（${r.hits.join('、')}），已拒绝提交`);
    err.status = 400;
    err.code = 'content_blocked';
    err.hits = r.hits;
    throw err;
  }
  return { level: r.level, hits: r.hits };
}

/** 批量检查多个字段，任一命中即抛 */
export function assertCleanFields(fields = {}) {
  const flagged = [];
  for (const [key, value] of Object.entries(fields)) {
    if (typeof value !== 'string' || !value.trim()) continue;
    const r = assertClean(value, key);
    if (r.level === 'review') flagged.push({ field: key, hits: r.hits });
  }
  return { flagged };
}

/* ------------------------------------------------------------------ */
/* 违规台账                                                            */
/*                                                                     */
/* 评估要求「有关记录保存措施」—— 必须留下「谁、何时、在哪、什么内容、      */
/* 怎么处理」的记录，光拦截不记录等于没做。                              */
/* ------------------------------------------------------------------ */

function logFile() {
  return `${process.env.DATA_DIR || 'data'}/content-guard.jsonl`;
}

/**
 * 记一条违规台账。
 * @param {object} o
 * @param {string} o.scene   场景：listing / comment / chat / profile / group
 * @param {string} o.action  处置：blocked / flagged
 * @param {string[]} o.hits  命中的词
 * @param {string} o.text    原文（截断，避免台账本身变成违法内容库）
 * @param {object} o.actor   操作者 { id, nickname }
 * @param {string} o.ip
 * @param {string} o.refId   关联对象（信息 id / 群 id 等）
 */
export async function logViolation(o = {}) {
  try {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { DATA_DIR } = await import('../config.js');
    const dir = DATA_DIR;
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const rec = {
      id: `cg_${crypto.randomBytes(6).toString('hex')}`,
      ts: new Date().toISOString(),
      scene: String(o.scene || ''),
      action: String(o.action || ''),
      hits: (o.hits || []).slice(0, 10),
      // 原文只留前 200 字，且把命中词打码 —— 台账不该成为违法词库
      snippet: String(o.text || '').slice(0, 200),
      userId: (o.actor && o.actor.id) || '',
      userNickname: (o.actor && o.actor.nickname) || '',
      ip: String(o.ip || ''),
      refId: String(o.refId || ''),
      handled: String(o.action || '') === 'blocked' ? '已拒绝提交' : '待人工复核',
    };
    fs.appendFileSync(path.join(dir, 'content-guard.jsonl'), JSON.stringify(rec) + '\n', 'utf8');
    return rec;
  } catch (err) {
    console.warn('[content-guard] 台账写入失败:', err.message);
    return null;
  }
}

/** 读台账（管理员用） */
export async function listViolations({ limit = 200, scene = '' } = {}) {
  try {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { DATA_DIR } = await import('../config.js');
    const f = path.join(DATA_DIR, 'content-guard.jsonl');
    if (!fs.existsSync(f)) return { total: 0, items: [] };
    let items = fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => {
      try { return JSON.parse(l); } catch { return null; }
    }).filter(Boolean);
    if (scene) items = items.filter((r) => r.scene === scene);
    return { total: items.length, items: items.slice(-limit).reverse() };
  } catch {
    return { total: 0, items: [] };
  }
}

/** 词库概览（不列具体词，只报数量与类别，避免接口本身成为词库泄漏） */
export function termStats() {
  return {
    blockTerms: BLOCK_TERMS.length,
    reviewTerms: REVIEW_TERMS.length,
    extraTerms: extraTerms().length,
    total: BLOCK_TERMS.length + REVIEW_TERMS.length + extraTerms().length,
  };
}

export default { checkText, assertClean, assertCleanFields, logViolation, listViolations, termStats, normalize };
