# -*- coding: utf-8 -*-
"""给文档助手函数加 **加粗** 语法支持，并清理多余标记"""
import io

p = 'scripts/make_lishui_application.py'
s = io.open(p, encoding='utf-8').read()

# ============ ① 加富文本助手 ============
anchor = "def para(doc, text='', size=10.5, bold=False, color=None, align=None,"
assert anchor in s

helper = '''def rich(p, text, size=10.5, color=BODY, base_bold=False):
    """往段落里写文字，支持 **加粗** 语法"""
    parts = str(text).split('**')
    for i, part in enumerate(parts):
        if not part:
            continue
        is_bold = base_bold or (i % 2 == 1)
        set_font(p.add_run(part), size=size, bold=is_bold, color=color)


def para(doc, text='', size=10.5, bold=False, color=None, align=None,'''
s = s.replace(anchor, helper, 1)

# ============ ② para 用 rich ============
s = s.replace("""    if text:
        set_font(p.add_run(text), size=size, bold=bold, color=color)
    return p""",
"""    if text:
        rich(p, text, size=size, color=color if color is not None else BODY,
             base_bold=bold)
    return p""", 1)

# ============ ③ callout 用 rich ============
s = s.replace("""        p.paragraph_format.line_spacing = 1.62
        set_font(p.add_run(text), size=10.5, bold=bold, color=color)""",
"""        p.paragraph_format.line_spacing = 1.62
        rich(p, text, size=10.5, color=color, base_bold=bold)""", 1)

# callout 的另一个变体（line_spacing 1.65）
s = s.replace("""        p.paragraph_format.line_spacing = 1.65
        set_font(p.add_run(text), size=10.5, bold=bold, color=color)""",
"""        p.paragraph_format.line_spacing = 1.65
        rich(p, text, size=10.5, color=color, base_bold=bold)""", 1)

# ============ ④ bullet 用 rich ============
s = s.replace("""    set_font(p.add_run('· '), size=10.5, bold=True, color=TEAL)
    set_font(p.add_run(t), size=10.5, color=BODY)""",
"""    set_font(p.add_run('· '), size=10.5, bold=True, color=TEAL)
    rich(p, t, size=10.5, color=BODY)""", 1)

# ============ ⑤ body 用 rich ============
s = s.replace("""def body(doc, t):
    return para(doc, t, size=10.5, color=BODY, first=0.74, after=6, line=1.78)""",
"""def body(doc, t):
    return para(doc, t, size=10.5, color=BODY, first=0.74, after=6, line=1.78)""", 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('已加 ** 加粗支持')

# ============ ⑥ 检查还有多少 ** 会被渲染成粗体（应全部转为粗体，不再显示星号） ============
cnt = s.count('**')
print(f'文档脚本中 ** 出现 {cnt} 处（成对即转为加粗，不再显示星号）')
