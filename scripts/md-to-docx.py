# -*- coding: utf-8 -*-
"""
Markdown → Word（用于打印盖章的正式版）

针对本项目文档的实际写法做处理：
  · 标题 H1–H4 → Word 标题样式
  · Markdown 表格 → Word 表格（带表头底纹）
  · 无序/有序列表
  · 围栏代码块 → 等宽字体段落（不解析内部 Markdown）
  · 引用块 > → 缩进段落
  · 行内 **粗体** 与 `代码`
  · 中文字体必须显式设置 w:eastAsia，否则 Word 会用默认西文字体渲染中文
"""
import io
import os
import re
import sys

from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

SRC = sys.argv[1] if len(sys.argv) > 1 else 'docs/互联网安全评估报告-完整版.md'
DST = sys.argv[2] if len(sys.argv) > 2 else 'docs/互联网安全评估报告-完整版.docx'

CN_FONT = '微软雅黑'
EN_FONT = 'Calibri'
MONO_FONT = 'Consolas'


def set_cn(run, font=CN_FONT):
    """中文字体必须同时设置 ascii/hAnsi 与 eastAsia，否则中文会落到默认字体。"""
    run.font.name = font
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.find(qn('w:rFonts'))
    if rFonts is None:
        rFonts = OxmlElement('w:rFonts')
        rPr.append(rFonts)
    rFonts.set(qn('w:ascii'), font if font != CN_FONT else EN_FONT)
    rFonts.set(qn('w:hAnsi'), font if font != CN_FONT else EN_FONT)
    rFonts.set(qn('w:eastAsia'), font)


def shade(cell, color='F2F4F7'):
    tcPr = cell._tc.get_or_add_tcPr()
    el = OxmlElement('w:shd')
    el.set(qn('w:val'), 'clear')
    el.set(qn('w:color'), 'auto')
    el.set(qn('w:fill'), color)
    tcPr.append(el)


# 顺序很重要：**代码段必须排在粗体前面**。
# 反例：`service@xiaoyulaile.**online**` —— 若先匹配粗体，
# 会把 **online** 当成粗体，反引号被拆散、原文被改写。
INLINE = re.compile(r'(`[^`]+`|\*\*.+?\*\*|\[[^\]]+\]\([^)]+\))')


def add_runs(par, text, base_size=None):
    """处理行内 **粗体**、`代码`、[文字](链接)。"""
    # 先去掉锚点式链接语法，保留文字
    text = re.sub(r'\[([^\]]+)\]\(#[^)]*\)', r'\1', text)
    for part in INLINE.split(text):
        if not part:
            continue
        if part.startswith('**') and part.endswith('**') and len(part) > 4:
            r = par.add_run(part[2:-2])
            r.bold = True
            set_cn(r)
        elif part.startswith('`') and part.endswith('`') and len(part) > 2:
            r = par.add_run(part[1:-1])
            r.font.name = MONO_FONT
            r.font.size = Pt(9)
            rPr = r._element.get_or_add_rPr()
            rFonts = rPr.find(qn('w:rFonts'))
            if rFonts is None:
                rFonts = OxmlElement('w:rFonts')
                rPr.append(rFonts)
            rFonts.set(qn('w:eastAsia'), MONO_FONT)
        elif part.startswith('[') and '](' in part:
            label = part[1:part.index('](')]
            r = par.add_run(label)
            r.font.color.rgb = RGBColor(0x0B, 0x74, 0xFF)
            set_cn(r)
        else:
            r = par.add_run(part)
            set_cn(r)
        if base_size:
            r.font.size = Pt(base_size)


def main():
    md = io.open(SRC, encoding='utf-8').read().split('\n')

    doc = Document()

    # 页面设置：A4，页边距适中
    sec = doc.sections[0]
    sec.page_width = Cm(21)
    sec.page_height = Cm(29.7)
    sec.left_margin = Cm(2.5)
    sec.right_margin = Cm(2.5)
    sec.top_margin = Cm(2.5)
    sec.bottom_margin = Cm(2.5)

    # 正文默认字体
    style = doc.styles['Normal']
    style.font.name = EN_FONT
    style.font.size = Pt(10.5)
    style.element.rPr.rFonts.set(qn('w:eastAsia'), CN_FONT)
    style.paragraph_format.line_spacing = 1.5
    style.paragraph_format.space_after = Pt(6)

    for lv in range(1, 5):
        hs = doc.styles[f'Heading {lv}']
        hs.font.name = CN_FONT
        hs.element.rPr.rFonts.set(qn('w:eastAsia'), CN_FONT)
        hs.font.color.rgb = RGBColor(0x1A, 0x1A, 0x1A)
        if lv == 1:
            hs.font.size = Pt(20)

    i = 0
    in_fence = False
    fence_buf = []
    first_h1 = True

    while i < len(md):
        raw = md[i]
        line = raw.rstrip()

        # 代码围栏
        if line.lstrip().startswith('```'):
            if not in_fence:
                in_fence = True
                fence_buf = []
            else:
                in_fence = False
                p = doc.add_paragraph()
                p.paragraph_format.left_indent = Cm(0.5)
                p.paragraph_format.line_spacing = 1.15
                r = p.add_run('\n'.join(fence_buf))
                r.font.name = MONO_FONT
                r.font.size = Pt(9)
                rPr = r._element.get_or_add_rPr()
                rf = OxmlElement('w:rFonts')
                rf.set(qn('w:ascii'), MONO_FONT)
                rf.set(qn('w:hAnsi'), MONO_FONT)
                rf.set(qn('w:eastAsia'), MONO_FONT)
                rPr.append(rf)
            i += 1
            continue
        if in_fence:
            fence_buf.append(line)
            i += 1
            continue

        # 分隔线 → 分页（一级标题前更好看；这里只跳过）
        if re.match(r'^-{3,}$', line.strip()):
            i += 1
            continue

        # 表格
        if line.startswith('|') and i + 1 < len(md) and re.match(r'^\|[\s:|-]+\|$', md[i + 1].strip()):
            rows = []
            while i < len(md) and md[i].lstrip().startswith('|'):
                cells = [c.strip() for c in md[i].strip().strip('|').split('|')]
                if not re.match(r'^[\s:|-]+$', '|'.join(cells)):
                    rows.append(cells)
                i += 1
            if rows:
                ncol = max(len(r) for r in rows)
                for r in rows:
                    while len(r) < ncol:
                        r.append('')
                t = doc.add_table(rows=len(rows), cols=ncol)
                t.style = 'Table Grid'
                t.alignment = WD_TABLE_ALIGNMENT.CENTER
                for ri, row in enumerate(rows):
                    for ci, val in enumerate(row):
                        cell = t.cell(ri, ci)
                        cell.text = ''
                        par = cell.paragraphs[0]
                        par.paragraph_format.line_spacing = 1.15
                        par.paragraph_format.space_after = Pt(2)
                        add_runs(par, val, base_size=9)
                        if ri == 0:
                            for rr in par.runs:
                                rr.bold = True
                            shade(cell)
                doc.add_paragraph()
            continue

        # 标题
        m = re.match(r'^(#{1,6})\s+(.*)$', line)
        if m:
            lv = min(len(m.group(1)), 4)
            text = m.group(2).strip()
            if lv == 1 and not first_h1:
                doc.add_page_break()
            if lv == 1:
                first_h1 = False
            h = doc.add_heading(level=lv)
            add_runs(h, text)
            for r in h.runs:
                if lv == 1:
                    r.font.size = Pt(20)
                elif lv == 2:
                    r.font.size = Pt(15)
                elif lv == 3:
                    r.font.size = Pt(12.5)
                else:
                    r.font.size = Pt(11)
            i += 1
            continue

        # 引用
        if line.startswith('>'):
            text = line.lstrip('> ').strip()
            if text:
                p = doc.add_paragraph()
                p.paragraph_format.left_indent = Cm(0.8)
                p.paragraph_format.space_before = Pt(4)
                add_runs(p, text, base_size=10)
                for r in p.runs:
                    r.font.color.rgb = RGBColor(0x44, 0x4A, 0x55)
            i += 1
            continue

        # 列表
        m = re.match(r'^\s*[-*]\s+(.*)$', line)
        if m:
            p = doc.add_paragraph(style='List Bullet')
            add_runs(p, m.group(1))
            i += 1
            continue
        m = re.match(r'^\s*(\d+)[.、]\s+(.*)$', line)
        if m:
            p = doc.add_paragraph(style='List Number')
            add_runs(p, m.group(2))
            i += 1
            continue

        # 空行
        if not line.strip():
            i += 1
            continue

        # 普通段落
        # 处理跨行的粗体：** 个数为奇数说明这个粗体还没闭合，
        # 把后续行接上来直到闭合为止（源文档里长句断行会这样）
        buf = line
        while buf.count('**') % 2 == 1 and i + 1 < len(md):
            nxt = md[i + 1].strip()
            if not nxt or nxt.startswith(('|', '#', '>', '```', '-', '*')):
                break
            i += 1
            buf = buf.rstrip() + nxt
        p = doc.add_paragraph()
        add_runs(p, buf)
        i += 1

    doc.save(DST)

    # 校验
    d2 = Document(DST)
    npar = len(d2.paragraphs)
    ntab = len(d2.tables)
    h1 = sum(1 for p in d2.paragraphs if p.style.name == 'Heading 1')
    h2 = sum(1 for p in d2.paragraphs if p.style.name == 'Heading 2')
    print(f'  ✅ 已生成 {DST}')
    print(f'     段落 {npar} / 表格 {ntab} / H1 {h1} / H2 {h2}')
    print(f'     文件大小 {os.path.getsize(DST) // 1024} KB')


main()
