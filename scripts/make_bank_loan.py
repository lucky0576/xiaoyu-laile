# -*- coding: utf-8 -*-
"""
生成《小鱼来了 · 银行创业贷款申请材料》(DOCX)

政策依据：杭州市创业担保贷款
  · 个人创业担保贷款：最高 50 万元，登记注册距首次申请在 5 年内
  · 利率不超过合同签订日 LPR + 50BP
  · 重点人群（毕业 5 年内高校毕业生等）可享全额贴息
  · 小微企业：按吸纳重点人群就业数 × 20 万元计算，最高 300 万元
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
         before=0, after=6, line=1.7, first=0):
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


def table(doc, headers, rows, widths=None, fs=9.5, header_fill='0D2B4E', bold_last=False):
    t = doc.add_table(rows=1, cols=len(headers))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.style = 'Table Grid'
    # 关掉自适应，否则 Word/WPS 会按内容重算列宽，set 的宽度不生效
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
        shade(c, header_fill)
    for ri, row in enumerate(rows):
        cells = t.add_row().cells
        is_last = bold_last and ri == len(rows) - 1
        for i, v in enumerate(row):
            cells[i].text = ''
            p = cells[i].paragraphs[0]
            _v = str(v)
            _numeric = bool(_re.fullmatch(r'[\d\.,%\-—/]+', _v.strip())) if _v.strip() else False
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if _numeric else WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.space_before = Pt(3)
            p.paragraph_format.space_after = Pt(3)
            p.paragraph_format.line_spacing = 1.32
            set_font(p.add_run(str(v)), size=fs, bold=is_last, color=RGBColor(0x16, 0x20, 0x2E))
            if is_last:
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


def callout(doc, lines, fill='F0F9FA'):
    t = doc.add_table(rows=1, cols=1)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    c = t.rows[0].cells[0]
    shade(c, fill)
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
sec.left_margin = sec.right_margin = Cm(2.2)
sec.top_margin = sec.bottom_margin = Cm(2.2)

st = doc.styles['Normal']
st.font.name = FONT
st.font.size = Pt(10.5)
st.element.rPr.rFonts.set(qn('w:eastAsia'), FONT)

# ---------------- 封面 ----------------
for _ in range(5):
    para(doc, '', after=0)
para(doc, '创业担保贷款申请材料', size=32, bold=True, color=NAVY, align=WD_ALIGN_PARAGRAPH.CENTER, after=10)
para(doc, '（个人创业担保贷款）', size=14, color=TEAL, align=WD_ALIGN_PARAGRAPH.CENTER, after=44)
hrule(doc)
para(doc, '杭州硕鱼科技有限公司', size=14, bold=True, color=NAVY, align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
para(doc, '统一社会信用代码 91330108MAKRA7183D', size=10, color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, after=4)
para(doc, '法定代表人：卢云', size=10, color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, after=36)
para(doc, '申请金额：人民币 50 万元', size=13, bold=True, color=GOLD, align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
para(doc, '申请期限：36 个月', size=11, color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, after=40)
para(doc, '2026 年 11 月', size=11, color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER)

doc.add_page_break()

# ---------------- 一、申请主体 ----------------
h1(doc, '一、申请主体基本情况')

table(doc, ['项目', '内容'], [
    ['企业名称', '杭州硕鱼科技有限公司'],
    ['统一社会信用代码', '91330108MAKRA7183D'],
    ['企业类型', '有限责任公司（自然人独资）'],
    ['法定代表人', '卢云'],
    ['注册资本', '壹佰万元整（实缴）'],
    ['成立日期', '2026 年 11 月 23 日'],
    ['注册地址', '浙江省杭州市滨江区西兴街道滨文路 7 号 1 幢 24 楼 2402-4 室'],
    ['登记机关', '杭州高新技术产业开发区（滨江）市场监督管理局'],
    ['经营范围', '软件开发；人工智能应用软件开发；人工智能基础软件开发；人工智能理论与算法软件开发；'
                '人工智能行业应用系统集成服务；互联网数据服务；大数据服务；信息技术咨询服务；'
                '信息系统集成服务；广告设计、代理、发布；会议及展览服务；创业空间服务等'],
    ['在职人数', '1 人（法定代表人）'],
    ['主营业务', 'AI 产业信息与场景对接平台「小鱼来了」的研发与运营'],
], widths=[4.0, 11.0], fs=9.5)

para(doc, '', after=6)
body(doc, '公司于 2026 年 11 月 23 日经杭州市滨江区市场监督管理局核准设立，'
          '登记注册时间距本次首次申请创业担保贷款不足 1 个月，符合「登记注册距首次申请在 5 年内」的'
          '个人创业担保贷款申请条件。')

# ---------------- 二、经营现状 ----------------
h1(doc, '二、项目概述与经营现状')

h2(doc, '2.1 项目是什么')
body(doc, '小鱼来了是面向中国中小企业的 AI 产业信息与场景对接平台。'
          '平台把散落在微信群、政府网站、公开渠道的项目、招投标、贸易、政策、场景需求，'
          '用 AI 结构化后精准匹配给对的人。')

h2(doc, '2.2 已经做出来的东西（截至 2026-11-29 生产库实时数据）')
table(doc, ['指标', '数值', '说明'], [
    ['平台信息总量', '1,807 条', '已发布 1,711 条'],
    ['其中招投标', '1,518 条', '自动采集，每日更新'],
    ['用户发布内容', '289 条', '项目 149 · 贸易 87 · 活动 32 · 其他 21'],
    ['注册用户', '361 人', '运营约 50 天累计'],
    ['资讯内容', '1,575 条', '多渠道聚合'],
    ['政策数据', '185 条', '浙江 40 + 杭州 26 + 官方通知 119'],
    ['场景数据', '30 条', '官方场景需求 10 + 技术能力方 20'],
    ['AI 调用', '3,000 次', '标题生成 / 摘要 / 匹配'],
    ['已上线模块', '10 个', '信息发布 / 招投标 / 需求广场 / 政策 / 场景 / OPC / AI / 短视频 / 微信等'],
], widths=[4.2, 3.4, 7.4], fs=9.5)

para(doc, '', after=6)
callout(doc, [
    ('必须如实说明的一点', True),
    ('公司成立仅 1 周，目前营业收入为 0，无银行流水、无纳税记录。'
     '本笔贷款用于把已验证的产品推向收费阶段，还款来源为预计产生的经营收入与创始人自有资金，'
     '不依赖任何未落地的承诺。', False),
], fill='FDF6EC')

h2(doc, '2.3 已具备的资源')
bullet(doc, '技术资产：完整可运行的三端平台（Web / H5 / 小程序），62 个前端模块，零依赖 Node.js 架构，服务器成本极低。')
bullet(doc, '数据资产：1,807 条结构化产业信息、185 条政策数据、30 条场景供需数据，且持续自动更新。')
bullet(doc, '生态资源：华为官方服务商 / 经销商（浙江）；强脑科技 BrainCo 战略合作；'
            '杭州市 AI+X 场景平台需求数据对接。')
bullet(doc, '微信生态：公众号「小鱼来了AI」（服务号，AppID wxe9a1951ac87f77bc）已完成技术对接。')
bullet(doc, '知识产权：软件著作权申请材料已准备（平台核心代码与设计文档）。')

# ---------------- 三、贷款需求 ----------------
h1(doc, '三、贷款需求')

table(doc, ['项目', '内容'], [
    ['申请贷款品种', '个人创业担保贷款'],
    ['申请金额', '人民币 50 万元'],
    ['申请期限', '36 个月'],
    ['还款方式', '按月付息、到期一次还本（可按经办银行要求调整）'],
    ['贷款用途', '平台商业化落地：团队组建、市场获客、产品研发、内容数据建设、资质合规'],
    ['担保方式', '申请创业担保基金担保；如经办银行要求，法定代表人可提供个人连带责任保证'],
    ['政策依据', '《杭州市创业担保贷款实施办法》——个人创业担保贷款最高 50 万元，'
                '利率不超过合同签订日 LPR+50BP，重点人群可申请全额贴息'],
], widths=[4.0, 11.0], fs=9.5)

para(doc, '', after=6)
h2(doc, '3.1 为什么是 50 万元')
body(doc, '按现有产品与已验证的获客路径测算，50 万元可以支撑 12 个月的商业化推进，'
          '把「有产品、有用户、无收入」推进到「有付费客户、月收入覆盖成本」。'
          '再少的钱不足以组建最小销售团队，再多的钱在现阶段也用不完，会造成资金闲置和利息浪费。')

doc.add_page_break()

# ---------------- 四、融资用途（核心） ----------------
h1(doc, '四、融资用途')

body(doc, '50 万元全部用于公司主营业务经营，不用于购置房产、股票、理财或其他非经营性支出。'
          '按用途分为六类：')

table(doc, ['序号', '用途', '金额（万元）', '占比', '具体内容'], [
    ['1', '团队组建', '15.0', '30%',
     '销售 2 人（底薪 5,000×2×12）＋ 内容运营 1 人（6,000×12）＋ 社保公积金＋业绩提成'],
    ['2', '市场获客', '9.0', '18%',
     '线下产业活动 3 万、线上投放 4 万、物料与展会 2 万'],
    ['3', '产品研发', '7.0', '14%',
     '服务器与带宽 2 万、AI 接口调用 2.5 万、移动端与匹配算法优化 2.5 万'],
    ['4', '内容与数据', '7.0', '14%',
     '政策库扩至浙江 11 市 3 万、场景数据采集 2 万、资讯聚合 2 万'],
    ['5', '资质与合规', '4.0', '8%',
     'ICP 备案与等保、微信认证、软件著作权登记、法律与财务代理'],
    ['6', '运营周转', '8.0', '16%',
     '办公场地租金、差旅、日常运营备用金'],
    ['', '合计', '50.0', '100%', ''],
], widths=[1.2, 3.0, 2.4, 1.4, 7.0], fs=9, bold_last=True)

para(doc, '', after=8)
h2(doc, '4.1 分月资金使用计划')
body(doc, '资金不是一次性花完，按 12 个月分批投入，前期以团队和市场为主，'
          '后期逐步转向内容与合规。')

table(doc, ['月份', '团队', '市场', '研发', '内容数据', '合规', '周转', '当月合计', '累计'], [
    ['第 1—3 月', '3.6', '2.4', '2.0', '1.6', '1.6', '2.0', '13.2', '13.2'],
    ['第 4—6 月', '3.8', '2.4', '1.8', '1.8', '1.2', '2.0', '13.0', '26.2'],
    ['第 7—9 月', '3.8', '2.2', '1.7', '1.8', '0.8', '2.0', '12.3', '38.5'],
    ['第 10—12 月', '3.8', '2.0', '1.5', '1.8', '0.4', '2.0', '11.5', '50.0'],
    ['合计', '15.0', '9.0', '7.0', '7.0', '4.0', '8.0', '50.0', '—'],
], widths=[2.4, 1.7, 1.7, 1.7, 2.0, 1.5, 1.5, 2.0, 1.6], fs=8.5, bold_last=True)

para(doc, '', after=8)
h2(doc, '4.2 每一项用途的产出')
table(doc, ['用途', '投完之后的产出'], [
    ['团队组建 15 万', '形成 3 人最小商业化团队，销售可独立完成陌拜与签约，'
                      '运营可独立维护政策库与内容'],
    ['市场获客 9 万', '完成 6—8 场产业活动，获取 1,500—2,000 条有效线索，'
                     '预计转化 150—200 个注册用户'],
    ['产品研发 7 万', '移动端体验达到可投放水平；AI 匹配准确率提升，'
                     '减少人工审核；服务器可支撑 5,000 用户'],
    ['内容与数据 7 万', '政策库从杭州扩展到浙江 11 个地级市（预计 400+ 条）；'
                       '场景数据从 30 条扩到 150 条'],
    ['资质与合规 4 万', '完成 ICP 备案、微信认证、软件著作权登记；'
                       '具备向政府与企业客户交付的资质前提'],
    ['运营周转 8 万', '保障 12 个月场地与日常开支，不因现金流中断影响业务'],
], widths=[4.2, 10.8], fs=9)

# ---------------- 五、还款来源 ----------------
h1(doc, '五、还款来源与还款计划')

h2(doc, '5.1 还款来源（按可靠性排序）')

table(doc, ['来源', '测算依据', '预计金额'], [
    ['第一还款来源：企业服务收入',
     '面向杭州中小企业提供尽调报告、区域产业数据、政策申报服务。'
     '按客单价 2—20 万元/年，第 1 年签约 8—12 家测算',
     '40—80 万元/年'],
    ['第二还款来源：政策申报服务佣金',
     '按成功到账补贴金额的 15%—20% 收取。杭州政策库已有 26 项可申报补贴，'
     '按服务 20 家企业、平均每家中 5 万元计算',
     '15 万元/年'],
    ['第三还款来源：创始人自有资金与个人收入',
     '法定代表人卢云个人可提供还款保障，必要时以个人资产补足',
     '可覆盖 1 年本息'],
    ['第四还款来源：政府补贴',
     '省科技型中小企业认定奖励 1—2 万元、'
     '小微企业与重点群体吸纳补贴等',
     '2—5 万元'],
], widths=[4.4, 8.6, 2.0], fs=9)

para(doc, '', after=8)
h2(doc, '5.2 还款计划')
body(doc, '以贷款 50 万元、期限 36 个月、年利率按合同签订日 LPR+50BP 测算（假设 LPR 为 3.45%，'
          '即年利率约 3.95%），按月付息、到期还本：')

table(doc, ['期间', '月还利息（元）', '偿还本金（元）', '说明'], [
    ['第 1—12 月', '约 1,646', '0', '只付息，资金全部投入经营'],
    ['第 13—24 月', '约 1,646', '0', '只付息，此时已有稳定收入'],
    ['第 25—36 月', '约 1,646', '0', '开始计提还本准备金'],
    ['第 36 月', '约 1,646', '500,000', '到期一次性还本'],
    ['利息合计', '约 59,256', '—', '三年总利息约 5.93 万元'],
], widths=[3.4, 3.6, 3.6, 4.4], fs=9)

para(doc, '', after=6)
body(doc, '若获得全额贴息（重点人群），三年利息由财政承担，实际融资成本接近零。'
          '即使不享受贴息，按上述测算，第 2 年起的企业服务收入即可覆盖利息支出，'
          '到期本金通过两年经营积累偿还。')

para(doc, '', after=6)
callout(doc, [
    ('诚实说明', True),
    ('上述收入预测基于产品现有数据与已接触客户的意向，不是已签约合同。'
     '银行审核时可能会要求提供担保人或抵押物，我们理解并配合。', False),
], fill='FDF6EC')

# ---------------- 六、风险 ----------------
h1(doc, '六、风险分析与应对')

table(doc, ['风险', '应对措施'], [
    ['公司成立时间短，无经营历史',
     '贷款分批使用，先小规模验证付费意愿再放量；法定代表人承担连带责任保证'],
    ['收入尚未产生',
     '前 6 个月以企业服务单一产品试点，签一单交付一单，不做大规模预投入'],
    ['市场竞争激烈',
     '聚焦杭州本地政策与场景数据这一差异化切口，不与大厂打通用平台正面竞争'],
    ['技术迭代风险',
     '零依赖架构，维护成本低；AI 能力按需调用第三方接口，不锁定单一供应商'],
    ['政策变动风险',
     '政策数据只是入口之一，核心资产是用户关系与数据沉淀，不依赖单一政策'],
], widths=[4.2, 10.8], fs=9)

# ---------------- 七、政策依据 ----------------
h1(doc, '七、政策依据与可享受的支持')

h2(doc, '7.1 创业担保贷款政策要点')
bullet(doc, '贷款对象：在杭州市创办经营实体、登记注册距首次申请在 5 年内的创业者。')
bullet(doc, '贷款额度：个人创业担保贷款最高不超过 50 万元。')
bullet(doc, '贷款利率：不超过贷款合同签订日 LPR+50BP。')
bullet(doc, '贴息政策：在校大学生、毕业 5 年以内高校毕业生、登记失业半年以上人员、'
            '就业困难人员、持证残疾人、自主就业退役军人等重点人群，可按贷款利率给予全额贴息。')
bullet(doc, '担保方式：由创业担保基金提供担保，具体以经办银行审核要求为准。')
bullet(doc, '经办流程：人力社保部门资格认定 → 经办银行审核放款 → 按期还本付息 → 申请贴息。')

para(doc, '', after=6)
h2(doc, '7.2 公司可叠加申请的其他政策（同一主体可分别申报）')
table(doc, ['政策', '金额', '状态'], [
    ['大学生创业无偿项目资助', '5—20 万元 + 房租补贴 10 万元', '拟申请'],
    ['浙江省科技型中小企业', '1—2 万元', '拟申请（需成立满 1 年）'],
    ['杭州市「润苗计划」', '10 万元 + 贷款贴息最高 20 万元/年', '拟申请（需先认定省科小）'],
    ['小微企业招用高校毕业生社保补贴', '约 1.55 万元/人', '招人后申请'],
    ['科技型中小企业租金补助', '租金 60%，人均 10 ㎡', '入驻孵化器后申请'],
], widths=[6.0, 6.6, 2.4], fs=9)

para(doc, '', after=6)
body(doc, '本项目已按上述政策条件逐项对照，符合的部分会在达标后立即申报，'
          '可部分对冲利息支出、增强还款能力。')

# ---------------- 八、附件 ----------------
h1(doc, '八、附件清单')

table(doc, ['序号', '材料', '状态'], [
    ['1', '营业执照副本（复印件加盖公章）', '已有'],
    ['2', '法定代表人身份证（正反面复印件）', '已有'],
    ['3', '公司章程', '已有'],
    ['4', '经营场所租赁合同 / 产权证明', '已有'],
    ['5', '创业担保贷款资格认定申请表', '待填（人力社保部门领取）'],
    ['6', '创业项目计划书 / 商业计划书', '已有（另附）'],
    ['7', '公司银行账户开户许可 / 对公账户信息', '已有'],
    ['8', '近 3 个月财务报表（成立不足 3 个月提供成立至今）', '待出（财务代理出具）'],
    ['9', '软件著作权登记证书 / 受理通知书', '申请中'],
    ['10', '重点人群身份证明（毕业证 / 学历证明等）', '视认定类别提供'],
    ['11', '平台运营数据截图（用户数、信息量、访问量）', '已有'],
    ['12', '合作意向协议（华为 / 强脑科技等）', '已有'],
], widths=[1.2, 10.0, 3.8], fs=9)

para(doc, '', after=16)
hrule(doc)
para(doc, '申请单位（盖章）：杭州硕鱼科技有限公司', size=10.5, color=BODY, after=4)
para(doc, '法定代表人（签字）：卢云', size=10.5, color=BODY, after=4)
para(doc, '联系电话：134 5669 3544', size=10.5, color=BODY, after=4)
para(doc, '日期：2026 年 11 月    日', size=10.5, color=BODY)

out = os.path.join(os.getcwd(), 'docs', '小鱼来了-银行创业贷款申请材料.docx')
os.makedirs(os.path.dirname(out), exist_ok=True)
doc.save(out)
print('已生成:', out)
print('段落:', len(doc.paragraphs), '表格:', len(doc.tables))
