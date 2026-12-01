# -*- coding: utf-8 -*-
"""
生成《小鱼来了 × 丽水招商引资服务 — 可行性分析与调整建议》(内部版)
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
GREEN = RGBColor(0x1F, 0x8A, 0x4C)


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
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(2)
        set_font(p.add_run(h), size=fs, bold=True, color=RGBColor(0xFF, 0xFF, 0xFF))
        shade(c, '0D2B4E')
    for ri, row in enumerate(rows):
        cells = t.add_row().cells
        last = bold_last and ri == len(rows) - 1
        for i, v in enumerate(row):
            cells[i].text = ''
            p = cells[i].paragraphs[0]
            sv = str(v)
            numeric = bool(_re.fullmatch(r'[\d\.,%\s\-—/（）()万亿元年月个家部人天]+', sv.strip())) if sv.strip() else False
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if (numeric or (center_cols and i in center_cols)) else WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.space_before = Pt(2)
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.line_spacing = 1.3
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
        p.paragraph_format.line_spacing = 1.62
        set_font(p.add_run(text), size=10.5, bold=bold, color=color)
    t.rows[0]._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
    return t


# ====================================================================== #
doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
sec.left_margin = sec.right_margin = Cm(2.0)
sec.top_margin = sec.bottom_margin = Cm(1.9)

st = doc.styles['Normal']
st.font.name = FONT
st.font.size = Pt(10.5)
st.element.rPr.rFonts.set(qn('w:eastAsia'), FONT)

para(doc, '丽水招商引资服务', size=15, color=TEAL, align=WD_ALIGN_PARAGRAPH.CENTER, after=4)
para(doc, '可行性分析与调整建议', size=24, bold=True, color=NAVY,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
para(doc, '（内部版 · 提交前请勿外发）', size=10, color=RED, align=WD_ALIGN_PARAGRAPH.CENTER, after=20)

callout(doc, [
    ('一句话结论', True, NAVY),
    ('你提的 5 项里：2 项现在就能做（专题页、直播平台），2 项需要调整数字才能落地'
     '（供应链、短剧），1 项按原样写基本做不到（100 人团队）。', False, BODY),
    ('这份分析的目的不是挑毛病，是让你在跟丽水谈的时候，'
     '给出的每个数字都经得起追问——政府招商口的干部见过的方案很多，'
     '数字虚一眼就能看出来，一旦被贴上「不靠谱」的标签，后面很难翻。', False, BODY),
], fill='FFF8EC')

para(doc, '', after=8)

# ---------------- 一、丽水现在要什么 ----------------
h1(doc, '一、先看清丽水现在要什么')

body(doc, '这决定了我们的方案能不能对上他们的考核指标。以下是从丽水市政府公开信息整理的。')

h2(doc, '1.1 "2310" 先进制造业集群（他们的主战场）')
table(doc, ['主导产业', '现状 / 说明'], [
    ['高端装备', '千亿级集群目标，重点在精密制造、高端精密轴承'],
    ['新能源新材料', '重点培育方向之一'],
    ['特色半导体', '2024 年规上产值 158.12 亿元，同比 +27.1%，连续四年增速 25%以上；'
                  '已落地 121 个项目，总投资超 1100 亿元；入选浙江省第四批「万亩千亿」新产业平台'],
    ['时尚轻工', '传统优势产业升级'],
    ['中医药大健康', '重点培育方向之一'],
], widths=[3.6, 12.2], fs=9.5)
para(doc, '目标：五大主导产业规上产值突破 2500 亿元。', size=10.5, bold=True, color=GOLD, first=0.74, after=6)

para(doc, '', after=6)
h2(doc, '1.2 2026 年招商硬指标（这是他们考核我们的尺子）')
table(doc, ['指标', '目标'], [
    ['引进亿元以上项目', '180 个'],
    ['其中 10 亿级项目', '30 个以上'],
    ['主导产业项目占比', '不低于 70%'],
], widths=[6.0, 9.8], fs=9.5)

para(doc, '', after=6)
h2(doc, '1.3 短剧产业：他们已经在做了')
body(doc, '丽水不是从零开始——他们已经把短剧当作文化产业的重要抓手：')
bullet(doc, '浙江省《"剧游浙江"行动计划（2025—2027）》已发布，丽水在积极承接')
bullet(doc, '已建成国家级、省市级摄影创作基地 35 处')
bullet(doc, '已谋划古堰画乡、缙云仙都、云和梯田等高辨识度拍摄基地')
bullet(doc, '已出台《丽水市促进网络文学发展扶持奖励办法》，设立「网络微短剧拍摄扶持」项目')
bullet(doc, '已有短剧在丽水开机（如《农家夫人不好惹》）')

para(doc, '', after=6)
callout(doc, [
    ('这意味着什么', True, NAVY),
    ('短剧这块他们已经有基础、有政策、有班子在推。'
     '我们不是去「教他们做短剧」，而是去「帮他们把招商和企业引入这块补上」——'
     '这个定位比「我们帮你发展短剧产业」更容易被接受。', False, BODY),
], fill='F0F9FA')

# ---------------- 二、五项逐条评估 ----------------
doc.add_page_break()
h1(doc, '二、五项建议逐条评估')

table(doc, ['#', '你的提议', '结论', '核心问题'], [
    ['1', '建立招商引资专题页', '✅ 完全可行', '无，这是我们的强项'],
    ['2', '建 100 人浙江省招商团队', '❌ 按原样做不到', '人力成本 1500 万+/年，公司无法承担；政府不会为此批预算'],
    ['3', '构建供应链体系（华为/特斯拉/比亚迪等）', '⚠️ 需重构', '整车厂不是「招商服务商」能引入的，选址逻辑不在我们手里'],
    ['4', '引入 50—100 家 AI 短剧公司，年产 1000—10000 部', '✅ 数字可行，但逻辑要换', 'AI 短剧产能逻辑不同于真人剧，数字成立；风险在杭州竞争与产能过剩'],
    ['5', '建立招商引资直播平台', '✅ 可行', '技术不难，难在持续运营，需要明确谁来做内容'],
], widths=[1.0, 5.2, 3.0, 6.6], fs=9, center_cols={0})

para(doc, '', after=8)

h2(doc, '2.1 第 1 项：招商引资专题页 —— ✅ 建议作为切入点')
body(doc, '这是唯一「零风险、立刻能交付、且能体现我们价值」的项目。'
          '建议把它做成整个合作的入口：先做出来给丽水看，别的再谈。')
body(doc, '我们能做的不是一个静态介绍页，而是：')
bullet(doc, '丽水招商政策库（27 条政策结构化，企业可按产业/规模/条件自助匹配）')
bullet(doc, '丽水产业地图（2310 五大集群 + 半导体 121 个项目图谱）')
bullet(doc, '载体资源库（园区、厂房、土地、可用面积与价格）')
bullet(doc, '在线意向登记与跟进（线索留痕，可导出给招商局）')
bullet(doc, 'AI 问答（企业问「我是做芯片封装的，丽水有什么政策」，直接给答案）')

para(doc, '', after=6)
h2(doc, '2.2 第 2 项：100 人团队 —— ❌ 必须改')
body(doc, '先算一笔账：')
table(doc, ['项目', '测算'], [
    ['100 人年人力成本（含社保公积金）', '按人均 15 万/年 = 1500 万/年'],
    ['办公场地（100 人）', '约 60—100 万/年'],
    ['差旅与业务费用', '约 200—300 万/年'],
    ['合计', '约 1800—2000 万/年'],
], widths=[7.0, 8.8], fs=9.5)
body(doc, '我们公司注册资本 100 万，现在 1 个人。'
          '向丽水承诺 100 人团队，等于承诺一个我们自己都养不起的组织——'
          '真签了，第一年就会因为发不出工资而崩盘，那才是最坏的结果。')
para(doc, '改法（建议）：', size=10.5, bold=True, color=BLUE, first=0.74, after=4)
table(doc, ['原方案', '改后方案', '为什么'], [
    ['100 人全职团队', '3—5 人核心团队（项目/产业研究/企业对接）', '控制成本，保证能发工资'],
    ['—', '+ AI 工具替代大量基础工作', '信息筛选、初筛、材料整理由 AI 做'],
    ['—', '+ 300—500 人「招商合伙人」网络（兼职，按成交付费）', '浙江各地商会、行业协会、投资机构的人，'
                                                            '不需要底薪，成交才付佣金'],
], widths=[4.0, 6.4, 5.4], fs=9)
body(doc, '这个结构的意义：不承诺「我有 100 人」，而是承诺「我能触达 100 人以上的资源网络」。'
          '前者是成本，后者是能力。')

para(doc, '', after=6)
h2(doc, '2.3 第 3 项：供应链体系 —— ⚠️ 要重构说法')
body(doc, '你列的大厂里，必须分两类看：')
table(doc, ['企业', '能不能「引入」丽水', '现实判断'], [
    ['华为', '⚠️ 部分可能', '我们已有华为服务商关系，可对接生态合作、供应链配套、'
                          '数字政府项目，但不是「把华为搬来」'],
    ['特斯拉 / 比亚迪 / 吉利 / 零跑 / 小鹏', '❌ 几乎不可能', '整车厂选址看的是供应链半径、市场、物流、'
                                                        '土地与人才密度。丽水是浙西南山区，'
                                                        '物流成本高，不具备整车制造条件'],
    ['宇树科技（具身智能）', '⚠️ 可探索', '丽水可提供应用场景（文旅、巡检、农业），'
                                        '用场景换技术合作与数据采集基地，比「引进总部」现实'],
], widths=[4.2, 4.0, 7.6], fs=9)
para(doc, '改法（建议）：', size=10.5, bold=True, color=BLUE, first=0.74, after=4)
body(doc, '不要说「帮你引进特斯拉」，要说「帮你建**大厂供应链配套对接通道**」。'
          '这两件事的差别在于：')
bullet(doc, '前者承诺的是结果（大厂来不来），我们控制不了')
bullet(doc, '后者承诺的是过程（我们把丽水的配套能力整理好、把对接渠道建起来、把线索递过去），我们能控制')
body(doc, '具体可交付物：')
bullet(doc, '丽水供应链能力清单（本地精密制造、轴承、电子配套企业的产能与资质）')
bullet(doc, '目标大厂采购体系对接（一级供应商名录、准入门槛、认证要求）')
bullet(doc, '配套机会地图（哪些零部件环节丽水有能力承接、缺什么）')
bullet(doc, '季度对接会（把大厂采购与丽水企业拉到一起，可线上可线下）')

para(doc, '', after=6)
h2(doc, '2.4 第 4 项：AI 短剧 —— ✅ 数字成立，但逻辑要换')
body(doc, '你澄清了是「AI 短剧」不是真人短剧，这一条要重新评估——'
          '结论从「数字夸张」变成「数字成立，但竞争格局要看清」。')

para(doc, '先看行业真实数据（2026 年公开信息）：', size=10.5, bold=True, color=BLUE, first=0.74, after=4)
table(doc, ['指标', '实际情况'], [
    ['产量', '2026 年一季度全行业上线微短剧 12.8 万部，其中 AI 微短剧 12.2 万部，占比超 95%'],
    ['成本', '普通 AI 短剧 2—5 万元/部；精品约 10 万元/部（真人剧 60—100 万元/部）'],
    ['周期', 'AI 剧 10—15 天（真人剧 1 个多月）'],
    ['产能', '6 人团队 + 自动化智能体，月产能可从 1 部提到 5 部'],
    ['市场', '2026 年国内 AI 剧/漫剧市场约 400 亿元，用户超 6 亿'],
], widths=[3.0, 12.8], fs=9.5)

para(doc, '', after=5)
body(doc, '按这个产能算，你原来的数字是成立的：')
table(doc, ['你的目标', '折算', '判断'], [
    ['50—100 家公司', '—', '团队规模合理，但要看丽水拿什么吸引'],
    ['年产 1000 部', '50 家 × 20 部/年', '容易，低于单团队产能'],
    ['年产 10000 部', '100 家 × 100 部/年', '可能。按 6 人团队月产 5 部算，年产能 60 部；'
                                        '100 家即使只有一半跑满，也能到 3000—5000 部，'
                                        '做到 10000 部需要公司数或单产再往上走'],
], widths=[3.6, 4.4, 7.8], fs=9)

para(doc, '', after=6)
callout(doc, [
    ('但有两个问题必须正视', True, RED),
    ('① 产能过剩：行业已经出现「AI 短剧产能严重过剩」的判断，'
     '单纯堆产量没有意义，最后拼的是分发与变现。', False, BODY),
    ('② 杭州已经先动手了：上城区推出「AIGC 视听黄金十条」，'
     '大模型采购补贴 20%，把 AI 短剧、漫剧、译配、投流全链条纳入政策包；'
     '西湖区启动「西湖 AI 影视谷」。丽水如果只给场地，抢不过杭州。', False, RED),
], fill='FFF3F3')

para(doc, '', after=6)
para(doc, '丽水的差异化在哪（这是方案能不能成立的关键）：', size=10.5, bold=True, color=BLUE, first=0.74, after=4)
body(doc, 'AI 短剧的成本结构是「算力 + Token + 创意」，**不是外景 + 剧组**。'
          '所以丽水的「山水好拍戏」这个卖点在这个赛道是无效的——'
          '不需要实景，一台机器就能生成。')
body(doc, '丽水真正能打的是另外三张牌：')
table(doc, ['牌', '说明', '可信度'], [
    ['绿电与算力成本', '丽水是浙江生态屏障，水电与绿电资源丰富，'
                    '在算力成本上有结构性优势。AI 视频生成是算力密集型，这一条直接打成本', '高'],
    ['生活与办公成本', '相比杭州，房租、人力、日常成本明显更低，'
                    '适合内容团队长期驻扎', '高'],
    ['政策差异化', '杭州补 Token，丽水可以补算力/场地/人才/税收，'
                '形成互补而不是硬拼', '中（取决于丽水能给什么）'],
], widths=[3.2, 8.4, 4.2], fs=9)

para(doc, '', after=5)
body(doc, '建议的定位：不说「丽水是短剧拍摄基地」（那是真人剧逻辑，且丽水拼不过横店、象山），'
          '而说「**丽水是 AI 短剧的算力与内容生产基地**」——'
          '靠低成本算力和低生活成本，吸引 AI 内容团队把「生产环节」放在丽水。')

para(doc, '', after=4)
para(doc, '调整后的数字（仍然激进但站得住）：', size=10.5, bold=True, color=BLUE, first=0.74, after=4)
table(doc, ['年度', '引入 AI 短剧公司', '年产短剧', '说明'], [
    ['第 1 年', '10—15 家', '300—500 部', '先跑通「来丽水能低成本生产」的样板'],
    ['第 2 年', '25—40 家', '1500—3000 部', '形成集聚，配套（算力、配音、剪辑、发行）跟上'],
    ['第 3 年', '50—80 家', '5000—10000 部', '成为区域 AI 内容生产基地'],
], widths=[2.2, 4.2, 3.4, 6.6], fs=9)
body(doc, '三年做到 10000 部，相当于从 0 做到全国 AI 短剧年产量的 2% 左右。'
          '这个数字放在 AI 短剧的语境下是**可以论证的**，不是拍脑袋。')

h2(doc, '2.5 第 5 项：招商直播平台 —— ✅ 可行，但要定运营主体')
body(doc, '技术层面不难：我们有短视频与直播的技术积累，搭一个直播间 + 推流 + 回放 + 意向登记，成本很低。')
body(doc, '真正的难点是：谁来持续产出内容？')
bullet(doc, '如果丽水招商局自己播 → 需要培训、需要选题、需要排期，他们会觉得是负担')
bullet(doc, '如果我们代运营 → 需要人、需要预算，这部分要单独报价')
bullet(doc, '建议：平台我们建，前 3 个月我们代运营跑通 SOP，之后移交给丽水，我们做技术支持')
body(doc, '直播内容建议：')
bullet(doc, '「丽水产业带你看」—— 每月 1 场，走进园区/企业/拍摄基地')
bullet(doc, '「招商政策解读」—— 政策发布后 3 天内做一期解读，这是企业最想看的')
bullet(doc, '「企业家面对面」—— 已落户企业现身说法，比政府讲更有说服力')

# ---------------- 三、调整后的方案 ----------------
doc.add_page_break()
h1(doc, '三、调整后的建议方案（可直接拿去谈）')

body(doc, '把五项重新组合成「一个入口 + 三个能力」，逻辑更清楚，也更容易被批复。')

table(doc, ['层', '内容', '对应原提议', '交付周期'], [
    ['入口层', '丽水招商引资数字化平台（专题页 + 政策库 + 产业地图 + 载体库 + AI 问答 + 意向登记）',
     '第 1 项', '4 周'],
    ['能力层一', '招商线索与对接服务（核心团队 + 合伙人网络 + 大厂供应链通道）',
     '第 2、3 项（改后）', '持续'],
    ['能力层二', 'AI 短剧产业招商（分三年，第 1 年 10—15 家 / 300—500 部）',
     '第 4 项（改后）', '持续'],
    ['能力层三', '招商直播平台（建设 + 前 3 个月代运营 + 移交）',
     '第 5 项', '6 周'],
], widths=[2.2, 8.4, 3.2, 2.0], fs=9)

para(doc, '', after=8)
h2(doc, '3.1 为什么这样组合更好')
bullet(doc, '先给一个看得见摸得着的东西（数字化平台），建立信任')
bullet(doc, '再谈需要长期投入的能力（线索、供应链、短剧），这时对方已经有信心')
bullet(doc, '平台是入口，后续所有服务都在平台上有留痕，他们能看到我们干了什么')
bullet(doc, '不承诺控制不了的结果（大厂入驻、短剧产量），只承诺能控制的过程')

para(doc, '', after=6)
h2(doc, '3.2 谈判要点')
table(doc, ['对方可能问', '怎么答'], [
    ['你们公司才成立，凭什么做这个？',
     '承认成立时间短，但强调：平台已经跑起来（1,800 条信息、361 用户、185 条政策数据），'
     '这是可见的。而且我们不要求大额预付，按里程碑付费。'],
    ['100 人团队怎么保证？',
     '不承诺 100 人编制。承诺「3—5 人核心 + 300 人以上合伙人网络」，'
     '并说明这比 100 个拿底薪的人更能带来真实线索。'],
    ['能引进特斯拉吗？',
     '明确说不能。但能建供应链配套对接通道，'
     '把丽水精密制造企业的能力递到大厂采购体系里。这比空头承诺有价值。'],
    ['短剧 10000 部做不到吧？',
     '主动说做不到，并给出行业参照（全国 3—4 万部）。'
     '提出三年做到 1200 部的路径。主动砍数字反而建立信任。'],
    ['预算怎么算？',
     '分阶段：平台建设一次性 + 年度服务费 + 成交佣金。'
     '第一年总额控制在百万级，不给财政压力。'],
], widths=[4.6, 11.2], fs=9)

# ---------------- 四、风险 ----------------
doc.add_page_break()
h1(doc, '四、必须提前想清楚的风险')

table(doc, ['风险', '后果', '应对'], [
    ['承诺了做不到的数字', '第一年就被追责，合作终止，还可能影响公司信用',
     '现在就砍掉 100 人、10000 部、引进大厂这三类承诺'],
    ['政府付款周期长', '现金流断裂（我们账上钱不多）',
     '要求按里程碑付款，首期不低于 30%；不接受纯后付费'],
    ['考核指标绑死', '完不成要退款或罚款',
     '只接受我们可控的指标（平台上线、线索数量、对接场次），'
     '不接受「引进 N 个亿元项目」这类结果指标'],
    ['招商数据涉密', '数据合规风险',
     '签保密协议；数据存储与访问权限写清楚；涉密数据不进我们的公有云'],
    ['丽水内部人事变动', '项目停摆',
     '尽量把合作写进正式协议而不是口头，绑定部门而非个人'],
    ['AI 短剧产能过剩 + 杭州竞争', '招来的公司赚不到钱，留不住',
     '按落地企业数付费；重点谈算力成本优势而不是场地优势；'
     '不做重资产投入（不建影棚）'],
], widths=[3.6, 5.6, 6.6], fs=9)

para(doc, '', after=8)
callout(doc, [
    ('最重要的一条', True, RED),
    ('不要为了拿下项目而承诺做不到的事。'
     '政府项目的特点是「签的时候容易，交付的时候要命」——'
     '完不成不光是退款，还会进入不良记录，以后在浙江范围内接政府项目都会被查。', False, BODY),
], fill='FFF3F3')

# ---------------- 五、我们的真实家底 ----------------
h1(doc, '五、我们的真实家底（谈判时要能说清）')

table(doc, ['维度', '实际情况'], [
    ['公司', '杭州硕鱼科技有限公司，2026-11-23 成立，注册资本 100 万，在职 1 人'],
    ['平台', '小鱼来了，1,807 条产业信息（已发布 1,711）'],
    ['其中招投标', '1,518 条，自动采集，每日更新'],
    ['注册用户', '361 人'],
    ['政策数据', '185 条（浙江省 40 + 杭州市 26 + 官方通知 119）'],
    ['场景数据', '30 条（杭州 AI+X 官方场景需求 10 + 技术能力方 20）'],
    ['合作资源', '华为官方服务商 / 经销商（浙江）；强脑科技 BrainCo 战略合作'],
    ['技术', '零依赖 Node 架构，三端（Web / H5 / 小程序），AI 标题摘要匹配'],
    ['短板', '成立时间短、无政府项目业绩、无营收、无专职招商团队'],
], widths=[3.6, 12.2], fs=9.5)

para(doc, '', after=6)
body(doc, '最后一行（短板）要主动说，不要等对方问。'
          '政府招商干部最怕的是「包装得很漂亮但一查什么都没有」。'
          '主动承认 + 给出低风险的验证方式（先做平台、按里程碑付费），比硬撑更可信。')

para(doc, '', after=20)
para(doc, '提示：本文件是内部评估，不要直接发给丽水。'
          '对外请用配套的《招商引资数字化服务申请书》与《报价单》。',
     size=10, color=RED, align=WD_ALIGN_PARAGRAPH.CENTER)

out = os.path.join(os.getcwd(), 'docs', '丽水招商-可行性分析与调整建议（内部）.docx')
os.makedirs(os.path.dirname(out), exist_ok=True)
doc.save(out)
print('OK:', out)
print('paragraphs:', len(doc.paragraphs), 'tables:', len(doc.tables))
