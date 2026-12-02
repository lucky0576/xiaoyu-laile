# -*- coding: utf-8 -*-
"""周期切换器 + 价格项显隐样式"""
import io

p = 'public/static/styles.css'
s = io.open(p, encoding='utf-8').read()

if '.svc-period' in s:
    print('样式已存在，跳过')
    raise SystemExit(0)

css = '''

/* ==================================================================
   计费周期切换器
   ================================================================== */
.svc-period {
  display: flex;
  gap: 6px;
  padding: 5px;
  background: #f1f5f9;
  border-radius: 12px;
  margin-bottom: 14px;
}
.svc-period button {
  flex: 1;
  border: 0;
  background: transparent;
  border-radius: 9px;
  padding: 9px 6px;
  font-size: 12.5px;
  font-weight: 600;
  color: #64748b;
  cursor: pointer;
  line-height: 1.3;
  transition: background .15s, color .15s, box-shadow .15s;
}
.svc-period button em {
  display: block;
  font-style: normal;
  font-size: 10px;
  font-weight: 700;
  color: #0e8f7a;
  margin-top: 2px;
}
.svc-period button.on {
  background: #fff;
  color: #0b74ff;
  box-shadow: 0 2px 8px rgba(15, 23, 42, .1);
}
.svc-period button.on em { color: #c2410c; }

/* 价格项：只显示当前选中周期 */
.svc-sub-prices, .svc-alert-prices { position: relative; }
.svc-pitem { display: none; }
.svc-pitem.on { display: block; }
.svc-plabel {
  display: block;
  font-size: 11px;
  color: #8a94a6;
  margin-bottom: 2px;
}
.svc-pitem b {
  display: block;
  font-size: 24px;
  font-weight: 800;
  color: #c2410c;
  letter-spacing: -.3px;
}
.svc-alert-prices .svc-pitem b { font-size: 22px; }
.svc-psave {
  display: inline-block;
  margin-top: 4px;
  font-size: 10.5px;
  font-weight: 700;
  color: #0e8f7a;
  background: #ecfdf5;
  border-radius: 100px;
  padding: 1px 8px;
}

/* 购买弹层里选中的周期 */
.buy-price-row.on {
  background: #eff6ff;
  border-radius: 8px;
  padding: 6px 8px;
  margin: -2px -4px;
}
.buy-price-row.on span { color: #0b74ff; font-weight: 700; }
.buy-price-row.on b { color: #0b74ff; }
'''

s = s.rstrip() + css
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('周期切换器样式已加')
