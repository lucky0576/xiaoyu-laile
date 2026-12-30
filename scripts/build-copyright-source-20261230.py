# -*- coding: utf-8 -*-
"""生成第三版软著《源程序鉴别材料》：
   · 60 页（前 30 页 + 后 30 页），每页 50 行
   · 去掉空行与整行注释、超长行截到 100 字符（保证不折行）
   · 页眉：软件名称+版本；页脚：第 N 页
   输出：docs/软著-申请材料-2026-12-30/02-源程序鉴别材料.docx / .txt
"""
import io, os, re
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt

ROOT = r'C:\Users\Administrator\Documents\deepseek-harness\default-workspace\xiaoyu-laile'
DIR = os.path.join(ROOT, 'docs', '软著-申请材料-2026-12-30')
SOFT_NAME = '小鱼来了AI信息发布平台'
VERSION = 'V1.0'
PER_PAGE = 50
PAGES = 60
MAX_COLS = 100


def collect_files():
    order = ['server.js']
    for base in ['src', 'public/static']:
        for dp, dns, fns in os.walk(os.path.join(ROOT, base)):
            dns.sort()
            for fn in sorted(fns):
                if fn.endswith('.js'):
                    rel = os.path.relpath(os.path.join(dp, fn), ROOT).replace('\\', '/')
                    order.append(rel)
    for extra in ['public/index.html', 'public/sw.js', 'package.json']:
        if os.path.exists(os.path.join(ROOT, extra)):
            order.append(extra)
    # 去掉 public/static 里被误收进 public/index.html 等的重复
    seen = set(); out = []
    for rel in order:
        if rel in seen:
            continue
        seen.add(rel)
        if os.path.isfile(os.path.join(ROOT, rel)):
            out.append(rel)
    return out


def strip_lines(content):
    """去掉空行、整行注释、块注释，保留文件名标记；截断超长行。"""
    out = []
    in_block = False
    for raw in content.splitlines():
        line = raw.rstrip('\r\n').rstrip()
        s = line.strip()
        if in_block:
            if '*/' in s:
                in_block = False
                rest = s.split('*/', 1)[1].strip()
                if rest:
                    out.append(rest[:MAX_COLS])
            continue
        if not s:
            continue
        if s.startswith('//'):
            continue
        if s.startswith('/*'):
            if '*/' in s:
                rest = s.split('*/', 1)[1].strip()
                if rest:
                    out.append(rest[:MAX_COLS])
            else:
                in_block = True
            continue
        if s.startswith('*') and not s.startswith('*/'):
            continue
        if len(line) > MAX_COLS:
            line = line[:MAX_COLS]
        out.append(line)
    return out


def cut_line(s, maxw=96):
    """按显示宽度截断：中文/全角按 2 列，ASCII 按 1 列，避免 PDF 里折行。"""
    w = 0
    out = []
    for ch in s:
        cw = 2 if ord(ch) >= 0x2E80 else 1
        if w + cw > maxw:
            break
        out.append(ch)
        w += cw
    return ''.join(out)


def build_lines(files):
    raw = []
    for rel in files:
        try:
            content = io.open(os.path.join(ROOT, rel), encoding='utf-8', errors='ignore').read()
        except Exception:
            continue
        raw.append('/* ===== ' + rel + ' ===== */')
        raw.extend(strip_lines(content))
    return [cut_line(x) for x in raw]


def set_font(run, cn='宋体', en='Consolas', size=8, bold=False):
    run.font.name = en
    run.font.size = Pt(size)
    run.font.bold = bold
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.find(qn('w:rFonts'))
    if rfonts is None:
        rfonts = OxmlElement('w:rFonts'); rpr.append(rfonts)
    rfonts.set(qn('w:eastAsia'), cn)
    rfonts.set(qn('w:ascii'), en)
    rfonts.set(qn('w:hAnsi'), en)


def add_field(paragraph, instr):
    run = paragraph.add_run()
    b = OxmlElement('w:fldChar'); b.set(qn('w:fldCharType'), 'begin'); run._r.append(b)
    it = OxmlElement('w:instrText'); it.set(qn('xml:space'), 'preserve'); it.text = instr; run._r.append(it)
    s = OxmlElement('w:fldChar'); s.set(qn('w:fldCharType'), 'separate'); run._r.append(s)
    t = OxmlElement('w:t'); t.text = '1'; run._r.append(t)
    e = OxmlElement('w:fldChar'); e.set(qn('w:fldCharType'), 'end'); run._r.append(e)


def main():
    files = collect_files()
    lines = build_lines(files)
    print('files', len(files), 'stripped lines', len(lines))
    need = PER_PAGE * PAGES
    if len(lines) <= need:
        picked = lines
        pages = (len(picked) + PER_PAGE - 1) // PER_PAGE
    else:
        picked = lines[:PER_PAGE * 30] + lines[-PER_PAGE * 30:]
        pages = PAGES
    pages_data = [picked[i:i + PER_PAGE] for i in range(0, len(picked), PER_PAGE)]
    assert len(pages_data) == pages

    doc = Document()
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
    sec.top_margin, sec.bottom_margin = Cm(1.3), Cm(1.1)
    sec.left_margin, sec.right_margin = Cm(1.4), Cm(1.2)
    sec.header_distance, sec.footer_distance = Cm(0.6), Cm(0.5)

    st = doc.styles['Normal']
    st.font.name = 'Consolas'
    st.font.size = Pt(8)
    st.element.rPr.rFonts.set(qn('w:eastAsia'), '宋体')
    st.paragraph_format.space_before = Pt(0)
    st.paragraph_format.space_after = Pt(0)
    st.paragraph_format.line_spacing_rule = WD_LINE_SPACING.EXACTLY
    st.paragraph_format.line_spacing = Pt(12.8)

    hp = sec.header.paragraphs[0]
    hp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = hp.add_run(f'{SOFT_NAME} {VERSION}')
    set_font(r, '宋体', 'SimSun', 9)

    fp = sec.footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = fp.add_run('第 '); set_font(r, '宋体', 'SimSun', 9)
    add_field(fp, 'PAGE')
    r = fp.add_run(' 页'); set_font(r, '宋体', 'SimSun', 9)

    first = True
    for pi, page_lines in enumerate(pages_data, 1):
        for li, line in enumerate(page_lines):
            p = doc.add_paragraph()
            pf = p.paragraph_format
            pf.space_before = Pt(0); pf.space_after = Pt(0)
            pf.line_spacing_rule = WD_LINE_SPACING.EXACTLY
            pf.line_spacing = Pt(12.8)
            if not first and li == 0:
                pf.page_break_before = True
            rr = p.add_run(line if line else ' ')
            set_font(rr, '宋体', 'Consolas', 8)
            first = False
        # 每页补足到 50 行（空行占位，保证分页位置固定）
        for _ in range(PER_PAGE - len(page_lines)):
            p = doc.add_paragraph()
            pf = p.paragraph_format
            pf.space_before = Pt(0); pf.space_after = Pt(0)
            pf.line_spacing_rule = WD_LINE_SPACING.EXACTLY
            pf.line_spacing = Pt(12.8)
            rr = p.add_run(' '); set_font(rr, '宋体', 'Consolas', 8)

    out_docx = os.path.join(DIR, '02-源程序鉴别材料.docx')
    doc.save(out_docx)

    t = []
    for pi, page_lines in enumerate(pages_data, 1):
        t.append(f'{SOFT_NAME} {VERSION}\t\t\t\t\t第 {pi} 页 / 共 {pages} 页')
        t.append('-' * 78)
        t.extend(page_lines)
        t.append('')
        t.append('\f')
    out_txt = os.path.join(DIR, '02-源程序鉴别材料.txt')
    io.open(out_txt, 'w', encoding='utf-8', newline='\n').write('\n'.join(t))
    print('saved', out_docx, '| pages', pages, '| per page', PER_PAGE)


if __name__ == '__main__':
    main()
