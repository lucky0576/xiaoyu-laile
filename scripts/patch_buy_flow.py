# -*- coding: utf-8 -*-
"""
1. 订阅卡 GEO 赠品文案：改为「1 年 GEO 推广」
2. 按钮：「咨询 / 申请体验」→「立即购买」
3. 购买弹层：对公转账 + 支付宝/微信对公（即将开通）
4. company.js 加对公账户配置（默认空，空时提示联系客服）
"""
import io

# ============ ① company.js 加对公账户配置 ============
p = 'public/static/company.js'
s = io.open(p, encoding='utf-8').read()

old = """  /** ICP 备案查询地址（工信部官方） */
  icpUrl: 'https://beian.miit.gov.cn/',
};"""
new = """  /** ICP 备案查询地址（工信部官方） */
  icpUrl: 'https://beian.miit.gov.cn/',

  /**
   * 对公收款信息（购买服务时展示）
   *
   * 留空则不展示具体账号，改为提示「请联系客服获取账户信息」。
   * 填了之后前端会自动显示。支付宝 / 微信对公支付待开通后填 enabled。
   */
  payment: {
    /** 对公银行转账 */
    bank: {
      enabled: true,
      bankName: '',        // 开户行，例：中国工商银行杭州滨江支行
      accountName: '杭州硕鱼科技有限公司',
      accountNo: '',       // 对公账号
      note: '转账时请在附言注明「单位名称 + 购买版本」',
    },
    /** 对公支付宝（待开通） */
    alipay: { enabled: false, note: '对公支付宝正在申请中' },
    /** 对公微信支付（待开通） */
    wechat: { enabled: false, note: '对公微信支付正在申请中' },
  },
};"""
assert old in s, 'company ICP anchor not found'
s = s.replace(old, new, 1)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('① company.js 已加 payment 配置')

# ============ ② views-services.js 改文案与按钮 + 购买弹层 ============
p = 'public/static/views-services.js'
s = io.open(p, encoding='utf-8').read()

# --- GEO 赠品统一为「1 年 GEO 推广」 ---
old_geo = '''          <div class="svc-sub-geo">🎁 年付赠 ${ui.esc(p.geo)}</div>'''
new_geo = '''          <div class="svc-sub-geo">🎁 年付赠 1 年 GEO 推广</div>'''
assert old_geo in s, 'geo gift line not found'
s = s.replace(old_geo, new_geo, 1)

# --- 订阅卡按钮：咨询/申请体验 -> 立即购买 ---
old_btn = '''          <a class="btn btn-primary btn-block mt12"
             href="#/contact-us?topic=${encodeURIComponent(p.topic)}&about=${encodeURIComponent(`我想了解【平台订阅·${p.name}】`)}">
            咨询 / 申请体验
          </a>'''
new_btn = '''          <button class="btn btn-primary btn-block mt12" type="button"
                  data-buy="${ui.esc(p.id)}">
            立即购买
          </button>'''
assert old_btn in s, 'subscribe button not found'
s = s.replace(old_btn, new_btn, 1)

# --- 提醒包按钮：咨询/订购 -> 立即购买 ---
old_btn2 = '''          <a class="btn btn-primary btn-block mt12"
             href="#/contact-us?topic=${encodeURIComponent(p.topic)}&about=${encodeURIComponent(`我想了解【${p.name}】`)}">
            咨询 / 订购
          </a>'''
new_btn2 = '''          <button class="btn btn-primary btn-block mt12" type="button"
                  data-buy="${ui.esc(p.id)}">
            立即购买
          </button>'''
assert old_btn2 in s, 'alert button not found'
s = s.replace(old_btn2, new_btn2, 1)

# --- 引入 company.js ---
imp_anchor = "import { withSlogan } from './slogan.js';"
assert imp_anchor in s
s = s.replace(imp_anchor, imp_anchor + "\nimport { COMPANY } from './company.js';", 1)

# --- 购买弹层函数（插在 renderServices 之前） ---
buy_fn = '''/**
 * 购买弹层：展示对公账户，并说明支付宝 / 微信对公支付待开通
 */
function openBuySheet(plans, id) {
  const p = plans.find((x) => x.id === id);
  if (!p) return;

  const pay = COMPANY.payment || {};
  const bank = pay.bank || {};
  const hasBank = bank.enabled && (bank.bankName || bank.accountNo);

  const priceRows = [];
  if (p.month) priceRows.push(['月付', `${p.month} 元`]);
  if (p.quarter) priceRows.push(['季付', `${p.quarter} 元`]);
  if (p.half) priceRows.push(['半年付', `${p.half} 元`]);
  if (p.year) priceRows.push(['年付', `${p.year} 元`]);

  const payHtml = `
    <div class="buy-pay-tabs">
      <div class="buy-pay-item on">
        <span class="buy-pay-ico">🏦</span>
        <div>
          <b>对公银行转账</b>
          <span>企业 / 单位客户，可开增值税发票</span>
        </div>
      </div>
      <div class="buy-pay-item off">
        <span class="buy-pay-ico">💙</span>
        <div>
          <b>支付宝对公</b>
          <span>${ui.esc(pay.alipay?.note || '待开通')}</span>
        </div>
      </div>
      <div class="buy-pay-item off">
        <span class="buy-pay-ico">💚</span>
        <div>
          <b>微信对公支付</b>
          <span>${ui.esc(pay.wechat?.note || '待开通')}</span>
        </div>
      </div>
    </div>
    ${
      hasBank
        ? `<div class="buy-bank">
             <div class="buy-bank-row"><span>户名</span><b>${ui.esc(bank.accountName || COMPANY.name)}</b></div>
             <div class="buy-bank-row"><span>开户行</span><b>${ui.esc(bank.bankName)}</b></div>
             <div class="buy-bank-row"><span>账号</span><b class="buy-monos">${ui.esc(bank.accountNo)}</b></div>
             <div class="buy-bank-note">${ui.esc(bank.note || '')}</div>
           </div>`
        : `<div class="buy-bank buy-bank-empty">
             对公账户信息请联系客服获取：
             <b>${ui.esc(COMPANY.contact.phonePretty || COMPANY.contact.phone)}</b>
             （支付宝 / 微信对公支付开通后会自动显示在这里）
           </div>`
    }
  `;

  ui.openSheet({
    title: `购买：${p.name}`,
    className: 'sheet-lg',
    content: `
      <div class="buy-wrap">
        <div class="buy-head">
          <div class="buy-name">${p.icon || ''} ${ui.esc(p.name)}</div>
          <div class="buy-tag">${ui.esc(p.tag || '')}</div>
        </div>

        <div class="buy-prices">
          ${priceRows.map(([k, v]) => `<div class="buy-price-row"><span>${ui.esc(k)}</span><b>${ui.esc(v)}</b></div>`).join('')}
        </div>

        <div class="buy-sec-t">选择周期后按下方方式付款</div>
        ${payHtml}

        <div class="buy-sec-t">购买流程</div>
        <div class="buy-flow">
          <div>1. 选择版本与周期，确认金额</div>
          <div>2. 对公转账（附言注明单位与版本）</div>
          <div>3. 转账凭证发客服微信 / 邮箱</div>
          <div>4. 1 个工作日内开通账号并开发票</div>
        </div>

        <div class="buy-contact">
          客服电话 / 微信：<b>${ui.esc(COMPANY.contact.phonePretty || COMPANY.contact.phone)}</b><br>
          邮箱：<b>${ui.esc(COMPANY.contact.email)}</b>
        </div>
      </div>`,
  });
}

'''
anchor = "export function renderServices(ctx) {"
assert anchor in s
s = s.replace(anchor, buy_fn + anchor, 1)

# --- 在 renderServices 末尾绑定购买点击（找到 return 之前） ---
old_ret = """  return {
    title: '企业服务',
    content: html,
    showBack: true,"""
new_ret = """  /* 绑定「立即购买」 */
  ctx && typeof ctx.onMount === 'function';
  const allPlans = [...SUB_PLANS, ...ALERT_PLANS];
  setTimeout(() => {
    document.querySelectorAll('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () => openBuySheet(allPlans, btn.dataset.buy));
    });
  }, 0);

  return {
    title: '企业服务',
    content: html,
    showBack: true,"""
assert old_ret in s, 'return block not found'
s = s.replace(old_ret, new_ret, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('② views-services.js 已改文案 + 购买弹层')
