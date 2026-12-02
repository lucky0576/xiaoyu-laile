# -*- coding: utf-8 -*-
"""
#/services 改造：
1. 新增「平台订阅」四档（月/季/年 + 免费体验 1 个月 + 年度赠 GEO）
2. 原有 13 个套餐降为「增值服务」分组
"""
import io

# ============ ① 数据：SUB_PLANS ============
p = 'public/static/views-services.js'
s = io.open(p, encoding='utf-8').read()

sub_plans = '''/**
 * 平台订阅（主体产品）
 *
 * 与下文的「增值服务」是两层关系：
 *   订阅 = 打包买整套平台，按月/季/年付费，开箱即用
 *   增值服务 = 按需单买某一项（部署、数据、代运营、尽调等）
 *
 * 年度付费客户另赠 GEO 推广额度，档位越高额度越大。
 */
const SUB_PLANS = [
  {
    id: 'sub-basic',
    icon: '🌱',
    name: '基础版',
    tag: '普通企业 · 中小微',
    month: '1,980',
    quarter: '5,400',
    year: '19,800',
    yearEq: '约 1,650 元/月',
    desc: '查政策、看产业、问 AI，一个人也能用得上。',
    includes: [
      '政策库 / 产业地图 / 载体库全量',
      '政策智能匹配',
      'AI 招商问答 50 次/月',
      '意向登记 10 条/月',
    ],
    geo: 'GEO 诊断报告 + 1 次监测',
    topic: 'consult',
  },
  {
    id: 'sub-pro',
    icon: '📈',
    name: '专业版',
    tag: '规模企业 · 上市公司',
    month: '4,980',
    quarter: '13,500',
    year: '49,800',
    yearEq: '约 4,150 元/月',
    desc: '能留线索、能导数据，招商部门能真正用起来。',
    includes: [
      '基础版全部功能',
      'AI 招商问答 300 次/月',
      '意向登记 50 条/月',
      '线索后台与状态流转',
      '数据导出 Excel',
    ],
    geo: 'GEO 问题库 30 个 + 内容 40 篇/年',
    hit: true,
    hot: '最多人选',
    topic: 'consult',
  },
  {
    id: 'sub-flag',
    icon: '🏢',
    name: '旗舰版',
    tag: '央国企 · 集团总部',
    month: '11,800',
    quarter: '32,000',
    year: '118,000',
    yearEq: '约 9,833 元/月',
    desc: '能集成、能定制页面，集团多部门协同。',
    includes: [
      '专业版全部功能',
      'AI 问答不限次',
      '意向登记 200 条/月',
      '开放接口 API',
      '定制专题页 1 个/年',
      '专属客户经理',
    ],
    geo: 'GEO 问题库 60 个 + 内容 80 篇/年',
    topic: 'system',
  },
  {
    id: 'sub-gov',
    icon: '🏛️',
    name: '政务版',
    tag: '政府机构 · 产业园区',
    month: '19,800',
    quarter: '53,500',
    year: '198,000',
    yearEq: '约 16,500 元/月',
    desc: '换自己的标、有人驻场培训，直接对企业开放。',
    includes: [
      '旗舰版全部功能',
      '意向登记不限量',
      '定制专题页不限',
      '独立域名与品牌',
      '驻场培训 2 次/年',
      '数据本地化部署可选',
    ],
    geo: 'GEO 完整服务（问题库 120 个 + 内容 160 篇 + 月度监测）',
    topic: 'system',
  },
];

'''
anchor = "const COACH_PLANS = ["
assert anchor in s
s = s.replace(anchor, sub_plans + anchor, 1)

# ============ ② 渲染：订阅区块插在 hero 之后 ============
old = '''    <div class="svc-section-sub" style="margin:2px 2px 10px">↓ 按价格从低到高排列</div>
    ${sortedPlans.map('''
new = '''    <div class="svc-section-title">📦 平台订阅（主体产品）</div>
    <div class="svc-section-sub">
      按月 / 季 / 年付费，开箱即用，不需要定制开发，3—5 个工作日就能用上。
      年付约 8.3 折（相当于付 10 个月用 12 个月），
      <b>所有年度付费客户另赠 GEO 推广额度</b>（档位越高额度越大，详见每张卡底部）。
    </div>

    <div class="svc-trial">
      <span class="svc-trial-ico">🎁</span>
      <div class="svc-trial-txt">
        <b>免费体验 1 个月</b>：首次使用本平台的单位，每家限 1 次，体验期内开放
        <b>专业版全部功能</b>（AI 问答 300 次/月、意向登记 50 条/月）。
        提交营业执照或单位证明，1 个工作日内开通。到期可转付费；不续费降级为只读模式，数据保留 90 天可导出。
      </div>
    </div>

    <div class="svc-sub-grid">
      ${SUB_PLANS.map(
        (p) => `<div class="svc-sub-card${p.hit ? ' svc-hit' : ''}" id="svc-${ui.esc(p.id)}">
          ${p.hot ? `<span class="svc-sub-badge">${ui.esc(p.hot)}</span>` : ''}
          <div class="svc-sub-head">
            <span class="svc-sub-ico">${p.icon}</span>
            <div>
              <div class="svc-sub-name">${ui.esc(p.name)}</div>
              <div class="svc-sub-tag">${ui.esc(p.tag)}</div>
            </div>
          </div>
          <div class="svc-sub-prices">
            <div class="svc-sub-row"><span>月付</span><b>${ui.esc(p.month)} 元</b></div>
            <div class="svc-sub-row"><span>季付</span><b>${ui.esc(p.quarter)} 元</b></div>
            <div class="svc-sub-row year"><span>年付</span><b>${ui.esc(p.year)} 元</b></div>
            <div class="svc-sub-eq">${ui.esc(p.yearEq)}</div>
          </div>
          <div class="svc-sub-desc">${ui.esc(p.desc)}</div>
          <div class="svc-sub-list">
            ${p.includes.map((x) => `<div class="svc-sub-li"><span class="svc-dot">✓</span>${ui.esc(x)}</div>`).join('')}
          </div>
          <div class="svc-sub-geo">🎁 年付赠 ${ui.esc(p.geo)}</div>
          <a class="btn btn-primary btn-block mt12"
             href="#/contact-us?topic=${encodeURIComponent(p.topic)}&about=${encodeURIComponent(`我想了解【平台订阅·${p.name}】`)}">
            咨询 / 申请体验
          </a>
        </div>`,
      ).join('')}
    </div>
    <div class="svc-note" style="margin-top:10px">
      ⚠️ 以上为含税价。政务版可走政府采购流程，支持按财政年度分期；
      央国企可按集团采购框架协议议价。数据本地化部署为可选项，费用另议。
    </div>

    <div class="svc-section-title">🧩 增值服务（按需加购）</div>
    <div class="svc-section-sub">
      以下不是在卖「一套软件」，是按需单买某一项能力——
      已订阅的客户可以按需加购，没订阅的也可以单独买。
      按价格从低到高排列。
    </div>

    ${sortedPlans.map('''
assert old in s, 'plans render anchor not found'
s = s.replace(old, new, 1)

# ============ ③ hero 文案调整 ============
old_hero = '''      <div class="svc-hero-d">
        给政府、园区、产业基金和企业提供产业信息的
        <b>部署、数据、运营与分析</b>服务。
      </div>'''
new_hero = '''      <div class="svc-hero-d">
        给政府、园区、产业基金和企业提供产业信息平台订阅，
        以及 <b>部署、数据、运营与分析</b>增值服务。
      </div>'''
assert old_hero in s, 'hero desc not found'
s = s.replace(old_hero, new_hero, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('views-services.js 已改造（订阅 + 增值服务）')
