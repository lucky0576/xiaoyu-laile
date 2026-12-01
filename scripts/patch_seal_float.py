# -*- coding: utf-8 -*-
"""
1. 表格不跨页拆分（keep_with_next）
2. 公章改为浮动图片，盖在落款文字上方而非空白处
"""
import io

p = 'scripts/make_lishui_application.py'
s = io.open(p, encoding='utf-8').read()

# ============ ① 表格不跨页 ============
old_tbl_end = """    for row in t.rows:
        row._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
    return t"""
new_tbl_end = """    # 行内不拆 + 整表尽量不跨页（除最后一行外都 keep_with_next）
    rows = t.rows
    for i, row in enumerate(rows):
        row._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
        if i < len(rows) - 1:
            for cell in row.cells:
                for _p in cell.paragraphs:
                    _p.paragraph_format.keep_with_next = True
    return t"""
assert old_tbl_end in s, 'table end not found'
s = s.replace(old_tbl_end, new_tbl_end, 1)

# ============ ② 浮动公章 ============
old_seal = '''def add_seal(doc, width_cm=4.0):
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
    p.paragraph_format.space_after = Pt(2)'''

new_seal = '''def _emu(cm):
    """厘米 → EMU（1cm = 360000 EMU）"""
    return int(cm * 360000)


def add_seal_on(anchor_para, width_cm=4.0, x_cm=10.6, y_cm=0.4):
    """
    把公章以「浮动图片」形式盖在指定段落上（可压字），
    而不是单独占一行留在空白处。
    anchor_para : 落款里"申请单位"那一行
    x_cm        : 距左边距的水平偏移
    y_cm        : 相对该段落顶端的垂直偏移（正数向下）
    """
    path = os.path.join(FIG, 'seal-company.png')
    if not os.path.exists(path):
        print('  WARN 缺公章图：', path)
        return

    # 先以内联方式插入，再改造成浮动
    run = anchor_para.add_run()
    run.add_picture(path, width=Cm(width_cm))
    drawing = run._r.find(qn('w:drawing'))
    if drawing is None:
        print('  WARN 公章插入失败')
        return
    inline = drawing.find(qn('wp:inline'))
    if inline is None:
        return

    # 取出 inline 里的 extent / docPr / graphic
    extent = inline.find(qn('wp:extent'))
    effect = inline.find(qn('wp:effectExtent'))
    docPr = inline.find(qn('wp:docPr'))
    graphic = inline.find(qn('a:graphic'))

    # 组装 wp:anchor（顺序必须：simplePos, positionH, positionV,
    #                  extent, effectExtent, wrapNone, docPr, graphic）
    anchor = OxmlElement('wp:anchor')
    for k, v in (('distT', '0'), ('distB', '0'), ('distL', '0'), ('distR', '0'),
                 ('simplePos', '0'), ('relativeHeight', '251659264'),
                 ('behindDoc', '0'), ('locked', '0'),
                 ('layoutInCell', '1'), ('allowOverlap', '1')):
        anchor.set(k, v)

    sp = OxmlElement('wp:simplePos')
    sp.set('x', '0'); sp.set('y', '0')
    anchor.append(sp)

    ph = OxmlElement('wp:positionH')
    ph.set('relativeFrom', 'margin')
    o1 = OxmlElement('wp:posOffset'); o1.text = str(_emu(x_cm))
    ph.append(o1); anchor.append(ph)

    pv = OxmlElement('wp:positionV')
    pv.set('relativeFrom', 'paragraph')
    o2 = OxmlElement('wp:posOffset'); o2.text = str(_emu(y_cm))
    pv.append(o2); anchor.append(pv)

    if extent is not None:
        anchor.append(extent)
    if effect is not None:
        anchor.append(effect)

    anchor.append(OxmlElement('wp:wrapNone'))

    if docPr is not None:
        anchor.append(docPr)
    if graphic is not None:
        anchor.append(graphic)

    drawing.remove(inline)
    drawing.append(anchor)'''

assert old_seal in s, 'add_seal not found'
s = s.replace(old_seal, new_seal, 1)

# ============ ③ 致函落款：章压字 ============
old_letter = """hrule(doc)
para(doc, '申请单位：杭州硕鱼科技有限公司', size=11, color=INK,
     align=WD_ALIGN_PARAGRAPH.RIGHT, after=4)
para(doc, '2026 年 12 月    日（盖章）', size=11, color=INK,
     align=WD_ALIGN_PARAGRAPH.RIGHT, after=2)
add_seal(doc, width_cm=3.4)"""
new_letter = """hrule(doc)
_letter_sig = para(doc, '申请单位：杭州硕鱼科技有限公司', size=11, color=INK,
                   align=WD_ALIGN_PARAGRAPH.RIGHT, after=4)
para(doc, '2026 年 12 月    日（盖章）', size=11, color=INK,
     align=WD_ALIGN_PARAGRAPH.RIGHT, after=2)
add_seal_on(_letter_sig, width_cm=3.6, x_cm=11.6, y_cm=-0.5)"""
assert old_letter in s, 'letter signoff not found'
s = s.replace(old_letter, new_letter, 1)

# ============ ④ 正文落款：章压字 ============
old_sign2 = """for _i, _line in enumerate(sig_lines):
    para(doc, _line, size=11, color=INK, align=WD_ALIGN_PARAGRAPH.RIGHT,
         after=5 if _i < len(sig_lines) - 1 else 2)

add_seal(doc)"""
new_sign2 = """_sig_anchor = None
for _i, _line in enumerate(sig_lines):
    _p = para(doc, _line, size=11, color=INK, align=WD_ALIGN_PARAGRAPH.RIGHT,
              after=5 if _i < len(sig_lines) - 1 else 2)
    if _i == 0:
        _sig_anchor = _p

add_seal_on(_sig_anchor, width_cm=4.2, x_cm=10.2, y_cm=-1.0)"""
assert old_sign2 in s, 'main signoff not found'
s = s.replace(old_sign2, new_sign2, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('表格防跨页 + 浮动公章 已应用')
