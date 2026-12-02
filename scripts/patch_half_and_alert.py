# -*- coding: utf-8 -*-
"""
#/services 再改：
1. 订阅四档增加「半年付」
2. 新增「信息提醒包」两档（微信 / 邮箱 / 短信），月付与季付单独卖
3. 订阅年付客户按档位免费赠送提醒包
"""
import io

p = 'public/static/views-services.js'
s = io.open(p, encoding='utf-8').read()

# ============ ① 四档加半年价 ============
half_map = {
    "id: 'sub-basic',": "'10,400'",
    "id: 'sub-pro',": "'26,000'",
    "id: 'sub-flag',": "'62,000'",
    "id: 'sub-gov',": "'104,000'",
}
for marker, half in half_map.items():
    idx = s.index(marker)
    # 在该档位的 year: 行之前插入 half:
    y = s.index("    year: ", idx)
    line_end = s.index("\n", y)
    s = s[:y] + f"    half: {half},\n" + s[y:]

# ============ ② 提醒包数据（插在 COACH_PLANS 之前） ============
alert_plans = '''/**
 * 信息提醒包（订阅加购 / 年付赠送）
 *
 * 平台上的信息是流动的：新政策、新招标、新项目、新需求每天在变。
 * 提醒包解决的是「不用天天上来刷，有事直接推给你」。
 * 三种渠道：微信（实时）、邮箱（汇总）、短信（重要信息）。
 */
const ALERT_PLANS = [
  {
    id: 'alert-std',
    icon: '🔔',
    name: '标准提醒包',
    tag: '微信 + 邮箱',
    month: '199',
    quarter: '549',
    year: '1,980',
    desc: '新政策、新招标、新项目、新需求，按你订阅的产业、城市、关键词推给你。',
    includes: [
      '微信推送（服务号 / 小程序订阅消息）',
      '邮箱每日汇总（可改为每周）',
      '自选 3 个板块',
      '按城市 + 关键词筛选',
      '可随时在后台改订阅条件',
    ],
    gift: '基础版 / 专业版 年付客户免费赠送',
    giftTo: ['sub-basic', 'sub-pro'],
    topic: 'consult',
  },
  {
    id: 'alert-pro',
    icon: '📢',
    name: '加强提醒包',
    tag: '微信 + 邮箱 + 短信',
    month: '499',
    quarter: '1,349',
    year: '4,980',
    desc: '在标准版基础上加短信。招标截止、新政策发布这类重要信息，直接发到手机上。',
    includes: [
      '标准提醒包全部内容',
      '短信提醒 500 条 / 月',
      '不限板块数量',
      '优先推送（比标准版早 2 小时）',
      '可指定接收人（多手机号）',
    ],
    gift: '旗舰版 / 政务版 年付客户免费赠送',
    giftTo: ['sub-flag', 'sub-gov'],
    hit: true,
    topic: 'consult',
  },
];

'''
anchor = "const COACH_PLANS = ["
assert anchor in s
s = s.replace(anchor, alert_plans + anchor, 1)

# ============ ③ 订阅卡渲染：加半年一行 ============
old_rows = '''            <div class="svc-sub-row"><span>月付</span><b>${ui.esc(p.month)} 元</b></div>
            <div class="svc-sub-row"><span>季付</span><b>${ui.esc(p.quarter)} 元</b></div>
            <div class="svc-sub-row year"><span>年付</span><b>${ui.esc(p.year)} 元</b></div>'''
new_rows = '''            <div class="svc-sub-row"><span>月付</span><b>${ui.esc(p.month)} 元</b></div>
            <div class="svc-sub-row"><span>季付</span><b>${ui.esc(p.quarter)} 元</b></div>
            <div class="svc-sub-row"><span>半年付</span><b>${ui.esc(p.half)} 元</b></div>
            <div class="svc-sub-row year"><span>年付</span><b>${ui.esc(p.year)} 元</b></div>'''
assert old_rows in s, 'price rows not found'
s = s.replace(old_rows, new_rows, 1)

# ============ ④ 订阅卡：GEO 赠品条后面加提醒包赠品 ============
old_geo = '''          <div class="svc-sub-geo">🎁 年付赠 ${ui.esc(p.geo)}</div>'''
new_geo = '''          <div class="svc-sub-geo">🎁 年付赠 ${ui.esc(p.geo)}</div>
          <div class="svc-sub-geo svc-sub-geo2">🔔 年付赠 ${ui.esc(
            p.id === 'sub-flag' || p.id === 'sub-gov'
              ? '加强提醒包（含短信）'
              : '标准提醒包（微信 + 邮箱）',
          )}</div>'''
assert old_geo in s, 'geo gift line not found'
s = s.replace(old_geo, new_geo, 1)

# ============ ⑤ 提示文案：年付打折说明补半年 ============
old_sub = '''      按月 / 季 / 年付费，开箱即用，不需要定制开发，3—5 个工作日就能用上。
      年付约 8.3 折（相当于付 10 个月用 12 个月），
      <b>所有年度付费客户另赠 GEO 推广额度</b>（档位越高额度越大，详见每张卡底部）。
      首次接触可先申请 <b>1 周免费体验</b>，觉得合适再签。'''
new_sub = '''      按月付、季付、半年付、年付四种方式，开箱即用，不需要定制开发，3—5 个工作日就能用上。
      季付约 9 折、半年约 8.7 折、年付约 8.3 折。
      <b>年付客户另赠 GEO 推广额度与信息提醒包</b>（档位越高赠得越多，详见每张卡底部）。
      首次接触可先申请 <b>1 周免费体验</b>，觉得合适再签。'''
assert old_sub in s, 'sub desc not found'
s = s.replace(old_sub, new_sub, 1)

# ============ ⑥ 新增「信息提醒包」区块（插在增值服务之前） ============
old_anchor = '''    <div class="svc-section-title">🧩 增值服务（按需加购）</div>'''
new_block = '''    <div class="svc-section-title">🔔 信息提醒包（可单买，年付送）</div>
    <div class="svc-section-sub">
      平台上的信息是流动的——新政策、新招标、新项目、新需求每天都在变。
      提醒包解决的是「<b>不用天天上来刷，有事直接推给你</b>」。
      三种渠道：<b>微信</b>实时、<b>邮箱</b>汇总、<b>短信</b>重要信息。
      订阅年付客户按档位免费赠送，没订阅的也可以单独买。
    </div>

    <div class="svc-alert-grid">
      ${ALERT_PLANS.map(
        (p) => `<div class="svc-alert-card${p.hit ? ' svc-hit' : ''}" id="svc-${ui.esc(p.id)}">
          <div class="svc-alert-head">
            <span class="svc-alert-ico">${p.icon}</span>
            <div>
              <div class="svc-alert-name">${ui.esc(p.name)}</div>
              <div class="svc-alert-tag">${ui.esc(p.tag)}</div>
            </div>
          </div>
          <div class="svc-alert-prices">
            <div class="svc-sub-row"><span>月付</span><b>${ui.esc(p.month)} 元</b></div>
            <div class="svc-sub-row"><span>季付</span><b>${ui.esc(p.quarter)} 元</b></div>
            <div class="svc-sub-row year"><span>年付</span><b>${ui.esc(p.year)} 元</b></div>
          </div>
          <div class="svc-alert-desc">${ui.esc(p.desc)}</div>
          <div class="svc-sub-list">
            ${p.includes.map((x) => `<div class="svc-sub-li"><span class="svc-dot">✓</span>${ui.esc(x)}</div>`).join('')}
          </div>
          <div class="svc-alert-gift">🎁 ${ui.esc(p.gift)}</div>
          <a class="btn btn-primary btn-block mt12"
             href="#/contact-us?topic=${encodeURIComponent(p.topic)}&about=${encodeURIComponent(`我想了解【${p.name}】`)}">
            咨询 / 订购
          </a>
        </div>`,
      ).join('')}
    </div>
    <div class="svc-note" style="margin-top:10px">
      ⚠️ 短信有成本，超出 500 条/月按 0.1 元/条计；微信推送依赖服务号模板消息，
      未关注服务号时自动改走邮箱。提醒内容只做「有变化才推送」，不做每日广告轰炸。
    </div>

    <div class="svc-section-title">🧩 增值服务（按需加购）</div>'''
assert old_anchor in s, 'value-add section anchor not found'
s = s.replace(old_anchor, new_block, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('① 半年付 ② 提醒包两档 ③ 年付赠提醒包 均已加入')
