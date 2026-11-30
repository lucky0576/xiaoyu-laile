# -*- coding: utf-8 -*-
"""
生成《小鱼来了 × 杭州市场景创新中心 合作提案》

用途：向 hzscene.cn（杭州市场景创新中心有限公司）申请成为场景生态合伙人 / 服务商
"""
import os
import re as _re
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

FONT = '微软雅黑'
NAVY = RGBColor(0x0D, 0x2B, 0x4E)
BLUE = RGBColor(0x1A, 0x6D, 0xFF)
TEAL = RGBColor(0x0F, 0x7B, 0x8A)
GREY = RGBColor(0x60, 0x70, 0x89)
BODY = RGBColor(0x33, 0x3D, 0x4D)
GOLD = RGBColor(0xB4, 0x53, 0x09)
RED = RGBColor(0xC0, 0x39, 0x2B)


def set_font(run, size=10.5, bold=False, color=None):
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
        rFonts.set(qn(a), FONT)


def para(doc, text='', size=10.5, bold=False, color=None, align=None,
         before=0, after=6, line=1.72, first=0):
    p = doc.add_paragraph()
    if align is not None:
        p.alignment = align
    pf = p.paragraph_format
    pf.space_before = Pt(before)
    pf.space_after = Pt(after)
    pf.line_spacing = line
    if first:
        pf.first_line_indent = Cm(first)
    if text:
        set_font(p.add_run(text), size=size, bold=bold, color=color)
    return p


def h1(doc, t):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(14)
    p.paragraph_format.space_after = Pt(7)
    p.paragraph_format.line_spacing = 1.3
    set_font(p.add_run(t), size=14, bold=True, color=NAVY)
    pPr = p._p.get_or_add_pPr()
    pbdr = OxmlElement('w:pBdr')
    b = OxmlElement('w:bottom')
    b.set(qn('w:val'), 'single')
    b.set(qn('w:sz'), '10')
    b.set(qn('w:space'), '2')
    b.set(qn('w:color'), '1A6DFF')
    pbdr.append(b)
    pPr.append(pbdr)


def h2(doc, t):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.3
    set_font(p.add_run(t), size=11.5, bold=True, color=BLUE)


def body(doc, t):
    return para(doc, t, size=10.5, color=BODY, first=0.74, after=6, line=1.72)


def bullet(doc, t):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.left_indent = Cm(1.0)
    pf.first_line_indent = Cm(-0.4)
    pf.space_before = Pt(0)
    pf.space_after = Pt(3)
    pf.line_spacing = 1.65
    set_font(p.add_run('· '), size=10.5, bold=True, color=TEAL)
    set_font(p.add_run(t), size=10.5, color=BODY)


def shaded_cell(cell, hexcolor):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), hexcolor)
    tcPr.append(shd)


def table(doc, headers, rows, widths=None, fs=9, bold_last=False, center_cols=None):
    t = doc.add_table(rows=1, cols=len(headers))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.style = 'Table Grid'
    t.autofit = False
    tblLayout = OxmlElement('w:tblLayout')
    tblLayout.set(qn('w:type'), 'fixed')
    t._tbl.tblPr.append(tblLayout)
    for i, h in enumerate(headers):
        c = t.rows[0].cells[i]
        c.text = ''
        p = c.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(2)
        set_font(p.add_run(h), size=fs, bold=True, color=RGBColor(0xFF, 0xFF, 0xFF))
        shaded_cell(c, '0D2B4E')
    for ri, row in enumerate(rows):
        cells = t.add_row().cells
        last = bold_last and ri == len(rows) - 1
        for i, v in enumerate(row):
            cells[i].text = ''
            p = cells[i].paragraphs[0]
            sv = str(v)
            numeric = bool(_re.fullmatch(r'[\d\.,%\-—/（）()万元人年月:：期个]+', sv.strip())) if sv.strip() else False
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if (numeric or (center_cols and i in center_cols)) else WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.space_before = Pt(2)
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.line_spacing = 1.3
            set_font(p.add_run(sv), size=fs, bold=last, color=RGBColor(0x16, 0x20, 0x2E))
            if last:
                shaded_cell(cells[i], 'FDF6EC')
            elif ri % 2 == 1:
                shaded_cell(cells[i], 'F4F7FC')
    if widths:
        for i, w in enumerate(widths):
            t.columns[i].width = Cm(w)
            for row in t.rows:
                row.cells[i].width = Cm(w)
    for row in t.rows:
        row._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
    return t


def callout(doc, lines, fill='F0F7FF'):
    t = doc.add_table(rows=1, cols=1)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    c = t.rows[0].cells[0]
    shaded_cell(c, fill)
    c.text = ''
    first = True
    for text, bold in lines:
        p = c.paragraphs[0] if first else c.add_paragraph()
        first = False
        p.paragraph_format.space_before = Pt(3)
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.line_spacing = 1.6
        set_font(p.add_run(text), size=10.5, bold=bold, color=NAVY if bold else BODY)
    t.rows[0]._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
    return t


def hrule(doc):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(3)
    p.paragraph_format.space_after = Pt(8)
    pPr = p._p.get_or_add_pPr()
    pbdr = OxmlElement('w:pBdr')
    b = OxmlElement('w:bottom')
    b.set(qn('w:val'), 'single')
    b.set(qn('w:sz'), '8')
    b.set(qn('w:space'), '1')
    b.set(qn('w:color'), 'DCE3EF')
    pbdr.append(b)
    pPr.append(pbdr)


# ====================================================================== #
doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
sec.left_margin = sec.right_margin = Cm(2.1)
sec.top_margin = sec.bottom_margin = Cm(2.0)

st = doc.styles['Normal']
st.font.name = FONT
st.font.size = Pt(10.5)
st.element.rPr.rFonts.set(qn('w:eastAsia'), FONT)

# ---------------- 封面 ----------------
for _ in range(5):
    para(doc, '', after=0)
para(doc, '合作提案', size=20, bold=True, color=BLUE, align=WD_ALIGN_PARAGRAPH.CENTER, after=14)
para(doc, '小鱼来了 × 杭州市场景创新中心', size=28, bold=True, color=NAVY,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=10)
para(doc, '关于申请成为「场景生态合伙人」的说明', size=14, color=TEAL,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=48)
hrule(doc)
para(doc, '致：杭州市场景创新中心有限公司', size=11, color=BODY, align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
para(doc, '呈：赵磊 总经理　豆德胜 业务总监', size=11, color=BODY, align=WD_ALIGN_PARAGRAPH.CENTER, after=36)
para(doc, '报送单位：杭州硕鱼科技有限公司（小鱼来了）', size=11, bold=True, color=NAVY,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
para(doc, '2026 年 11 月 30 日', size=10, color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER)

doc.add_page_break()

# ---------------- 一、开篇：先讲我们理解你们要什么 ----------------
h1(doc, '一、先说我们的理解')

body(doc, '在提交这份材料前，我们把贵中心过去一年的公开信息梳理了一遍。'
          '写这一段不是为了客套，是因为我们相信：'
          '一次合作能不能成，取决于提出方懂不懂对方要交的答卷是什么。')

h2(doc, '1.1 我们看到的事实')
table(doc, ['时间', '事项'], [
    ['2025 年 8 月', '杭州市场景创新中心成立'],
    ['2025 年 9 月', '场景创新平台正式上线（公众号「杭州场景」），'
                    '同步启动「场景生态合伙人」计划，首批 8 家单位获授牌'],
    ['2026 年 5 月', '上城区联合贵中心首创「营主」机制，引入具备招投标资质、'
                    '能兜底交付的中间角色'],
    ['持续', '「场景驱动创新」「杭州 AI+」场景开放示范工程推进'],
], widths=[3.2, 12.6], fs=9.5)

para(doc, '', after=6)
h2(doc, '1.2 豆德胜总监公开讲过三个痛点')
body(doc, '2026 年 5 月，贵中心业务总监豆德胜在谈到 OPC 企业拿不到大订单时，'
          '总结了三个原因：')
bullet(doc, '「语言不通」——企业说的是业务痛点，OPC 讲的是技术术语，双方不在一个频道上。')
bullet(doc, '对接模式低效——传统的「企业—OPC」直接对接，需要大量人工翻译与撮合。')
bullet(doc, '交付能力缺位——企业需要的是能兜底交付的伙伴，而不是一个技术演示。')

para(doc, '', after=6)
callout(doc, [
    ('这三个痛点，正好是我们的产品在解决的问题。', True),
    ('如果这份材料只能留一句话，我们希望是：'
     '小鱼来了不是来「申请一个服务商名额」的，'
     '我们是来帮贵中心把「场景撮合」这件事的转化率提上去的。', False),
], fill='FFF8EC')

doc.add_page_break()

# ---------------- 二、我们解决什么问题 ----------------
h1(doc, '二、我们能帮贵中心解决什么')

h2(doc, '2.1 针对「语言不通」：AI 做双向翻译')
body(doc, '企业在平台上填写的是业务痛点（「我想让门店客流提上去」），'
          '能力方提交的是技术描述（「基于多模态大模型的客流分析引擎」）。'
          '我们的 AI 会把两边都结构化成同一套字段：行业、城市、预算、'
          '能力标签、交付形态、资质要求，然后做双向匹配打分，'
          '并给出「为什么推荐这条」的可解释理由。')

h2(doc, '2.2 针对「对接低效」：把场景需求变成可检索、可订阅的标准化条目')
body(doc, '贵中心的场景需求目前以清单形式发布。我们把它拆成结构化条目后，'
          '企业可以按行业、按城市、按预算订阅，'
          '新需求上线后自动推送给匹配的能力方，不需要人工逐个通知。')

h2(doc, '2.3 针对「供给不足」：把我们的存量供需池导进来')
body(doc, '我们已经在运营一个覆盖杭州的产业信息平台，'
          '目前有 1,807 条结构化信息、361 位注册用户、'
          '20 家技术能力方建档。这些数据可以直接与贵中心平台互通，'
          '让「场景需求」这一侧有更多响应方。')

para(doc, '', after=6)
h2(doc, '2.4 还有一件贵中心可能更在意的事：数据留痕')
body(doc, '场景创新中心的考核，绕不开「撮合了多少组、促成了多少项」。'
          '我们的系统会记录：需求被谁看过、谁提交了意向、'
          '双方是否已建立联系、后续进展如何。'
          '这些数据可以按贵中心需要的口径生成报表，'
          '不需要经办人手工汇总。')

doc.add_page_break()

# ---------------- 三、三个合作层次 ----------------
h1(doc, '三、我们建议的合作方式（由浅入深，三步走）')

body(doc, '我们不建议一上来就谈「服务商资质」——那需要走很多流程，'
          '而且贵中心也没法在没看到效果前就授牌。'
          '我们建议分三步，每一步都能独立验收。')

table(doc, ['阶段', '内容', '贵中心投入', '验收标准'], [
    ['第一步\n数据互通',
     '我们把平台上的「技术能力方」数据（20 家已建档）按贵中心的字段规范接入场景创新平台；'
     '同时把贵中心公开的场景需求同步到我们的平台展示，并标注来源与回链',
     '开放数据格式规范\n指定对接人',
     '数据成功接入\n双方平台可互查'],
    ['第二步\n联合撮合',
     '选取 2—3 个具体场景（如独居老人智慧康养、具身智能动作采集、教辅场景），'
     '由我们负责能力方招募与初步筛选，贵中心负责需求方对接，共同推动落地',
     '提供场景背景\n参与对接会',
     '每个场景至少\n促成 1 组实质对接'],
    ['第三步\n生态合伙人',
     '在上述两步跑通后，正式申请成为「场景生态合伙人」，'
     '并承接贵中心部分场景对接的日常运营与数据整理工作',
     '授牌\n签订合作协议',
     '按协议约定'],
], widths=[2.6, 8.6, 2.6, 2.4], fs=8.5)

para(doc, '', after=8)
body(doc, '这三步的设计逻辑是：第一步几乎不需要贵中心付出什么，'
          '就能验证我们的数据质量和技术能力；'
          '第二步用真实场景验证撮合效果；'
          '有了前两步的结果，第三步的授牌就是水到渠成，而不是靠说服。')

doc.add_page_break()

# ---------------- 四、我们的底子 ----------------
h1(doc, '四、我们的底子（可核验）')

h2(doc, '4.1 主体与资质')
table(doc, ['项目', '内容'], [
    ['企业名称', '杭州硕鱼科技有限公司'],
    ['统一社会信用代码', '91330108MAKRA7183D'],
    ['成立日期', '2026 年 11 月 23 日'],
    ['注册地址', '浙江省杭州市滨江区西兴街道滨文路 7 号 1 幢 24 楼 2402-4 室'],
    ['法定代表人', '卢云'],
    ['经营范围', '含软件开发、人工智能应用软件开发、人工智能行业应用系统集成服务、'
                '信息系统集成服务、数据处理和存储支持服务、互联网数据服务、创业空间服务等'],
], widths=[3.6, 12.2], fs=9.5)

para(doc, '', after=6)
h2(doc, '4.2 平台真实运营数据（截至 2026-11-30）')
table(doc, ['指标', '数值'], [
    ['平台信息总量', '1,807 条（已发布 1,711 条）'],
    ['其中招投标', '1,518 条（自动采集，每日更新）'],
    ['其中项目 / 贸易 / 活动 / 科技成果', '149 / 87 / 32 / 11 条'],
    ['注册用户', '361 人（运营约 50 天）'],
    ['政策数据', '185 条（浙江省 40 项 + 杭州市 26 项 + 官方通知 119 条）'],
    ['场景供需数据', '30 条（官方场景需求 10 条 + 技术能力方 20 家）'],
    ['AI 调用次数', '3,000 次（标题生成 / 摘要 / 匹配）'],
    ['公众号', '「小鱼来了AI」服务号，已完成技术对接'],
], widths=[5.0, 10.8], fs=9.5)

para(doc, '', after=6)
h2(doc, '4.3 已经做过的场景相关工作')
body(doc, '我们上线了「场景广场交易」模块，专门做场景供需对接：')
bullet(doc, '归集杭州 AI+X 官方场景需求 10 条，拆成结构化字段（行业、预算、交付形态、资质要求）。')
bullet(doc, '建档技术能力方 20 家，标注能力标签与可承接范围。')
bullet(doc, '双向匹配：需求方看「谁能接」，能力方看「有哪些需求」，并给出匹配打分与推荐理由。')
bullet(doc, '我们分别针对「独居老人智慧康养」「教辅场景」「具身智能动作采集」三个具体场景'
            '做过完整的产品解决方案（各约 5,000 字，含技术路线、报价、实施周期）。')

para(doc, '', after=6)
callout(doc, [
    ('需要如实说明的一点', True),
    ('公司成立时间短（2026-11-23），目前没有营收、没有政府项目业绩。'
     '我们不打算用漂亮的包装掩盖这一点——'
     '所以第一阶段的提议是「几乎零成本的数据互通」，让工作成果说话，而不是让 PPT 说话。', False),
], fill='FDF6EC')

doc.add_page_break()

# ---------------- 五、为什么是我们而不是别人 ----------------
h1(doc, '五、为什么是我们')

table(doc, ['对比维度', '一般服务商', '小鱼来了'], [
    ['本地化', '外地团队，按项目飞过来', '注册在滨江，随时可以上门'],
    ['成本', '按项目报价，动辄几十万', '第一阶段数据互通零费用'],
    ['技术自有', '多为集成商，依赖第三方', '全部自研，零依赖架构，'
                                        '62 个前端模块、三端（Web/H5/小程序）'],
    ['数据能力', '给一份报告就结束', '持续更新的结构化数据 + AI 匹配引擎'],
    ['流量', '没有自有渠道', '361 位注册用户、1,800+ 条信息、公众号可分发'],
], widths=[3.0, 5.4, 7.4], fs=9)

para(doc, '', after=8)
body(doc, '最重要的一条：我们和贵中心不存在竞争关系。'
          '贵中心是「枢纽」，是平台方、规则制定方；'
          '我们是「工具提供方」和「执行方」，'
          '我们做的事情是让枢纽里的流量跑得更顺，而不是另起一个枢纽。')

# ---------------- 六、推进建议 ----------------
h1(doc, '六、我们建议的推进路径')

table(doc, ['序号', '动作', '时间'], [
    ['1', '提交本提案 + 平台演示账号，供贵中心初步评估', '本周'],
    ['2', '如贵中心认可，安排一次 30 分钟的现场演示（可到贵中心）', '收到反馈后 3 个工作日内'],
    ['3', '确认第一阶段的数据字段规范与对接人', '演示后 1 周内'],
    ['4', '完成数据互通并在双方平台验证', '确认后 2 周内'],
    ['5', '选取 2—3 个场景启动联合撮合', '数据互通完成后'],
], widths=[1.4, 10.4, 4.2], fs=9.5)

para(doc, '', after=10)
hrule(doc)
para(doc, '报送单位（盖章）：杭州硕鱼科技有限公司', size=10.5, color=BODY, after=4)
para(doc, '联系人：卢云', size=10.5, color=BODY, after=2)
para(doc, '电话：134 5669 3544', size=10.5, color=BODY, after=2)
para(doc, '邮箱：service@xiaoyulaile.online', size=10.5, color=BODY, after=2)
para(doc, '平台：https://xiaoyulaile.online', size=10.5, color=BODY)

out = os.path.join(os.getcwd(), 'docs', '小鱼来了×杭州场景创新中心-合作提案.docx')
os.makedirs(os.path.dirname(out), exist_ok=True)
doc.save(out)
print('已生成:', out)
print('段落:', len(doc.paragraphs), '表格:', len(doc.tables))
