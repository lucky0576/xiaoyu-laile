# -*- coding: utf-8 -*-
"""生成《附件三：平台功能说明与截图》"""
import os
import re as _re
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

FONT_BODY = '仿宋'
FONT_HEI = '黑体'
FONT_KAI = '楷体'
NAVY = RGBColor(0x0D, 0x2B, 0x4E)
INK = RGBColor(0x16, 0x20, 0x2E)
GREY = RGBColor(0x60, 0x70, 0x89)
BLUE = RGBColor(0x1A, 0x6D, 0xFF)
GREEN = RGBColor(0x1F, 0x8A, 0x4C)
RED = RGBColor(0xC0, 0x39, 0x2B)

FIG = 'docs/shots'


def set_font(run, size=11, bold=False, color=None, font=None):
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
        rFonts.set(qn(a), fn)


def rich(p, text, size=11, color=INK, bold=False, font=None):
    for i, part in enumerate(str(text).split('**')):
        if part:
            set_font(p.add_run(part), size=size, bold=bold or i % 2 == 1,
                     color=color, font=font)


def para(doc, text='', size=11, bold=False, color=INK, align=None,
         after=4, line=1.6, first=0, font=None):
    p = doc.add_paragraph()
    if align is not None:
        p.alignment = align
    pf = p.paragraph_format
    pf.space_before = Pt(0)
    pf.space_after = Pt(after)
    pf.line_spacing = line
    if first:
        pf.first_line_indent = Cm(first)
    if text:
        rich(p, text, size=size, color=color, bold=bold, font=font)
    return p


def h1(doc, t):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(14)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.line_spacing = 1.35
    p.paragraph_format.keep_with_next = True
    pPr = p._p.get_or_add_pPr()
    pbdr = OxmlElement('w:pBdr')
    b = OxmlElement('w:bottom')
    b.set(qn('w:val'), 'single'); b.set(qn('w:sz'), '10')
    b.set(qn('w:space'), '2'); b.set(qn('w:color'), '1A6DFF')
    pbdr.append(b); pPr.append(pbdr)
    set_font(p.add_run(t), size=14, color=NAVY, font=FONT_HEI)


def h2(doc, t):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(9)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.line_spacing = 1.35
    p.paragraph_format.keep_with_next = True
    set_font(p.add_run(t), size=12, bold=True, color=INK, font=FONT_KAI)


def bullet(doc, t):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.left_indent = Cm(1.0); pf.first_line_indent = Cm(-0.42)
    pf.space_before = Pt(0); pf.space_after = Pt(2); pf.line_spacing = 1.55
    set_font(p.add_run('· '), size=11, bold=True, color=GREEN)
    rich(p, t, size=11, color=INK)


def shade(cell, hexcolor):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear'); shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), hexcolor)
    tcPr.append(shd)


def table(doc, headers, rows, widths=None, fs=9):
    t = doc.add_table(rows=1, cols=len(headers))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.style = 'Table Grid'
    t.autofit = False
    tl = OxmlElement('w:tblLayout'); tl.set(qn('w:type'), 'fixed')
    t._tbl.tblPr.append(tl)
    for i, h in enumerate(headers):
        c = t.rows[0].cells[i]; c.text = ''
        p = c.paragraphs[0]; p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(2); p.paragraph_format.space_after = Pt(2)
        set_font(p.add_run(h), size=fs, bold=True, color=RGBColor(0xFF, 0xFF, 0xFF), font=FONT_HEI)
        shade(c, '0D2B4E')
    for ri, row in enumerate(rows):
        cells = t.add_row().cells
        for i, v in enumerate(row):
            cells[i].text = ''
            p = cells[i].paragraphs[0]
            p.paragraph_format.space_before = Pt(2); p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.line_spacing = 1.3
            set_font(p.add_run(str(v)), size=fs, color=INK)
            if ri % 2 == 1:
                shade(cells[i], 'F4F7FC')
    if widths:
        for i, w in enumerate(widths):
            t.columns[i].width = Cm(w)
            for row in t.rows:
                row.cells[i].width = Cm(w)
    for i, row in enumerate(t.rows):
        row._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
        if i < len(t.rows) - 1:
            for cell in row.cells:
                for pp in cell.paragraphs:
                    pp.paragraph_format.keep_with_next = True
    return t


def figure(doc, name, caption, width_cm=15.6, max_h_cm=19.5):
    path = os.path.join(FIG, name)
    if not os.path.exists(path):
        print('  WARN 缺图:', name)
        return
    # 按高度上限反算宽度，避免长图撑爆一页
    from PIL import Image as _Im
    with _Im.open(path) as _im:
        _w, _h = _im.size
    fit_w = max_h_cm * _w / _h
    use_w = min(width_cm, fit_w)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(2)
    p.add_run().add_picture(path, width=Cm(use_w))
    cap = doc.add_paragraph()
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    cap.paragraph_format.space_before = Pt(0)
    cap.paragraph_format.space_after = Pt(10)
    set_font(cap.add_run(caption), size=9, color=GREY)


def add_page_footer(doc):
    footer = doc.sections[0].footer
    p = footer.paragraphs[0] if footer.paragraphs else footer.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER

    def t(x):
        set_font(p.add_run(x), size=9, color=GREY, font='宋体')

    t('— 第 ')
    r1 = p.add_run(); set_font(r1, size=9, color=GREY, font='宋体')
    f1 = OxmlElement('w:fldChar'); f1.set(qn('w:fldCharType'), 'begin'); r1._r.append(f1)
    r2 = p.add_run(); set_font(r2, size=9, color=GREY, font='宋体')
    it = OxmlElement('w:instrText'); it.set(qn('xml:space'), 'preserve'); it.text = ' PAGE '
    r2._r.append(it)
    r3 = p.add_run(); set_font(r3, size=9, color=GREY, font='宋体')
    f2 = OxmlElement('w:fldChar'); f2.set(qn('w:fldCharType'), 'end'); r3._r.append(f2)
    t(' 页 —')


# ====================================================================== #
doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
sec.left_margin = Cm(2.4); sec.right_margin = Cm(2.2)
sec.top_margin = Cm(2.2); sec.bottom_margin = Cm(2.0)

st = doc.styles['Normal']
st.font.name = FONT_BODY
st.font.size = Pt(11)
st.element.rPr.rFonts.set(qn('w:eastAsia'), FONT_BODY)
st.paragraph_format.line_spacing = 1.55

add_page_footer(doc)

# ---------------- 标题 ----------------
para(doc, '附件三', size=13, color=RGBColor(0x0F, 0x7B, 0x8A),
     align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
para(doc, '丽水招商引资数字化平台', size=24, bold=True, color=NAVY,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=4, font=FONT_HEI)
para(doc, '功能说明与系统截图', size=17, color=RGBColor(0x0F, 0x7B, 0x8A),
     align=WD_ALIGN_PARAGRAPH.CENTER, after=14, font=FONT_KAI)
para(doc, '（原型系统 · 2026 年 12 月）', size=10, color=GREY,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=16)

# ---------------- 一、平台概述 ----------------
h1(doc, '一、平台概述')
para(doc, '丽水招商引资数字化平台是面向丽水市招商引资工作构建的一站式数字服务平台。'
          '平台围绕「让目标企业更快找到丽水、更准确理解丽水」这一目标，'
          '把分散在各部门的产业方向、政策条款、载体资源、招商动作整合到同一个入口。', first=0.78)

para(doc, '平台已完成原型开发并通过内部测试（79 项接口与功能断言全部通过），'
          '可在线演示。当前为原型版本，正式上线需与丽水市官方数据源对接。', first=0.78)

para(doc, '', after=4)
table(doc, ['项目', '说明'], [
    ['平台名称', '丽水招商引资数字化平台'],
    ['访问方式', '浏览器直接访问，支持电脑与手机（微信内可直接打开分享）'],
    ['技术架构', '零依赖 Node.js 服务端 + 原生前端，无第三方框架依赖，部署轻量'],
    ['数据存储', 'JSON 文件持久化，可平滑迁移至关系型数据库'],
    ['当前状态', '原型已上线可演示，79 项接口测试全部通过'],
], widths=[3.2, 12.6], fs=9.5)

# ---------------- 二、功能模块 ----------------
h1(doc, '二、功能模块与系统截图')

para(doc, '平台共 7 个对外页面 + 1 个后台管理页，以下逐一说明并附系统实际截图。', first=0.78)

# 2.1 首页
h2(doc, '（一）首页：一屏看清丽水有什么')
para(doc, '首页承担「第一印象」与「导航入口」两个作用。'
          '顶部为丽水实景主视觉与招商数据，中部为五大主导产业卡片，'
          '下部为「正在招募」「丽水名片」「热门政策」等模块。', first=0.78)
bullet(doc, '4 项核心指标：5 个主导产业集群、121 个特色半导体项目、35 处摄影创作基地、2026 年 180 个招商目标')
bullet(doc, '5 个圆形入口：产业地图 / 政策库 / 载体资源 / AI 问答 / 意向登记')
bullet(doc, '五大主导产业卡片：产业数据直接叠在配图上，一屏可看全')
figure(doc, '01-home.png', '图 1　平台首页（完整长截图）', width_cm=15.4)

# 2.2 产业地图
h2(doc, '（二）产业地图：看清「有什么、缺什么」')
para(doc, '产业地图展示丽水「2310」先进制造业集群。'
          '点开任一产业，可查看该产业的**产业链环节**——绿色表示已有基础，'
          '灰色表示招商方向（缺口）。这是判断「丽水要引进什么企业」的核心依据。', first=0.78)
bullet(doc, '五大主导产业：高端装备、特色半导体、新能源新材料、时尚轻工、中医药大健康')
bullet(doc, '每个产业含 4—6 个产业链环节，标注「已有基础」或「招商方向」')
bullet(doc, '附重点招商方向清单，可直接对接目标企业类型')
figure(doc, '02-industry.png', '图 2　产业地图')

# 2.3 政策库
h2(doc, '（三）政策库：企业能自助查到「我能享受什么」')
para(doc, '政策库把分散的政策文件结构化为可检索、可匹配的条目。'
          '企业不用通读几十页文件，回答三个问题就能得到适配的政策清单。', first=0.78)
bullet(doc, '12 条政策已结构化，含文号、发布机构、支持力度、适用条件')
bullet(doc, '支持关键词搜索、按产业 / 层级筛选')
bullet(doc, '**政策智能匹配**：选择产业方向、企业规模、支持方式，系统按规则打分并给出匹配理由')
figure(doc, '03-policy.png', '图 3　政策库与智能匹配')

# 2.4 载体资源
h2(doc, '（四）载体资源：园区、厂房、土地一站看')
para(doc, '载体资源页展示丽水各区县的产业承载平台，'
          '每个载体配官方实景图，标注适合产业、空间类型与政策要点。', first=0.78)
bullet(doc, '10 个载体：丽水经济技术开发区、莲都、缙云、青田、龙泉、遂昌、松阳、云和、景宁、古堰画乡')
bullet(doc, '每张卡片左侧为官方实景图（源自丽水市政府官网「秀山丽水」页）')
bullet(doc, '支持按产业方向筛选，快速定位符合条件的载体')
figure(doc, '04-carrier.png', '图 4　载体资源')

# 2.5 AI 问答
h2(doc, '（五）AI 招商问答：用大白话问，直接给答案')
para(doc, '企业不需要懂政策文号，直接用日常语言提问即可。'
          '系统从已整理的政策库中检索匹配，给出答案、相关政策与推荐载体。', first=0.78)
para(doc, '**重要说明**：本功能不是接入大模型自由生成，而是**基于政策库的检索匹配**。'
          '好处是答案不会编造，每一句都能溯源到具体政策文件——'
          '这对政府场景非常重要，避免 AI「一本正经地胡说」。', first=0.78)
figure(doc, '05-ai.png', '图 5　AI 招商问答（示例：企业询问芯片封装政策）')

# 2.6 招商项目
h2(doc, '（六）招商项目：三个可在线申请的项目')
para(doc, '把正在推进的三类招商工作做成可直接申请的项目页：', first=0.78)
bullet(doc, '**成为丽水招商引资服务商**——面向招商机构、园区运营方、行业协会、投资机构')
bullet(doc, '**入驻丽水 AI 短剧基地**——面向 AI 短剧、漫剧、MCN、AI 视频团队')
bullet(doc, '**优秀短剧展示**——面向丽水取景或丽水团队制作的短剧作品征集')
para(doc, '每个项目含面向对象、支持政策、办理流程与「立即申请」入口，提交后进入后台线索池。', first=0.78)
figure(doc, '06-projects.png', '图 6　招商项目页')

# 2.7 意向登记
h2(doc, '（七）意向登记：把访问变成可跟进的线索')
para(doc, '企业在线登记投资意向，系统记录联系方式、意向产业与具体需求，'
          '并自动进入后台线索池。同一号码 10 分钟内重复提交会自动去重。', first=0.78)
figure(doc, '07-apply.png', '图 7　投资意向登记')

# 2.8 后台
h2(doc, '（八）后台管理：线索状态可流转、可追溯')
para(doc, '招商人员登录后台可查看全部线索，按负责人分配，'
          '状态支持「新登记 → 已联系 → 已来访 → 已落地 → 已关闭」五级流转，每次变更留痕。', first=0.78)
table(doc, ['后台功能', '说明'], [
    ['线索看板', '按状态汇总线索数量，一屏掌握整体进展'],
    ['线索列表', '时间 / 称呼 / 联系方式 / 公司 / 意向产业 / 需求 / 状态'],
    ['状态流转', '下拉即改状态，自动保存，留操作记录'],
    ['数据导出', '可按条件筛选后导出，便于向上级汇报'],
], widths=[3.2, 12.6], fs=9.5)

# ---------------- 三、技术说明 ----------------
h1(doc, '三、技术说明')
table(doc, ['维度', '说明'], [
    ['服务端', 'Node.js（零第三方依赖，仅使用官方内置模块），部署轻量，无供应链风险'],
    ['前端', '原生 JavaScript（ES Module）+ 原生 CSS，无框架、无构建步骤'],
    ['响应式', '电脑 / 平板 / 手机三端自适应，微信内可直接打开并转发分享'],
    ['数据存储', 'JSON 文件持久化，支持平滑迁移至 MySQL / PostgreSQL'],
    ['部署要求', '任意 Linux / Windows 服务器，1 核 1G 即可运行原型；正式版建议 2 核 4G'],
    ['安全', '接口参数校验、请求体大小限制、路径穿越防护、线索去重'],
], widths=[3.2, 12.6], fs=9.5)

# ---------------- 四、数据说明 ----------------
h1(doc, '四、数据说明')
para(doc, '本原型所有数据均来自丽水市政府及各部门公开信息，'
          '包括「2310」先进制造业集群、特色半导体产业数据、'
          '丽政发〔2025〕13 号、莲经信〔2025〕6 号、人工智能创新券、人才政策等。', first=0.78)

para(doc, '', after=4)
table(doc, ['数据类别', '数量', '来源'], [
    ['政策', '12 条', '丽水市政府及部门公开文件'],
    ['产业', '5 个', '「2310」先进制造业集群'],
    ['载体', '10 个', '丽水市政府官网「秀山丽水」页'],
    ['AI 问答知识库', '8 组', '基于已整理政策库'],
    ['招商项目', '3 个', '本方案设计'],
    ['短剧展示', '6 部', '原型演示数据（正式版需替换为真实作品）'],
], widths=[3.6, 2.6, 9.6], fs=9.5)

para(doc, '', after=6)
para(doc, '说明：正式上线前，平台数据需与丽水市招商、经信、数据等部门核对，'
          '确保政策口径、载体信息、产业数据与官方一致。', size=10, color=RED, first=0.78)

# ---------------- 落款 ----------------
para(doc, '', after=10)
para(doc, '杭州硕鱼科技有限公司', size=11, color=INK, align=WD_ALIGN_PARAGRAPH.RIGHT, after=4)
para(doc, '2026 年 12 月 2 日', size=11, color=INK, align=WD_ALIGN_PARAGRAPH.RIGHT)

out = os.path.join(os.getcwd(), 'docs', '附件三-平台功能说明与截图.docx')
doc.save(out)
print('OK:', out)
print('paragraphs:', len(doc.paragraphs), 'tables:', len(doc.tables))
