# -*- coding: utf-8 -*-
"""重排落款：联系方式在前，署名与日期相邻，公章下压两行"""
import io

p = 'scripts/make_lishui_application.py'
s = io.open(p, encoding='utf-8').read()

# ============ ① 正文落款 ============
old = """sig_lines = [
    '申请单位（盖章）：杭州硕鱼科技有限公司',
    '法定代表人（签字）：卢云',
    '联系人：卢云',
    '电话：134 5669 3544',
    '邮箱：service@xiaoyulaile.online',
    '平台：https://xiaoyulaile.online',
    '日期：2026 年 12 月    日',
]
_sig_anchor = None
for _i, _line in enumerate(sig_lines):
    _p = para(doc, _line, size=11, color=INK, align=WD_ALIGN_PARAGRAPH.RIGHT,
              after=5 if _i < len(sig_lines) - 1 else 2)
    if _i == 0:
        _sig_anchor = _p

add_seal_on(_sig_anchor, width_cm=4.2, x_cm=10.2, y_cm=-1.0)"""

new = """# 联系方式在上
for _line in ['联系人：卢云',
              '电话：134 5669 3544',
              '邮箱：service@xiaoyulaile.online',
              '平台：https://xiaoyulaile.online']:
    para(doc, _line, size=11, color=INK, align=WD_ALIGN_PARAGRAPH.RIGHT, after=5)

para(doc, '', after=6)

# 署名与成文日期相邻（公文规范：印章下压署名与日期）
_sig_anchor = para(doc, '杭州硕鱼科技有限公司（盖章）', size=11, color=INK,
                   align=WD_ALIGN_PARAGRAPH.RIGHT, after=5)
para(doc, '法定代表人（签字）：卢云', size=11, color=INK,
     align=WD_ALIGN_PARAGRAPH.RIGHT, after=5)
para(doc, '2026 年 12 月     日', size=11, color=INK,
     align=WD_ALIGN_PARAGRAPH.RIGHT, after=2)

# 印章居中下压「署名 + 日期」两行
add_seal_on(_sig_anchor, width_cm=4.2, x_cm=10.4, y_cm=-1.15)"""
assert old in s, 'main sig not found'
s = s.replace(old, new, 1)

# ============ ② 致函落款 ============
old2 = """_letter_sig = para(doc, '申请单位：杭州硕鱼科技有限公司', size=11, color=INK,
                   align=WD_ALIGN_PARAGRAPH.RIGHT, after=4)
para(doc, '2026 年 12 月    日（盖章）', size=11, color=INK,
     align=WD_ALIGN_PARAGRAPH.RIGHT, after=2)
add_seal_on(_letter_sig, width_cm=3.6, x_cm=11.6, y_cm=-0.5)"""
new2 = """_letter_sig = para(doc, '杭州硕鱼科技有限公司（盖章）', size=11, color=INK,
                   align=WD_ALIGN_PARAGRAPH.RIGHT, after=5)
para(doc, '2026 年 12 月     日', size=11, color=INK,
     align=WD_ALIGN_PARAGRAPH.RIGHT, after=2)
add_seal_on(_letter_sig, width_cm=3.6, x_cm=11.4, y_cm=-1.05)"""
assert old2 in s, 'letter sig not found'
s = s.replace(old2, new2, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('落款已重排')
