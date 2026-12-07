# -*- coding: utf-8 -*-
"""
给 12 月版 BP 增加两页：财务预测（3 年）+ 退出机制

插入位置：第 17 页「大厂供应商入库」之后、「一页速览」之前
  18 财务预测
  19 退出机制
  20 一页速览（原 18）
  21 结尾（原 19）

数字口径（全部为预测，页面底部有免责声明）：
  收入 2027 600 万 → 2028 2,400 万 → 2029 6,000 万
  净利 2027 −148 万 → 2028 284 万 → 2029 1,400 万
  收入结构按五条线拆：企业服务 / GEO / 培训分成 / 城市合伙人 / 撮合佣金
"""
import io

P = 'scripts/make_bp_2026_12.py'
s = io.open(P, encoding='utf-8').read()

TWO_PAGES = '''
# ================= 18 财务预测（三年） =================
s = light_slide('财务预测：三年，从验证到规模', 'FINANCIALS  /  2027 — 2029', 18,
                '基于当前业务模型的预测：2027 为投入年，2028 转正，2029 进入规模利润期。')

fin_rows = [
    ('营业收入', '600 万', '2,400 万', '6,000 万', True),
    ('  企业服务', '400 万', '1,600 万', '4,000 万', False),
    ('  GEO 推广', '90 万', '300 万', '800 万', False),
    ('  培训分成', '60 万', '240 万', '600 万', False),
    ('  城市合伙人 + 撮合', '50 万', '260 万', '600 万', False),
    ('毛利率', '62%', '66%', '70%', False),
    ('期间费用', '520 万', '1,300 万', '2,800 万', False),
    ('净利润', '-148 万', '284 万', '1,400 万', True),
    ('付费企业客户', '80 家', '300 家', '700 家', False),
]
# 表头
add_rect(s, 0.72, 1.9, 11.88, 0.4, NAVY, None, True)
add_text(s, '项目', 0.95, 1.97, 3.0, 0.26, 10, WHITE, True)
for i, yr in enumerate(['2027 年', '2028 年', '2029 年']):
    add_text(s, yr, 4.15 + i * 2.89, 1.97, 2.7, 0.26, 10, WHITE, True)
y = 2.38
for name, a, b, c, strong in fin_rows:
    bg = PALE if strong else None
    if bg:
        add_rect(s, 0.72, y, 11.88, 0.42, bg, None, True)
    col = NAVY if strong else GRAY
    add_text(s, name, 0.95, y + 0.075, 3.0, 0.28, 10 if strong else 9.2, col, strong)
    for i, v in enumerate([a, b, c]):
        add_text(s, v, 4.15 + i * 2.89, y + 0.075, 2.7, 0.28,
                 10.5 if strong else 9.2, BLUE if strong else DARK, strong)
    y += 0.47
add_text(s, '假设：客单价 5—7 万 / 家；GEO 单均价 1.5 万；培训按学费 30% 分成；'
            '合伙人 10—15 万 / 城市 / 年；撮合佣金按成交额 3%—5%。',
         0.72, 6.55, 11.88, 0.28, 8.4, GRAY)
add_text(s, '以上为基于当前业务模型的测算，不构成收益承诺。', 0.72, 6.86, 8.0, 0.24, 7.8, GOLD_D, True)

# ================= 19 退出机制 =================
s = light_slide('退出机制：四条路径', 'EXIT  /  路径与时间窗', 19,
                '以并购与老股转让为现实路径，IPO 为上行情景；退出窗口 5—7 年。')
exits = [
    ('01', '并购退出', '最现实', [
        '产业互联网平台 / 招投标服务商收购',
        '上市公司产业链整合，看中真实项目库',
        '地方国资平台并购，承接数据与区域网络',
    ]),
    ('02', '老股转让', '中期', [
        'A / B 轮新投资方受让老股',
        '老股按新一轮估值折价成交',
        '无需等到上市，流动性较好',
    ]),
    ('03', 'IPO', '上行情景', [
        '科创板 / 创业板 / 北交所',
        '需连续盈利与合规经营记录',
        '预计窗口 5—7 年',
    ]),
    ('04', '股权回购', '保底条款', [
        '约定年限未达上市条件时触发',
        '创始团队按约定利率回购',
        '写入投资协议，保护本金安全',
    ]),
]
for i, (num, title, tag, items) in enumerate(exits):
    col, row = i % 2, i // 2
    x = 0.72 + col * 6.1
    y = 1.9 + row * 2.35
    add_rect(s, x, y, 5.85, 2.15, LIGHT, None, True)
    add_rect(s, x, y, 0.06, 2.15, BLUE)
    add_circle(s, x + 0.28, y + 0.22, 0.4, BLUE)
    add_text(s, num, x + 0.28, y + 0.27, 0.4, 0.24, 9, WHITE, True, align=PP_ALIGN.CENTER)
    add_text(s, title, x + 0.82, y + 0.24, 2.6, 0.3, 14, NAVY, True)
    add_rect(s, x + 4.6, y + 0.26, 1.0, 0.28, PALE, None, True)
    add_text(s, tag, x + 4.6, y + 0.295, 1.0, 0.22, 7.6, BLUE, True, align=PP_ALIGN.CENTER)
    yy = y + 0.78
    for it in items:
        add_text(s, '· ' + it, x + 0.3, yy, 5.3, 0.3, 8.4, GRAY, line_spacing=1.2)
        yy += 0.42
add_rect(s, 0.72, 6.62, 11.88, 0.48, PALE, None, True)
add_text(s, '回报测算：天使轮 300 万对应投前估值 2,000—3,000 万；'
            '若 2029 年净利 1,400 万、按 15—20 倍市盈率，对应估值 2.1—2.8 亿。',
         0.95, 6.72, 11.5, 0.28, 8.4, NAVY, True)
add_text(s, '测算不构成收益承诺，实际退出价格取决于届时的市场与交易条件。',
         0.72, 7.14, 8.0, 0.22, 7.4, GOLD_D, True)

'''

anchor = '# ================= 18 一页速览 ================='
assert anchor in s, '速览 anchor not found'
s = s.replace(anchor, TWO_PAGES + anchor, 1)

# 速览 18 → 20
s = s.replace("s = light_slide('一页看懂小鱼来了', 'SUMMARY  /  路演速览', 18,",
              "s = light_slide('一页看懂小鱼来了', 'SUMMARY  /  路演速览', 20,", 1)
# 结尾 19 → 21
s = s.replace('\npage_no(s, 19)\n\nprs.save(OUT)', '\npage_no(s, 21)\n\nprs.save(OUT)', 1)
# 总页数
s = s.replace('TOTAL = 19', 'TOTAL = 21', 1)
# 文档串
s = s.replace('"""小鱼来了 · 商业计划书（19 页 · 2026.12 版）',
              '"""小鱼来了 · 商业计划书（21 页 · 2026.12 版）', 1)
s = s.replace('  · 新增 1 页速览（融资与诉求）',
              '  · 新增 1 页速览（融资与诉求）\n  · 新增 2 页：财务预测（3 年）/ 退出机制', 1)

io.open(P, 'w', encoding='utf-8', newline='').write(s)
print('  已插入两页，TOTAL 21')
for k in ['TOTAL = 21', "'FINANCIALS", "'EXIT", "路演速览', 20", 'page_no(s, 21)']:
    print(f'    {k:26s} {"OK" if k in s else "MISSING"}')
