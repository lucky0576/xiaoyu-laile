# -*- coding: utf-8 -*-
"""#/services 平台订阅区块的样式"""
import io

p = 'public/static/styles.css'
s = io.open(p, encoding='utf-8').read()

if '.svc-sub-grid' in s:
    print('样式已存在，跳过')
    raise SystemExit(0)

css = '''

/* ==================================================================
   平台订阅（#/services 顶部区块）
   ================================================================== */
.svc-trial {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  background: linear-gradient(135deg, #fff7ed, #ffedd5);
  border: 1px solid #fed7aa;
  border-radius: 12px;
  padding: 13px 16px;
  margin-bottom: 14px;
}
.svc-trial-ico { font-size: 20px; line-height: 1.2; flex: none; }
.svc-trial-txt {
  font-size: 12.5px;
  line-height: 1.75;
  color: #7c4a12;
}
.svc-trial-txt b { color: #c2410c; }

.svc-sub-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
  margin-bottom: 6px;
}
@media (min-width: 640px) {
  .svc-sub-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (min-width: 1040px) {
  .svc-sub-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}

.svc-sub-card {
  position: relative;
  background: #fff;
  border: 1px solid #e5e9f0;
  border-radius: 14px;
  padding: 16px 14px 14px;
  display: flex;
  flex-direction: column;
}
.svc-sub-card.svc-hit {
  border-color: #0b74ff;
  box-shadow: 0 6px 22px rgba(11, 116, 255, .13);
}
.svc-sub-badge {
  position: absolute;
  top: -9px;
  left: 14px;
  background: #0b74ff;
  color: #fff;
  font-size: 10.5px;
  font-weight: 700;
  padding: 2px 10px;
  border-radius: 100px;
  letter-spacing: .3px;
}
.svc-sub-head { display: flex; align-items: flex-start; gap: 8px; }
.svc-sub-ico { font-size: 19px; line-height: 1.2; flex: none; }
.svc-sub-name { font-weight: 800; font-size: 15.5px; color: #1d1d1f; }
.svc-sub-tag { margin-top: 3px; font-size: 11px; color: #8a94a6; line-height: 1.45; }

.svc-sub-prices {
  margin-top: 12px;
  padding: 10px 12px;
  background: #f8fafc;
  border-radius: 10px;
}
.svc-sub-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 12px;
  color: #64748b;
  padding: 2px 0;
}
.svc-sub-row b { font-size: 13.5px; font-weight: 700; color: #1d1d1f; }
.svc-sub-row.year { margin-top: 3px; padding-top: 6px; border-top: 1px dashed #e2e8f0; }
.svc-sub-row.year b { font-size: 20px; color: #c2410c; letter-spacing: -.2px; }
.svc-sub-eq { margin-top: 3px; font-size: 10.5px; color: #98a3b3; text-align: right; }

.svc-sub-desc { margin-top: 10px; font-size: 12px; line-height: 1.65; color: #475569; }
.svc-sub-list { margin-top: 9px; flex: 1; }
.svc-sub-li {
  display: flex;
  gap: 6px;
  font-size: 11.5px;
  line-height: 1.8;
  color: #475569;
}
.svc-sub-geo {
  margin-top: 10px;
  padding: 8px 10px;
  border-radius: 9px;
  background: #f0f9ff;
  border: 1px solid #dbeafe;
  color: #0b6bb5;
  font-size: 11px;
  line-height: 1.6;
}
'''

s = s.rstrip() + css
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('styles.css 已追加订阅区块样式')
