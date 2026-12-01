# -*- coding: utf-8 -*-
"""
生成《小鱼来了 × 丽水市招商引资数字化服务 申请书（含报价）》(对外版)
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
         before=0, after=6, line=1.75, first=0):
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
    p.paragraph_format.space_before = Pt(15)
    p.paragraph_format.space_after = Pt(8)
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
    p.paragraph_format.space_before = Pt(11)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.3
    set_font(p.add_run(t), size=11.5, bold=True, color=BLUE)


def body(doc, t):
    return para(doc, t, size=10.5, color=BODY, first=0.74, after=6, line=1.78)


def bullet(doc, t):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.left_indent = Cm(1.0)
    pf.first_line_indent = Cm(-0.4)
    pf.space_before = Pt(0)
    pf.space_after = Pt(3)
    pf.line_spacing = 1.7
    set_font(p.add_run('· '), size=10.5, bold=True, color=TEAL)
    set_font(p.add_run(t), size=10.5, color=BODY)


def num_item(doc, n, t):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.left_indent = Cm(1.0)
    pf.first_line_indent = Cm(-0.55)
    pf.space_before = Pt(0)
    pf.space_after = Pt(3)
    pf.line_spacing = 1.7
    set_font(p.add_run('%s. ' % n), size=10.5, bold=True, color=BLUE)
    set_font(p.add_run(t), size=10.5, color=BODY)


def shade(cell, hexcolor):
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
        p.paragraph_format.space_before = Pt(3)
        p.paragraph_format.space_after = Pt(3)
        set_font(p.add_run(h), size=fs, bold=True, color=RGBColor(0xFF, 0xFF, 0xFF))
        shade(c, '0D2B4E')
    for ri, row in enumerate(rows):
        cells = t.add_row().cells
        last = bold_last and ri == len(rows) - 1
        for i, v in enumerate(row):
            cells[i].text = ''
            p = cells[i].paragraphs[0]
            sv = str(v)
            numeric = bool(_re.fullmatch(r'[\d\.,%\s\-—/（）()万亿元年月个家部人天期]+', sv.strip())) if sv.strip() else False
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if (numeric or (center_cols and i in center_cols)) else WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.space_before = Pt(3)
            p.paragraph_format.space_after = Pt(3)
            p.paragraph_format.line_spacing = 1.32
            set_font(p.add_run(sv), size=fs, bold=last, color=RGBColor(0x16, 0x20, 0x2E))
            if last:
                shade(cells[i], 'FDF6EC')
            elif ri % 2 == 1:
                shade(cells[i], 'F4F7FC')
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
    shade(c, fill)
    c.text = ''
    first = True
    for text, bold, color in lines:
        p = c.paragraphs[0] if first else c.add_paragraph()
        first = False
        p.paragraph_format.space_before = Pt(3)
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.line_spacing = 1.65
        set_font(p.add_run(text), size=10.5, bold=bold, color=color)
    t.rows[0]._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
    return t


def hrule(doc):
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


# ====================================================================== #
doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
sec.left_margin = sec.right_margin = Cm(2.2)
sec.top_margin = sec.bottom_margin = Cm(2.1)

st = doc.styles['Normal']
st.font.name = FONT
st.font.size = Pt(10.5)
st.element.rPr.rFonts.set(qn('w:eastAsia'), FONT)

# ---------------- 封面 ----------------
for _ in range(4):
    para(doc, '', after=0)
para(doc, '关于参与丽水市招商引资', size=16, color=TEAL, align=WD_ALIGN_PARAGRAPH.CENTER, after=8)
para(doc, '数字化服务的申请', size=28, bold=True, color=NAVY, align=WD_ALIGN_PARAGRAPH.CENTER, after=8)
para(doc, '（含服务方案与报价）', size=13, color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, after=40)
hrule(doc)
para(doc, '申报单位：杭州硕鱼科技有限公司', size=12, bold=True, color=NAVY,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
para(doc, '统一社会信用代码：91330108MAKRA7183D', size=10, color=GREY,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=4)
para(doc, '法定代表人：卢云', size=10, color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, after=30)
para(doc, '2026 年 12 月', size=11, color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER)

doc.add_page_break()

# ---------------- 致函 ----------------
para(doc, '致：丽水市招商引资主管部门', size=11, bold=True, color=NAVY, after=12)
body(doc, '我方于 2026 年 11 月参加丽水市招商引资活动，'
          '深入了解了丽水在"2310"先进制造业集群、特色半导体、短剧产业等方面的布局与政策。')
body(doc, '我们认为，丽水在招商工作上已经具备了清晰的产业方向和有力的政策体系，'
          '当前更需要的是「**让目标企业更快找到丽水、更准确理解丽水**」的数字化能力，'
          '以及「**把分散的招商线索变成可跟进的机会**」的运营支撑。')
body(doc, '杭州硕鱼科技有限公司自主开发的「小鱼来了」产业信息平台，'
          '正是围绕「产业信息的结构化与精准匹配」构建的。'
          '我们希望把已有的技术能力与数据能力，用在丽水的招商工作上。')
body(doc, '特此申请参与丽水市招商引资数字化服务，具体方案与报价见后文。')

para(doc, '', after=14)
hrule(doc)
para(doc, '申请单位：杭州硕鱼科技有限公司', size=10.5, color=BODY, align=WD_ALIGN_PARAGRAPH.RIGHT, after=4)
para(doc, '2026 年 12 月    日（盖章）', size=10.5, color=BODY, align=WD_ALIGN_PARAGRAPH.RIGHT)

# ---------------- 一、对丽水的理解 ----------------
doc.add_page_break()
h1(doc, '一、我们对丽水招商工作的理解')

body(doc, '做方案之前，我们把丽水的产业与政策梳理了一遍。写这一节不是客套——'
          '一次合作能不能成，取决于提出方懂不懂对方在考核什么。')

h2(doc, '1.1 丽水的产业主战场：2310 先进制造业集群')
table(doc, ['主导产业', '现状'], [
    ['高端装备', '千亿级集群目标，重点在精密制造、高端精密轴承'],
    ['特色半导体', '2024 年规上产值 158.12 亿元，同比 +27.1%，连续四年增速 25% 以上；'
                  '已落地 121 个项目、总投资超 1100 亿元；入选浙江省第四批「万亩千亿」新产业平台'],
    ['新能源新材料', '重点培育方向'],
    ['时尚轻工', '传统优势产业升级'],
    ['中医药大健康', '重点培育方向'],
], widths=[3.6, 12.2], fs=9.5)
para(doc, '目标：五大主导产业规上产值突破 2500 亿元。', size=10.5, bold=True, color=GOLD, first=0.74, after=6)

para(doc, '', after=6)
h2(doc, '1.2 招商考核指标')
table(doc, ['指标', '目标'], [
    ['引进亿元以上项目', '180 个'],
    ['其中 10 亿级项目', '30 个以上'],
    ['主导产业项目占比', '不低于 70%'],
], widths=[6.0, 9.8], fs=9.5)

para(doc, '', after=6)
h2(doc, '1.3 短剧：丽水已经在做，需要的是「企业端招商」')
body(doc, '丽水已经把短剧作为文化产业的重要抓手：已建成国家级、省市级摄影创作基地 35 处，'
          '谋划古堰画乡、缙云仙都、云和梯田等拍摄基地，'
          '出台《丽水市促进网络文学发展扶持奖励办法》并设立「网络微短剧拍摄扶持」项目。')
body(doc, '我们的判断是：**丽水不缺场景、不缺政策，缺的是把外面的制作公司规模化引进来的渠道与运营**。'
          '这正是我们可以补的一环。')

para(doc, '', after=6)
callout(doc, [
    ('我们的定位', True, NAVY),
    ('不做「什么都包」的总包方，做「招商数字化能力」的提供方——'
     '帮丽水把产业信息整理好、把目标企业找出来、把线索留下来、把过程记录下来。', False, BODY),
], fill='F0F9FA')

# ---------------- 二、服务方案 ----------------
doc.add_page_break()
h1(doc, '二、服务方案（四大板块）')

body(doc, '我们把服务拆成「一个入口 + 三个能力」，'
          '入口先交付、建立信任，能力随合作深入逐步展开。')

h2(doc, '板块一：丽水招商引资数字化平台（入口，4 周交付）')
body(doc, '这不是一个静态介绍页，而是一个能持续产生招商线索的工具。')
table(doc, ['模块', '内容'], [
    ['招商政策库', '把丽水《关于加快发展新质生产力推动生态工业跨越式高质量发展的实施意见》'
                '等政策（含 27 条具体措施）结构化，企业可按产业、规模、投资额、'
                '人才条件自助匹配「我能享受哪些政策」'],
    ['产业地图', '2310 五大集群 + 特色半导体 121 个项目图谱，'
              '展示产业链环节、已落地企业、缺失环节（即招商方向）'],
    ['载体资源库', '园区、厂房、土地的位置、面积、层高、承重、租金、可用时间，'
                '企业可按需求筛选'],
    ['AI 招商问答', '企业用大白话提问（「我是做芯片封装的，丽水有什么政策」），'
                 '系统直接给出政策、载体、对接人'],
    ['意向登记与线索管理', '企业在线登记投资意向，后台可查看、分配、跟进、导出，'
                       '所有线索留痕可追溯'],
    ['移动端适配', '微信内可直接打开分享，招商人员带出去能当场给企业看'],
], widths=[3.8, 12.0], fs=9)

para(doc, '', after=6)
h2(doc, '板块二：招商线索与对接服务（持续）')
body(doc, '我们不承诺「引进特斯拉、比亚迪」这类我们控制不了的结果，'
          '我们承诺的是可核查的过程动作：')
table(doc, ['服务', '具体交付', '可核查指标'], [
    ['核心团队', '3—5 人专职团队（项目负责人 + 产业研究 + 企业对接）', '人员到岗、周报'],
    ['合伙人网络', '浙江各地商会、行业协会、投资机构、产业园区运营方，'
                '签约「招商合伙人」，按促成结果付费', '签约合伙人数、推荐线索数'],
    ['大厂供应链通道', '梳理丽水本地精密制造、轴承、电子配套企业的产能与资质，'
                    '整理目标大厂（华为、比亚迪、吉利、宇树等）的供应商准入门槛，'
                    '建立采购体系对接渠道', '对接场次、进入供应商库的企业数'],
    ['线索交付', '每月提交符合丽水产业方向的在谈项目线索（含企业基本情况、'
              '投资意向、对接人）', '每月线索数、有效率'],
    ['季度对接会', '组织目标企业与丽水园区/企业面对面（可线上）', '场次、参与企业数'],
], widths=[3.0, 8.6, 4.2], fs=9)

para(doc, '', after=6)
para(doc, '关于大厂引进的说明（请特别看这一段）：', size=10.5, bold=True, color=RED, first=0.74, after=4)
body(doc, '整车制造（特斯拉、比亚迪、吉利、零跑、小鹏）的选址取决于供应链半径、'
          '市场规模、物流成本、土地与人才密度，**不是招商服务商能够决定的**。'
          '丽水作为浙西南山区城市，在整车制造环节不具备比较优势。')
body(doc, '因此我们不承诺「把整车厂引进来」，而是承诺「**把丽水的配套能力递进大厂的采购体系**」——'
          '这件事我们能做到，而且对丽水更有实际价值：'
          '一个进入比亚迪供应商名录的丽水轴承企业，带来的长期订单和税收，'
          '比一个不可能落地的整车厂承诺要实在得多。')
body(doc, '具身智能（宇树科技等）方向我们持乐观态度：丽水有文旅、巡检、农业等应用场景，'
          '可以用「场景换合作」，争取数据采集基地、应用示范项目落地。')

para(doc, '', after=6)
h2(doc, '板块三：AI 短剧产业招商（分三年推进）')

body(doc, '这里说的是「AI 短剧」（用 AI 生成画面与配音），不是真人实拍短剧。'
          '两者在成本结构与落地上完全不同，我们的方案针对的是前者。')

para(doc, '行业现状（2026 年公开数据）：', size=10.5, bold=True, color=BLUE, first=0.74, after=4)
table(doc, ['指标', '实际情况'], [
    ['产量', '2026 年一季度全行业上线微短剧 12.8 万部，其中 AI 微短剧 12.2 万部，占比超 95%'],
    ['成本', '普通 AI 短剧 2—5 万元/部，精品约 10 万元/部（真人剧为 60—100 万元/部）'],
    ['周期', 'AI 剧 10—15 天（真人剧 1 个多月）'],
    ['产能', '6 人团队 + 自动化智能体，月产能可达 5 部'],
    ['市场', '2026 年国内 AI 剧/漫剧市场规模约 400 亿元'],
], widths=[2.6, 13.2], fs=9.5)

para(doc, '', after=6)
h2(doc, '3.1 为什么丽水能做 AI 短剧')
body(doc, 'AI 短剧的成本结构是「算力 + Token + 创意」，不是「外景 + 剧组」。'
          '不需要实景拍摄，一台机器就能生成画面——'
          '这意味着丽水的价值不在山水外景，而在另外三件事：')
table(doc, ['优势', '说明'], [
    ['算力成本', '丽水是浙江生态屏障，水电与绿电资源丰富，'
              '在算力成本上具备结构性优势。AI 视频生成是算力密集型业务，这一条直接决定生产成本'],
    ['运营成本', '相比杭州，房租、人力、日常开支明显更低，'
              '适合内容团队长期驻扎、规模化生产'],
    ['政策空间', '杭州侧重补 Token（上城区「AIGC 视听黄金十条」大模型采购补贴 20%），'
              '丽水可侧重补算力、场地、人才与税收，形成互补'],
], widths=[3.0, 12.8], fs=9)
body(doc, '因此我们的定位建议是：**把丽水打造为 AI 短剧的「算力与内容生产基地」**，'
          '而不是「拍摄基地」——后者拼不过横店、象山，前者丽水有真实优势。')

para(doc, '', after=6)
h2(doc, '3.2 分三年目标')
table(doc, ['年度', '引入 AI 短剧公司', '年产短剧', '配套动作'], [
    ['第 1 年', '10—15 家', '300—500 部', '跑通「来丽水能低成本生产」的样板，'
                                     '形成可复制的落地方案'],
    ['第 2 年', '25—40 家', '1500—3000 部', '推动算力、配音、剪辑、发行等配套集聚'],
    ['第 3 年', '50—80 家', '5000—10000 部', '形成区域 AI 内容生产基地，对外输出产能'],
], widths=[2.2, 4.0, 3.2, 6.6], fs=9)
body(doc, '三年做到 10000 部，约占全国 AI 短剧年产量 2%。这个目标在 AI 短剧的产能逻辑下是'
          '可以论证的（6 人团队月产 5 部，50—80 家公司即可支撑）。')

para(doc, '', after=6)
h2(doc, '3.3 我们做什么')
table(doc, ['动作', '说明'], [
    ['对接企业资源', '对接全国 AI 短剧制作公司、MCN、AI 视频工作室'],
    ['组织来丽考察', '组织目标企业来丽水考察算力、场地、政策与配套'],
    ['协助落地', '协助工商注册、政策申报、场地对接、算力资源协调'],
    ['配套撮合', '撮合配音、剪辑、译配、投流、发行等上下游服务'],
    ['行业活动', '组织 AI 短剧创作营、作品展映、行业沙龙'],
], widths=[3.4, 12.4], fs=9)

para(doc, '', after=6)
callout(doc, [
    ('需要如实说明的两点', True, RED),
    ('① 行业已出现「AI 短剧产能过剩」的判断，单纯堆产量没有意义。'
     '我们的价值在「把合适的公司引进来并留下来」，不是「凑数量」。', False, BODY),
    ('② 杭州上城区已推出「AIGC 视听黄金十条」、西湖区已启动「西湖 AI 影视谷」，'
     '丽水面临直接竞争。我们建议丽水在算力成本与场地政策上做差异化，'
     '而不是照搬杭州的 Token 补贴。', False, BODY),
], fill='FFF3F3')

body(doc, '按引入企业数量计费，不引入不收费——丽水的风险最低。')

h2(doc, '板块四：丽水招商直播平台（6 周交付）')
body(doc, '建设内容：直播间搭建 + 推流 + 回放归档 + 直播中意向登记 + 数据看板。')
body(doc, '内容规划（前 3 个月我们代运营，之后移交）：')
bullet(doc, '「丽水产业带你看」—— 每月 1 场，走进园区、企业、拍摄基地')
bullet(doc, '「招商政策解读」—— 政策发布后 3 天内做一期解读，企业最关心这个')
bullet(doc, '「企业家面对面」—— 已落户企业现身说法，比政府讲更有说服力')

# ---------------- 三、实施计划 ----------------
doc.add_page_break()
h1(doc, '三、分阶段实施计划')

table(doc, ['阶段', '时间', '交付内容', '验收标准'], [
    ['第一阶段', '签约后 4 周', '招商引资数字化平台上线（政策库、产业地图、载体库、'
                            'AI 问答、意向登记）', '平台可访问、功能可用、'
                                                      '政策与载体数据经贵方确认'],
    ['第二阶段', '签约后 6 周', '招商直播平台上线；核心团队到岗；'
                            '合伙人网络开始签约', '直播间可正常开播、团队到岗、'
                                                      '首批合伙人签约'],
    ['第三阶段', '第 3—6 个月', '月度线索交付；首场季度对接会；'
                             'AI 短剧首批企业来丽水考察', '每月线索数与对接会已执行'],
    ['第四阶段', '第 7—12 个月', '全年线索与对接总结；AI 短剧企业落地；'
                              '平台数据报告', '年度交付报告经贵方确认'],
], widths=[2.2, 2.8, 6.6, 4.2], fs=9)

# ---------------- 四、我们的能力 ----------------
h1(doc, '四、我们的能力与现状')

table(doc, ['维度', '实际情况'], [
    ['公司', '杭州硕鱼科技有限公司（2026 年 11 月成立，注册资本 100 万元）'],
    ['平台', '「小鱼来了」产业信息平台，已上线运行'],
    ['产业信息', '1,807 条（已发布 1,711 条），其中招投标 1,518 条（自动采集、每日更新）'],
    ['注册用户', '361 人'],
    ['政策数据', '185 条（浙江省 40 项 + 杭州市 26 项 + 官方通知 119 条）'],
    ['场景数据', '30 条（杭州 AI+X 官方场景需求 10 条 + 技术能力方 20 家）'],
    ['合作资源', '华为官方服务商 / 经销商（浙江）；强脑科技 BrainCo 战略合作'],
    ['技术架构', '零依赖 Node 架构，Web / H5 / 小程序三端统一；'
              'AI 标题生成、摘要、行业城市匹配'],
    ['已有成果', '曾为多家企业编制产业场景解决方案（独居老人康养、教辅、具身智能数据采集等）'],
], widths=[3.4, 12.4], fs=9.5)

para(doc, '', after=8)
callout(doc, [
    ('需要如实说明的一点', True, RED),
    ('公司成立时间短，目前没有政府类项目业绩、没有营收。'
     '我们不打算用包装掩盖这一点——'
     '所以第一阶段只做「4 周就能交付、且贵方零风险」的数字化平台，'
     '用交付成果说话，而不是用承诺说话。', False, BODY),
], fill='FFF3F3')

# ---------------- 五、报价 ----------------
doc.add_page_break()
h1(doc, '五、报价')

body(doc, '按「轻量启动 → 标准合作 → 深度合作」三档设计，'
          '贵方可先选最小的一档，跑通后再升级。')

h2(doc, '5.1 三档方案对比')
table(doc, ['', 'A 轻量启动', 'B 标准合作', 'C 深度合作'], [
    ['数字化平台建设', '18 万', '18 万', '18 万'],
    ['平台年度运营维护', '9.6 万/年', '9.6 万/年', '9.6 万/年'],
    ['招商线索与对接服务', '—', '24 万/年', '24 万/年'],
    ['招商直播平台', '—', '—', '8 万'],
    ['直播代运营（3 个月）', '—', '—', '6 万'],
    ['AI 短剧招商服务', '—', '按成果 1.5 万/家', '按成果 1.5 万/家'],
    ['首年合计', '27.6 万', '51.6 万', '65.6 万 + 成果费'],
    ['适合', '想先验证效果', '有明确招商任务', '全面合作'],
], widths=[4.4, 3.6, 3.8, 4.0], fs=9, bold_last=False, center_cols={1, 2, 3})

para(doc, '', after=8)
h2(doc, '5.2 A 档明细（推荐首年）')
table(doc, ['序号', '项目', '金额（元）', '说明'], [
    ['1', '招商引资数字化平台建设', '180,000', '一次性。含政策库、产业地图、载体库、'
                                          'AI 问答、意向登记、移动端，4 周交付'],
    ['2', '平台运营维护（首年）', '96,000', '8,000 元/月。含数据更新、政策入库、'
                                       '系统维护、技术支持'],
    ['', '合计（首年）', '276,000', ''],
], widths=[1.4, 5.4, 3.0, 7.6], fs=9.5, bold_last=True)

para(doc, '', after=8)
h2(doc, '5.3 B 档增加的招商对接服务明细')
table(doc, ['序号', '项目', '金额（元）', '说明'], [
    ['1', '核心团队（3—5 人）', '240,000 / 年', '项目负责人、产业研究、企业对接，'
                                          '含人力与差旅'],
    ['2', '合伙人网络搭建与运营', '含上', '签约浙江各地商会、协会、投资机构作为'
                                   '招商合伙人'],
    ['3', '大厂供应链对接', '含上', '梳理丽水配套能力、建立采购体系对接渠道、'
                              '组织季度对接会'],
    ['4', '月度线索交付', '含上', '每月提交符合 2310 方向的在谈项目线索'],
], widths=[1.4, 4.8, 3.2, 8.0], fs=9.5)

para(doc, '', after=8)
h2(doc, '5.4 AI 短剧招商服务（按成果计费）')
table(doc, ['项目', '单价', '说明'], [
    ['引入 AI 短剧制作公司落户丽水', '15,000 元 / 家', '以完成工商注册并实际开展业务为准，'
                                            '不落户不收费'],
    ['组织来丽水考察（算力/场地/政策）', '免费', '作为招商动作，不单独收费'],
    ['协助政策申报', '免费', '协助符合条件的企业申请丽水现有扶持政策'],
], widths=[6.0, 4.0, 6.8], fs=9.5)

para(doc, '', after=8)
h2(doc, '5.5 付款方式')
table(doc, ['节点', '比例', '说明'], [
    ['协议签订后', '30%', '启动项目'],
    ['平台上线验收通过', '40%', '第一阶段验收'],
    ['运营满 6 个月', '30%', '中期评估通过'],
], widths=[5.0, 3.0, 8.8], fs=9.5)

# ---------------- 六、承诺 ----------------
doc.add_page_break()
h1(doc, '六、我们的承诺与说明')

h2(doc, '6.1 我们承诺的')
bullet(doc, '按约定时间交付，不拖延。平台 4 周上线，直播平台 6 周上线。')
bullet(doc, '数据真实。线索、对接记录、直播数据均留痕可查，不注水。')
bullet(doc, '内容合规。所有发布内容经审核，不发布违规信息。')
bullet(doc, '数据安全。招商线索属敏感数据，我方签署保密协议，'
            '数据存储与访问权限按贵方要求执行。')
bullet(doc, '不引入不收费。短剧招商按落地企业数计费，未落地不收取费用。')

h2(doc, '6.2 我们不承诺的（请贵方知悉）')
table(doc, ['不承诺事项', '原因'], [
    ['一定引进某家大厂', '大厂选址由企业自身决策，非服务商可控制'],
    ['短剧一定能做满 1 万部', 'AI 短剧产能可支撑，但受企业意愿与市场行情影响，'
                       '我们不承诺具体产量数字'],
    ['100 人专职团队常驻', '我方为初创企业，采用「核心团队 + 合伙人网络」模式，'
                        '资源触达远超 100 人，但不承诺编制'],
    ['保证招商指标完成', '招商结果受产业基础、政策力度、市场环境多重影响，'
                     '我方对过程动作负责，不对结果兜底'],
], widths=[5.0, 10.8], fs=9)

para(doc, '', after=8)
callout(doc, [
    ('为什么要把「不承诺」也写出来', True, NAVY),
    ('因为我们希望这是一个能长期做下去的合作。'
     '签的时候什么都答应、交付的时候做不到，对双方都是损失。'
     '把边界说清楚，剩下的每一条承诺才可信。', False, BODY),
], fill='F0F9FA')

# ---------------- 七、附件 ----------------
h1(doc, '七、附件清单')

table(doc, ['序号', '材料', '状态'], [
    ['1', '营业执照副本（加盖公章）', '随附'],
    ['2', '法定代表人身份证复印件', '随附'],
    ['3', '平台功能说明与截图', '随附'],
    ['4', '丽水招商数字化平台原型（可现场演示）', '可安排'],
    ['5', '公司简介与团队介绍', '随附'],
    ['6', '同类服务案例说明', '随附'],
], widths=[1.4, 10.2, 4.2], fs=9.5)

para(doc, '', after=20)
hrule(doc)
para(doc, '申请单位（盖章）：杭州硕鱼科技有限公司', size=10.5, color=BODY, after=5)
para(doc, '法定代表人（签字）：卢云', size=10.5, color=BODY, after=5)
para(doc, '联系人：卢云', size=10.5, color=BODY, after=3)
para(doc, '电话：134 5669 3544　　邮箱：service@xiaoyulaile.online', size=10.5, color=BODY, after=3)
para(doc, '平台：https://xiaoyulaile.online', size=10.5, color=BODY, after=3)
para(doc, '日期：2026 年 12 月    日', size=10.5, color=BODY)

out = os.path.join(os.getcwd(), 'docs', '丽水招商-数字化服务申请书（含报价）.docx')
os.makedirs(os.path.dirname(out), exist_ok=True)
doc.save(out)
print('OK:', out)
print('paragraphs:', len(doc.paragraphs), 'tables:', len(doc.tables))
