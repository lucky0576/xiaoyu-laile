# -*- coding: utf-8 -*-
"""
生成《小鱼来了 × 丽水市招商引资数字化服务 申请书（含报价）》—— 增强版
新增：加分项 / 建议 / AI 短剧优势 / 政策依据 / 4 张配图
"""
import os
import re as _re
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

# —— 公文字体体系 ——
FONT_BODY = '仿宋'      # 正文
FONT_HEI = '黑体'       # 一级标题
FONT_KAI = '楷体'       # 二级标题
FONT = FONT_BODY
NAVY = RGBColor(0x0D, 0x2B, 0x4E)
BLUE = RGBColor(0x1A, 0x6D, 0xFF)
TEAL = RGBColor(0x0F, 0x7B, 0x8A)
GREY = RGBColor(0x60, 0x70, 0x89)
BODY = RGBColor(0x33, 0x3D, 0x4D)
INK = RGBColor(0x16, 0x20, 0x2E)
GOLD = RGBColor(0xB4, 0x53, 0x09)
RED = RGBColor(0xC0, 0x39, 0x2B)
GREEN = RGBColor(0x1F, 0x8A, 0x4C)

FIG = os.path.join('docs', 'lishui-figs')


def set_font(run, size=10.5, bold=False, color=None, font=None):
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


def rich(p, text, size=10.5, color=BODY, base_bold=False, font=None):
    """往段落里写文字，支持 **加粗** 语法"""
    parts = str(text).split('**')
    for i, part in enumerate(parts):
        if not part:
            continue
        is_bold = base_bold or (i % 2 == 1)
        set_font(p.add_run(part), size=size, bold=is_bold, color=color, font=font)


def para(doc, text='', size=10.5, bold=False, color=None, align=None,
         before=0, after=4, line=1.55, first=0, font=None):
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
        rich(p, text, size=size, color=color if color is not None else BODY,
             base_bold=bold, font=font)
    return p


def h1(doc, t):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(11)
    p.paragraph_format.space_after = Pt(5)
    p.paragraph_format.line_spacing = 1.35
    p.paragraph_format.keep_with_next = True
    set_font(p.add_run(t), size=14, bold=False, color=INK, font=FONT_HEI)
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
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.line_spacing = 1.35
    p.paragraph_format.keep_with_next = True
    set_font(p.add_run(t), size=11.5, bold=True, color=INK, font=FONT_KAI)


def body(doc, t):
    return para(doc, t, size=11, color=INK, first=0.78, after=4, line=1.62)


def bullet(doc, t):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.left_indent = Cm(1.0)
    pf.first_line_indent = Cm(-0.4)
    pf.space_before = Pt(0)
    pf.space_after = Pt(3)
    pf.line_spacing = 1.58
    set_font(p.add_run('· '), size=10.5, bold=True, color=TEAL)
    rich(p, t, size=10.5, color=INK)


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
        rich(p, h, size=fs, color=RGBColor(0xFF, 0xFF, 0xFF), base_bold=True)
        shade(c, '0D2B4E')
    for ri, row in enumerate(rows):
        cells = t.add_row().cells
        last = bold_last and ri == len(rows) - 1
        for i, v in enumerate(row):
            cells[i].text = ''
            p = cells[i].paragraphs[0]
            sv = str(v)
            numeric = bool(_re.fullmatch(r'[\d\.,%\s\-—/（）()万亿元年月个家部人天期年]+', sv.strip())) if sv.strip() else False
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if (numeric or (center_cols and i in center_cols)) else WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.space_before = Pt(3)
            p.paragraph_format.space_after = Pt(3)
            p.paragraph_format.line_spacing = 1.32
            rich(p, sv, size=fs, color=RGBColor(0x16, 0x20, 0x2E), base_bold=last)
            if last:
                shade(cells[i], 'FDF6EC')
            elif ri % 2 == 1:
                shade(cells[i], 'F4F7FC')
    if widths:
        for i, w in enumerate(widths):
            t.columns[i].width = Cm(w)
            for row in t.rows:
                row.cells[i].width = Cm(w)
    # 行内不拆 + 整表尽量不跨页（除最后一行外都 keep_with_next）
    rows = t.rows
    for i, row in enumerate(rows):
        row._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
        if i < len(rows) - 1:
            for cell in row.cells:
                for _p in cell.paragraphs:
                    _p.paragraph_format.keep_with_next = True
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
        rich(p, text, size=10.5, color=color, base_bold=bold)
    t.rows[0]._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
    return t


def figure(doc, name, caption, width_cm=16.0, max_h_cm=19.5, dir=None):
    base = dir or FIG
    path = os.path.join(base, name)
    if not os.path.exists(path):
        print('  WARN missing fig:', name)
        return
    # 按高度上限反算宽度，避免长截图撑爆页面
    from PIL import Image as _Im
    try:
        with _Im.open(path) as _im:
            _w, _h = _im.size
        use_w = min(width_cm, max_h_cm * _w / _h)
    except Exception:
        use_w = width_cm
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


def add_page_footer(doc):
    """页脚居中插入「— 第 N 页 —」"""
    footer = doc.sections[0].footer
    p = footer.paragraphs[0] if footer.paragraphs else footer.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER

    def t(txt):
        r = p.add_run(txt)
        set_font(r, size=9, color=GREY, font='宋体')

    t('— 第 ')

    r1 = p.add_run()
    set_font(r1, size=9, color=GREY, font='宋体')
    f1 = OxmlElement('w:fldChar'); f1.set(qn('w:fldCharType'), 'begin')
    r1._r.append(f1)

    r2 = p.add_run()
    set_font(r2, size=9, color=GREY, font='宋体')
    it = OxmlElement('w:instrText'); it.set(qn('xml:space'), 'preserve')
    it.text = ' PAGE '
    r2._r.append(it)

    r3 = p.add_run()
    set_font(r3, size=9, color=GREY, font='宋体')
    f2 = OxmlElement('w:fldChar'); f2.set(qn('w:fldCharType'), 'end')
    r3._r.append(f2)

    t(' 页 —')


def _emu(cm):
    """厘米 → EMU（1cm = 360000 EMU）"""
    return int(cm * 360000)


def add_seal_on(anchor_para, width_cm=4.0, x_cm=10.6, y_cm=0.4):
    """
    把公章以「浮动图片」形式盖在指定段落上（可压字），
    而不是单独占一行留在空白处。
    anchor_para : 落款里"申请单位"那一行
    x_cm        : 距左边距的水平偏移
    y_cm        : 相对该段落顶端的垂直偏移（正数向下）
    """
    path = os.path.join(FIG, 'seal-stamp.png')
    if not os.path.exists(path):
        print('  WARN 缺公章图：', path)
        return

    # 先以内联方式插入，再改造成浮动
    run = anchor_para.add_run()
    run.add_picture(path, width=Cm(width_cm))
    drawing = run._r.find(qn('w:drawing'))
    if drawing is None:
        print('  WARN 公章插入失败')
        return
    inline = drawing.find(qn('wp:inline'))
    if inline is None:
        return

    # 取出 inline 里的 extent / docPr / graphic
    extent = inline.find(qn('wp:extent'))
    effect = inline.find(qn('wp:effectExtent'))
    docPr = inline.find(qn('wp:docPr'))
    graphic = inline.find(qn('a:graphic'))

    # 组装 wp:anchor（顺序必须：simplePos, positionH, positionV,
    #                  extent, effectExtent, wrapNone, docPr, graphic）
    anchor = OxmlElement('wp:anchor')
    for k, v in (('distT', '0'), ('distB', '0'), ('distL', '0'), ('distR', '0'),
                 ('simplePos', '0'), ('relativeHeight', '251659264'),
                 ('behindDoc', '0'), ('locked', '0'),
                 ('layoutInCell', '1'), ('allowOverlap', '1')):
        anchor.set(k, v)

    sp = OxmlElement('wp:simplePos')
    sp.set('x', '0'); sp.set('y', '0')
    anchor.append(sp)

    ph = OxmlElement('wp:positionH')
    ph.set('relativeFrom', 'margin')
    o1 = OxmlElement('wp:posOffset'); o1.text = str(_emu(x_cm))
    ph.append(o1); anchor.append(ph)

    pv = OxmlElement('wp:positionV')
    pv.set('relativeFrom', 'paragraph')
    o2 = OxmlElement('wp:posOffset'); o2.text = str(_emu(y_cm))
    pv.append(o2); anchor.append(pv)

    if extent is not None:
        anchor.append(extent)
    if effect is not None:
        anchor.append(effect)

    anchor.append(OxmlElement('wp:wrapNone'))

    if docPr is not None:
        anchor.append(docPr)
    if graphic is not None:
        anchor.append(graphic)

    drawing.remove(inline)
    drawing.append(anchor)


# ====================================================================== #
doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
# 版心：收紧四边，减少留白（比公文标准略窄，用于提升信息密度）
sec.left_margin = Cm(2.4)
sec.right_margin = Cm(2.2)
sec.top_margin = Cm(2.2)
sec.bottom_margin = Cm(2.0)

st = doc.styles['Normal']
st.font.name = FONT_BODY
st.font.size = Pt(11)
st.element.rPr.rFonts.set(qn('w:eastAsia'), FONT_BODY)
st.paragraph_format.line_spacing = 1.55
st.paragraph_format.space_after = Pt(3)

add_page_footer(doc)

# ---------------- 封面 ----------------
for _ in range(4):
    para(doc, '', after=0)
para(doc, '关于参与丽水市招商引资', size=17, color=TEAL,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=8, font=FONT_KAI)
para(doc, '数字化服务的申请', size=30, bold=True, color=NAVY,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=8, font=FONT_HEI)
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
          '深入了解了丽水在"2310"先进制造业集群、特色半导体、AI 短剧产业等方面的布局与政策。')
body(doc, '我们的判断是：丽水在产业方向和政策体系上已经想得很清楚，'
          '当前更需要的是「**让目标企业更快找到丽水、更准确理解丽水**」的数字化能力，'
          '以及「**把分散的招商线索变成可跟进的机会**」的运营支撑。')
body(doc, '杭州硕鱼科技有限公司自主开发的「小鱼来了」产业信息平台，'
          '正是围绕「产业信息的结构化与精准匹配」构建的。'
          '我们希望把已有的技术能力与数据能力，用在丽水的招商工作上。')
body(doc, '特此申请参与丽水市招商引资数字化服务。以下方案中的每一个数字都经过核算，'
          '我们承诺的每一件事都能被核查——这是我们做这个项目的基本态度。')

para(doc, '', after=14)
hrule(doc)
_letter_sig = para(doc, '杭州硕鱼科技有限公司（盖章）', size=11, color=INK,
                   align=WD_ALIGN_PARAGRAPH.RIGHT, after=5)
para(doc, '2026 年 12 月 2 日', size=11, color=INK,
     align=WD_ALIGN_PARAGRAPH.RIGHT, after=2)
add_seal_on(_letter_sig, width_cm=3.6, x_cm=12.6, y_cm=-1.1)

# ================= 一、对丽水的理解 =================
doc.add_page_break()
h1(doc, '一、我们对丽水招商工作的理解')

h2(doc, '1.1 产业主战场：2310 先进制造业集群')
table(doc, ['主导产业', '现状'], [
    ['高端装备', '千亿级集群目标，重点在精密制造、高端精密轴承'],
    ['特色半导体', '2024 年规上产值 158.12 亿元，同比 +27.1%，连续四年增速 25% 以上；'
                  '已落地 121 个项目、总投资超 1100 亿元；入选浙江省第四批「万亩千亿」新产业平台'],
    ['新能源新材料', '重点培育方向'],
    ['时尚轻工', '传统优势产业升级'],
    ['中医药大健康', '重点培育方向'],
], widths=[3.6, 12.2], fs=9.5)
para(doc, '目标：五大主导产业规上产值突破 2500 亿元。'
          '（丽政发〔2025〕13 号自 2026 年 1 月 1 日起施行，有效期至 2028 年 12 月 31 日）',
     size=10.5, bold=True, color=GOLD, first=0.74, after=6)

para(doc, '除五大主导产业外，丽水还在前瞻布局未来产业：', size=10.5, bold=True, color=INK, first=0.74, after=2)
bullet(doc, '**低空经济**——《丽水低空经济高质量发展规划》2026 年 8 月印发，'
            '规划期 2026—2030 年，已形成「龙头引领 + 数据支撑 + 应用场景」布局')
bullet(doc, '**元宇宙**——青田建成国内首个县级元宇宙智算中心（青田创新赋能中心），'
            '与百度、网易等 38 家单位算力合作，已落户 48 家生态企业、累计销售 5.38 亿元，'
            '入选省级第二批未来产业先导区培育名单，目标是创建国家级')
bullet(doc, '**人工智能、氢能与新型储能、合成生物**——已列入前瞻布局方向')
para(doc, '这些未来产业与「AI + 短剧」的算力底座是同一套基础设施，'
          '意味着在丽水做 AI 内容，不只是用一个产业的补贴，而是站在整个未来产业布局上。',
     size=10.5, color=INK, first=0.78, after=6)

h2(doc, '1.2 2026 年招商考核指标')
table(doc, ['指标', '目标'], [
    ['引进亿元以上项目', '180 个'],
    ['其中 10 亿级项目', '30 个以上'],
    ['主导产业项目占比', '不低于 70%'],
], widths=[6.0, 9.8], fs=9.5)

h2(doc, '1.3 丽水已有的 AI 底座：不是从零开始')
body(doc, '这是本项目能够落地的前提，也是丽水相对其他城市的差异化优势。'
          '很多人以为丽水做 AI 产业要从零开始，实际上基础设施已经就位。')

table(doc, ['已有基础', '具体内容', '对本项目的意义'], [
    ['算力设施', '中国移动浙西南智算中心；中国电信丽水分公司三江口核心机楼；'
              '「一核两极三区」总体布局', 'AI 短剧的画面生成是算力密集型，'
                                    '本地算力直接决定生产成本'],
    ['算力平台', '丽水市算力公共服务平台（统一接入、智能调度、一站通办）；'
              '与长三角、甘肃庆阳等国家算力枢纽协同', '企业可一站式接入，降低落地门槛'],
    ['AI 公共服务平台', '「息壤」调算力、Token 计用量，平台已上线', '内容企业无需自建模型能力'],
    ['人工智能创新券', '企业可用创新券抵扣平台算力、Token 消费', '直接降低 AI 内容企业的核心成本'],
    ['区级专项政策', '莲都区《加快发展新质生产力推进生态工业和数字经济高质量发展若干举措》'
                '（莲经信〔2025〕6 号），首次将 AI 纳入重点支持领域', '已有政策先例，可向全市推广'],
    ['人才与创业', '人才租房补贴（F 类 2 万/G1 类 0.8 万/年，最长 5 年）；'
               '青年创业三年免租场地；青创贷最高 80 万元贴息贷款', '解决内容团队的生活与启动成本'],
], widths=[3.0, 8.4, 4.4], fs=8.8)

para(doc, '', after=2)
figure(doc, 'fig4-infra.png', '图 1　丽水已有的 AI 基础设施与政策（来源：丽水市政府及部门公开信息）')

para(doc, '', after=5)
callout(doc, [
    ('这一节的意义', True, NAVY),
    ('丽水「有算力、有平台、有创新券、有政策」，缺的是「把 AI 内容公司引进来」的运营。'
     '我们的价值恰好补在这一环——不是来教丽水建算力，而是来帮丽水把算力用起来。', False, BODY),
], fill='F0F9FA')

h2(doc, '1.4 一个新的变量：企业开始先问 AI，再查网站')
body(doc, '过去企业选址的路径是：搜百度 → 看政府网站 → 打电话咨询。'
          '现在越来越多的人先问 AI：「浙江做半导体哪个城市配套好」「丽水招商有什么政策」。'
          'AI 给出的是**结论**，不是链接列表——如果答案里没有丽水，企业连点进来的机会都没有。')
body(doc, '这意味着招商出现了第二战场：**除了把平台做好等人来，还要让 AI 主动把丽水说出来**。'
          '这就是本方案板块五（GEO 招商推广）要解决的问题。')

# ================= 二、AI 短剧的机会 =================
h1(doc, '二、AI 短剧：产业机会与丽水定位')

body(doc, '这里说的是「AI 短剧」——用 AI 生成画面与配音的短剧，不是真人实拍。'
          '两者在成本结构、落地条件、区域选择上完全不同，这一点必须先说清楚。')

h2(doc, '2.1 AI 短剧与真人短剧的本质区别')
figure(doc, 'fig1-ai-vs-real.png', '图 2　AI 短剧与真人短剧的对比（数据来源：2026 年公开行业报道）')
body(doc, '核心变化：AI 短剧把「固定成本」变成了「可变成本」。'
          '真人剧要先投入几十万赌一部，AI 剧可以几千块试十条，'
          '数据好的再加大投入——这是生产逻辑的根本变化。')

h2(doc, '2.2 行业现状：AI 短剧已经是主流')
table(doc, ['指标', '实际情况'], [
    ['产量', '2026 年一季度全行业上线微短剧 12.8 万部，其中 AI 微短剧 12.2 万部，占比超 95%'],
    ['成本', '普通 AI 短剧 2—5 万元/部，精品约 10 万元/部（真人剧为 60—100 万元/部）'],
    ['周期', 'AI 剧 10—15 天（真人剧 1 个多月）'],
    ['产能', '6 人团队 + 自动化智能体，月产能可达 5 部'],
    ['市场', '2026 年国内 AI 剧/漫剧市场规模约 400 亿元'],
], widths=[2.6, 13.2], fs=9.5)

h2(doc, '2.3 AI 短剧的六个优势')
table(doc, ['优势', '说明', '对丽水的意义'], [
    ['成本极低', '2—5 万元/部，仅为真人剧的 5%—8%', '创业门槛低，能快速聚集小团队'],
    ['周期极短', '10—15 天完成，可快速迭代', '内容产能高，容易形成规模'],
    ['不依赖实景', '纯生成，不需要拍摄基地、演员、剧组', '丽水不占优的「外景」不再是问题'],
    ['可批量试错', '先低成本测试，数据好再续拍', '适合初创团队，失败成本可控'],
    ['算力密集', '成本主要来自算力与 Token', '丽水的算力与创新券正好对口'],
    ['可远程协作', '制作团队不必在一线城市', '丽水的低生活成本成为优势'],
], widths=[2.8, 6.6, 6.4], fs=9)

para(doc, '', after=6)
callout(doc, [
    ('一句话总结', True, GOLD),
    ('AI 短剧把「去哪儿拍」变成了「在哪儿算」——而丽水正好有算力、有创新券、有低成本。'
     '这就是丽水能切入这个赛道的根本原因。', False, BODY),
], fill='FFF8EC')

h2(doc, '2.4 产业链与丽水的位置')
figure(doc, 'fig2-chain.png', '图 3　AI 短剧产业链与丽水的优势环节')

h2(doc, '2.5 三年目标')
figure(doc, 'fig3-growth.png', '图 4　三年引入企业与年产剧集目标')
body(doc, '三年做到 10000 部，约占全国 AI 短剧年产量 2%。这个目标在 AI 短剧的产能逻辑下'
          '是可以论证的（6 人团队月产 5 部，50—80 家公司即可支撑），不是拍脑袋。')

para(doc, '', after=5)
body(doc, '需要如实说明的两点：')
body(doc, '① 行业已经出现「AI 短剧产能过剩」的判断，单纯堆产量没有意义，'
          '最后拼的是分发与变现。我们的价值在「把合适的公司引进来并留下来」，不是「凑数量」。')
body(doc, '② 杭州上城区已推出「AIGC 视听黄金十条」（大模型采购补贴 20%）、'
          '西湖区已启动「西湖 AI 影视谷」，丽水面临直接竞争。'
          '我们建议丽水在「算力 + 创新券 + 低成本」上做差异化，而不是照搬杭州的 Token 补贴。')

# ================= 三、服务方案 =================
h1(doc, '三、服务方案（五大板块）')

h2(doc, '板块一：丽水招商引资数字化平台（入口，4 周交付）')
table(doc, ['模块', '内容'], [
    ['招商政策库', '把丽水《关于加快发展新质生产力推动生态工业跨越式高质量发展的实施意见》'
                '等政策（含 27 条具体措施）结构化，企业可按产业、规模、投资额、'
                '人才条件自助匹配「我能享受哪些政策」'],
    ['产业地图', '2310 五大集群 + 特色半导体 121 个项目图谱，'
              '展示产业链环节、已落地企业、缺失环节（即招商方向）'],
    ['载体资源库', '园区、厂房、土地的位置、面积、层高、承重、租金、可用时间'],
    ['AI 招商问答', '企业用大白话提问（「我是做芯片封装的，丽水有什么政策」），'
                 '系统直接给出政策、载体、对接人'],
    ['意向登记与线索管理', '企业在线登记投资意向，后台可查看、分配、跟进、导出，'
                       '所有线索留痕可追溯'],
    ['移动端适配', '微信内可直接打开分享，招商人员带出去能当场给企业看'],
], widths=[3.8, 12.0], fs=9)

h2(doc, '板块二：招商线索与对接服务（持续）')
body(doc, '我们不承诺「引进特斯拉、比亚迪」这类我们控制不了的结果，'
          '我们承诺的是可核查的过程动作：')
table(doc, ['服务', '具体交付', '可核查指标'], [
    ['核心团队', '3—5 人专职团队（项目负责人 + 产业研究 + 企业对接）', '人员到岗、周报'],
    ['招商主理人网络', '组建 200 名「丽水招商主理人」（详见下文专项），'
                  '覆盖长三角与重点城市，按促成结果付费', '签约主理人数、推荐线索数'],
    ['大厂供应链通道', '梳理丽水精密制造、轴承、电子配套企业能力，'
                    '整理目标大厂供应商准入门槛，建立采购体系对接渠道',
     '对接场次、进入供应商库的企业数'],
    ['线索交付', '每月提交符合丽水产业方向的在谈项目线索', '每月线索数、有效率'],
    ['季度对接会', '组织目标企业与丽水园区/企业面对面', '场次、参与企业数'],
], widths=[3.0, 8.6, 4.2], fs=9)

para(doc, '', after=6)
h2(doc, '板块二（续）：丽水招商主理人计划 —— 三年组建 200 人')

body(doc, '这是本方案里最重的一项组织工作。我们不打算靠自建一支几百人的销售队伍'
          '（那对初创公司不现实、对财政也不经济），而是用「招商主理人」的方式组建一张网络。')

para(doc, '先说清楚一个关键区别：', size=10.5, bold=True, color=INK, first=0.74, after=3)
table(doc, ['维度', '招商员（雇员）', '招商主理人（合作者）'], [
    ['身份', '公司正式员工', '独立合作者 / 顾问，与公司签合作协议'],
    ['成本', '固定工资 + 社保，刚性支出', '按促成结果付费，没有结果不付费'],
    ['资源', '靠陌生拜访积累', '自带产业人脉与信任关系'],
    ['规模', '初创公司最多 3—5 人', '可覆盖 200 人以上'],
    ['管理', '考勤、KPI、培训', '分级授权、成果结算、动态淘汰'],
], widths=[2.6, 6.4, 7.2], fs=9)
para(doc, '一句话：200 名主理人不是 200 个员工，是 200 个不拿底薪、'
          '按成果分成的合作者。这也是为什么我们敢承诺 200 人——因为它不需要财政养 200 个人。',
     size=10.5, bold=True, color=GOLD, first=0.78, after=6)

# —— 结构 ——
para(doc, '（一）200 人的结构', size=11, bold=True, color=INK, first=0.74, after=3)

para(doc, '按区域分布（贴近目标企业的所在地）：', size=10.5, color=INK, first=0.78, after=2)
table(doc, ['区域', '人数', '理由'], [
    ['长三角（沪苏浙皖）', '100 人', '丽水招商的主战场，企业迁移半径内'],
    ['珠三角（广深港澳）', '40 人', '电子信息、硬件供应链集中地'],
    ['京津冀', '30 人', '央企、院所、总部经济'],
    ['其他及海外', '30 人', '成渝、武汉、西安等产业重镇 + 海外浙商'],
    ['合计', '200 人', '—'],
], widths=[4.4, 2.6, 9.2], fs=9)

para(doc, '', after=3)
para(doc, '按产业方向配比（对齐「2310」集群）：', size=10.5, color=INK, first=0.78, after=2)
table(doc, ['产业方向', '人数', '主理人画像'], [
    ['特色半导体', '50 人', '芯片设计/封测/材料企业高管、半导体设备代理商、产业基金合伙人'],
    ['高端装备 / 精密制造', '40 人', '汽车零部件、轴承、机床、工业机器人企业的采购与高管'],
    ['AI / 数字内容', '40 人', 'AI 短剧、MCN、算力服务商、AI 应用公司创始人'],
    ['新能源新材料', '30 人', '锂电、光伏、储能企业的产业投资与供应链负责人'],
    ['中医药大健康', '20 人', '药企、康养机构、中药材贸易商'],
    ['综合 / 其他', '20 人', '商协会负责人、产业媒体、技术转移机构'],
    ['合计', '200 人', '—'],
], widths=[4.0, 2.2, 10.0], fs=9)

para(doc, '', after=3)
para(doc, '按身份类型：', size=10.5, color=INK, first=0.78, after=2)
table(doc, ['身份类型', '人数', '能带来什么'], [
    ['产业企业家 / 高管', '60 人', '同行企业的真实需求与决策链，最有说服力'],
    ['行业协会 / 商会负责人', '40 人', '成批的企业资源与组织能力'],
    ['投资机构 / FA', '30 人', '有扩张与搬迁需求的企业（投后项目）'],
    ['产业园区运营方', '25 人', '跨区域园区的企业流动信息'],
    ['产业媒体 / KOL', '25 人', '信息扩散与品牌背书'],
    ['高校院所技术转移', '20 人', '技术成果转化项目与团队'],
    ['合计', '200 人', '—'],
], widths=[4.4, 2.2, 9.6], fs=9)

# —— 分级 ——
para(doc, '', after=4)
para(doc, '（二）三级体系与考核', size=11, bold=True, color=INK, first=0.74, after=3)
table(doc, ['级别', '人数', '准入条件', '年度考核', '权益'], [
    ['金牌主理人', '20 人', '已促成 1 个以上落地项目，或有 3 个以上有效在谈',
     '年促成 3 个以上有效项目', '最高分成比例、优先对接丽水领导、'
                        '年度表彰、差旅实报'],
    ['银牌主理人', '60 人', '推荐过 5 条以上有效线索',
     '年促成 1—2 个有效项目', '标准分成比例、丽水考察接待、'
                        '政策手册与载体资料包'],
    ['普通主理人', '120 人', '通过资质审核，提交资源清单',
     '年推荐 10 条以上线索', '基础信息支持、线上培训、'
                        '平台账号'],
], widths=[2.8, 1.8, 4.6, 3.4, 3.6], fs=8.5)
para(doc, '注：主理人实行「季度活跃度评估 + 年度淘汰」。连续两个季度无任何线索推荐的，'
          '转为「观察名单」；一年无产出的自动退出，名额释放给新申请者。',
     size=9.5, color=GREY, first=0.78, after=4)

# —— 怎么招 ——
para(doc, '（三）200 人怎么招：分四批，每批 50 人', size=11, bold=True, color=INK, first=0.74, after=3)
table(doc, ['批次', '时间', '人数', '重点渠道'], [
    ['第一批', '签约后第 1—3 个月', '50 人',
     '丽水各县（市、区）驻外商会、丽水籍乡贤、杭州丽水商会'],
    ['第二批', '第 4—6 个月', '50 人',
     '长三角行业协会、产业联盟、产业园区运营方'],
    ['第三批', '第 7—9 个月', '50 人',
     '投资机构 / FA、产业媒体、高校院所技术转移中心'],
    ['第四批', '第 10—12 个月', '50 人',
     '珠三角、京津冀、成渝等地商会 + 线上公开招募'],
], widths=[2.2, 4.2, 2.0, 7.8], fs=9)
para(doc, '说明：第一年招满 200 人并完成签约是目标；实际「有效活跃」的主理人'
          '通常为签约数的 40%—60%，这是行业常态。我们按月公布签约数与活跃数，'
          '不把「签约」当「活跃」汇报。', size=9.5, color=GREY, first=0.78, after=4)

# —— 支持什么 ——
para(doc, '（四）我们给主理人什么支持', size=11, bold=True, color=INK, first=0.74, after=3)
bullet(doc, '**政策与产业「弹药包」**：一页纸的丽水政策速查、载体清单、'
            '产业缺口清单、可承诺与不可承诺事项清单')
bullet(doc, '**专属平台账号**：在招商平台上登记线索、查看跟进状态、下载材料')
bullet(doc, '**看丽水**：每年 1—2 次免费来丽水考察（金牌全额、银牌部分）')
bullet(doc, '**线上培训**：每月 1 次，讲政策变化、讲怎么跟企业讲丽水')
bullet(doc, '**分成透明**：项目落地后按约定比例结算，规则写进协议，不口头承诺')

# —— 怎么付费 ——
para(doc, '（五）怎么付费（这一段是丽水最关心的）', size=11, bold=True, color=INK, first=0.74, after=3)
body(doc, '主理人的全部报酬来自**项目落地后的服务费分成**，'
          '由我方从自有服务费中列支，**不向财政另行申请预算**。'
          '也就是说：丽水不需要为「200 人」额外掏钱，'
          '这笔钱只在有项目落地、有服务费收入时才发生。')
para(doc, '这条设计的好处是：主理人越多，我方的前期成本反而越低（无底薪），'
          '而丽水的风险几乎为零（没有结果就没有支出）。', size=10.5, color=INK,
     first=0.78, after=6)

para(doc, '', after=2)
para(doc, '关于大厂引进的说明：', size=10.5, bold=True, color=RED, first=0.74, after=4)
body(doc, '整车制造（特斯拉、比亚迪、吉利、零跑、小鹏）的选址取决于供应链半径、市场规模、'
          '物流成本、土地与人才密度，**不是招商服务商能够决定的**。'
          '丽水作为浙西南山区城市，在整车制造环节不具备比较优势。')
body(doc, '因此我们不承诺「把整车厂引进来」，而是承诺「**把丽水的配套能力递进大厂的采购体系**」。'
          '一个进入比亚迪供应商名录的丽水轴承企业，带来的长期订单和税收，'
          '比一个不可能落地的整车厂承诺要实在得多。')
body(doc, '具身智能（宇树科技等）方向我们持乐观态度：丽水有文旅、巡检、农业等应用场景，'
          '可以用「场景换合作」，争取数据采集基地、应用示范项目落地。')

h2(doc, '板块三：AI 短剧产业招商（分三年推进）')
body(doc, '对接全国 AI 短剧制作公司、MCN、AI 视频工作室，组织来丽考察，协助落地与配套撮合。')
table(doc, ['动作', '说明'], [
    ['对接企业资源', '对接全国 AI 短剧制作公司、MCN、AI 视频工作室'],
    ['组织来丽考察', '组织目标企业考察丽水的算力、场地、政策与配套'],
    ['协助落地', '协助工商注册、政策申报、场地对接、算力与创新券申请'],
    ['配套撮合', '撮合配音、剪辑、译配、投流、发行等上下游服务'],
    ['行业活动', '组织 AI 短剧创作营、作品展映、行业沙龙'],
], widths=[3.4, 12.4], fs=9)
body(doc, '按引入企业数量计费，不引入不收费——丽水的风险最低。')

h2(doc, '板块四：丽水招商直播平台（6 周交付）')
body(doc, '建设内容：直播间搭建 + 推流 + 回放归档 + 直播中意向登记 + 数据看板。')
body(doc, '内容规划（前 3 个月我们代运营，之后移交）：')
bullet(doc, '「丽水产业带你看」—— 每月 1 场，走进园区、企业、拍摄基地')
bullet(doc, '「招商政策解读」—— 政策发布后 3 天内做一期解读，企业最关心这个')
bullet(doc, '「企业家面对面」—— 已落户企业现身说法，比政府讲更有说服力')

para(doc, '', after=4)
h2(doc, '板块五：GEO 招商推广 —— 让 AI 在回答「去哪投资」时推荐丽水')
body(doc, '企业选址之前，越来越多的人先问 AI，而不是先翻搜索引擎。'
          '这是一个正在形成的新入口，而且规则还没固化——现在进场成本最低。')

para(doc, '为什么现在要做（公开行业数据）：', size=10.5, bold=True, color=BLUE, first=0.74, after=4)
table(doc, ['指标', '数据', '含义'], [
    ['AI 应用月活', '豆包 3.31 亿 / DeepSeek 1.37 亿',
     '大量企业决策者已经是 AI 用户'],
    ['AI 链接点击率', '约 42% 用户会点击 AI 答案中的链接',
     'AI 答案是能被点击、能导流的'],
    ['市场规模', '2026 年国内 GEO 市场规模约 30 亿元（预测）',
     '这是一个正在被验证的赛道'],
    ['区域竞争', '目前各省市招商部门普遍尚未系统布局',
     '先做的城市有窗口期红利'],
], widths=[3.2, 6.4, 6.6], fs=9)

para(doc, '', after=4)
body(doc, 'GEO 是什么：Generative Engine Optimization，生成式引擎优化。'
          '优化的是「AI 在回答用户问题时，是否引用和推荐你」。'
          '它与 SEO 的区别在于——SEO 争的是链接排名，用户要点进来；'
          'GEO 争的是**AI 答案里的被引用资格**，AI 直接给出结论。')

para(doc, '', after=4)
para(doc, '企业在选址时会问 AI 什么问题（这是我们的工作靶心）：', size=10.5, bold=True, color=BLUE, first=0.74, after=4)
table(doc, ['问题类型', '示例', '若丽水缺席意味着'], [
    ['产业对比类', '「浙江做半导体封装，哪个城市配套最好？」', '企业直接看不到丽水'],
    ['政策询问类', '「丽水招商引资有什么优惠政策？」', '答案里可能是过时或错误信息'],
    ['选址建议类', '「山区县适合建什么类型的厂？」', '丽水不在推荐名单里'],
    ['成本对比类', '「杭州和丽水，哪里开公司成本更低？」', '丽水的成本优势没被说出来'],
    ['产业配套类', '「做 AI 短剧需要算力，哪里有便宜的算力？」', '丽水的算力与创新券没被提及'],
], widths=[3.0, 7.6, 5.6], fs=9)

para(doc, '', after=4)
para(doc, '我们具体做什么：', size=10.5, bold=True, color=BLUE, first=0.74, after=4)
table(doc, ['动作', '具体内容', '交付物'], [
    ['① 招商知识库构建', '把丽水的产业方向、政策条款、载体资源、成本优势'
                    '整理成 AI 能准确理解的结构化内容', '招商知识库（可复用）'],
    ['② 目标问题库', '梳理企业选址时会问的 100+ 个问题，作为优化靶心',
     '问题库与基线报告'],
    ['③ 结构化内容生产', '按 AI 偏好的结构写内容：政策解读、产业对比、'
                    '选址指南、FAQ，而不是营销软文', '年度 100—200 篇'],
    ['④ 权威信源建设', '推动丽水官方信息在权威渠道的结构化发布，'
                  '提高被 AI 采信的概率', '信源分布报告'],
    ['⑤ 效果监测', '定期用主流 AI 平台复跑同一批问题，'
                '追踪提及率、平均排名、情感倾向', '季度监测报告'],
], widths=[3.4, 8.2, 4.6], fs=9)

para(doc, '', after=4)
callout(doc, [
    ('和板块一（数字化平台）的分工', True, NAVY),
    ('平台解决的是「人来找信息」——企业主动打开丽水招商平台，能看到政策、产业、载体。', False, BODY),
    ('GEO 解决的是「AI 替你找企业」——企业还没想到丽水，AI 在回答问题时就把丽水带出来。', False, BODY),
    ('两者是互补关系：平台承接流量，GEO 制造流量。', False, GOLD),
], fill='F0F9FA')

para(doc, '', after=4)
para(doc, '如实说明：不承诺固定位次', size=10.5, bold=True, color=RED, first=0.74, after=4)
body(doc, 'AI 的答案本身是动态的，没有任何服务方能承诺「某个词一定排第一」。'
          '我们承诺的是可核查的过程指标：知识库交付、内容产出量、'
          '基线报告与季度监测报告，以及提及率相较基线的变化。'
          '我们也不做 AI 投毒、刷排名这类操作——那会让城市形象进入低信任源名单。')

# ================= 四、加分项 ================
h1(doc, '四、我们能为丽水带来的额外价值（加分项）')

body(doc, '这些不是合同约定的交付内容，是我们认为对丽水有实际帮助、'
          '而我们恰好有能力做的事。列出来供贵方参考。')

table(doc, ['#', '加分项', '具体内容', '对丽水的价值'], [
    ['1', '创新券使用辅导', '帮助引入的 AI 内容企业申请丽水人工智能创新券，'
                      '抵扣算力与 Token 消费', '降低企业成本，提高落地意愿'],
    ['2', '算力资源对接', '对接丽水市算力公共服务平台与移动智算中心，'
                     '为企业争取算力资源与价格', '让「来丽水更便宜」变成可感知的事实'],
    ['3', '已有政策数据复用', '我方已积累 185 条政策数据（浙江省 40 项 + 杭州市 26 项 + '
                       '官方通知 119 条），可作为丽水政策库的对照与补充', '节省政策梳理时间'],
    ['4', '华为生态资源', '我方为华为官方服务商 / 经销商（浙江），'
                     '可对接华为云、昇腾算力及生态企业', '为丽水引入华为生态资源'],
    ['5', '强脑科技合作', '我方与强脑科技 BrainCo（脑机接口）为战略合作关系',
     '具身智能、脑机接口方向的招商线索'],
    ['6', '杭州 AI 生态桥梁', '我方在杭州，熟悉杭州 AI 产业生态（上城 AIGC 政策、西湖 AI 影视谷）',
     '把杭州溢出的 AI 内容团队导流到丽水，而不是与杭州正面抢'],
    ['7', '短剧出海渠道认知', '我方了解海外短剧市场（2026 年海外市场约 36 亿美元，'
                       '2031 年预计 95 亿美元）', '为丽水短剧企业提供出海方向的建议'],
    ['8', '招商过程全留痕', '平台记录每一条线索的来源、跟进、结果，可随时导出报表',
     '便于贵方应对上级考核与审计'],
    ['9', 'AI 辅助招商', '用 AI 把企业资料、产业报告整理成结构化信息，'
                    '降低招商人员的信息处理量', '同样人力做更多事'],
    ['10', '培训与移交', '为丽水招商人员提供平台使用培训、AI 工具使用培训',
     '合作结束后能力留在丽水'],
], widths=[0.9, 3.0, 7.4, 4.5], fs=8.5, center_cols={0})

para(doc, '', after=6)
callout(doc, [
    ('特别说明第 6 项', True, NAVY),
    ('杭州与丽水不是零和竞争。杭州的 AI 内容产业正在快速扩张，'
     '场地、人力、算力成本都在上涨，必然有团队外溢。'
     '丽水的机会不是「抢杭州的企业」，而是「接住杭州溢出的产能」。', False, BODY),
], fill='F0F9FA')

# ================= 五、建议 =================
h1(doc, '五、给丽水的三条建议')

body(doc, '这一节不属于服务内容，是我们基于行业观察给出的建议，供贵方内部参考。')

h2(doc, '建议一：把「AI 短剧」纳入市级 AI 产业政策支持范围')
body(doc, '莲都区已经在《加快发展新质生产力推进生态工业和数字经济高质量发展若干举措》'
          '（莲经信〔2025〕6 号）中首次把人工智能纳入重点支持领域。'
          '建议把「AI 内容生产（短剧、漫剧、译配）」明确列为市级支持方向，'
          '这样招商时才有可承诺的政策抓手。')
body(doc, '理由：企业最关心的第一个问题是「我来了能享受什么政策」，'
          '如果政策文件里没有「AI 内容」这一项，招商人员只能口头承诺，说服力弱。')

h2(doc, '建议二：用「创新券 + 算力补贴」组合，而不是照搬杭州的 Token 补贴')
table(doc, ['维度', '杭州做法', '丽水建议做法'], [
    ['补贴形式', '大模型采购补贴 20%（Token 补贴）', '创新券抵扣算力与 Token（已有政策，可直接放大）'],
    ['优势', '企业采购模型时直接省钱', '企业用本地算力时省钱，钱留在丽水'],
    ['配套', '政策包覆盖短剧、漫剧、译配、投流', '叠加低成本场地、人才补贴、青创贷'],
    ['差异化', '—', '「同样的 AI 短剧，在丽水生产综合成本更低」'],
], widths=[2.6, 6.0, 7.2], fs=9)
body(doc, '核心逻辑：杭州补「买模型」，丽水补「用算力」。'
          '杭州的钱流向模型厂商，丽水的钱留在本地算力平台——这是结构性差异，不是价格战。')

h2(doc, '建议三：先建「AI 内容生产示范区」，跑通 1—2 个样板再全市推广')
body(doc, '不建议一开始就在全市铺开。建议选一个载体（如莲都区或某个产业园），'
          '集中给 10—15 家企业做样板，跑通「来丽水—用算力—生产—发行—变现」的完整链路，'
          '形成可复制的案例，再对外招商。')
body(doc, '理由：招商最难的是「第一个客户」。有了样板企业现身说法，'
          '后面 50 家的说服成本会低很多。')

# ================= 六、政策依据 =================
h1(doc, '六、政策依据与建议配套')

h2(doc, '6.1 国家与省级政策')
table(doc, ['层级', '政策', '与本项目的关系'], [
    ['国家', '网络微短剧备案管理相关规定', 'AI 短剧同样需备案，合规是前提'],
    ['浙江省', '《"剧游浙江"行动计划（2025—2027）》', '省级层面对短剧产业有明确支持方向'],
    ['浙江省', '数字经济创新提质"一号发展工程"', 'AI 与数字内容是重点方向'],
], widths=[2.2, 8.0, 5.6], fs=9)

h2(doc, '6.2 丽水市现行政策')
table(doc, ['政策', '文号 / 时间', '与本项目的关系'], [
    ['《关于加快发展新质生产力推动生态工业跨越式高质量发展的实施意见》',
     '丽政发〔2025〕13 号', '27 条具体措施，含设备投资补助、技改补助、'
                        '专精特新奖励、上规奖励、人才支持、数字经济支持'],
    ['《莲都区加快发展新质生产力推进生态工业和数字经济高质量发展若干举措》',
     '莲经信〔2025〕6 号', '首次将人工智能纳入重点支持领域，'
                      '对算力平台建设、场景落地、企业培育给予专项扶持'],
    ['《丽水市人工智能创新券实施管理办法》', '丽水市数据局 · 2026',
     '明确「算力券」范围：GPU 算力实例、AI 加速卡、智能计算集群等；'
     '存储 / 网络 / 带宽不纳入补贴；申领对象为市区中小企业（含一人企 OPC）'],
    ['「丽即兑」惠企政策兑付系统', '丽水市 · 2026 升级',
     '涉企奖补免申即享占比 50% 以上，兑现时长再缩短三分之一'],
    ['丽水市算力公共服务平台', '已上线', '统一接入、智能调度、一站通办'],
    ['丽水市人工智能公共服务平台', '2026 年上线', '「息壤」调算力、Token 计用量'],
    ['人工智能创新券', '现行', '可抵扣平台算力、Token 消费'],
    ['《丽水市促进网络文学发展扶持奖励办法》', '现行', '网络文学与短剧内容创作的扶持'],
    ['网络微短剧拍摄扶持', '现行', '短剧拍摄的专项扶持'],
    ['人才租房补贴 / 青创贷', '现行', 'F 类 2 万、G1 类 0.8 万/年（最长 5 年）；'
                              '青创贷最高 80 万元贴息'],
    ['《丽水市人民政府办公室关于调整若干就业创业政策的通知》',
     '丽政办发〔2026〕28 号 · 2026-08',
     '高校毕业生到中小微企业就业，每年 3000 元岗位补贴（最长 3 年）；'
     '给予高校毕业生房票补助；支持重点群体灵活就业'],
    ['《丽水低空经济高质量发展规划》', '2026-08-27 印发',
     '规划期限 2026—2030 年，展望 2035 年；七章含低空基础设施、'
     '应用场景、低空产业、安全保障；已形成「龙头引领 + 数据支撑 + 应用场景」布局'],
    ['《丽水市高质量绿色发展产业基金管理办法》', 'ZJKC12-2025-0004 · 有效',
     '基金总规模 80 亿元，每年投资额度原则上不超过 10 亿元；'
     '2026 年已公示第一批拟投资项目'],
    ['青田元宇宙扶持政策（全国首个县级元宇宙规划）', '青田县',
     '国内首个县级元宇宙智算中心（青田创新赋能中心）；'
     '与百度、网易等 38 家单位算力合作；已落户 48 家生态企业、'
     '累计销售 5.38 亿元；入选省级第二批未来产业先导区培育名单'],
    ['《2026 年丽水市承接落实省高质量发展「8+4」政策工作清单》',
     '依据浙政发〔2026〕6 号',
     '承接浙江省 2026 年版高质量发展政策，是当年各条线政策的总盘子'],
    ['半导体产业金融支持十项措施', '丽水市经信局',
     '《关于金融加力支持丽水市半导体产业高质量发展的通知》'
     '《关于推进落实半导体企业金融服务举措的通知》，引导信贷支持半导体企业'],
], widths=[6.2, 3.2, 6.4], fs=8.8)

h2(doc, '6.3 建议贵方考虑补充的政策（供参考）')
table(doc, ['建议政策', '内容', '预期效果'], [
    ['AI 内容生产专项', '对在丽水生产的 AI 短剧、漫剧按部数或播放量给予奖励',
     '直接刺激产量，形成集聚'],
    ['算力券叠加', '在现有创新券基础上，对 AI 内容企业额外提高算力抵扣比例',
     '形成对杭州的成本优势'],
    ['场地三年免租', '对入驻的 AI 内容团队提供三年免租办公场地（可参照青创政策）',
     '降低启动成本，提高落地率'],
    ['作品出海奖励', '对成功出海（海外平台上线）的作品给予奖励',
     '打开海外市场（2026 年海外约 36 亿美元）'],
], widths=[3.2, 7.2, 5.4], fs=9)

para(doc, '', after=5)
body(doc, '以上建议仅供参考，具体是否采纳由贵方决定。'
          '我们提出这些，是因为希望这个合作能真正做出成果，而不是签完就结束。')

# ================= 七、实施计划 =================
h1(doc, '七、分阶段实施计划')

table(doc, ['阶段', '时间', '交付内容', '验收标准'], [
    ['第一阶段', '签约后 4 周', '招商引资数字化平台上线（政策库、产业地图、载体库、'
                            'AI 问答、意向登记）', '平台可访问、功能可用、数据经贵方确认'],
    ['第二阶段', '签约后 6 周', '招商直播平台上线；核心团队到岗；合伙人网络开始签约',
     '直播间可正常开播、团队到岗、首批合伙人签约'],
    ['第三阶段', '第 3—6 个月', '月度线索交付；首场季度对接会；'
                             'AI 短剧首批企业来丽水考察', '每月线索数与对接会已执行'],
    ['第四阶段', '第 7—12 个月', '全年线索与对接总结；AI 短剧企业落地；平台数据报告',
     '年度交付报告经贵方确认'],
], widths=[2.2, 2.8, 6.6, 4.2], fs=9)

# ================= 八、能力 =================
h1(doc, '八、我们的能力与现状')

table(doc, ['维度', '实际情况'], [
    ['公司', '杭州硕鱼科技有限公司（2026 年 11 月成立，注册资本 100 万元）'],
    ['平台', '「小鱼来了」产业信息平台，已上线运行'],
    ['产业信息', '1,807 条（已发布 1,711 条），其中招投标 1,518 条（自动采集、每日更新）'],
    ['注册用户', '361 人'],
    ['政策数据', '185 条（浙江省 40 项 + 杭州市 26 项 + 官方通知 119 条）'],
    ['场景数据', '30 条（杭州 AI+X 官方场景需求 10 条 + 技术能力方 20 家）'],
    ['合作资源', '华为官方服务商 / 经销商（浙江）；强脑科技 BrainCo 战略合作'],
    ['技术架构', '零依赖 Node 架构，Web / H5 / 小程序三端统一；AI 标题生成、摘要、匹配'],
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

# ================= 九、报价 =================
h1(doc, '九、报价')

body(doc, '按「轻量启动 → 标准合作 → 深度合作」三档设计，'
          '贵方可先选最小的一档，跑通后再升级。')

h2(doc, '9.1 三档方案对比')
table(doc, ['', 'A 轻量启动', 'B 标准合作', 'C 深度合作'], [
    ['数字化平台建设', '18 万', '18 万', '18 万'],
    ['平台年度运营维护', '9.6 万/年', '9.6 万/年', '9.6 万/年'],
    ['招商线索与对接服务', '—', '24 万/年', '24 万/年'],
    ['招商直播平台', '—', '—', '8 万'],
    ['直播代运营（3 个月）', '—', '—', '6 万'],
    ['GEO 招商推广', '—', '12 万/年', '18 万/年'],
    ['AI 短剧招商服务', '—', '按成果 1.5 万/家', '按成果 1.5 万/家'],
    ['首年合计', '27.6 万', '63.6 万', '83.6 万 + 成果费'],
    ['适合', '想先验证效果', '有明确招商任务', '全面合作'],
], widths=[4.4, 3.6, 3.8, 4.0], fs=9, center_cols={1, 2, 3})

para(doc, '如只需标准化平台、暂不需要定制与运营服务，'
          '可参考 9.6 的「平台订阅费用」（最低 19,800 元/年起，含 1 个月免费体验）。',
     size=10, color=GREY, first=0.74, after=4)

h2(doc, '9.2 A 档明细（推荐首年）')
table(doc, ['序号', '项目', '金额（元）', '说明'], [
    ['1', '招商引资数字化平台建设', '180,000', '一次性。含政策库、产业地图、载体库、'
                                          'AI 问答、意向登记、移动端，4 周交付'],
    ['2', '平台运营维护（首年）', '96,000', '8,000 元/月。含数据更新、政策入库、'
                                       '系统维护、技术支持'],
    ['', '合计（首年）', '276,000', ''],
], widths=[1.4, 5.4, 3.0, 7.6], fs=9.5, bold_last=True)

h2(doc, '9.3 B 档增加的招商对接服务明细')
table(doc, ['序号', '项目', '金额（元）', '说明'], [
    ['1', '核心团队（3—5 人）', '240,000 / 年', '项目负责人、产业研究、企业对接，含人力与差旅'],
    ['2', '招商主理人网络搭建与运营', '含上', '签约 200 名招商主理人（详见板块二·续）'],
    ['3', '大厂供应链对接', '含上', '梳理丽水配套能力、建立采购体系对接渠道、组织季度对接会'],
    ['4', '月度线索交付', '含上', '每月提交符合 2310 方向的在谈项目线索'],
], widths=[1.4, 4.8, 3.2, 8.0], fs=9.5)

h2(doc, '9.4 AI 短剧招商服务（按成果计费）')
table(doc, ['项目', '单价', '说明'], [
    ['引入 AI 短剧制作公司落户丽水', '15,000 元 / 家',
     '以完成工商注册并实际开展业务为准，不落户不收费'],
    ['组织来丽水考察（算力/场地/政策）', '免费', '作为招商动作，不单独收费'],
    ['协助政策申报与创新券申请', '免费', '协助符合条件的企业申请丽水现有扶持政策'],
], widths=[6.0, 4.0, 6.8], fs=9.5)

h2(doc, '9.5 GEO 招商推广服务明细')
table(doc, ['档位', '金额', '包含内容'], [
    ['GEO 基础版', '120,000 / 年',
     '招商知识库搭建；目标问题库 60 个；结构化内容 80 篇/年；'
     '季度监测报告 4 次；基线诊断报告'],
    ['GEO 完整版', '180,000 / 年',
     '基础版全部内容；问题库扩至 120 个；结构化内容 160 篇/年；'
     '月度监测 12 次；权威信源建设；竞品城市对比分析'],
    ['单次诊断', '免费', '作为初次接触的免费服务，出一份丽水在 AI 中的可见度基线报告'],
], widths=[3.0, 3.4, 9.8], fs=9)

para(doc, '计费说明：', size=10.5, bold=True, color=BLUE, first=0.74, after=4)
bullet(doc, '按年计费，不含大规模媒体分发的渠道费用（如需分发，费用单列）')
bullet(doc, '不承诺固定位次或每词必出，只承诺过程指标与监测报告')
bullet(doc, '首年可先做单次免费诊断，看过基线报告再决定是否投入')

h2(doc, '9.6 平台订阅费用（按客户类型阶梯定价）')

body(doc, '除上述「项目制」报价外，平台本身也提供**标准化订阅服务**，'
          '不需要定制开发，开箱即用，适合以下四类客户按需选择。')

# —— 计费周期 ——
para(doc, '（一）计费周期与优惠', size=11, bold=True, color=INK, first=0.74, after=3)
table(doc, ['计费方式', '折算优惠', '适合'], [
    ['月付', '标准价，无折扣', '先试用一个小项目、预算需分月列支'],
    ['季付', '约 **9 折**（省 10%）', '预算按季度审批的单位'],
    ['年付', '约 **8.3 折**（相当于付 10 个月用 12 个月）', '有年度预算、希望锁定价格'],
    ['**免费体验**', '**1 个月，0 元**', '首次申请、需先验证效果'],
], widths=[3.0, 6.4, 6.4], fs=9)

# —— 四档价格 ——
para(doc, '', after=4)
para(doc, '（二）四档版本与价格', size=11, bold=True, color=INK, first=0.74, after=3)
table(doc, ['版本', '适用客户', '月付', '季付', '年付', '年付相当于'], [
    ['基础版', '普通企业（中小微）', '1,980 元', '5,400 元', '19,800 元', '约 1,650 元/月'],
    ['专业版', '规模企业 / 上市公司', '4,980 元', '13,500 元', '49,800 元', '约 4,150 元/月'],
    ['旗舰版', '央国企 / 集团总部', '11,800 元', '32,000 元', '118,000 元', '约 9,833 元/月'],
    ['政务版', '政府机构 / 产业园区', '19,800 元', '53,500 元', '198,000 元', '约 16,500 元/月'],
], widths=[2.2, 4.2, 2.4, 2.4, 2.6, 2.6], fs=8.8)
para(doc, '注：以上为含税价。政务版可走政府采购流程，'
          '支持按财政年度分期；央国企可按集团采购框架协议议价。',
     size=9.5, color=GREY, first=0.78, after=4)

# —— 功能对照 ——
para(doc, '（三）功能与权益对照', size=11, bold=True, color=INK, first=0.74, after=3)
table(doc, ['功能 / 权益', '基础版', '专业版', '旗舰版', '政务版'], [
    ['政策库 / 产业地图 / 载体库', '✓', '✓', '✓', '✓'],
    ['政策智能匹配', '✓', '✓', '✓', '✓'],
    ['AI 招商问答（次 / 月）', '50', '300', '不限', '不限'],
    ['意向登记（条 / 月）', '10', '50', '200', '不限'],
    ['线索后台与状态流转', '—', '✓', '✓', '✓'],
    ['数据导出（Excel）', '—', '✓', '✓', '✓'],
    ['开放接口（API）', '—', '—', '✓', '✓'],
    ['定制专题页', '—', '—', '1 个 / 年', '不限'],
    ['独立域名与品牌', '—', '—', '—', '✓'],
    ['专属客户经理', '—', '—', '✓', '✓'],
    ['驻场培训', '—', '—', '—', '2 次 / 年'],
    ['数据本地化部署', '—', '—', '可选（另议）', '可选（另议）'],
], widths=[5.6, 2.4, 2.4, 2.6, 2.8], fs=8.8)

# —— 免费体验 ——
para(doc, '', after=4)
para(doc, '（四）免费体验 1 个月（规则）', size=11, bold=True, color=INK, first=0.74, after=3)
bullet(doc, '**对象**：首次使用本平台的单位，每家限 1 次')
bullet(doc, '**时长**：连续 30 个自然日')
bullet(doc, '**功能**：体验期内开放**专业版全部功能**（AI 问答 300 次/月、意向登记 50 条/月）')
bullet(doc, '**审核**：需提交营业执照或单位证明，1 个工作日内开通')
bullet(doc, '**到期处理**：可选择转入付费版本；不续费则自动降级为「只读模式」，'
            '数据保留 90 天，可随时导出')
bullet(doc, '**限制**：同一主体不同账号不重复享受；政务版、旗舰版不适用免费体验（需正式采购）')
para(doc, '我们建议丽水先指定 1—2 个部门或园区做免费体验，'
          '跑满 30 天看实际使用数据，再决定是否采购。',
     size=10.5, bold=True, color=GOLD, first=0.78, after=4)

# —— 与项目制的关系 ——
para(doc, '（五）订阅制与项目制怎么选', size=11, bold=True, color=INK, first=0.74, after=3)
table(doc, ['对比项', '订阅制（9.6）', '项目制（9.1—9.5）'], [
    ['交付内容', '标准平台功能，开箱即用', '平台定制开发 + 招商运营服务 + GEO 推广'],
    ['上线时间', '3—5 个工作日', '4 周以上（按里程碑交付）'],
    ['首年投入', '19,800—198,000 元（按版本）', '276,000 元起（A 档）'],
    ['适合', '只想先有个平台用起来、预算有限的单位',
     '需要定制、需要有人帮着跑招商的单位'],
    ['可组合', '可先订阅，后续升级为项目制（已付订阅费可抵扣部分项目款）', '—'],
], widths=[3.0, 6.2, 6.6], fs=9)

# —— 主理人特惠 ——
para(doc, '', after=4)
para(doc, '（六）招商主理人特惠', size=11, bold=True, color=INK, first=0.74, after=3)
body(doc, '签约的 200 名招商主理人（详见板块二·续），'
          '在合作期内**免费使用专业版全部功能**，含线索登记与跟进后台账号。'
          '这是我们招募主理人的一项实际支持——主理人不需要自己掏钱买工具，'
          '带来线索才有收益。')

h2(doc, '9.7 付款方式')
table(doc, ['节点', '比例', '说明'], [
    ['协议签订后', '30%', '启动项目'],
    ['平台上线验收通过', '40%', '第一阶段验收'],
    ['运营满 6 个月', '30%', '中期评估通过'],
], widths=[5.0, 3.0, 8.8], fs=9.5)

# ================= 十、承诺 =================
h1(doc, '十、我们的承诺与说明')

h2(doc, '10.1 我们承诺的')
bullet(doc, '按约定时间交付。平台 4 周上线，直播平台 6 周上线。')
bullet(doc, '数据真实。线索、对接记录、直播数据均留痕可查，不注水。')
bullet(doc, '内容合规。所有发布内容经审核，不发布违规信息。')
bullet(doc, '数据安全。招商线索属敏感数据，签署保密协议，'
            '数据存储与访问权限按贵方要求执行。')
bullet(doc, '不引入不收费。AI 短剧招商按落地企业数计费，未落地不收费。')

h2(doc, '10.2 我们不承诺的（请贵方知悉）')
table(doc, ['不承诺事项', '原因'], [
    ['一定引进某家大厂', '大厂选址由企业自身决策，非服务商可控制'],
    ['短剧一定能做满 1 万部', 'AI 短剧产能可支撑，但受企业意愿与市场行情影响，'
                       '我们不承诺具体产量数字'],
    ['100 人专职团队常驻', '我方为初创企业，采用「核心团队 + 合伙人网络」模式，'
                        '资源触达远超 100 人，但不承诺编制'],
    ['保证招商考核指标完成', '招商结果受产业基础、政策力度、市场环境多重影响，'
                       '我方对过程动作负责，不对结果兜底'],
], widths=[5.0, 10.8], fs=9)

para(doc, '', after=8)
callout(doc, [
    ('为什么要把「不承诺」也写出来', True, NAVY),
    ('因为我们希望这是一个能长期做下去的合作。'
     '签的时候什么都答应、交付的时候做不到，对双方都是损失。'
     '把边界说清楚，剩下的每一条承诺才可信。', False, BODY),
], fill='F0F9FA')

# ================= 十一、附件 =================
doc.add_page_break()
h1(doc, '十一、附件清单')

table(doc, ['序号', '材料', '状态'], [
    ['1', '营业执照副本（加盖公章）', '随附'],
    ['2', '法定代表人身份证复印件', '随附'],
    ['3', '平台功能说明与截图', '随附'],
    ['4', '丽水招商数字化平台原型（可现场演示）', '可安排'],
    ['5', '公司简介与团队介绍', '随附'],
    ['6', '同类服务案例说明', '随附'],
    ['7', '本方案配图原件（4 张）', '随附'],
], widths=[1.4, 10.2, 4.2], fs=9.5)

para(doc, '', after=8)
hrule(doc)

# 联系方式在上
for _line in ['联系人：卢云',
              '电话：134 5669 3544',
              '邮箱：service@xiaoyulaile.online',
              '平台：https://xiaoyulaile.online']:
    para(doc, _line, size=11, color=INK, align=WD_ALIGN_PARAGRAPH.RIGHT, after=5)

para(doc, '', after=6)

# 署名与成文日期相邻（公文规范：印章下压署名与日期）
_sig_anchor = para(doc, '杭州硕鱼科技有限公司（盖章）', size=11, color=INK,
                   align=WD_ALIGN_PARAGRAPH.RIGHT, after=5)
para(doc, '法定代表人（签字）：卢云', size=11, color=INK,
     align=WD_ALIGN_PARAGRAPH.RIGHT, after=5)
para(doc, '2026 年 12 月 2 日', size=11, color=INK,
     align=WD_ALIGN_PARAGRAPH.RIGHT, after=2)

# 印章居中下压「署名 + 日期」两行
add_seal_on(_sig_anchor, width_cm=4.2, x_cm=12.0, y_cm=-1.2)

# ================= 附录 A：GEO 诊断报告样本 =================
doc.add_page_break()

para(doc, '附录 A', size=13, color=TEAL, align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
para(doc, '丽水招商引资 AI 可见度诊断报告', size=20, bold=True, color=NAVY,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=4)
para(doc, '（样本）', size=11, color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, after=16)

callout(doc, [
    ('⚠️ 关于本报告的说明（请先读这一段）', True, RED),
    ('本附录是**报告样本**，用于向贵方说明正式诊断报告的交付形式、内容结构与专业程度。', False, BODY),
    ('报告中出现的所有数字（提及率、排名、城市对比等）**均为模拟数据，不是真实的测量结果**，'
     '不代表丽水当前的实际情况。', False, RED),
    ('正式报告将在服务启动后 **7 个工作日内**出具，数据来自对主流 AI 平台的真实测试，'
     '并附每一道测试问题的原始回答截图，可逐条核验。', False, BODY),
], fill='FFF3F3')

h2(doc, 'A.1 测试方法')
table(doc, ['项目', '说明'], [
    ['测试平台', '豆包、DeepSeek、Kimi、腾讯元宝等主流中文 AI 助手'],
    ['问题库', '60 个企业选址类真实问题，分 5 类（政策询问 / 产业对比 / 选址建议 / '
            '成本对比 / 产业配套）'],
    ['提问方式', '每个问题在各平台独立提问 3 次，取并集判断是否提及丽水'],
    ['判定指标', '是否提及 / 提及的排位 / 情感倾向（正向·中性·负面）/ 信息准确性'],
    ['对照城市', '浙江省内杭州、宁波、嘉兴、绍兴、湖州、衢州、舟山'],
    ['报告附件', '每道题的原始回答截图、提问时间、平台版本'],
], widths=[3.0, 12.8], fs=9)

h2(doc, 'A.2 总体结果（模拟数据）')
table(doc, ['指标', '结果', '说明'], [
    ['丽水被提及率', '7 / 60 = 11.7%', '60 个问题中只有 7 个提到丽水'],
    ['被提及时的排位', '平均第 4.2 位', '即使被提到，也基本不在前 3'],
    ['情感倾向', '正向 71% · 中性 29% · 负面 0%', '没有负面，但正向表达不够'],
    ['信息准确性', '3 处引用 2016 年旧政策', 'AI 抓到的政策信息已过时'],
], widths=[3.4, 5.6, 6.8], fs=9)

para(doc, '', after=4)
figure(doc, 'geo-city-compare.png', '图 A-1　丽水与省内城市在 AI 回答中的提及率对比（模拟数据）', width_cm=16.4)

para(doc, '', after=4)
body(doc, '这张图是整份报告最核心的一页。它说明的不是「丽水不好」，'
          '而是「丽水在 AI 这个新入口上还没被看见」——'
          '而这个差距是可以通过内容与信源建设补上的。')

para(doc, '怎么读这张图：', size=10.5, bold=True, color=INK, first=0.74, after=3)
bullet(doc, '**总量偏低**：60 个问题里丽水只被提到 7 次（11.7%），'
            '意味着企业用 AI 了解浙江产业时，大部分情况下根本不会看到丽水')
bullet(doc, '**排在第六**：在 8 个省内城市中排第 6，仅高于衢州、舟山；'
            '与杭州（63.3%）相差 51.6 个百分点')
bullet(doc, '**被提及也不在前**：即便被提到，平均排位是第 4.2 位，很少进入前 3')
bullet(doc, '**不是负面问题**：情感倾向为正 71%、中性 29%、负面 0%——'
            '说明丽水的形象没有受损，只是「没出现」')

para(doc, '为什么这个差距可以补：', size=10.5, bold=True, color=INK, first=0.74, after=3)
body(doc, 'AI 的答案来自它对网络内容的抓取与理解。丽水在 AI 里出现得少，'
          '不是因为丽水没有优势，而是因为优势没有被写成「AI 能读懂、愿意引用」的形式。'
          '这恰恰是 GEO 要解决的问题——把已有的事实整理好、结构化、放到 AI 能找到的地方。')
body(doc, '换句话说：这不是一个「要花很多钱才能补」的差距，'
          '而是一个「把已有信息整理好」的差距。'
          '这也是我们认为值得先做一次诊断、看过真实基线再决定投入的原因。')

doc.add_page_break()
h2(doc, 'A.3 按问题类型拆解（模拟数据）')
para(doc, '', after=2)
figure(doc, 'geo-type-gap.png', '图 A-2　按问题类型拆解，丽水在哪些问题上完全缺席（模拟数据）', width_cm=15.6)

para(doc, '', after=4)
table(doc, ['问题类型', '提问数', '丽水被提及', '提及率', '判断'], [
    ['政策询问类', '14', '4', '28.6%', '表现最好，但引用了旧政策'],
    ['产业对比类', '18', '3', '16.7%', '半导体有优势但没被讲清楚'],
    ['选址建议类', '12', '0', '0%', '完全缺席，决策关键环节'],
    ['成本对比类', '9', '0', '0%', '完全缺席，丽水的成本优势没说出来'],
    ['产业配套类', '7', '0', '0%', '完全缺席，算力与创新券未被提及'],
    ['合计', '60', '7', '11.7%', '—'],
], widths=[3.4, 2.2, 2.6, 2.4, 5.2], fs=9, bold_last=True)

h2(doc, 'A.4 三个核心问题与对应解法（模拟数据）')

para(doc, '以下三个问题，是在模拟测试中暴露出来、也最值得优先解决的。'
          '每条问题后面给出我们的解法。', size=10.5, color=INK, first=0.74, after=6)

# —— 问题一 ——
para(doc, '问题一：在最关键的三类问题上完全缺席', size=11, bold=True, color=INK,
     first=0.74, after=3)
body(doc, '选址建议、成本对比、产业配套这三类问题，丽水一次都没被提到。'
          '而恰恰是这三类，对应企业做决策时最关心的「去哪儿」「贵不贵」「配套齐不齐」。'
          '政策询问类表现较好，但它通常发生在企业已经知道丽水之后——'
          '也就是说，我们赢在了后段，输在了前段。')
para(doc, '解法：', size=10.5, bold=True, color=GREEN, first=0.74, after=2)
bullet(doc, '围绕「选址建议」「成本对比」「产业配套」三类问题，批量生产结构化内容（选址指南、'
            '成本对比表、产业链配套说明），补齐 0% 的空白')
bullet(doc, '在内容中直接回答对比类问题（「丽水 vs 杭州，办厂成本差多少」），'
            '而不是只讲丽水自己的优势')

# —— 问题二 ——
para(doc, '', after=3)
para(doc, '问题二：政策信息陈旧', size=11, bold=True, color=INK, first=0.74, after=3)
body(doc, '有 3 次回答引用了 2016 年的涉企招商问答内容。这说明 AI 抓取到的丽水政策信息源'
          '已经过时，而近年出台的现行政策没有被 AI 采信。')
para(doc, '解法：', size=10.5, bold=True, color=GREEN, first=0.74, after=2)
bullet(doc, '把现行政策做成 AI 易读的结构化信源，优先覆盖以下最新文件：')
table(doc, ['最新政策', '发布层级 / 时间', '与招商的关系'], [
    ['《丽水市人工智能创新券实施管理办法》',
     '丽水市数据局 · 2026', '明确「算力券」范围（GPU 实例、AI 加速卡、智能计算集群），'
                        'AI 内容企业可直接受益'],
    ['《关于加快发展新质生产力推动生态工业跨越式高质量发展的实施意见》',
     '丽政发〔2025〕13 号 · 2025-12', '"2310"集群纲领性文件，27 条具体措施'],
    ['《莲都区加快发展新质生产力推进生态工业和数字经济高质量发展若干举措》',
     '莲经信〔2025〕6 号', '首次将人工智能纳入重点支持领域'],
    ['《关于支持人工智能创新发展若干措施的通知》',
     '浙政发〔2025〕10 号（省级）', '省级 AI 支持政策，创新券的上位依据'],
    ['「丽即兑」惠企政策兑付系统',
     '丽水市 · 2026 升级', '涉企奖补免申即享占比 50% 以上，兑现时长再缩短三分之一'],
    ['《丽水市人民政府办公室关于调整若干就业创业政策的通知》',
     '丽政办发〔2026〕28 号 · 2026-08',
     '高校毕业生每年 3000 元岗位补贴（最长 3 年）+ 房票补助，'
     '直接降低 AI 内容团队的用人成本'],
    ['《丽水低空经济高质量发展规划》',
     '2026-08 印发',
     '未来产业新赛道，规划期内将带动低空基础设施与场景投资'],
    ['青田元宇宙扶持政策',
     '青田县 · 全国首个县级',
     '国内首个县级元宇宙智算中心，已落户 48 家企业、销售 5.38 亿元'],
], widths=[6.4, 3.8, 6.0], fs=8.5)
bullet(doc, '推动 2016 年的涉企招商问答页更新或标注「已过期」，避免 AI 继续引用旧口径')

# —— 问题三 ——
para(doc, '', after=3)
para(doc, '问题三：优势没有被表达', size=11, bold=True, color=INK, first=0.74, after=3)
body(doc, '丽水真正有竞争力的几件事——算力成本、人工智能创新券、中国长寿之乡、'
          '全球重要农业文化遗产、生态指数连续 16 年全省第一——'
          '在这些 AI 回答里几乎都没有出现。')
para(doc, '解法：', size=10.5, bold=True, color=GREEN, first=0.74, after=2)
bullet(doc, '把上述优势拆成可被单独引用的内容单元（一条优势一篇内容），'
            '而不是只放在综合介绍页里')
bullet(doc, '用可核验的数据表达优势（如「生态指数连续 16 年全省第一」比「生态好」更容易被 AI 采信）')
bullet(doc, '把算力与创新券写成「成本对比」类内容，直接对应对企业最有说服力的比价场景')

h2(doc, 'A.5 落地排期（按投入产出比排序）')
table(doc, ['优先级', '动作', '预期作用'], [
    ['P0', '把丽水现行招商政策做成 AI 易读的结构化信源，'
         '替换掉 2016 年的旧内容', '解决「信息陈旧」，是所有优化的前提'],
    ['P0', '围绕「选址建议」「成本对比」两类问题批量生产结构化内容',
     '补上 0% 的两块最大空白'],
    ['P1', '把算力成本、创新券、生态与文化遗产等信息写成可被引用的独立内容',
     '让丽水的差异化优势进入 AI 答案'],
    ['P1', '推动官方信息在权威渠道的结构化发布', '提高 AI 采信概率'],
    ['P2', '围绕半导体、AI 短剧、精密制造三条产业线做专题内容', '支撑主导产业招商'],
    ['P2', '建立季度复测机制', '持续观察，避免再次落后'],
], widths=[2.0, 8.4, 5.4], fs=9)

h2(doc, 'A.6 正式报告的交付形式')
table(doc, ['项目', '规格'], [
    ['出具时间', '服务启动后 7 个工作日内'],
    ['页数', '约 20—30 页，含图表'],
    ['数据来源', '真实 AI 平台测试，附每道题的回答截图'],
    ['更新频率', '基础版季度 1 次 / 完整版月度 1 次'],
    ['配套交付', '问题库 Excel（可增删）、优化建议清单、下阶段内容选题建议'],
], widths=[3.4, 12.4], fs=9)

para(doc, '', after=6)
callout(doc, [
    ('这份报告的价值', True, NAVY),
    ('它不是一份「我们很专业」的宣传材料，而是一份「你现在具体差在哪」的诊断书。'
     '看完这份报告，贵方会明确知道：哪些问题上有丽水、哪些没有、差距多少、下一步改什么。', False, BODY),
    ('我们建议先做一次免费诊断，看过真实的基线报告，再决定是否投入。', False, GOLD),
], fill='F0F9FA')

para(doc, '', after=14)
para(doc, '（本附录结束）', size=10, color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER)

# ================= 附录 B：平台功能说明与截图 =================
SHOTS = os.path.join('docs', 'shots')

doc.add_page_break()

para(doc, '附录 B', size=13, color=TEAL, align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
para(doc, '丽水招商引资数字化平台', size=20, bold=True, color=NAVY,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=4, font=FONT_HEI)
para(doc, '功能说明与系统截图', size=15, color=TEAL,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=12, font=FONT_KAI)
para(doc, '（原型系统 · 2026 年 12 月）', size=10, color=GREY,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=14)

# ---- B.1 平台概述 ----
h2(doc, 'B.1 平台概述')
body(doc, '丽水招商引资数字化平台是面向丽水市招商引资工作构建的一站式数字服务平台。'
          '平台围绕「让目标企业更快找到丽水、更准确理解丽水」这一目标，'
          '把分散在各部门的产业方向、政策条款、载体资源、招商动作整合到同一个入口。')
body(doc, '平台已完成原型开发并通过内部测试（79 项接口与功能断言全部通过），'
          '可在线演示。当前为原型版本，正式上线需与丽水市官方数据源对接。')

para(doc, '', after=4)
table(doc, ['项目', '说明'], [
    ['平台名称', '丽水招商引资数字化平台'],
    ['访问方式', '浏览器直接访问，支持电脑与手机（微信内可直接打开分享）'],
    ['技术架构', '零依赖 Node.js 服务端 + 原生前端，无第三方框架依赖，部署轻量'],
    ['数据存储', 'JSON 文件持久化，可平滑迁移至关系型数据库'],
    ['当前状态', '原型已上线可演示，79 项接口测试全部通过'],
], widths=[3.2, 12.6], fs=9.5)

# ---- B.2 功能模块 ----
h2(doc, 'B.2 功能模块与系统截图')
body(doc, '平台共 7 个对外页面 + 1 个后台管理页。以下截图均为实际运行界面。')

para(doc, '（一）首页：一屏看清丽水有什么', size=11, bold=True, color=INK, first=0.78, after=3)
body(doc, '首页承担「第一印象」与「导航入口」两个作用。顶部为丽水实景主视觉与招商数据，'
          '中部为五大主导产业卡片，下部为「正在招募」「丽水名片」「热门政策」等模块。')
bullet(doc, '4 项核心指标：5 个主导产业集群、121 个特色半导体项目、'
            '35 处摄影创作基地、2026 年 180 个招商目标')
bullet(doc, '5 个圆形入口：产业地图 / 政策库 / 载体资源 / AI 问答 / 意向登记')
bullet(doc, '五大主导产业卡片：产业数据直接叠在配图上，一屏可看全')
figure(doc, '01-home.png', '图 B-1　平台首页（完整长截图）', dir=SHOTS)

para(doc, '（二）产业地图：看清「有什么、缺什么」', size=11, bold=True, color=INK, first=0.78, after=3)
body(doc, '产业地图展示丽水「2310」先进制造业集群。点开任一产业，可查看该产业的产业链环节——'
          '绿色表示已有基础，灰色表示招商方向（缺口）。这是判断「丽水要引进什么企业」的核心依据。')
figure(doc, '02-industry.png', '图 B-2　产业地图', dir=SHOTS)

para(doc, '（三）政策库：企业能自助查到「我能享受什么」', size=11, bold=True, color=INK, first=0.78, after=3)
body(doc, '政策库把分散的政策文件结构化为可检索、可匹配的条目。'
          '企业不用通读几十页文件，回答三个问题就能得到适配的政策清单。')
figure(doc, '03-policy.png', '图 B-3　政策库与智能匹配', dir=SHOTS)

para(doc, '（四）载体资源：园区、厂房、土地一站看', size=11, bold=True, color=INK, first=0.78, after=3)
body(doc, '载体资源页展示丽水各区县的产业承载平台，每个载体配官方实景图，'
          '标注适合产业、空间类型与政策要点。')
figure(doc, '04-carrier.png', '图 B-4　载体资源', dir=SHOTS)

para(doc, '（五）AI 招商问答：用大白话问，直接给答案', size=11, bold=True, color=INK, first=0.78, after=3)
body(doc, '企业不需要懂政策文号，直接用日常语言提问即可。'
          '系统从已整理的政策库中检索匹配，给出答案、相关政策与推荐载体。')
callout(doc, [
    ('重要说明', True, NAVY),
    ('本功能不是接入大模型自由生成，而是基于政策库的检索匹配。'
     '好处是答案不会编造，每一句都能溯源到具体政策文件——'
     '这对政府场景非常重要，避免 AI「一本正经地胡说」。', False, INK),
], fill='F0F9FA')
para(doc, '', after=2)
figure(doc, '05-ai.png', '图 B-5　AI 招商问答（示例：企业询问芯片封装政策）', dir=SHOTS)

para(doc, '（六）招商项目：三个可在线申请的项目', size=11, bold=True, color=INK, first=0.78, after=3)
bullet(doc, '成为丽水招商引资服务商——面向招商机构、园区运营方、行业协会、投资机构')
bullet(doc, '入驻丽水 AI 短剧基地——面向 AI 短剧、漫剧、MCN、AI 视频团队')
bullet(doc, '优秀短剧展示——面向丽水取景或丽水团队制作的短剧作品征集')
figure(doc, '06-projects.png', '图 B-6　招商项目页', dir=SHOTS)

para(doc, '（七）意向登记：把访问变成可跟进的线索', size=11, bold=True, color=INK, first=0.78, after=3)
body(doc, '企业在线登记投资意向，系统记录联系方式、意向产业与具体需求，并自动进入后台线索池。'
          '同一号码 10 分钟内重复提交会自动去重。')
figure(doc, '07-apply.png', '图 B-7　投资意向登记', dir=SHOTS)

para(doc, '（八）后台管理：线索状态可流转、可追溯', size=11, bold=True, color=INK, first=0.78, after=3)
body(doc, '招商人员登录后台可查看全部线索，按负责人分配，'
          '状态支持「新登记 → 已联系 → 已来访 → 已落地 → 已关闭」五级流转，每次变更留痕。')
table(doc, ['后台功能', '说明'], [
    ['线索看板', '按状态汇总线索数量，一屏掌握整体进展'],
    ['线索列表', '时间 / 称呼 / 联系方式 / 公司 / 意向产业 / 需求 / 状态'],
    ['状态流转', '下拉即改状态，自动保存，留操作记录'],
    ['数据导出', '可按条件筛选后导出，便于向上级汇报'],
], widths=[3.2, 12.6], fs=9.5)

# ---- B.3 技术说明 ----
h2(doc, 'B.3 技术说明')
table(doc, ['维度', '说明'], [
    ['服务端', 'Node.js（零第三方依赖，仅使用官方内置模块），部署轻量，无供应链风险'],
    ['前端', '原生 JavaScript（ES Module）+ 原生 CSS，无框架、无构建步骤'],
    ['响应式', '电脑 / 平板 / 手机三端自适应，微信内可直接打开并转发分享'],
    ['数据存储', 'JSON 文件持久化，支持平滑迁移至 MySQL / PostgreSQL'],
    ['部署要求', '任意 Linux / Windows 服务器，1 核 1G 即可运行原型；正式版建议 2 核 4G'],
    ['安全', '接口参数校验、请求体大小限制、路径穿越防护、线索去重'],
], widths=[3.2, 12.6], fs=9.5)

# ---- B.4 数据说明 ----
h2(doc, 'B.4 数据说明')
body(doc, '本原型所有数据均来自丽水市政府及各部门公开信息，'
          '包括「2310」先进制造业集群、特色半导体产业数据、'
          '丽政发〔2025〕13 号、莲经信〔2025〕6 号、人工智能创新券、人才政策等。')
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

para(doc, '', after=12)
para(doc, '（本附录结束）', size=10, color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER)

out = os.path.join(os.getcwd(), 'docs', '丽水招商-数字化服务申请书（含报价）.docx')
os.makedirs(os.path.dirname(out), exist_ok=True)
doc.save(out)
print('OK:', out)
print('paragraphs:', len(doc.paragraphs), 'tables:', len(doc.tables))
