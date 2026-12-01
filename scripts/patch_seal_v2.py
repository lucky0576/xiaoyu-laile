# -*- coding: utf-8 -*-
"""干净地加页码与公章：函数定义放在所有调用之前"""
import io

p = 'scripts/make_lishui_application.py'
s = io.open(p, encoding='utf-8').read()

# ============ ① 在 hrule 之后插入两个函数定义 ============
anchor = '''def hrule(doc):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(3)
    p.paragraph_format.space_after = Pt(9)
    pPr = p._p.get_or_add_pPr()
    pbdr = OxmlElement('w:pBdr')
    b = OxmlElement('w:bottom')
    b.set(qn('w:val'), 'single')
    b.set(qn('w:sz'), '8')
    b.set(qn('w:space'), '1')
    b.set(qn('w:color'), 'DCE3EF')
    pbdr.append(b)
    pPr.append(pbdr)
'''
assert anchor in s, 'hrule not found'

defs = anchor + '''

def add_page_footer(doc):
    """页脚居中插入「— 第 N 页 —」"""
    footer = doc.sections[0].footer
    p = footer.paragraphs[0] if footer.paragraphs else footer.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER

    def t(txt):
        r = p.add_run(txt)
        set_font(r, size=9, color=GREY, font='宋体')

    t('— 第 ')

    r1 = p.add_run()
    set_font(r1, size=9, color=GREY, font='宋体')
    f1 = OxmlElement('w:fldChar'); f1.set(qn('w:fldCharType'), 'begin')
    r1._r.append(f1)

    r2 = p.add_run()
    set_font(r2, size=9, color=GREY, font='宋体')
    it = OxmlElement('w:instrText'); it.set(qn('xml:space'), 'preserve')
    it.text = ' PAGE '
    r2._r.append(it)

    r3 = p.add_run()
    set_font(r3, size=9, color=GREY, font='宋体')
    f2 = OxmlElement('w:fldChar'); f2.set(qn('w:fldCharType'), 'end')
    r3._r.append(f2)

    t(' 页 —')


def add_seal(doc, width_cm=3.2):
    """落款处加盖公章（样章）"""
    path = os.path.join(FIG, 'seal-company.png')
    if not os.path.exists(path):
        print('  WARN 缺公章图：', path)
        return
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(0)
    p.add_run().add_picture(path, width=Cm(width_cm))
    cap = doc.add_paragraph()
    cap.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    cap.paragraph_format.space_before = Pt(0)
    cap.paragraph_format.space_after = Pt(4)
    set_font(cap.add_run('（样章 · 正式提交请加盖实体公章）'), size=8,
             color=GREY, font='宋体')
'''
s = s.replace(anchor, defs, 1)

# ============ ② 章节设置之后调用 add_page_footer ============
old_setup = """st.paragraph_format.line_spacing = 1.55
st.paragraph_format.space_after = Pt(3)"""
new_setup = """st.paragraph_format.line_spacing = 1.55
st.paragraph_format.space_after = Pt(3)

add_page_footer(doc)"""
assert old_setup in s
s = s.replace(old_setup, new_setup, 1)

# ============ ③ 封面标题改黑体 / 副标题楷体 ============
s = s.replace("""para(doc, '数字化服务的申请', size=28, bold=True, color=NAVY, align=WD_ALIGN_PARAGRAPH.CENTER, after=8)""",
"""para(doc, '数字化服务的申请', size=30, bold=True, color=NAVY,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=8, font=FONT_HEI)""", 1)

s = s.replace("""para(doc, '关于参与丽水市招商引资', size=16, color=TEAL, align=WD_ALIGN_PARAGRAPH.CENTER, after=8)""",
"""para(doc, '关于参与丽水市招商引资', size=17, color=TEAL,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=8, font=FONT_KAI)""", 1)

# ============ ④ 落款：右对齐 + 公章 ============
old_sign = """para(doc, '', after=20)
hrule(doc)
para(doc, '申请单位（盖章）：杭州硕鱼科技有限公司', size=10.5, color=BODY, after=5)
para(doc, '法定代表人（签字）：卢云', size=10.5, color=BODY, after=5)
para(doc, '联系人：卢云', size=10.5, color=BODY, after=3)
para(doc, '电话：134 5669 3544　　邮箱：service@xiaoyulaile.online', size=10.5, color=BODY, after=3)
para(doc, '平台：https://xiaoyulaile.online', size=10.5, color=BODY, after=3)
para(doc, '日期：2026 年 12 月    日', size=10.5, color=BODY)"""
new_sign = """para(doc, '', after=8)
hrule(doc)

sig_lines = [
    '申请单位（盖章）：杭州硕鱼科技有限公司',
    '法定代表人（签字）：卢云',
    '联系人：卢云',
    '电话：134 5669 3544',
    '邮箱：service@xiaoyulaile.online',
    '平台：https://xiaoyulaile.online',
    '日期：2026 年 12 月    日',
]
for _i, _line in enumerate(sig_lines):
    para(doc, _line, size=11, color=INK, align=WD_ALIGN_PARAGRAPH.RIGHT,
         after=5 if _i < len(sig_lines) - 1 else 2)

add_seal(doc)"""
assert old_sign in s
s = s.replace(old_sign, new_sign, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('页码 + 公章 + 落款 已加（函数定义在调用之前）')
