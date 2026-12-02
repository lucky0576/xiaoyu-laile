# -*- coding: utf-8 -*-
"""
订阅 / 提醒包改为「可选计费周期」：
1. 顶部加周期切换器（月付 / 季付 / 半年付 / 年付），默认年付
2. 卡片只显示当前选中周期的价格，其余隐藏
3. 购买弹层带上选中的周期
4. 提醒包补半年价，与订阅对齐
"""
import io

p = 'public/static/views-services.js'
s = io.open(p, encoding='utf-8').read()

# ============ ① 提醒包补半年价 ============
s = s.replace("""    month: '199',
    quarter: '549',
    year: '1,980',""",
"""    month: '199',
    quarter: '549',
    half: '1,020',
    year: '1,980',""", 1)

s = s.replace("""    month: '499',
    quarter: '1,349',
    year: '4,980',""",
"""    month: '499',
    quarter: '1,349',
    half: '2,560',
    year: '4,980',""", 1)

# ============ ② 模块级当前周期 ============
anchor = "/**\n * 服务商拿货价（渠道专享）"
assert anchor in s
s = s.replace(anchor, "/** 当前选中的计费周期（月/季/半年/年），模块级共享 */\nlet CUR_PERIOD = 'year';\n\n" + anchor, 1)

# ============ ③ 周期切换器（插在免费体验横幅之后）============
old_banner_end = """    </div>

    <div class="svc-sub-grid">"""
new_banner_end = """    </div>

    <div class="svc-period" id="svc-period">
      <button type="button" data-p="month">月付</button>
      <button type="button" data-p="quarter">季付<em>省 9%</em></button>
      <button type="button" data-p="half">半年付<em>省 12%</em></button>
      <button type="button" data-p="year" class="on">年付<em>省 17%</em></button>
    </div>

    <div class="svc-sub-grid">"""
assert old_banner_end in s, 'banner end not found'
s = s.replace(old_banner_end, new_banner_end, 1)

# ============ ④ 订阅卡价格：改成按周期显隐 ============
old_sub_prices = """          <div class="svc-sub-prices">
            <div class="svc-sub-row"><span>月付</span><b>${ui.esc(p.month)} 元</b></div>
            <div class="svc-sub-row"><span>季付</span><b>${ui.esc(p.quarter)} 元</b></div>
            <div class="svc-sub-row"><span>半年付</span><b>${ui.esc(p.half)} 元</b></div>
            <div class="svc-sub-row year"><span>年付</span><b>${ui.esc(p.year)} 元</b></div>
            <div class="svc-sub-eq">${ui.esc(p.yearEq)}</div>
          </div>"""
new_sub_prices = """          <div class="svc-sub-prices">
            <div class="svc-pitem" data-p="month">
              <span class="svc-plabel">月付</span>
              <b>${ui.esc(p.month)} 元</b>
            </div>
            <div class="svc-pitem" data-p="quarter">
              <span class="svc-plabel">季付</span>
              <b>${ui.esc(p.quarter)} 元</b>
              <span class="svc-psave">比月付省 9%</span>
            </div>
            <div class="svc-pitem" data-p="half">
              <span class="svc-plabel">半年付</span>
              <b>${ui.esc(p.half)} 元</b>
              <span class="svc-psave">比月付省 12%</span>
            </div>
            <div class="svc-pitem" data-p="year">
              <span class="svc-plabel">年付</span>
              <b>${ui.esc(p.year)} 元</b>
              <span class="svc-psave">比月付省 17%</span>
            </div>
            <div class="svc-sub-eq">${ui.esc(p.yearEq)}</div>
          </div>"""
assert old_sub_prices in s, 'sub prices block not found'
s = s.replace(old_sub_prices, new_sub_prices, 1)

# ============ ⑤ 提醒包价格：同样按周期显隐 ============
old_alert_prices = """          <div class="svc-alert-prices">
            <div class="svc-sub-row"><span>月付</span><b>${ui.esc(p.month)} 元</b></div>
            <div class="svc-sub-row"><span>季付</span><b>${ui.esc(p.quarter)} 元</b></div>
            <div class="svc-sub-row year"><span>年付</span><b>${ui.esc(p.year)} 元</b></div>
          </div>"""
new_alert_prices = """          <div class="svc-alert-prices">
            <div class="svc-pitem" data-p="month">
              <span class="svc-plabel">月付</span><b>${ui.esc(p.month)} 元</b>
            </div>
            <div class="svc-pitem" data-p="quarter">
              <span class="svc-plabel">季付</span><b>${ui.esc(p.quarter)} 元</b>
              <span class="svc-psave">省 9%</span>
            </div>
            <div class="svc-pitem" data-p="half">
              <span class="svc-plabel">半年付</span><b>${ui.esc(p.half)} 元</b>
              <span class="svc-psave">省 12%</span>
            </div>
            <div class="svc-pitem" data-p="year">
              <span class="svc-plabel">年付</span><b>${ui.esc(p.year)} 元</b>
              <span class="svc-psave">省 17%</span>
            </div>
          </div>"""
assert old_alert_prices in s, 'alert prices block not found'
s = s.replace(old_alert_prices, new_alert_prices, 1)

# ============ ⑥ 购买弹层接收周期 ============
old_sig = "function openBuySheet(plans, id) {"
new_sig = "function openBuySheet(plans, id, period) {"
assert old_sig in s
s = s.replace(old_sig, new_sig, 1)

old_pr = """  const priceRows = [];
  if (p.month) priceRows.push(['月付', `${p.month} 元`]);
  if (p.quarter) priceRows.push(['季付', `${p.quarter} 元`]);
  if (p.half) priceRows.push(['半年付', `${p.half} 元`]);
  if (p.year) priceRows.push(['年付', `${p.year} 元`]);"""
new_pr = """  const curP = period || CUR_PERIOD || 'year';
  const P_LABEL = { month: '月付', quarter: '季付', half: '半年付', year: '年付' };
  const priceRows = [];
  if (p.month) priceRows.push(['month', '月付', `${p.month} 元`]);
  if (p.quarter) priceRows.push(['quarter', '季付', `${p.quarter} 元`]);
  if (p.half) priceRows.push(['half', '半年付', `${p.half} 元`]);
  if (p.year) priceRows.push(['year', '年付', `${p.year} 元`]);"""
assert old_pr in s, 'priceRows not found'
s = s.replace(old_pr, new_pr, 1)

old_price_html = """        <div class="buy-prices">
          ${priceRows.map(([k, v]) => `<div class="buy-price-row"><span>${ui.esc(k)}</span><b>${ui.esc(v)}</b></div>`).join('')}
        </div>

        <div class="buy-sec-t">选择周期后按下方方式付款</div>"""
new_price_html = """        <div class="buy-prices">
          ${priceRows
            .map(
              ([pk, k, v]) => `<div class="buy-price-row${pk === curP ? ' on' : ''}">
                <span>${ui.esc(k)}${pk === curP ? ' · 已选' : ''}</span>
                <b>${ui.esc(v)}</b>
              </div>`,
            )
            .join('')}
        </div>

        <div class="buy-sec-t">
          当前选择：<b>${ui.esc(P_LABEL[curP] || curP)}</b>
          —— 在页面上切换周期可改，或直接告诉我们
        </div>"""
assert old_price_html in s, 'buy price html not found'
s = s.replace(old_price_html, new_price_html, 1)

# ============ ⑦ 绑定周期切换 + 购买时传周期 ============
old_bind = """    document.querySelectorAll('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () => openBuySheet(allPlans, btn.dataset.buy));
    });"""
new_bind = """    /* 周期切换 */
    const pbar = document.getElementById('svc-period');
    const applyPeriod = (pv) => {
      CUR_PERIOD = pv;
      document.querySelectorAll('.svc-pitem').forEach((el) => {
        el.classList.toggle('on', el.dataset.p === pv);
      });
      document.querySelectorAll('.svc-sub-eq').forEach((el) => {
        el.style.display = pv === 'year' ? '' : 'none';
      });
      if (pbar) {
        pbar.querySelectorAll('button').forEach((b) => {
          b.classList.toggle('on', b.dataset.p === pv);
        });
      }
    };
    if (pbar) {
      pbar.querySelectorAll('button').forEach((b) => {
        b.addEventListener('click', () => applyPeriod(b.dataset.p));
      });
    }
    applyPeriod(CUR_PERIOD);

    document.querySelectorAll('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () =>
        openBuySheet(allPlans, btn.dataset.buy, CUR_PERIOD),
      );
    });"""
assert old_bind in s, 'buy bind not found'
s = s.replace(old_bind, new_bind, 1)

# ============ ⑧ 深链也带周期 ============
old_deep = """    const autoBuy = new URLSearchParams(location.search).get('buy');
    if (autoBuy) openBuySheet(allPlans, autoBuy);"""
new_deep = """    const autoBuy = new URLSearchParams(location.search).get('buy');
    if (autoBuy) openBuySheet(allPlans, autoBuy, CUR_PERIOD);"""
assert old_deep in s, 'deep link not found'
s = s.replace(old_deep, new_deep, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('周期切换已加（默认年付）')
