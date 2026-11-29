# -*- coding: utf-8 -*-
"""
生成《小鱼来了 · 项目情况说明》(DOCX)

定位：贷款 / 补贴 / 大赛申报时的核心附件，3 页讲清「这是个什么项目、做到哪一步了、
钱怎么用、能挣多少」。银行客户经理看材料先看这一份。

数据基准：2026-11-29 生产库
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
         before=0, after=5, line=1.65, first=0):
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
    p.paragraph_format.space_before = Pt(11)
    p.paragraph_format.space_after = Pt(5)
    p.paragraph_format.line_spacing = 1.25
    set_font(p.add_run(t), size=13, bold=True, color=NAVY)
    # 标题下短横线
    pPr = p._p.get_or_add_pPr()
    pbdr = OxmlElement('w:pBdr')
    b = OxmlElement('w:bottom')
    b.set(qn('w:val'), 'single')
    b.set(qn('w:sz'), '12')
    b.set(qn('w:space'), '2')
    b.set(qn('w:color'), '0D2B4E')
    pbdr.append(b)
    pPr.append(pbdr)


def body(doc, t):
    return para(doc, t, size=10.5, color=BODY, first=0.74, after=5, line=1.7)


def bullet(doc, t):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.left_indent = Cm(0.95)
    pf.first_line_indent = Cm(-0.38)
    pf.space_before = Pt(0)
    pf.space_after = Pt(2)
    pf.line_spacing = 1.6
    set_font(p.add_run('· '), size=10.5, bold=True, color=TEAL)
    set_font(p.add_run(t), size=10.5, color=BODY)


def shade(cell, hexcolor):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), hexcolor)
    tcPr.append(shd)


def table(doc, headers, rows, widths=None, fs=9, header_fill='0D2B4E', bold_last=False,
          center_cols=None):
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
        shade(c, header_fill)

    for ri, row in enumerate(rows):
        cells = t.add_row().cells
        is_last = bold_last and ri == len(rows) - 1
        for i, v in enumerate(row):
            cells[i].text = ''
            p = cells[i].paragraphs[0]
            _v = str(v)
            numeric = bool(_re.fullmatch(r'[\d\.,%\-—/（）()万元人年月:：]+', _v.strip())) if _v.strip() else False
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if (numeric or (center_cols and i in center_cols)) else WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.space_before = Pt(2)
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.line_spacing = 1.28
            set_font(p.add_run(_v), size=fs, bold=is_last, color=RGBColor(0x16, 0x20, 0x2E))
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
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.line_spacing = 1.55
        set_font(p.add_run(text), size=10, bold=bold, color=NAVY if bold else BODY)
    t.rows[0]._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
    return t


# ====================================================================== #
doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
sec.left_margin = sec.right_margin = Cm(2.0)
sec.top_margin = Cm(1.9)
sec.bottom_margin = Cm(1.9)

st = doc.styles['Normal']
st.font.name = FONT
st.font.size = Pt(10.5)
st.element.rPr.rFonts.set(qn('w:eastAsia'), FONT)

# ---------------- 抬头 ----------------
para(doc, '项 目 情 况 说 明', size=20, bold=True, color=NAVY, align=WD_ALIGN_PARAGRAPH.CENTER, after=4)
para(doc, '杭州硕鱼科技有限公司 · 「小鱼来了」AI 产业信息与场景对接平台',
     size=11, color=TEAL, align=WD_ALIGN_PARAGRAPH.CENTER, after=10)

# ---------------- 一、基本情况 ----------------
h1(doc, '一、项目基本情况')

table(doc, ['项目', '内容'], [
    ['项目名称', '「小鱼来了」AI 产业信息与场景对接平台'],
    ['项目单位', '杭州硕鱼科技有限公司'],
    ['统一社会信用代码', '91330108MAKRA7183D'],
    ['法定代表人', '卢云'],
    ['成立日期', '2026 年 11 月 23 日'],
    ['注册资本', '100 万元（实缴）'],
    ['项目所在地', '浙江省杭州市滨江区西兴街道滨文路 7 号 1 幢 24 楼 2402-4 室'],
    ['所属行业', '软件和信息技术服务业（国民经济行业分类 I65）'],
    ['项目类型', '数字经济 / 产业互联网 / 人工智能应用'],
    ['建设性质', '新建'],
    ['建设周期', '2026 年 11 月 — 2027 年 12 月（共 14 个月）'],
    ['项目总投资', '80 万元（自筹 30 万 + 申请创业担保贷款 50 万）'],
    ['当前在职人数', '1 人'],
    ['项目联系人', '卢云   134 5669 3544   service@xiaoyulaile.online'],
], widths=[4.2, 12.6], fs=9.5)

# ---------------- 二、建设内容 ----------------
h1(doc, '二、项目建设内容')

body(doc, '本项目建设的是一套面向中小企业的产业信息与对接平台，'
          '核心是把分散在微信群、政府网站、公开渠道的产业信息，用 AI 结构化后精准匹配给对的人。'
          '建设内容分为四大板块：')

table(doc, ['板块', '建设内容', '当前状态'], [
    ['① 信息聚合与结构化',
     '多源采集招投标、项目、贸易、活动、科技成果等信息；AI 自动生成标题、摘要、'
     '识别行业/城市/预算/资质要求',
     '已上线'],
    ['② 政策服务',
     '归集国家、省、市、区四级企业扶持政策；AI 资格自测（企业填几个字段，自动算出能报哪些、'
     '还差什么条件）；政府官网通知自动抓取',
     '已上线'],
    ['③ 场景供需对接',
     '归集政府发布的场景需求与技术能力方；双向匹配打分 + 可解释推荐理由；线上意向登记与撮合留痕',
     '已上线'],
    ['④ 商业化与交付',
     '企业服务（尽调报告 / 区域产业数据）、政策申报代办、会员订阅、城市合伙人',
     '建设中'],
], widths=[3.4, 10.2, 3.2], fs=9, center_cols={2})

para(doc, '', after=3)
body(doc, '平台已完成 Web 端、H5 端、抖音小程序三端开发，'
          '采用零依赖 Node.js 架构，单台服务器即可支撑，运维成本显著低于同类平台。')

# ---------------- 三、技术方案与创新 ----------------
h1(doc, '三、技术方案与创新点')

table(doc, ['创新点', '具体说明'], [
    ['AI 全链路结构化',
     '用户上传 PPT / PDF / Word，AI 自动整理成可读的项目要点，自动打行业、城市、预算标签。'
     '用户不需要填几十个字段，发布门槛从「写 20 分钟」降到「传个文件」'],
    ['可解释匹配',
     '不是黑盒排序，每条推荐都给出「命中了哪些条件」的理由，用户可以判断要不要跟进'],
    ['政策资格自测',
     '把政策申报条件转成可计算的规则，企业填 5—8 个字段就能算出能申报哪些政策、'
     '还差什么条件。这是把「专业代办」的能力产品化'],
    ['零依赖工程架构',
     '不依赖任何第三方框架，整个平台由 1 名创始人 + AI 工具构建，'
     '62 个前端模块、三端共用一套后端。服务器成本是同类的 1/5 以内'],
], widths=[3.8, 13.0], fs=9)

# ---------------- 四、市场与客户 ----------------
h1(doc, '四、市场分析与目标客户')

body(doc, '目标客户是年营收 500 万—2 亿元的杭州中小制造、工程、贸易、科技服务企业。'
          '这类企业的共同痛点是：找项目靠微信群、找政策靠朋友、找不到就错过。')

table(doc, ['市场维度', '数据'], [
    ['杭州市市场主体总量', '超过 180 万户，其中中小企业占比超过 90%'],
    ['杭州每年可申报企业扶持政策', '超过 100 项，涉及补贴资金数十亿元'],
    ['首期目标市场', '杭州市滨江区、余杭区、萧山区的中小科技与制造企业'],
    ['保守测算可触达客户', '杭州约 2 万家有政策申报需求的科技型中小企业'],
    ['三年目标占有率', '约 0.1%（2,000 家注册用户 / 200 家付费客户）'],
], widths=[4.6, 12.2], fs=9)

# ---------------- 五、项目进展 ----------------
h1(doc, '五、项目进展（截至 2026-11-29，生产库实时数据）')

table(doc, ['指标', '数值', '说明'], [
    ['平台信息总量', '1,807 条', '已发布 1,711 条'],
    ['其中招投标信息', '1,518 条', '自动采集，每日更新'],
    ['用户发布内容', '289 条', '项目 149 · 贸易 87 · 活动 32 · 科技成果 11 · 补贴 9 · 悬赏 1'],
    ['注册用户', '361 人', '运营约 50 天累计，单日峰值 48 人'],
    ['资讯内容', '1,575 条', '多源聚合'],
    ['上传文件', '1,817 个', '含 AI 解析'],
    ['AI 调用次数', '3,000 次', '标题生成 / 摘要 / 匹配'],
    ['政策数据', '185 条', '浙江省 40 项 + 杭州市 26 项 + 官方通知 119 条'],
    ['场景供需数据', '30 条', '官方场景需求 10 条 + 技术能力方 20 家'],
    ['已上线功能模块', '10 个', '信息发布 / 招投标 / 需求广场 / 政策 / 场景 / OPC / AI / 短视频 / 微信等'],
], widths=[4.0, 3.0, 9.8], fs=9)

para(doc, '', after=4)
callout(doc, [
    ('需要如实说明', True),
    ('项目已完成产品开发与初步市场验证，但目前营业收入为 0，尚无银行流水与纳税记录。'
     '本项目的资金需求正是用于把「有产品、有用户」推进到「有付费客户」。', False),
], fill='FDF6EC')

# ---------------- 六、投资估算与资金筹措 ----------------
h1(doc, '六、投资估算与资金筹措')

para(doc, '项目总投资 80 万元，其中自筹 30 万元（创始人出资 + 前期投入），'
          '申请杭州市个人创业担保贷款 50 万元。', size=10.5, color=BODY, first=0.74, after=5)

table(doc, ['投资科目', '总投资（万元）', '自筹（万元）', '贷款（万元）', '用途说明'], [
    ['团队组建', '22.0', '7.0', '15.0', '销售 2 人 + 内容运营 1 人，12 个月人力成本'],
    ['市场推广', '12.0', '3.0', '9.0', '产业活动、线上投放、物料展会'],
    ['产品研发', '15.0', '8.0', '7.0', '服务器、AI 接口、移动端与算法优化'],
    ['内容与数据', '12.0', '5.0', '7.0', '政策库扩至浙江 11 市、场景数据采集、资讯聚合'],
    ['资质与合规', '5.0', '1.0', '4.0', 'ICP 备案与等保、微信认证、软著、法务财务'],
    ['运营周转', '14.0', '6.0', '8.0', '场地租金、差旅、日常备用金'],
    ['合计', '80.0', '30.0', '50.0', ''],
], widths=[3.2, 2.8, 2.4, 2.4, 6.0], fs=9, bold_last=True)

# ---------------- 七、实施进度 ----------------
h1(doc, '七、实施进度计划')

table(doc, ['阶段', '时间', '主要工作', '阶段目标'], [
    ['第一阶段', '2026 年 11—12 月', '完成贷款申请与团队招聘；政策库扩至浙江 11 市',
     '3 人团队到岗；政策库 400+ 条'],
    ['第二阶段', '2027 年 1—3 月', '企业服务产品化；签下首批付费客户',
     '付费企业 5 家；月收入 3 万元'],
    ['第三阶段', '2027 年 4—6 月', '市场推广放量；移动端优化；场景对接落地',
     '付费企业 12 家；注册用户 1,500'],
    ['第四阶段', '2027 年 7—9 月', '覆盖杭州主要区县；启动城市合伙人试点',
     '付费企业 20 家；月收入 10 万元'],
    ['第五阶段', '2027 年 10—12 月', '复制到浙江其他地级市；申报省科小与相关资质',
     '年化收入 300 万元；注册用户 3,000；就业 8 人'],
], widths=[2.2, 3.0, 6.6, 5.0], fs=9)

# ---------------- 八、效益预测 ----------------
h1(doc, '八、效益预测')

para(doc, '以下为保守测算，基于现有产品数据与已验证的获客路径，不含未签约意向。',
     size=10, color=GREY, before=2, after=4)

table(doc, ['指标', '2027 年', '2028 年', '2029 年'], [
    ['营业收入（万元）', '300', '800', '1,800'],
    ['营业成本（万元）', '240', '560', '1,180'],
    ['利润总额（万元）', '60', '240', '620'],
    ['净利润（万元）', '约 15', '约 90', '约 260'],
    ['上缴税收（万元）', '约 18', '约 55', '约 130'],
    ['带动就业（人）', '8', '18', '35'],
    ['注册用户（人）', '3,000', '10,000', '30,000'],
    ['付费客户（家）', '20', '80', '200'],
], widths=[4.6, 4.0, 4.0, 4.0], fs=9)

para(doc, '', after=4)
body(doc, '测算假设：① 客单价按企业服务 2—20 万元/年、政策申报按补贴额 15%—20% 抽成；'
          '② 2027 年为起步年，收入主要来自第四季度；③ 净利润按小微企业税收优惠后测算；'
          '④ 未计入政府补贴收入（省科小、创业资助等预计另有 5—15 万元/年）。')

# ---------------- 九、风险与保障 ----------------
h1(doc, '九、风险分析与保障措施')

table(doc, ['风险因素', '保障措施'], [
    ['企业成立时间短、无经营历史',
     '贷款分 12 个月分批使用，先小规模验证付费意愿再放量；法定代表人承担个人连带保证责任'],
    ['收入尚未产生',
     '前 6 个月只做企业服务单一产品，签一单交付一单，不做大规模预投入'],
    ['市场竞争',
     '聚焦杭州本地政策与场景数据这一差异化切口，不与大厂通用平台正面竞争'],
    ['技术迭代',
     '零依赖架构维护成本低；AI 能力按需调用第三方接口，不锁定单一供应商'],
    ['还款保障',
     '还款来源为经营收入 + 创始人自有资金；如符合重点人群条件可申请全额贴息，'
     '融资成本接近零'],
], widths=[4.4, 12.4], fs=9)

para(doc, '', after=10)
para(doc, '项目单位（盖章）：杭州硕鱼科技有限公司', size=10.5, color=BODY, after=4)
para(doc, '法定代表人（签字）：卢云', size=10.5, color=BODY, after=4)
para(doc, '日期：2026 年 11 月    日', size=10.5, color=BODY)

out = os.path.join(os.getcwd(), 'docs', '小鱼来了-项目情况说明.docx')
os.makedirs(os.path.dirname(out), exist_ok=True)
doc.save(out)
print('已生成:', out)
print('段落:', len(doc.paragraphs), '表格:', len(doc.tables))
