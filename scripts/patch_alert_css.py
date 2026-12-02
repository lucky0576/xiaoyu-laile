# -*- coding: utf-8 -*-
"""信息提醒包样式 + 第二个赠品条配色"""
import io

p = 'public/static/styles.css'
s = io.open(p, encoding='utf-8').read()

if '.svc-alert-grid' in s:
    print('样式已存在，跳过')
    raise SystemExit(0)

css = '''

/* 订阅卡上的第二条赠品（提醒包），用不同色区分 */
.svc-sub-geo2 {
  background: #f5f3ff;
  border-color: #ddd6fe;
  color: #6d28d9;
  margin-top: 6px;
}

/* ==================================================================
   信息提醒包
   ================================================================== */
.svc-alert-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
  margin-bottom: 6px;
}
@media (min-width: 720px) {
  .svc-alert-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

.svc-alert-card {
  position: relative;
  background: #fff;
  border: 1px solid #e5e9f0;
  border-radius: 14px;
  padding: 16px 16px 14px;
  display: flex;
  flex-direction: column;
}
.svc-alert-card.svc-hit {
  border-color: #0b74ff;
  box-shadow: 0 6px 22px rgba(11, 116, 255, .13);
}
.svc-alert-head { display: flex; align-items: flex-start; gap: 9px; }
.svc-alert-ico { font-size: 20px; line-height: 1.2; flex: none; }
.svc-alert-name { font-weight: 800; font-size: 15.5px; color: #1d1d1f; }
.svc-alert-tag { margin-top: 3px; font-size: 11.5px; color: #8a94a6; }

.svc-alert-prices {
  margin-top: 12px;
  padding: 10px 12px;
  background: #f8fafc;
  border-radius: 10px;
}
.svc-alert-desc { margin-top: 10px; font-size: 12px; line-height: 1.65; color: #475569; }
.svc-alert-gift {
  margin-top: 10px;
  padding: 8px 11px;
  border-radius: 9px;
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
  color: #15803d;
  font-size: 11.5px;
  line-height: 1.6;
  font-weight: 600;
}
'''

s = s.rstrip() + css
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('styles.css 已追提醒包样式')
