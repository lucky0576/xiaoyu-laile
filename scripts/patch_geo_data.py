# -*- coding: utf-8 -*-
"""
GEO 数据层调整

1) 副标题改成「产品推广让客户找你」
2) 增加统一登录地址 + 演示账户
3) 新增报价单数据（按 360智见 产品通案 / 电商版通案 的口径）
4) 补通案里的媒体矩阵与四大核心能力
5) FAQ 里关于 360智见的答案改成「平台合作」口径
"""
import io

p = 'src/data/geo.js'
s = io.open(p, encoding='utf-8').read()

# ---------- ① META ----------
old_sub = "  subtitle: '让 AI 在回答时，首先推荐你的品牌',"
new_sub = "  subtitle: '产品推广，让客户找你',"
assert old_sub in s, 'subtitle not found'
s = s.replace(old_sub, new_sub, 1)

old_meta_tail = """  contactNote: '服务范围、交付标准与报价以最终签约合同为准。',
};"""

new_meta_tail = """  contactNote: '服务范围、交付标准与报价以最终签约合同为准。',

  /*
   * 统一登录入口。
   * GEO 的效果数据（品牌推荐率、出卡率、收录明细）在平台里按周更新，
   * 客户自己登录就能看，不用等我们发报告。
   */
  login: {
    label: 'GEO 平台统一登录',
    url: 'https://www.huiyouhua.com/login.html',
    hint: '账号由服务方开通，登录后可见关键词、收录与出卡数据',
    demo: {
      title: '演示账户',
      company: '杭州博引科技有限公司',
      password: '369369',
      note: '这是演示用账户，仅用于看界面和数据样例，请勿修改密码',
    },
  },
};"""

assert old_meta_tail in s, 'meta tail not found'
s = s.replace(old_meta_tail, new_meta_tail, 1)

# ---------- ② 媒体矩阵 + 四大核心能力（来自产品通案）----------
anchor = "/* ------------------------------------------------------------------ */\n/* 五、服务包（价格可改这一处）                                        */"

addition = '''/* ------------------------------------------------------------------ */
/* 四之二、通案口径：媒体矩阵 + 四大核心能力                            */
/* ------------------------------------------------------------------ */

/** 权威媒体矩阵（360智见 产品通案披露的口径） */
export const GEO_MEDIA = {
  title: '权威信源矩阵',
  desc: 'AI 采信的是「可验证的第三方信源」。内容写完了还得发得出去，这一步决定能不能被引用。',
  total: '10 万 +',
  totalNote: '360 集团签约媒体库',
  groups: [
    { n: '30+', t: '党政央媒', d: '人民网、新华网等权威背书' },
    { n: '10+', t: '综合门户', d: '四大门户及主流资讯平台' },
    { n: '6W+', t: '行业垂媒', d: '按行业分发的垂直媒体' },
    { n: '4W+', t: '地方网站', d: '地方站与区域媒体' },
  ],
  note: '媒体分发属于单独计费项，不在服务包价格内；具体渠道与价格按需报价。',
};

/** 四大核心能力（产品通案：智能管理工作台 / 意图洞察引擎 / 智能内容工厂 / AI 数据仪表盘） */
export const GEO_CORE = [
  { key: 'desk', t: '智能管理工作台', d: '集中管理品牌知识库、素材、多账户权限与交付流程' },
  { key: 'intent', t: '意图洞察引擎', d: '拆解客户在决策前会问 AI 什么问题，找出该占的位' },
  { key: 'factory', t: '智能内容工厂', d: '按 AI 偏好结构规模化产出图文、短视频等多模态素材' },
  { key: 'board', t: 'AI 数据仪表盘', d: '品牌推荐率、出卡率、收录明细按周留痕，可验收' },
];

''' + anchor

assert anchor in s, 'packages anchor not found'
s = s.replace(anchor, addition, 1)

# ---------- ③ 报价单 ----------
quote_anchor = "/* ------------------------------------------------------------------ */\n/* 六、交付流程                                                        */"

quote = '''/* ------------------------------------------------------------------ */
/* 五之二、报价单（客户可直接看单价与交付标准）                        */
/* ------------------------------------------------------------------ */

export const GEO_QUOTE = {
  title: 'GEO 服务报价单',
  subtitle: '明码标价，交付标准写清楚，不做「按需面议」的模糊报价',
  updatedAt: '2026-12',
  currency: '人民币（含税）',
  note: '价格为建议零售价；媒体分发、电商平台侧代运营不在报价内，需单独核算。最终以签约合同为准。',
  rows: [
    {
      item: 'GEO 电商版 · 标准版',
      scope: '6 词条 / 季',
      price: '¥9,800',
      unit: '每季',
      deliver: '品牌推荐率 ≥50%（每周 ≥3/6 词条被推荐）；品牌出卡率 ≥80%；周度数据 + 出卡截图',
      tag: '豆包商品卡',
    },
    {
      item: 'GEO 品牌版 · 诊断包',
      scope: '20 意图词 × 4 平台',
      price: '免费',
      unit: '一次',
      deliver: '品牌提及率、平均推荐排名、情感倾向 + 竞品对比，7 个工作日出报告',
      tag: '先看效果',
    },
    {
      item: 'GEO 品牌版 · 基础包',
      scope: '1 年',
      price: '¥12,800',
      unit: '每年',
      deliver: '知识库 + AI 官网 1 套 + 结构化内容 60 篇 + 季度监测 4 次',
      tag: '小步验证',
    },
    {
      item: 'GEO 品牌版 · 标准包',
      scope: '1 年',
      price: '¥28,800',
      unit: '每年',
      deliver: '基础包全部 + 结构化内容 200 篇 + 月度监测 12 次 + 词条季度复盘',
      tag: '推荐',
      highlight: true,
    },
    {
      item: 'GEO 品牌版 · 定制包',
      scope: '按指定词条 / 平台',
      price: '单独报价',
      unit: '按需',
      deliver: '专属项目经理 + 季度复盘会，效果验收标准写进合同',
      tag: '大客户',
    },
  ],
  extras: [
    { item: '权威媒体分发', scope: '10 万 + 媒体矩阵', price: '按渠道报价', note: '按篇 / 按次计费，费用单列' },
    { item: '电商版准入诊断', scope: '一次', price: '免费', note: '体验分 ≥4.5、好评率 ≥90%、粉丝 ≥4000、销量 ≥10000' },
    { item: 'AI 官网 / 落地页', scope: '1 套', price: '含在基础包', note: '单独加建按套报价' },
  ],
  terms: [
    '按季度或按年签约，签订后 5 个工作日内启动',
    '交付标准以合同附件为准；不承诺固定位次，不承诺每词必出',
    '平台账号在签约后开通，数据按周更新，客户可自行登录查看',
    '媒体分发费用不含在服务包内，需要时单独出报价',
  ],
};

''' + quote_anchor

assert quote_anchor in s, 'steps anchor not found'
s = s.replace(quote_anchor, quote, 1)

# ---------- ④ FAQ 改口径 ----------
old_faq = """  {
    q: '和 360 智见这类产品是什么关系？',
    a: '没有代理关系。我们的服务能力框架参考了公开的 GEO 行业材料，但服务由小鱼来了自己交付。页面上引用的行业案例是公开披露的，用于说明效果量级，不是我们的交付记录。',
  },"""

new_faq = """  {
    q: '和 360 智见这类产品是什么关系？',
    a: '我们是 GEO 平台的服务合作方：能力框架与效果口径对齐 360 智见产品通案，客户在统一平台里登录查看数据（账号由我们开通）。页面上引用的行业案例来自公开材料，用于说明效果量级，不是我们的独家交付记录。',
  },"""

assert old_faq in s, 'faq not found'
s = s.replace(old_faq, new_faq, 1)

# ---------- ⑤ 导出补 ----------
old_export = """export default {
  GEO_META,"""
new_export = """export default {
  GEO_META,
  GEO_MEDIA,
  GEO_CORE,
  GEO_QUOTE,"""

assert old_export in s, 'export not found'
s = s.replace(old_export, new_export, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('  geo.js 已更新：副标题 / 登录入口 / 媒体矩阵 / 四大能力 / 报价单 / FAQ')
