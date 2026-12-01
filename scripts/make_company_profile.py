# -*- coding: utf-8 -*-
"""生成《附件五：公司简介与团队介绍》"""
import os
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
TEAL = RGBColor(0x0F, 0x7B, 0x8A)
GREEN = RGBColor(0x1F, 0x8A, 0x4C)
RED = RGBColor(0xC0, 0x39, 0x2B)
GOLD = RGBColor(0xB4, 0x53, 0x09)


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
         after=4, line=1.62, first=0, font=None):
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
    p.paragraph_format.space_before = Pt(13)
    p.paragraph_format.space_after = Pt(5)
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
        set_font(p.add_run(h), size=fs, bold=True,
                 color=RGBColor(0xFF, 0xFF, 0xFF), font=FONT_HEI)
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


def callout(doc, lines, fill='F0F7FF'):
    t = doc.add_table(rows=1, cols=1)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    c = t.rows[0].cells[0]
    shade(c, fill)
    c.text = ''
    first = True
    for text, bold, color in lines:
        p = c.paragraphs[0] if first else c.add_paragraph()
        first = False
        p.paragraph_format.space_before = Pt(3)
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.line_spacing = 1.55
        rich(p, text, size=11, color=color, bold=bold)
    t.rows[0]._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))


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
para(doc, '附件五', size=13, color=TEAL, align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
para(doc, '杭州硕鱼科技有限公司', size=24, bold=True, color=NAVY,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=4, font=FONT_HEI)
para(doc, '公司简介与团队介绍', size=17, color=TEAL,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=16, font=FONT_KAI)

# ---------------- 一、公司概况 ----------------
h1(doc, '一、公司概况')
table(doc, ['项目', '内容'], [
    ['公司名称', '杭州硕鱼科技有限公司'],
    ['统一社会信用代码', '91330108MAKRA7183D'],
    ['企业类型', '有限责任公司（自然人独资）'],
    ['法定代表人', '卢云'],
    ['注册资本', '100 万元人民币'],
    ['成立日期', '2026 年 11 月 23 日'],
    ['注册地址', '浙江省杭州市滨江区西兴街道滨文路 7 号 1 幢 24 楼 2402-4 室'],
    ['登记机关', '杭州高新技术产业开发区（滨江）市场监督管理局'],
    ['经营范围', '软件开发；信息技术咨询服务；信息系统集成服务；'
              '互联网数据服务；数据处理服务；技术服务、技术开发、技术咨询等'],
], widths=[3.4, 12.4], fs=9.5)

para(doc, '', after=5)
para(doc, '杭州硕鱼科技有限公司是一家专注于产业信息数字化服务的技术型企业，'
          '自主开发并运营「小鱼来了」产业信息平台。'
          '公司立足杭州、面向浙江全省，'
          '以「让每一条好信息，都被对的人看见」为使命，'
          '为地方政府、产业园区和企业提供产业信息聚合、'
          '供需匹配与招商数字化的技术服务。', first=0.78)

# ---------------- 二、主营业务 ----------------
h1(doc, '二、主营业务')

h2(doc, '（一）产业信息平台建设与运营')
para(doc, '围绕地方产业特色，构建集产业信息发布、政策解读、供需对接于一体的'
          '数字化平台，解决「产业信息分散、企业查找困难、政策理解门槛高」的问题。', first=0.78)

h2(doc, '（二）招商引资数字化服务')
para(doc, '为地方政府与产业园区提供招商数字化工具与服务，包括招商政策库建设、'
          '产业地图梳理、载体资源整合、招商线索管理与招商内容运营。', first=0.78)

h2(doc, '（三）AI 应用与内容服务')
para(doc, '基于大模型与自有知识库，提供 AI 招商问答、政策智能匹配、'
          'AI 内容生产（文章、短视频、短剧）等应用服务，'
          '帮助政府与企业降低信息处理与内容生产成本。', first=0.78)

h2(doc, '（四）企业出海与产业对接')
para(doc, '依托长三角产业资源与海外渠道认知，为企业提供产业对接、'
          '出海咨询与市场拓展服务。', first=0.78)

# ---------------- 三、核心能力 ----------------
h1(doc, '三、核心能力')

h2(doc, '（一）技术能力：零依赖轻量架构')
para(doc, '公司自主开发的平台采用零第三方依赖的 Node.js 架构，'
          '不依赖任何开源框架与商业中间件，具备以下特点：', first=0.78)
table(doc, ['特点', '说明'], [
    ['部署轻量', '1 核 1G 服务器即可运行，降低政府项目的基础设施投入'],
    ['无供应链风险', '不使用第三方 npm 包，不存在开源组件安全漏洞与断供风险'],
    ['迁移方便', '数据层与业务层分离，可从 JSON 平滑迁移至关系型数据库'],
    ['三端适配', '电脑、平板、手机自适应，微信内可直接打开转发'],
], widths=[3.4, 12.4], fs=9.5)

h2(doc, '（二）数据能力：产业信息结构化')
para(doc, '公司已积累并结构化的产业信息资产：', first=0.78)
table(doc, ['数据类别', '规模', '说明'], [
    ['产业信息', '1,807 条', '已发布 1,711 条，覆盖项目、贸易、活动、科技成果等'],
    ['招投标信息', '1,518 条', '自动采集，每日更新'],
    ['政策数据', '185 条', '浙江省 40 项 + 杭州市 26 项 + 官方通知 119 条'],
    ['场景数据', '30 条', '杭州 AI+X 官方场景需求 10 条 + 技术能力方 20 家'],
    ['注册用户', '361 人', '以长三角地区企业为主'],
], widths=[3.4, 2.8, 9.6], fs=9.5)

h2(doc, '（三）AI 应用能力')
bullet(doc, 'AI 招商问答：基于政策库的检索匹配，答案可溯源、不编造')
bullet(doc, '政策智能匹配：按产业、规模、支持方式多维度打分并给出匹配理由')
bullet(doc, 'AI 内容生产：文章撰写、标题生成、摘要提炼、短视频与短剧脚本')
bullet(doc, 'AI 视觉：公众号封面图、宣传图、数据可视化图表自动生成')

h2(doc, '（四）内容与传播能力')
para(doc, '公司具备完整的内容生产与传播能力，包括微信公众号运营、'
          '短视频制作、封面图设计、宣传物料制作等，'
          '可为政府招商工作提供持续的内容支撑。', first=0.78)

# ---------------- 四、合作资源 ----------------
h1(doc, '四、合作资源')
table(doc, ['合作方', '合作内容'], [
    ['华为', '官方服务商 / 经销商（浙江区域），可对接华为云、昇腾算力及生态企业资源'],
    ['强脑科技（BrainCo）', '战略合作关系，共同推进脑机接口与具身智能方向的产业落地'],
    ['产业园区与商协会', '与浙江省内多家产业园区、行业协会保持业务联系，'
                    '可对接企业资源'],
], widths=[4.0, 11.8], fs=9.5)

# ---------------- 五、发展历程 ----------------
h1(doc, '五、发展历程')
table(doc, ['时间', '事项'], [
    ['2026 年 11 月', '杭州硕鱼科技有限公司成立，注册资本 100 万元'],
    ['2026 年 11 月', '「小鱼来了」产业信息平台上线运行'],
    ['2026 年 11 月', '完成产业信息聚合、政策库、招投标采集等核心模块'],
    ['2026 年 12 月', '完成丽水招商引资数字化平台原型开发'],
    ['2026 年 12 月', '完成 GEO 招商推广服务体系搭建'],
], widths=[3.4, 12.4], fs=9.5)

# ---------------- 六、团队 ----------------
h1(doc, '六、团队介绍')

para(doc, '公司目前为初创阶段的小型团队，采用「核心团队 + 外部合伙人网络」的轻资产模式：', first=0.78)

h2(doc, '（一）核心团队')
table(doc, ['岗位', '职责'], [
    ['创始人 / 技术负责人', '卢云——负责公司整体战略、技术架构与产品设计，'
                       '具备产业互联网产品与全栈开发经验'],
    ['产品与运营', '负责平台内容运营、政策梳理、用户增长（随业务发展逐步补充）'],
    ['商务与对接', '负责政府、园区、企业客户对接（随业务发展逐步补充）'],
], widths=[4.2, 11.6], fs=9.5)

h2(doc, '（二）外部合伙人网络')
para(doc, '公司不采用大规模雇佣模式，而是与各地商会、行业协会、投资机构、'
          '产业园区运营方建立「招商合伙人」合作，按促成结果付费。'
          '这一模式的优势是：', first=0.78)
bullet(doc, '**资源触达广**：可覆盖远超自有团队规模的企业资源网络')
bullet(doc, '**成本可控**：不承担固定人力成本，按结果付费')
bullet(doc, '**激励一致**：合伙人只有促成项目落地才能获得回报，与政府目标一致')

para(doc, '', after=5)
callout(doc, [
    ('关于公司阶段的如实说明', True, RED),
    ('公司成立于 2026 年 11 月，目前没有营收、没有政府类项目业绩、团队规模小。'
     '我们不打算用包装掩盖这些事实。', False, INK),
    ('我们提供的是：一个已经能跑起来的平台、一套经过核算的方案、'
     '以及按里程碑付款的低风险合作方式。用交付成果说话，而不是用承诺说话。', False, INK),
], fill='FFF3F3')

# ---------------- 七、联系方式 ----------------
h1(doc, '七、联系方式')
table(doc, ['项目', '内容'], [
    ['联系人', '卢云'],
    ['联系电话', '134 5669 3544'],
    ['电子邮箱', 'service@xiaoyulaile.online'],
    ['平台网址', 'https://xiaoyulaile.online'],
    ['公司地址', '浙江省杭州市滨江区西兴街道滨文路 7 号 1 幢 24 楼 2402-4 室'],
], widths=[3.4, 12.4], fs=9.5)

# ---------------- 落款 ----------------
para(doc, '', after=12)
para(doc, '杭州硕鱼科技有限公司', size=11, color=INK, align=WD_ALIGN_PARAGRAPH.RIGHT, after=4)
para(doc, '2026 年 12 月 2 日', size=11, color=INK, align=WD_ALIGN_PARAGRAPH.RIGHT)

out = os.path.join(os.getcwd(), 'docs', '附件五-公司简介与团队介绍.docx')
doc.save(out)
print('OK:', out)
print('paragraphs:', len(doc.paragraphs), 'tables:', len(doc.tables))
