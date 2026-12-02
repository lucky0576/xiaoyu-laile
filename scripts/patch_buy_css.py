# -*- coding: utf-8 -*-
"""购买弹层样式 + 清理无效语句"""
import io

# ① 清掉无效语句
p = 'public/static/views-services.js'
s = io.open(p, encoding='utf-8').read()
s = s.replace("  /* 绑定「立即购买」 */\n  ctx && typeof ctx.onMount === 'function';\n  const allPlans",
              "  /* 绑定「立即购买」 */\n  const allPlans", 1)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('① 已清理无效语句')

# ② 加样式
p = 'public/static/styles.css'
s = io.open(p, encoding='utf-8').read()

if '.buy-wrap' in s:
    print('② 样式已存在，跳过')
    raise SystemExit(0)

css = '''

/* ==================================================================
   购买弹层
   ================================================================== */
.buy-wrap { padding: 2px 0 6px; }
.buy-head { margin-bottom: 12px; }
.buy-name { font-size: 18px; font-weight: 800; color: #1d1d1f; }
.buy-tag { margin-top: 4px; font-size: 12px; color: #8a94a6; }

.buy-prices {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 8px;
  padding: 12px;
  background: #f8fafc;
  border-radius: 12px;
}
.buy-price-row {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 11.5px;
  color: #64748b;
}
.buy-price-row b { font-size: 16px; font-weight: 800; color: #c2410c; }

.buy-sec-t {
  margin: 16px 0 8px;
  font-size: 12.5px;
  font-weight: 700;
  color: #1d1d1f;
}

.buy-pay-tabs { display: flex; flex-direction: column; gap: 8px; }
.buy-pay-item {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 10px 12px;
  border: 1px solid #e5e9f0;
  border-radius: 10px;
  background: #fff;
}
.buy-pay-item.on { border-color: #0b74ff; background: #f5f9ff; }
.buy-pay-item.off { opacity: .55; }
.buy-pay-ico { font-size: 17px; line-height: 1.3; flex: none; }
.buy-pay-item b { display: block; font-size: 13px; color: #1d1d1f; }
.buy-pay-item span { display: block; font-size: 11px; color: #8a94a6; margin-top: 2px; line-height: 1.5; }

.buy-bank {
  margin-top: 10px;
  padding: 12px 14px;
  border-radius: 10px;
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
}
.buy-bank-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 12.5px;
  color: #166534;
  padding: 3px 0;
}
.buy-bank-row b { color: #14532d; word-break: break-all; text-align: right; }
.buy-monos { font-family: ui-monospace, Menlo, Consolas, monospace; letter-spacing: .3px; }
.buy-bank-note { margin-top: 6px; font-size: 11px; color: #15803d; line-height: 1.6; }
.buy-bank-empty {
  margin-top: 10px;
  padding: 12px 14px;
  border-radius: 10px;
  background: #fff7ed;
  border: 1px solid #fed7aa;
  font-size: 12.5px;
  color: #9a3412;
  line-height: 1.75;
}

.buy-flow {
  font-size: 12.5px;
  line-height: 2;
  color: #475569;
  padding-left: 2px;
}
.buy-contact {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px dashed #e2e8f0;
  font-size: 12.5px;
  line-height: 1.9;
  color: #475569;
}
.buy-contact b { color: #1d1d1f; }
'''

s = s.rstrip() + css
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('② buy-* 样式已追加')
