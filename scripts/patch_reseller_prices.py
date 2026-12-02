# -*- coding: utf-8 -*-
"""企业服务页新增「服务商拿货价（渠道专享）」区块"""
import io

p = 'public/static/views-services.js'
s = io.open(p, encoding='utf-8').read()

# ============ ① 数据 ============
data = '''/**
 * 服务商拿货价（渠道专享）
 *
 * 服务商 = 能干活的公司（渠道商、代理、集成商…），
 * 从平台按折扣拿货，再自行定价卖给终端客户，差价即利润。
 * 折扣按拿货周期递增：周期越长折扣越低。
 */
const RESELLER_PRICES = [
  {
    id: 'rs-brainco',
    icon: '🧠',
    name: '强脑科技（BrainCo）',
    note: '脑机接口、专注力训练等产品线',
    m3: '95 折',
    m6: '9 折',
    y1: '8.5 折',
    topic: 'agency',
  },
  {
    id: 'rs-geo',
    icon: '🤖',
    name: 'GEO 推广',
    note: '生成式引擎优化，让 AI 回答时优先推荐客户品牌',
    m3: '8 折',
    m6: '7 折',
    y1: '6 折',
    hit: true,
    topic: 'agency',
  },
];

'''
anchor = "const COACH_PLANS = ["
assert anchor in s
s = s.replace(anchor, data + anchor, 1)

# ============ ② 渲染区块（插在「大额合作」之后、服务流程之前）============
old = '''    <div class="card card-pad mt12">
      <div class="strong mb8">📋 服务流程</div>'''
new = '''    <div class="svc-section-title">🤝 服务商拿货价（渠道专享）</div>
    <div class="svc-section-sub">
      仅对<b>签约服务商</b>开放。签约后按以下折扣从平台拿货，
      再自行定价卖给终端客户，差价即你的利润。
      拿货周期越长，折扣越低。
    </div>

    <div class="svc-rs-grid">
      ${RESELLER_PRICES.map(
        (p) => `<div class="svc-rs-card${p.hit ? ' svc-hit' : ''}" id="svc-${ui.esc(p.id)}">
          <div class="svc-rs-head">
            <span class="svc-rs-ico">${p.icon}</span>
            <div>
              <div class="svc-rs-name">${ui.esc(p.name)}</div>
              <div class="svc-rs-note">${ui.esc(p.note)}</div>
            </div>
          </div>
          <div class="svc-rs-prices">
            <div class="svc-rs-col"><span>3 个月</span><b>${ui.esc(p.m3)}</b></div>
            <div class="svc-rs-col"><span>6 个月</span><b>${ui.esc(p.m6)}</b></div>
            <div class="svc-rs-col year"><span>1 年</span><b>${ui.esc(p.y1)}</b></div>
          </div>
          <a class="btn btn-primary btn-block mt12"
             href="#/contact-us?topic=${encodeURIComponent(p.topic)}&about=${encodeURIComponent(`我想申请成为服务商，拿【${p.name}】的货`)}">
            申请成为服务商
          </a>
        </div>`,
      ).join('')}
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb8">📌 服务商拿货规则</div>
      <div class="small muted" style="line-height:1.95">
        · <b>准入</b>：签约服务商 + 完成资质审核（营业执照、过往案例）<br>
        · <b>折扣</b>：按拿货周期计算，周期越长折扣越低；续约按新周期重算<br>
        · <b>结算</b>：对公转账，先款后货；一次性拿货可开增值税发票<br>
        · <b>区域</b>：签约区域内的客户线索优先分配给你<br>
        · <b>价格保护</b>：终端零售价由平台统一发布，服务商不得低于该价格销售<br>
        · <b>退出</b>：合作期满未续约，已售客户的售后由平台承接
      </div>
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb8">📋 服务流程</div>'''
assert old in s, 'service flow card not found'
s = s.replace(old, new, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('views-services.js 已加服务商拿货价区块')

# ============ ③ 样式 ============
p = 'public/static/styles.css'
s = io.open(p, encoding='utf-8').read()

if '.svc-rs-grid' in s:
    print('样式已存在')
    raise SystemExit(0)

css = '''

/* ==================================================================
   服务商拿货价
   ================================================================== */
.svc-rs-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
  margin-bottom: 10px;
}
@media (min-width: 720px) {
  .svc-rs-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

.svc-rs-card {
  position: relative;
  background: #fff;
  border: 1px solid #e5e9f0;
  border-radius: 14px;
  padding: 16px;
}
.svc-rs-card.svc-hit {
  border-color: #0b74ff;
  box-shadow: 0 6px 22px rgba(11, 116, 255, .12);
}
.svc-rs-head { display: flex; align-items: flex-start; gap: 10px; }
.svc-rs-ico { font-size: 21px; line-height: 1.2; flex: none; }
.svc-rs-name { font-weight: 800; font-size: 15.5px; color: #1d1d1f; }
.svc-rs-note { margin-top: 4px; font-size: 11.5px; color: #8a94a6; line-height: 1.55; }

.svc-rs-prices {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1px;
  margin-top: 12px;
  border-radius: 10px;
  overflow: hidden;
  background: #e5e9f0;
}
.svc-rs-col {
  background: #f8fafc;
  padding: 10px 8px;
  text-align: center;
}
.svc-rs-col span {
  display: block;
  font-size: 11px;
  color: #8a94a6;
  margin-bottom: 4px;
}
.svc-rs-col b {
  display: block;
  font-size: 17px;
  font-weight: 800;
  color: #1d1d1f;
}
.svc-rs-col.year { background: #fff7ed; }
.svc-rs-col.year b { color: #c2410c; font-size: 20px; }
'''

s = s.rstrip() + css
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('styles.css 已加服务商拿货价样式')
