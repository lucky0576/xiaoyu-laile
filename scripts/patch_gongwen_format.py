# -*- coding: utf-8 -*-
"""
按政府公文格式改造申请书：
1. 字体：正文仿宋 / 一级标题黑体 / 二级标题楷体 / 大标题黑体
2. 版式：收紧行距与段距，减少结构性留白
3. 页码：页脚居中
4. 公章：落款处自动加盖样章
"""
import io

p = 'scripts/make_lishui_application.py'
s = io.open(p, encoding='utf-8').read()

# ============ ① 字体体系 ============
old_font = """FONT = '微软雅黑'"""
new_font = """# —— 公文字体体系 ——
FONT_BODY = '仿宋'      # 正文
FONT_HEI = '黑体'       # 一级标题
FONT_KAI = '楷体'       # 二级标题
FONT = FONT_BODY"""
assert old_font in s
s = s.replace(old_font, new_font, 1)

# ============ ② set_font 支持字族 ============
old_sf = """def set_font(run, size=10.5, bold=False, color=None):
    run.font.name = FONT
    run.font.size = Pt(size)
    run.font.bold = bold
    if color is not None:
        run.font.color.rgb = color
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.find(qn('w:rFonts'))
    if rFonts is None:
        rFonts = OxmlElement('w:rFonts')
        rPr.append(rFonts)
    for a in ('w:eastAsia', 'w:ascii', 'w:hAnsi'):
        rFonts.set(qn(a), FONT)"""
new_sf = """def set_font(run, size=10.5, bold=False, color=None, font=None):
    fn = font or FONT_BODY
    run.font.name = fn
    run.font.size = Pt(size)
    run.font.bold = bold
    if color is not None:
        run.font.color.rgb = color
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.find(qn('w:rFonts'))
    if rFonts is None:
        rFonts = OxmlElement('w:rFonts')
        rPr.append(rFonts)
    for a in ('w:eastAsia', 'w:ascii', 'w:hAnsi'):
        rFonts.set(qn(a), fn)"""
assert old_sf in s
s = s.replace(old_sf, new_sf, 1)

# ============ ③ 富文本助手带字族 ============
old_rich = """def rich(p, text, size=10.5, color=BODY, base_bold=False):
    \"\"\"往段落里写文字，支持 **加粗** 语法\"\"\"
    parts = str(text).split('**')
    for i, part in enumerate(parts):
        if not part:
            continue
        is_bold = base_bold or (i % 2 == 1)
        set_font(p.add_run(part), size=size, bold=is_bold, color=color)"""
new_rich = """def rich(p, text, size=10.5, color=BODY, base_bold=False, font=None):
    \"\"\"往段落里写文字，支持 **加粗** 语法\"\"\"
    parts = str(text).split('**')
    for i, part in enumerate(parts):
        if not part:
            continue
        is_bold = base_bold or (i % 2 == 1)
        set_font(p.add_run(part), size=size, bold=is_bold, color=color, font=font)"""
assert old_rich in s
s = s.replace(old_rich, new_rich, 1)

# ============ ④ para 传字族 ============
old_para = """    if text:
        rich(p, text, size=size, color=color if color is not None else BODY,
             base_bold=bold)
    return p"""
new_para = """    if text:
        rich(p, text, size=size, color=color if color is not None else BODY,
             base_bold=bold, font=font)
    return p"""
assert old_para in s
s = s.replace(old_para, new_para, 1)

# para 签名加 font 参数
s = s.replace("""def para(doc, text='', size=10.5, bold=False, color=None, align=None,
         before=0, after=6, line=1.75, first=0):""",
"""def para(doc, text='', size=10.5, bold=False, color=None, align=None,
         before=0, after=4, line=1.55, first=0, font=None):""", 1)

# ============ ⑤ 标题：黑体 / 楷体 ============
old_h1 = """def h1(doc, t):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(15)
    p.paragraph_format.space_after = Pt(8)
    p.paragraph_format.line_spacing = 1.3
    set_font(p.add_run(t), size=14, bold=True, color=NAVY)"""
new_h1 = """def h1(doc, t):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(11)
    p.paragraph_format.space_after = Pt(5)
    p.paragraph_format.line_spacing = 1.35
    p.paragraph_format.keep_with_next = True
    set_font(p.add_run(t), size=14, bold=False, color=INK, font=FONT_HEI)"""
assert old_h1 in s
s = s.replace(old_h1, new_h1, 1)

old_h2 = """def h2(doc, t):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(11)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.3
    set_font(p.add_run(t), size=11.5, bold=True, color=BLUE)"""
new_h2 = """def h2(doc, t):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.line_spacing = 1.35
    p.paragraph_format.keep_with_next = True
    set_font(p.add_run(t), size=11.5, bold=True, color=INK, font=FONT_KAI)"""
assert old_h2 in s
s = s.replace(old_h2, new_h2, 1)

# ============ ⑥ 正文 body：仿宋、收紧 ============
old_body = """def body(doc, t):
    return para(doc, t, size=10.5, color=BODY, first=0.74, after=6, line=1.78)"""
new_body = """def body(doc, t):
    return para(doc, t, size=11, color=INK, first=0.78, after=4, line=1.62)"""
assert old_body in s
s = s.replace(old_body, new_body, 1)

# ============ ⑦ bullet / 表格字号收紧 ============
s = s.replace("""    pf.line_spacing = 1.7
    set_font(p.add_run('· '), size=10.5, bold=True, color=TEAL)
    rich(p, t, size=10.5, color=BODY)""",
"""    pf.line_spacing = 1.58
    set_font(p.add_run('· '), size=10.5, bold=True, color=TEAL)
    rich(p, t, size=10.5, color=INK)""", 1)

# ============ ⑧ 页边距 & 版心 ============
s = s.replace("""sec.left_margin = sec.right_margin = Cm(2.2)
sec.top_margin = sec.bottom_margin = Cm(2.1)""",
"""# 版心：收紧四边，减少留白（比公文标准略窄，用于提升信息密度）
sec.left_margin = Cm(2.4)
sec.right_margin = Cm(2.2)
sec.top_margin = Cm(2.2)
sec.bottom_margin = Cm(2.0)""", 1)

# ============ ⑨ 默认样式 ============
s = s.replace("""st = doc.styles['Normal']
st.font.name = FONT
st.font.size = Pt(10.5)
st.element.rPr.rFonts.set(qn('w:eastAsia'), FONT)""",
"""st = doc.styles['Normal']
st.font.name = FONT_BODY
st.font.size = Pt(11)
st.element.rPr.rFonts.set(qn('w:eastAsia'), FONT_BODY)
st.paragraph_format.line_spacing = 1.55
st.paragraph_format.space_after = Pt(3)""", 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('① 字体/版式已按公文格式调整')
