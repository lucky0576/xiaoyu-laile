# -*- coding: utf-8 -*-
"""
AI 培训增加「退役军人」

两个落点：
① 合作对象 —— 退役军人事务部门 / 军创园 / 退役军人培训机构
② 培养对象 —— 退役军人本身（新增 TRAINING_GROUPS 定向培养人群）
"""
import io

p = 'src/data/training.js'
s = io.open(p, encoding='utf-8').read()

if 'TRAINING_GROUPS' in s:
    print('  已有'); raise SystemExit(0)

# ============ ① 合作对象加一类 ============
anchor = """  {
    key: 'gov',
    icon: '🏛️',
    name: '政府 / 园区 / 商协会',"""

veteran_partner = """  {
    key: 'veteran',
    icon: '🎖️',
    name: '退役军人事务 / 军创园',
    d: '要给退役军人做职业技能培训、提升就业创业能力，或运营军创园区的 AI 赋能。',
    fit: ['有退役军人职业技能培训任务', '运营军创园 / 退役军人创业基地', '需要可落地的 AI 课程与师资'],
  },
""" + anchor

assert anchor in s, 'gov partner type anchor not found'
s = s.replace(anchor, veteran_partner, 1)

# ============ ② 新增定向培养人群 ============
group_anchor = "/* ------------------------------------------------------------------ */\n/* 四、三方各得什么                                                    */"

groups = '''/* ------------------------------------------------------------------ */
/* 三之二、定向培养人群                                                */
/* ------------------------------------------------------------------ */
/*
 * 这些群体的共同点：通常是「有组织地成班」，而不是零散报名。
 * 成班方（单位/协会/园区）来谈，比个人报名效率高得多，
 * 而且不少群体有对应的政策支持渠道。
 *
 * ⚠️ 政策部分只写「以当地政策为准」，不编具体金额与条件——
 *    补贴标准各地差异大且经常调整，写死会误导。
 */
export const TRAINING_GROUPS = [
  {
    key: 'veteran',
    icon: '🎖️',
    name: '退役军人',
    sub: '退役即学技能 · 直接对接就业',
    d: '退役后想尽快掌握一门能上手的技术。AIGC 影视创作方向从工具操作讲起，零基础可学；'
      + '结业后可接平台对接的真实项目，或进 AI 人才库被企业看到。',
    fit: ['自主就业退役士兵', '军创企业 / 军属企业员工', '想转行做内容或技术的退役军人'],
    tracks: ['aigc-std', 'aigc-pro'],
    trackNote: '推荐先从 AIGC 影视创作方向起步（零基础）；有编程基础的可报 AI 大模型开发方向。',
    policy: '多地退役军人事务部门对退役军人职业技能培训有补贴或免费培训政策，具体标准与申报条件以当地退役军人事务部门政策为准。',
    policyNote: '我们可配合成班单位准备课程方案、教学大纲、课时证明等申报材料。',
  },
];

''' + group_anchor

assert group_anchor in s, 'benefits anchor not found'
s = s.replace(group_anchor, groups, 1)

# ============ ③ 导出 ============
s = s.replace(
    "  PARTNER_TYPES,\n  COOP_MODELS,",
    "  PARTNER_TYPES,\n  TRAINING_GROUPS,\n  COOP_MODELS,",
    1)

# ============ ④ 学员意向里加退伍军人选项？ ============
# 不加：intents 是班型选择，身份不该混进去。改由页面「我是退役军人」入口带过来。
# 但 TRAINING_META 里补一句说明。

s = s.replace(
    "  contactNote: '提交后 1 个工作日内会有同事联系你，先聊清楚双方能各出什么。',",
    "  contactNote: '提交后 1 个工作日内会有同事联系你，先聊清楚双方能各出什么。',\n"
    "  /** 定向人群入口（页面顶部与学员区都会出现） */\n"
    "  groupNote: '单位 / 园区 / 协会可组织成班，退役军人、待就业青年等群体有对应政策渠道。',",
    1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('  已加：合作对象「退役军人事务/军创园」+ 定向培养人群「退役军人」')
