/**
 * GEO 诊断 · 主流 AI 平台注册表
 *
 * 关键事实（必须先说清楚，页面上也要写）：
 *   我们**不是**直连「豆包 App / 元宝 App」去提问，也拿不到那些 App 的真实回答。
 *   我们能做的是：通过同一个 AI 供应商，调用「该平台同源/同厂的模型」来代表它。
 *   所以报告里必须写清「以 X 模型代表该平台」，不能包装成「我们问了豆包」。
 *
 * available:false 的平台说明供应商还没提供对应模型 —— 如实标注，
 * 不能假装能测（客户一问「你们怎么测的元宝」就露馅）。
 */

export const GEO_PLATFORMS = [
  {
    id: 'doubao',
    name: '豆包',
    vendor: '字节跳动',
    /*
     * 实测（2026-12-26，同题同 prompt）：
     *   2.1-pro   60s 超时（不可用）
     *   2.1-turbo 35~41s（能用但慢）
     *   2.0-pro   18.7s 稳定 ✓
     */
    model: 'Doubao-Seed-2.0-pro',
    available: true,
    note: '豆包同厂模型（较慢，单题约 19 秒）',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    vendor: '深度求索',
    model: 'DeepSeek-V3.1',
    available: true,
    note: 'DeepSeek 官方模型',
  },
  {
    id: 'qwen',
    name: '通义千问',
    vendor: '阿里',
    // 72B 实测 20s 超时，Qwen3-32B 约 13s 稳定
    model: 'Qwen3-32B',
    available: true,
    note: '千问同厂模型（单题约 13 秒）',
  },
  {
    id: 'kimi',
    name: 'Kimi',
    vendor: '月之暗面',
    model: 'Kimi-K2.5',
    available: true,
    note: 'Kimi 同厂模型',
  },
  {
    id: 'glm',
    name: '智谱清言',
    vendor: '智谱 AI',
    model: 'GLM-4.6',
    available: true,
    note: '智谱同厂模型，也是平台默认模型',
  },
  {
    id: 'ernie',
    name: '文心一言',
    vendor: '百度',
    model: '',
    available: false,
    note: '供应商暂未提供 ERNIE 模型，需单独接入百度千帆后再开放',
  },
  {
    id: 'yuanbao',
    name: '腾讯元宝',
    vendor: '腾讯',
    model: '',
    available: false,
    note: '供应商暂未提供混元模型，需单独接入腾讯云后再开放',
  },
];

export function platformsPublic() {
  return {
    platforms: GEO_PLATFORMS,
    available: GEO_PLATFORMS.filter((p) => p.available).map((p) => p.id),
    defaultIds: GEO_PLATFORMS.filter((p) => p.available).map((p) => p.id),
  };
}

export function findPlatform(id) {
  return GEO_PLATFORMS.find((p) => p.id === id) || null;
}

/** 把前端传的 id 数组收敛成「可用且去重」的平台对象 */
export function resolvePlatforms(ids) {
  const want = Array.isArray(ids) && ids.length ? ids.map(String) : null;
  const list = (want
    ? GEO_PLATFORMS.filter((p) => want.includes(p.id))
    : GEO_PLATFORMS.filter((p) => p.available)
  ).filter((p) => p.available && p.model);
  return list;
}

export default { GEO_PLATFORMS, platformsPublic, findPlatform, resolvePlatforms };
