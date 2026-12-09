/**
 * 招投标公告阶段判定
 *
 * 背景（2026-12）：
 *   采集来的公告混着两种阶段 ——
 *     招标/采购阶段：项目刚发标，用户能去投标、能对接
 *     中标/结果阶段：已经定标了，用户看了一件事也做不了
 *   用户明确要求「中标信息不需要，只要采购或招标信息」，所以这里做判定，
 *   采集入库时打上 bidStage，列表接口按它过滤。
 *
 * 判定依据的优先级（越靠前越可信）：
 *   1. 标题里的显式词（中标/成交/合同/终止…）—— 浙江政府采购网这类标题写得清楚
 *   2. 正文里的「公告类型：XXX」字段 —— 江苏公共资源交易网会写这个
 *   3. 正文首行的面包屑「首页 > 交易信息 > 建设工程 > 招标公告/资审公告」
 *   4. 标题里的招标/采购词
 *   5. 正文里的投标相关信号词
 *
 * 拿不准的一律返回 'other'，调用方按 tender 处理（宁多勿漏）。
 */

/** 中标/结果/事后阶段 */
const AWARD_TITLE = /中标|成交|评标结果|结果公告|结果公示|合同公告|合同公示|合同履行|终止公告|废标|流标|未入围|最高限价|限价公示|定标|预中标/;
/** 招标/采购阶段 */
const TENDER_TITLE = /招标|采购|资审|资格预审|磋商|谈判|询价|比选|遴选|竞价|招租|拍卖|单一来源|需求公示|采购意向|交易公告/;

const AWARD_WORDS = ['中标', '成交', '结果', '合同', '终止', '废标', '流标', '限价', '未入围', '评标'];
const TENDER_WORDS = ['招标', '采购', '磋商', '谈判', '询价', '比选', '遴选', '资审', '资格预审', '竞价', '意向', '交易'];

const TYPE_RE = /公告类型[：:]\s*([^\s]{2,24})/;
const BREAD_RE = /首页\s*>\s*([^\n]{0,80})/;
const TENDER_TEXT = /投标截止|获取招标文件|递交投标文件|开标时间|投标人资格|响应文件递交|采购文件的获取/;

function hasAny(s, words) {
  return words.some((w) => s.includes(w));
}

/**
 * @param {{title?:string, text?:string}} rec
 * @returns {'tender'|'award'|'other'}
 */
export function bidStage(rec) {
  const title = String((rec && rec.title) || '');
  const text = String((rec && rec.text) || '').slice(0, 1500);

  // 1) 标题显式词
  if (AWARD_TITLE.test(title)) return 'award';

  // 2) 正文里的「公告类型」
  const m = TYPE_RE.exec(text);
  if (m) {
    const t = m[1];
    if (hasAny(t, AWARD_WORDS)) return 'award';
    if (hasAny(t, TENDER_WORDS)) return 'tender';
  }

  // 3) 面包屑
  const b = BREAD_RE.exec(text);
  if (b) {
    const path = b[1];
    if (hasAny(path, AWARD_WORDS)) return 'award';
    if (hasAny(path, TENDER_WORDS)) return 'tender';
  }

  // 4) 标题里的招标/采购词
  if (TENDER_TITLE.test(title)) return 'tender';

  // 5) 正文投标信号
  if (TENDER_TEXT.test(text)) return 'tender';

  return 'other';
}

/** 是否应该展示（招标/采购阶段展示，中标/结果阶段不展示） */
export function isShowableBid(rec) {
  return bidStage(rec) !== 'award';
}

export default { bidStage, isShowableBid };
