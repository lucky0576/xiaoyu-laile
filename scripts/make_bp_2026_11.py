# -*- coding: utf-8 -*-
"""
生成《小鱼来了 · 商业融资计划书》(DOCX)

数据基准日：2026-11-29（生产库真实数据）
"""
import os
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
    p.paragraph_format.space_before = Pt(16)
    p.paragraph_format.space_after = Pt(8)
    p.paragraph_format.line_spacing = 1.3
    set_font(p.add_run(t), size=15, bold=True, color=NAVY)


def h2(doc, t):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(11)
    p.paragraph_format.space_after = Pt(5)
    p.paragraph_format.line_spacing = 1.3
    set_font(p.add_run(t), size=12, bold=True, color=BLUE)


def body(doc, t):
    return para(doc, t, size=10.5, color=BODY, first=0.74, after=7, line=1.75)


def bullet(doc, t):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.left_indent = Cm(1.05)
    pf.first_line_indent = Cm(-0.42)
    pf.space_before = Pt(0)
    pf.space_after = Pt(4)
    pf.line_spacing = 1.7
    set_font(p.add_run('· '), size=10.5, bold=True, color=TEAL)
    set_font(p.add_run(t), size=10.5, color=BODY)


def shade(cell, hexcolor):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), hexcolor)
    tcPr.append(shd)


def table(doc, headers, rows, widths=None, fs=9.5, header_fill='0D2B4E'):
    t = doc.add_table(rows=1, cols=len(headers))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.style = 'Table Grid'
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
        for i, v in enumerate(row):
            cells[i].text = ''
            p = cells[i].paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT if i == 0 else WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.space_before = Pt(3)
            p.paragraph_format.space_after = Pt(3)
            p.paragraph_format.line_spacing = 1.32
            set_font(p.add_run(str(v)), size=fs, color=RGBColor(0x16, 0x20, 0x2E))
            if ri % 2 == 1:
                shade(cells[i], 'F4F7FC')
    if widths:
        for i, w in enumerate(widths):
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
        p.paragraph_format.line_spacing = 1.65
        set_font(p.add_run(text), size=10.5, bold=bold, color=NAVY if bold else BODY)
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
sec.left_margin = sec.right_margin = Cm(2.3)
sec.top_margin = sec.bottom_margin = Cm(2.3)

st = doc.styles['Normal']
st.font.name = FONT
st.font.size = Pt(10.5)
st.element.rPr.rFonts.set(qn('w:eastAsia'), FONT)

# ---------------- 封面 ----------------
for _ in range(4):
    para(doc, '', after=0)
para(doc, '小鱼来了', size=38, bold=True, color=NAVY, align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
para(doc, '商业融资计划书', size=26, bold=True, color=BLUE, align=WD_ALIGN_PARAGRAPH.CENTER, after=20)
para(doc, 'AI 驱动的产业信息与场景对接平台', size=13, color=TEAL, align=WD_ALIGN_PARAGRAPH.CENTER, after=50)
hrule(doc)
para(doc, '杭州硕鱼科技有限公司', size=13, bold=True, color=NAVY, align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
para(doc, '统一社会信用代码 91330108MAKRA7183D', size=10, color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, after=30)
para(doc, '2026 年 11 月 · 融资版 v2.0', size=11, color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, after=4)
para(doc, '数据基准日：2026-11-29（生产库实时数据）', size=9, color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER)

doc.add_page_break()

# ---------------- 一、项目概述 ----------------
h1(doc, '一、项目概述')

callout(doc, [
    ('一句话定位', True),
    ('小鱼来了是面向中国中小企业的 AI 产业信息与场景对接平台 —— 把散落在微信群、政府网站、'
     '公开渠道的项目、招投标、贸易、政策、场景需求，用 AI 结构化后精准匹配给对的人。', False),
])
para(doc, '', after=8)

h2(doc, '1.1 当前核心数据（截至 2026-11-29）')
table(doc, ['指标', '数值', '说明'], [
    ['平台信息总量', '1,807 条', '已发布 1,711 条'],
    ['— 招投标', '1,518 条', '自动采集，每日更新'],
    ['— 项目需求', '149 条', '用户发布 + AI 结构化'],
    ['— 贸易供需', '87 条', '采购 / 供应 / 委托加工'],
    ['— 活动赛事', '32 条', '报名 / 赛事 / 课程'],
    ['— 科技成果', '11 条', '专利 / 技术转让'],
    ['— 创业补贴', '9 条', '可申报的补贴项目'],
    ['注册用户', '361 人', '近 50 天累计'],
    ['资讯内容', '1,575 条', '多渠道自动聚合'],
    ['上传文件', '1,817 个', '含 AI 解析'],
    ['AI 调用次数', '3,000 次', '标题生成 / 摘要 / 匹配'],
    ['通知推送', '64,063 条', '站内消息'],
], widths=[4.4, 3.2, 7.0])

para(doc, '', after=6)
h2(doc, '1.2 已建成的模块')
table(doc, ['模块', '内容', '状态'], [
    ['信息发布', '项目 / 贸易 / 活动 / 科技成果 / 悬赏', '已上线'],
    ['招投标', '1,518 条自动采集 + 每日更新', '已上线'],
    ['需求广场', '按 9 个分类浏览 + 分类计数', '已上线'],
    ['浙江省政策', '40 项政策 + 资格自测 + 申报', '已上线'],
    ['杭州政策通', '26 项补贴 + 8 个政府官网直达 + 119 条通知（自动抓取）', '已上线'],
    ['场景广场交易', '10 条官方场景需求 + 20 家能力方 + 双向匹配', '已上线'],
    ['OPC 服务专区', '7 大方向 + 陪跑服务 + AI OPC 专项赛', '已上线'],
    ['AI 能力', '标题生成 / 摘要 / 行业城市匹配 / 文档解析', '已上线'],
    ['短视频', '信息自动转 12—15 秒竖屏视频', '已上线'],
    ['微信生态', '公众号「小鱼来了AI」服务号已接入', '已上线'],
], widths=[3.0, 9.6, 2.6])

doc.add_page_break()

# ---------------- 二、问题与机会 ----------------
h1(doc, '二、问题与机会')

h2(doc, '2.1 中国中小企业的信息获取方式仍然原始')
body(doc, '一家做储能 EPC 的中小企业要找项目，路径通常是：进几十个微信群、托朋友介绍、'
          '偶尔翻政府网站。信息是散的、无法检索、无法验证、过几天就沉底了。')
body(doc, '与此同时，项目方也找不到合格的服务商。一个 200MW 的储能项目业主，'
          '很难在自有关系网之外找到足够多的 EPC 承包商来比价。')
body(doc, '结果是双向的：项目方获客成本高，中小服务商被锁在大项目之外。')

h2(doc, '2.2 政策信息同样割裂')
body(doc, '国家和省市每年发布大量企业扶持政策，但企业普遍不知道自己能申报什么。'
          '原因有三个：政策散在 8—10 个部门官网；申报窗口期短、错过等一年；'
          '申报条件专业，企业看不懂自己符不符合。')
body(doc, '我们实测抓取了 8 个杭州/浙江政府官网，一次就拿到 119 条有效通知，'
          '而绝大多数中小企业不会每天去刷这 8 个网站。')

h2(doc, '2.3 供需两端的错配需要一个中间层')
body(doc, '政府有场景需求（如独居老人智慧康养、具身智能数据采集），'
          '技术企业有能力（如物联网门锁、机器视觉），但两边语言不通、'
          '找不到彼此。杭州场景创新平台已归集 358 个需求，撮合成功 15 组，'
          '说明这个需求真实存在且供给不足。')

callout(doc, [
    ('我们的判断', True),
    ('信息本身不值钱，值钱的是「把对的信息在对的时间推给对的人」。'
     'AI 第一次让这件事的边际成本降到可以规模化。', False),
], fill='FFF8EC')

doc.add_page_break()

# ---------------- 三、解决方案 ----------------
h1(doc, '三、解决方案')

body(doc, '我们用一套 AI 能力，把三类信息（产业项目、政策、场景）结构化，再精准匹配到人。')

h2(doc, '3.1 三层产品结构')
table(doc, ['层级', '做什么', '对用户的价值'], [
    ['信息层', '多源采集 + AI 结构化（标题、摘要、行业、城市、预算、资质要求）', '一条信息 10 秒看完，知道值不值得跟进'],
    ['匹配层', 'AI 搜索 + 双向匹配打分 + 可解释推荐理由', '不用翻，对的自动推到面前'],
    ['对接层', '撮合、联系方式授权、七步流程留痕', '见到人、谈成事、有记录'],
], widths=[2.6, 8.4, 4.2])

h2(doc, '3.2 AI 具体做了什么')
bullet(doc, '自动生成标题与摘要：用户上传 PPT / PDF / Word，AI 自动整理成可读的项目要点，不用自己写。')
bullet(doc, '自动分类打标：行业、城市、类型、预算、资质要求自动识别，用户不用填几十个字段。')
bullet(doc, '可解释匹配：给出推荐理由（命中了哪些条件），而不是黑盒排序。')
bullet(doc, '政策资格自测：企业填几个字段，自动算出能申报哪些政策、还差什么条件。')
bullet(doc, '官方通知自动抓取：8 个政府官网每日抓取，无需人工维护。')
bullet(doc, '信息转短视频：每条信息自动生成 12—15 秒竖屏视频，带二维码回链。')

doc.add_page_break()

# ---------------- 四、商业模式 ----------------
h1(doc, '四、商业模式')

body(doc, '收入分五条线，从「不依赖交易成败」到「依赖交易成败」递进，'
          '前两条已具备可交付条件，后三条随规模逐步放量。')

table(doc, ['收入线', '收费方式', '当前状态', '客单价参考'], [
    ['企业服务', '尽调报告 / 区域产业数据 / 私有化部署', '可交付', '2—20 万/年'],
    ['政策申报服务', '按成功到账补贴抽成 15%—20%', '可交付（杭州政策通已上线）', '按补贴金额'],
    ['会员订阅', '信息检索 / 高级筛选 / 不限次 AI 解析', '待上线', '999—4,999 元/年'],
    ['城市 / 行业合伙人', '区域或垂直领域年度授权', '已试点 1 家', '5—20 万/年'],
    ['撮合佣金', '按成交额 3%—5%', '待放量', '按项目'],
], widths=[3.2, 6.4, 4.0, 3.0])

para(doc, '', after=6)
callout(doc, [
    ('为什么先做企业服务而不是会员', True),
    ('会员需要规模才有收入，企业服务一单就能验证付费意愿。'
     '我们选择先证明「企业愿意为这个信息付钱」，再谈规模化。', False),
])

doc.add_page_break()

# ---------------- 五、进展 ----------------
h1(doc, '五、当前进展')

h2(doc, '5.1 用户增长（2026-10-08 至 2026-11-29）')
table(doc, ['指标', '数值'], [
    ['注册用户', '361 人'],
    ['运营天数', '约 50 天'],
    ['日均新增', '约 7 人'],
    ['单日峰值', '48 人（10-29）'],
], widths=[7.0, 8.0])
body(doc, '增长主要来自两波：10 月下旬的冷启动（单日峰值 48 人）与 11 月下旬的招投标数据上线'
          '（11-25 单日 24 人）。说明「自动采集的招投标信息」是当前最强的获客钩子。')

h2(doc, '5.2 内容规模')
body(doc, '1,807 条信息中，1,518 条来自招投标自动采集。这是我们与纯 UGC 平台最大的区别——'
          '不需要用户先发布，平台就有内容可看。UGC 部分 289 条（项目 149 + 贸易 87 + 活动 32 + '
          '科技成果 11 + 补贴 9 + 悬赏 1），说明用户发布意愿存在但需要更好的引导。')

h2(doc, '5.3 生态资源')
table(doc, ['资源', '内容'], [
    ['华为', '官方服务商 · 经销商（浙江），华为云 / 华为终端浙江省区域授权'],
    ['强脑科技 BrainCo', '战略合作伙伴，脑机接口 + 具身智能，已建专题页与产品报价体系'],
    ['政策数据', '浙江省 40 项 + 杭州市 26 项 + 119 条官方通知（自动抓取）'],
    ['场景数据', '杭州 AI+X 官方场景需求 10 条 + 技术能力方 20 家'],
    ['基金库', '18 支产业基金信息'],
], widths=[3.4, 11.6])

doc.add_page_break()

# ---------------- 六、壁垒 ----------------
h1(doc, '六、竞争壁垒')

h2(doc, '6.1 数据飞轮')
body(doc, '招投标自动采集 → 用户为看招投标而来 → 用户发布项目需求 → 平台信息更多 → '
          '更多用户来。这个飞轮已经转起来：1,518 条招投标带来了 361 个用户，'
          '用户又贡献了 289 条 UGC 内容。')

h2(doc, '6.2 工程效率壁垒')
body(doc, '整个平台由 1 名创始人 + AI 工具构建，零依赖 Node.js 技术栈，'
          '服务器成本极低。这意味着同样的融资额，我们能跑得比别人久，'
          '也能把更多钱花在获客而不是研发上。')

h2(doc, '6.3 政策与场景的数据资产')
body(doc, '185 条政策数据（40 项浙江 + 26 项杭州 + 119 条通知）+ 30 条场景供需数据，'
          '全部结构化并持续自动更新。这类数据的特点是：公开但分散，'
          '整理成本高，一旦建成就有复用价值。')

doc.add_page_break()

# ---------------- 七、市场空间 ----------------
h1(doc, '七、市场空间')

body(doc, '我们不做整个产业互联网，只切「中小企业的信息获取与对接」这一层。'
          '这个市场没有精确统计，但从三个侧面可以估算：')
bullet(doc, '杭州市场主体超 180 万户，其中中小企业占比超过 90%。')
bullet(doc, '仅杭州一地，每年可申报的企业扶持政策超过 100 项，涉及补贴资金数十亿元。')
bullet(doc, '全国招投标信息每年数百万条，企业为获取商机付出的信息成本巨大。')

para(doc, '', after=6)
body(doc, '我们的路径是「先做深杭州，再做浙江，然后复制到其他省份」。'
          '杭州跑通的模式（政策通 + 场景对接 + 招投标）可以直接迁移到任何一个地级市。')

doc.add_page_break()

# ---------------- 八、团队 ----------------
h1(doc, '八、团队')

table(doc, ['角色', '人员', '背景'], [
    ['创始人 / CEO', '卢云', '法定代表人，负责产品、技术、商务'],
    ['研发', 'AI 辅助开发', '平台 62 个前端模块 / 三端（Web + H5 + 小程序）由创始人 + AI 工具构建'],
], widths=[3.4, 3.4, 8.2])

para(doc, '', after=6)
body(doc, '当前是「1 名创始人 + AI 工具」的精简结构。这个结构在产品验证阶段效率极高，'
          '但规模化需要补三块人：销售、内容运营、政府关系。本轮融资的核心用途之一就是补齐团队。')

doc.add_page_break()

# ---------------- 九、融资计划 ----------------
h1(doc, '九、融资计划')

callout(doc, [
    ('本轮融资', True),
    ('计划融资 500 万元人民币，出让 10%—15% 股份。'
     '（对应投前估值 2,833 万—4,500 万元，具体可谈）', False),
], fill='FFF8EC')
para(doc, '', after=8)

h2(doc, '9.1 资金用途')
table(doc, ['用途', '占比', '金额', '具体做什么'], [
    ['销售与获客', '35%', '175 万', '组建 3—5 人销售团队，主攻杭州中小企业'],
    ['内容与政策运营', '25%', '125 万', '政策库扩到全省 11 市，场景数据持续更新'],
    ['产品研发', '20%', '100 万', '会员体系、移动端、AI 匹配精度提升'],
    ['政府与生态', '12%', '60 万', '区域合作、场景平台对接、认证与资质'],
    ['合规与储备', '8%', '40 万', 'ICP 备案、微信认证、法律与财务'],
], widths=[3.4, 2.0, 2.4, 7.2])

h2(doc, '9.2 里程碑')
table(doc, ['阶段', '时间', '目标'], [
    ['当前', '2026-11', '361 用户 / 1,807 信息 / 零收入'],
    ['第一里程碑', '2027-Q1', '付费企业客户 20 家，月收入 20 万'],
    ['第二里程碑', '2027-Q2', '覆盖浙江 3 个地级市，注册用户 5,000'],
    ['第三里程碑', '2027-Q4', '年化收入 1,000 万，启动 A 轮'],
], widths=[3.0, 3.0, 9.0])

doc.add_page_break()

# ---------------- 十、风险 ----------------
h1(doc, '十、风险与应对')

table(doc, ['风险', '应对'], [
    ['收入尚未验证', '先用企业服务与政策申报服务单点验证付费意愿，不做大规模补贴换增长'],
    ['数据来源合规', '只采集公开信息并标注来源与原文链接，不做绕过反爬的抓取'],
    ['大厂竞争', '大厂做通用平台，我们做区域 + 垂直深水区，靠本地政策与场景数据形成差异'],
    ['团队单薄', '本轮融资首要用途是补销售与运营，创始人不做全能选手'],
    ['政策变化', '政策数据只是入口之一，核心资产是用户与对接关系，不依赖单一政策'],
], widths=[3.6, 11.4])

para(doc, '', after=14)
hrule(doc)
para(doc, '杭州硕鱼科技有限公司', size=10.5, bold=True, color=NAVY, align=WD_ALIGN_PARAGRAPH.CENTER, after=3)
para(doc, '联系人：卢云    电话：134 5669 3544    邮箱：service@xiaoyulaile.online', size=9.5, color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, after=3)
para(doc, 'www.xiaoyulaile.online', size=9.5, color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER)

out = os.path.join(os.getcwd(), 'docs', '小鱼来了-商业融资计划书-2026-11.docx')
os.makedirs(os.path.dirname(out), exist_ok=True)
doc.save(out)
print('已生成:', out)
print('段落:', len(doc.paragraphs), '表格:', len(doc.tables))
