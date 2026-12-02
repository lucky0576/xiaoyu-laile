# -*- coding: utf-8 -*-
"""
1. 封面标题改黑体
2. 页脚加页码（域代码）
3. 落款处自动加盖公章
4. 收紧落款前的空白
"""
import io

p = 'scripts/make_lishui_application.py'
s = io.open(p, encoding='utf-8').read()

# ============ ① 封面主标题改黑体 ============
s = s.replace("""para(doc, '数字化服务的申请', size=28, bold=True, color=NAVY, align=WD_ALIGN_PARAGRAPH.CENTER, after=8)""",
"""para(doc, '数字化服务的申请', size=30, bold=True, color=NAVY,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=8, font=FONT_HEI)""", 1)

s = s.replace("""para(doc, '关于参与丽水市招商引资', size=16, color=TEAL, align=WD_ALIGN_PARAGRAPH.CENTER, after=8)""",
"""para(doc, '关于参与丽水市招商引资', size=17, color=TEAL,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=8, font=FONT_KAI)""", 1)

# ============ ② 页脚页码 ============
anchor = "out = os.path.join(os.getcwd(), 'docs', '丽水招商-数字化服务申请书（含报价）.docx')"
assert anchor in s

pageno = '''# ================= 页脚页码 =================
def add_page_footer(doc):
    """在页脚居中插入「— 第 N 页 —」域代码"""
    footer = doc.sections[0].footer
    p = footer.paragraphs[0] if footer.paragraphs else footer.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER

    def txt(t):
        r = p.add_run(t)
        set_font(r, size=9, color=GREY, font='宋体')

    txt('— 第 ')

    # PAGE 域
    r1 = p.add_run()
    set_font(r1, size=9, color=GREY, font='宋体')
    fc1 = OxmlElement('w:fldChar')
    fc1.set(qn('w:fldCharType'), 'begin')
    r1._r.append(fc1)

    r2 = p.add_run()
    set_font(r2, size=9, color=GREY, font='宋体')
    it = OxmlElement('w:instrText')
    it.set(qn('xml:space'), 'preserve')
    it.text = ' PAGE '
    r2._r.append(it)

    r3 = p.add_run()
    set_font(r3, size=9, color=GREY, font='宋体')
    fc2 = OxmlElement('w:fldChar')
    fc2.set(qn('w:fldCharType'), 'end')
    r3._r.append(fc2)

    txt(' 页 —')


add_page_footer(doc)

# ================= 公章 =================
def add_seal(doc, width_cm=3.4):
    """在落款处插入公章样章"""
    path = os.path.join(FIG, 'seal-company.png')
    if not os.path.exists(path):
        print('  WARN 缺公章图：', path)
        return
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(0)
    p.add_run().add_picture(path, width=Cm(width_cm))
    cap = doc.add_paragraph()
    cap.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    cap.paragraph_format.space_before = Pt(0)
    cap.paragraph_format.space_after = Pt(4)
    set_font(cap.add_run('（样章 · 正式提交请加盖实体公章）'), size=8, color=GREY, font='宋体')


out = os.path.join(os.getcwd(), 'docs', '丽水招商-数字化服务申请书（含报价）.docx')'''
s = s.replace(anchor, pageno, 1)

# ============ ③ 落款：收紧 + 加章 ============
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

# 落款（右对齐，公文习惯）
sig = [
    '申请单位（盖章）：杭州硕鱼科技有限公司',
    '法定代表人（签字）：卢云',
    '联系人：卢云',
    '电话：134 5669 3544',
    '邮箱：service@xiaoyulaile.online',
    '平台：https://xiaoyulaile.online',
    '日期：2026 年 12 月    日',
]
for i, line in enumerate(sig):
    para(doc, line, size=11, color=INK, align=WD_ALIGN_PARAGRAPH.RIGHT,
         after=6 if i < len(sig) - 1 else 2)

add_seal(doc)"""
assert old_sign in s
s = s.replace(old_sign, new_sign, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('封面/页码/公章/落款 已更新')
