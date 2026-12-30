# -*- coding: utf-8 -*-
"""生成第三版软著《软件说明书》DOCX（含真实截图）：
   源文件：docs/软著-申请材料-2026-12-30/01-软件说明书.md
   输出：  同目录 01-软件说明书.docx
"""
import io, os, re, sys
from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = r'C:\Users\Administrator\Documents\deepseek-harness\default-workspace\xiaoyu-laile'
DIR = os.path.join(ROOT, 'docs', '软著-申请材料-2026-12-30')
SRC = os.path.join(DIR, '01-软件说明书.md')
DST = os.path.join(DIR, '01-软件说明书.docx')
SOFT_NAME = '小鱼来了AI信息发布平台'
VERSION = 'V1.0'


def set_font(run, cn='宋体', en='Times New Roman', size=12, bold=False, color=None):
    run.font.name = en
    run.font.size = Pt(size)
    run.font.bold = bold
    if color:
        run.font.color.rgb = RGBColor(*color)
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.find(qn('w:rFonts'))
    if rfonts is None:
        rfonts = OxmlElement('w:rFonts')
        rpr.append(rfonts)
    rfonts.set(qn('w:eastAsia'), cn)
    rfonts.set(qn('w:ascii'), en)
    rfonts.set(qn('w:hAnsi'), en)


def add_field(paragraph, instr, placeholder='1'):
    run = paragraph.add_run()
    b = OxmlElement('w:fldChar'); b.set(qn('w:fldCharType'), 'begin'); run._r.append(b)
    it = OxmlElement('w:instrText'); it.set(qn('xml:space'), 'preserve'); it.text = instr; run._r.append(it)
    s = OxmlElement('w:fldChar'); s.set(qn('w:fldCharType'), 'separate'); run._r.append(s)
    t = OxmlElement('w:t'); t.text = placeholder; run._r.append(t)
    e = OxmlElement('w:fldChar'); e.set(qn('w:fldCharType'), 'end'); run._r.append(e)
    return run


def shade_cell(cell, color='E9EDF2'):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd'); shd.set(qn('w:val'), 'clear'); shd.set(qn('w:color'), 'auto'); shd.set(qn('w:fill'), color)
    tcPr.append(shd)


def shade_para(p, color='F4F4F4'):
    pPr = p._p.get_or_add_pPr()
    shd = OxmlElement('w:shd'); shd.set(qn('w:val'), 'clear'); shd.set(qn('w:color'), 'auto'); shd.set(qn('w:fill'), color)
    pPr.append(shd)


def clean_inline(s):
    s = re.sub(r'\*\*(.+?)\*\*', r'\1', s)
    s = re.sub(r'`([^`]+)`', r'\1', s)
    return s


def main():
    lines = io.open(SRC, encoding='utf-8').read().split('\n')
    doc = Document()
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
    sec.top_margin, sec.bottom_margin = Cm(2.4), Cm(2.2)
    sec.left_margin, sec.right_margin = Cm(2.6), Cm(2.5)
    sec.header_distance, sec.footer_distance = Cm(1.2), Cm(1.0)

    style = doc.styles['Normal']
    style.font.name = 'Times New Roman'
    style.font.size = Pt(11.5)
    style.element.rPr.rFonts.set(qn('w:eastAsia'), '宋体')
    style.paragraph_format.line_spacing_rule = WD_LINE_SPACING.ONE_POINT_FIVE
    style.paragraph_format.space_after = Pt(0)

    hp = sec.header.paragraphs[0]
    hp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = hp.add_run(f'{SOFT_NAME} {VERSION}        第 ')
    set_font(r, '宋体', 'Times New Roman', 9)
    add_field(hp, 'PAGE')
    r = hp.add_run(' 页 / 共 ')
    set_font(r, '宋体', 'Times New Roman', 9)
    add_field(hp, 'NUMPAGES')
    r = hp.add_run(' 页')
    set_font(r, '宋体', 'Times New Roman', 9)

    fp = sec.footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = fp.add_run('杭州硕鱼科技有限公司')
    set_font(r, '宋体', 'Times New Roman', 9)

    # state
    table_buf = []
    in_code = False
    code_buf = []
    first_h1 = True
    img_count = 0

    def flush_table():
        nonlocal table_buf
        if not table_buf:
            return
        rows = []
        for ln in table_buf:
            cells = [c.strip() for c in ln.strip().strip('|').split('|')]
            if all(re.fullmatch(r':?-{2,}:?', c) for c in cells if c):
                continue
            rows.append(cells)
        table_buf = []
        if not rows:
            return
        ncol = max(len(r) for r in rows)
        tbl = doc.add_table(rows=0, cols=ncol)
        tbl.style = 'Table Grid'
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        for ri, row in enumerate(rows):
            cells = tbl.add_row().cells
            for ci in range(ncol):
                txt = clean_inline(row[ci] if ci < len(row) else '')
                cell = cells[ci]
                cell.text = ''
                p = cell.paragraphs[0]
                p.paragraph_format.line_spacing_rule = WD_LINE_SPACING.SINGLE
                p.paragraph_format.space_after = Pt(0)
                rr = p.add_run(txt)
                set_font(rr, '宋体', 'Times New Roman', 9.5, bold=(ri == 0))
                if ri == 0:
                    shade_cell(cell)

    def flush_code():
        nonlocal code_buf
        if not code_buf:
            return
        for cl in code_buf:
            p = doc.add_paragraph()
            p.paragraph_format.line_spacing_rule = WD_LINE_SPACING.SINGLE
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.left_indent = Cm(0.5)
            rr = p.add_run(cl if cl else ' ')
            set_font(rr, '宋体', 'Consolas', 8.5)
            shade_para(p)
        code_buf = []

    i = 0
    n = len(lines)
    while i < n:
        raw = lines[i].rstrip('\r')
        i += 1
        s = raw.strip()

        if s.startswith('```'):
            if in_code:
                in_code = False
                flush_code()
            else:
                flush_table()
                in_code = True
                code_buf = []
            continue
        if in_code:
            code_buf.append(raw)
            continue

        if s.startswith('|') and s.endswith('|'):
            table_buf.append(s)
            continue
        else:
            flush_table()

        if not s or re.fullmatch(r'-{3,}', s):
            continue

        # 图片：![caption](path)
        m = re.match(r'^!\[([^\]]*)\]\(([^)]+)\)$', s)
        if m:
            cap, rel = m.group(1), m.group(2)
            pth = os.path.join(DIR, rel)
            if os.path.exists(pth):
                ip = doc.add_paragraph()
                ip.alignment = WD_ALIGN_PARAGRAPH.CENTER
                ip.paragraph_format.space_before = Pt(4)
                ip.paragraph_format.space_after = Pt(2)
                ip.paragraph_format.line_spacing_rule = WD_LINE_SPACING.SINGLE
                ip.add_run().add_picture(pth, width=Cm(10.8))
                img_count += 1
                cp = doc.add_paragraph()
                cp.alignment = WD_ALIGN_PARAGRAPH.CENTER
                cp.paragraph_format.space_after = Pt(8)
                cr = cp.add_run(cap)
                set_font(cr, '宋体', 'Times New Roman', 9.5, color=(0x55, 0x55, 0x55))
            else:
                print('MISSING IMAGE', pth)
            continue

        # 标题
        m = re.match(r'^(#{1,4})\s+(.+)$', s)
        if m:
            lvl = len(m.group(1)); txt = clean_inline(m.group(2))
            if lvl == 1 and first_h1:
                tp = doc.add_paragraph(); tp.alignment = WD_ALIGN_PARAGRAPH.CENTER
                tp.paragraph_format.space_before = Pt(30); tp.paragraph_format.space_after = Pt(10)
                tr = tp.add_run(txt); set_font(tr, '黑体', 'Arial', 22, bold=True)
                first_h1 = False
            elif lvl <= 2:
                dp = doc.add_paragraph(style='Heading 1')
                dr = dp.add_run(txt); set_font(dr, '黑体', 'Arial', 15, bold=True)
                dp.paragraph_format.space_before = Pt(14); dp.paragraph_format.space_after = Pt(6)
            else:
                dp = doc.add_paragraph(style='Heading 2')
                dr = dp.add_run(txt); set_font(dr, '黑体', 'Arial', 12.5, bold=True)
                dp.paragraph_format.space_before = Pt(8); dp.paragraph_format.space_after = Pt(4)
            continue

        # bullet
        m = re.match(r'^[-*]\s+(.+)$', s)
        if m:
            p = doc.add_paragraph(style='List Bullet')
            p.paragraph_format.space_after = Pt(1)
            p.paragraph_format.line_spacing_rule = WD_LINE_SPACING.ONE_POINT_FIVE
            rr = p.add_run(clean_inline(m.group(1)))
            set_font(rr, '宋体', 'Times New Roman', 11.5)
            continue

        # numbered
        m = re.match(r'^(\d+)[.、]\s+(.+)$', s)
        if m:
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Cm(0.74)
            p.paragraph_format.first_line_indent = Cm(-0.74)
            p.paragraph_format.space_after = Pt(1)
            rr = p.add_run(f'{m.group(1)}. {clean_inline(m.group(2))}')
            set_font(rr, '宋体', 'Times New Roman', 11.5)
            continue

        # 元信息粗体行（**xxx**：yyy）
        txt = clean_inline(s)
        p = doc.add_paragraph()
        if re.match(r'^\*\*[^*]+\*\*：', s):
            p.paragraph_format.space_after = Pt(2)
            rr = p.add_run(txt)
            set_font(rr, '宋体', 'Times New Roman', 12, bold=False)
        else:
            p.paragraph_format.first_line_indent = Cm(0.85)
            p.paragraph_format.space_after = Pt(3)
            rr = p.add_run(txt)
            set_font(rr, '宋体', 'Times New Roman', 11.5)

    flush_table(); flush_code()
    doc.save(DST)
    print('saved', DST, '| images:', img_count, '| paragraphs:', len(doc.paragraphs), '| tables:', len(doc.tables))


if __name__ == '__main__':
    main()
