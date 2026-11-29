# -*- coding: utf-8 -*-
"""
生成《小鱼来了 · 路演 PPT》(16:9)

用途：录融资路演视频 / 投资机构面对面路演
设计：深蓝科技风，每页一个结论，大数字，少文字（录视频时观众只有 3 秒看一页）
"""
import os
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from pptx.oxml.ns import qn

# 画布 16:9
W, H = Inches(13.333), Inches(7.5)

NAVY = RGBColor(0x0A, 0x14, 0x28)
NAVY2 = RGBColor(0x12, 0x1F, 0x3A)
BLUE = RGBColor(0x2F, 0x7B, 0xFF)
CYAN = RGBColor(0x22, 0xD3, 0xEE)
GOLD = RGBColor(0xF3, 0xD3, 0x8A)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
GREY = RGBColor(0x8E, 0x9C, 0xB4)
LGREY = RGBColor(0xC5, 0xCF, 0xE0)
FONT = '微软雅黑'


def set_font(run, size=18, bold=False, color=WHITE, font=FONT):
    """设置字体。中文必须同时设 a:latin 与 a:ea，否则 PowerPoint 会回退到宋体。"""
    run.font.name = font
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = color
    from pptx.oxml.ns import qn as _q
    rPr = run._r.get_or_add_rPr()
    for tag in ('a:latin', 'a:ea'):
        el = rPr.find(_q(tag))
        if el is None:
            el = rPr.makeelement(_q(tag), {})
            rPr.append(el)
        el.set('typeface', font)


def bg(slide, color=NAVY):
    f = slide.background.fill
    f.solid()
    f.fore_color.rgb = color


def box(slide, l, t, w, h, fill=None, line=None, lw=1.0, shape=MSO_SHAPE.RECTANGLE, radius=None):
    sh = slide.shapes.add_shape(shape, l, t, w, h)
    if fill is None:
        sh.fill.background()
    else:
        sh.fill.solid()
        sh.fill.fore_color.rgb = fill
    if line is None:
        sh.line.fill.background()
    else:
        sh.line.color.rgb = line
        sh.line.width = Pt(lw)
    sh.shadow.inherit = False
    return sh


def text(slide, t, l, tp, w, h, size=18, bold=False, color=WHITE, align=PP_ALIGN.LEFT,
         anchor=MSO_ANCHOR.TOP, line=1.25, space_after=0):
    tb = slide.shapes.add_textbox(l, tp, w, h)
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = anchor
    tf.margin_left = 0
    tf.margin_right = 0
    tf.margin_top = 0
    tf.margin_bottom = 0
    lines = str(t).split('\n')
    for i, ln in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = line
        p.space_after = Pt(space_after)
        r = p.add_run()
        r.text = ln
        set_font(r, size=size, bold=bold, color=color)
    return tb


def slide_title(slide, kicker, title, sub=''):
    """统一页头：小标签 + 大标题 + 副标题"""
    if kicker:
        text(slide, kicker, Inches(0.9), Inches(0.6), Inches(11.5), Inches(0.4), 14, True, CYAN)
    text(slide, title, Inches(0.9), Inches(1.05), Inches(11.5), Inches(0.9), 34, True, WHITE)
    if sub:
        text(slide, sub, Inches(0.9), Inches(1.95), Inches(11.5), Inches(0.5), 16, False, LGREY)


def page_no(slide, n):
    text(slide, f'{n:02d}', Inches(12.1), Inches(6.75), Inches(0.6), Inches(0.4), 12, False, GREY, PP_ALIGN.RIGHT)


def new_slide(prs):
    return prs.slides.add_slide(prs.slide_layouts[6])


# ====================================================================== #
prs = Presentation()
prs.slide_width = W
prs.slide_height = H

# ---------------- 1 封面 ----------------
s = new_slide(prs)
bg(s)
# 装饰光斑
box(s, Inches(9.5), Inches(-1.2), Inches(5.5), Inches(5.5), GOLD, None, shape=MSO_SHAPE.OVAL)
s.shapes[-1].fill.solid()
s.shapes[-1].fill.fore_color.rgb = RGBColor(0x1B, 0x2E, 0x55)
box(s, Inches(-2), Inches(4.5), Inches(6), Inches(6), BLUE, None, shape=MSO_SHAPE.OVAL)
s.shapes[-1].fill.solid()
s.shapes[-1].fill.fore_color.rgb = RGBColor(0x14, 0x24, 0x44)

text(s, '杭州硕鱼科技有限公司', Inches(1.0), Inches(1.5), Inches(8), Inches(0.4), 15, False, GREY)
text(s, '小鱼来了', Inches(1.0), Inches(1.95), Inches(9), Inches(1.2), 66, True, WHITE)
text(s, 'AI 驱动的产业信息与场景对接平台', Inches(1.0), Inches(3.62), Inches(9), Inches(0.6), 22, False, CYAN)
box(s, Inches(1.0), Inches(4.45), Inches(1.4), Inches(0.06), GOLD)
text(s, '把散落的产业信息，用 AI 推给对的人', Inches(1.0), Inches(4.78), Inches(9), Inches(0.5), 17, False, LGREY)
text(s, '2026 年 11 月 · 融资版', Inches(1.0), Inches(6.3), Inches(6), Inches(0.4), 13, False, GREY)
text(s, 'www.xiaoyulaile.online', Inches(9.5), Inches(6.3), Inches(3.2), Inches(0.4), 13, False, GREY, PP_ALIGN.RIGHT)

# ---------------- 2 问题 ----------------
s = new_slide(prs)
bg(s, NAVY2)
slide_title(s, '01 / 问题', '中小企业找项目，靠的是微信群')

items = [
    ('信息是散的', '几十个微信群，没有搜索、没有归档，刷过去就没了'),
    ('信息不可验证', '分不清是真项目还是转发的传言，判断成本极高'),
    ('信息会沉底', '一条好项目两天就沉到群底，没人再翻得到'),
]
y = 2.75
for i, (h, d) in enumerate(items):
    box(s, Inches(0.9), Inches(y), Inches(0.06), Inches(0.9), BLUE)
    text(s, h, Inches(1.2), Inches(y), Inches(3.2), Inches(0.45), 21, True, WHITE)
    text(s, d, Inches(4.6), Inches(y + 0.04), Inches(7.6), Inches(0.6), 15, False, LGREY)
    y += 1.3

text(s, '结果：项目方获客成本高，中小服务商被锁在大项目之外',
     Inches(0.9), Inches(6.55), Inches(11.5), Inches(0.5), 16, True, GOLD)
page_no(s, 2)

# ---------------- 3 问题二：政策 ----------------
s = new_slide(prs)
bg(s, NAVY2)
slide_title(s, '01 / 问题', '政策信息同样割裂')

stats = [('8', '个', '杭州/浙江主管部门官网\n需要分别去看'),
         ('119', '条', '我们一次抓取就拿到\n的有效通知'),
         ('0', '人', '大多数中小企业\n每天去刷这些网站')]
x = 1.0
for num, unit, d in stats:
    box(s, Inches(x), Inches(2.6), Inches(3.5), Inches(2.3), RGBColor(0x17, 0x28, 0x48))
    text(s, num, Inches(x + 0.35), Inches(2.8), Inches(2.0), Inches(0.9), 52, True, GOLD)
    text(s, unit, Inches(x + 0.35), Inches(3.75), Inches(0.6), Inches(0.4), 16, False, GREY)
    text(s, d, Inches(x + 0.35), Inches(4.2), Inches(2.9), Inches(0.7), 12.5, False, LGREY, line=1.4)
    x += 3.85

text(s, '政策窗口期短，错过等一年；条件专业，企业看不懂自己符不符合',
     Inches(1.0), Inches(5.45), Inches(11.4), Inches(0.5), 16, False, LGREY)
text(s, '→ 这正是「政策通」要解决的问题', Inches(1.0), Inches(6.1), Inches(11.4), Inches(0.5), 17, True, CYAN)
page_no(s, 3)

# ---------------- 4 解决方案 ----------------
s = new_slide(prs)
bg(s, NAVY2)
slide_title(s, '02 / 解决方案', '一套 AI，把三类信息结构化再精准匹配')

layers = [
    ('信息层', '项目 / 招投标 / 贸易 / 政策 / 场景', '多源采集 + AI 结构化：标题、摘要、行业、城市、预算、资质'),
    ('匹配层', 'AI 搜索 + 双向匹配打分', '可解释推荐：告诉你为什么推这条'),
    ('对接层', '撮合 → 联系方式授权 → 七步留痕', '见到人、谈成事、有记录'),
]
y = 2.55
for i, (name, what, how) in enumerate(layers):
    darker = [RGBColor(0x17, 0x28, 0x48), RGBColor(0x1A, 0x2E, 0x52), RGBColor(0x1D, 0x34, 0x5C)][i]
    box(s, Inches(1.0), Inches(y), Inches(11.3), Inches(1.15), darker)
    text(s, name, Inches(1.35), Inches(y + 0.18), Inches(2.0), Inches(0.45), 20, True, CYAN)
    text(s, what, Inches(1.35), Inches(y + 0.62), Inches(4.6), Inches(0.4), 12.5, False, LGREY)
    text(s, how, Inches(6.3), Inches(y + 0.38), Inches(5.7), Inches(0.6), 13.5, False, WHITE, line=1.35)
    y += 1.35

text(s, '信息本身不值钱，值钱的是「把对的信息在对的时间推给对的人」',
     Inches(1.0), Inches(6.4), Inches(11.4), Inches(0.5), 15, True, GOLD)
page_no(s, 4)

# ---------------- 5 产品矩阵 ----------------
s = new_slide(prs)
bg(s, NAVY2)
slide_title(s, '03 / 产品', '已上线的 10 个模块')

mods = [
    ('信息发布', '项目·贸易·活动·成果'), ('招投标', '1,518 条自动采集'),
    ('需求广场', '9 分类浏览'), ('浙江省政策', '40 项 + 资格自测'),
    ('杭州政策通', '26 补贴 + 8 官网'), ('场景广场交易', '10 需求 + 20 能力方'),
    ('OPC 服务专区', '7 大方向 + 陪跑'), ('AI 能力', '标题·摘要·匹配'),
    ('短视频', '信息转 15 秒视频'), ('微信生态', '服务号已接入'),
]
x0, y0 = 1.0, 2.5
for i, (n, d) in enumerate(mods):
    col, row = i % 5, i // 5
    x = x0 + col * 2.32
    y = y0 + row * 1.55
    box(s, Inches(x), Inches(y), Inches(2.12), Inches(1.3), RGBColor(0x17, 0x28, 0x48))
    box(s, Inches(x), Inches(y), Inches(0.05), Inches(1.3), GOLD if row == 0 else CYAN)
    text(s, n, Inches(x + 0.22), Inches(y + 0.2), Inches(1.85), Inches(0.45), 15, True, WHITE)
    text(s, d, Inches(x + 0.22), Inches(y + 0.72), Inches(1.85), Inches(0.45), 10.5, False, LGREY, line=1.3)

text(s, '从信息发布工具，长成了「信息 + 政策 + 场景」三合一的产业服务平台',
     Inches(1.0), Inches(5.9), Inches(11.4), Inches(0.5), 14.5, True, GOLD)
page_no(s, 5)

# ---------------- 6 数据 ----------------
s = new_slide(prs)
bg(s)
text(s, '04 / 数据', Inches(0.9), Inches(0.6), Inches(6), Inches(0.4), 14, True, CYAN)
text(s, '截至 2026-11-29 的真实运营数据', Inches(0.9), Inches(1.05), Inches(11.5), Inches(0.8), 30, True, WHITE)

bigs = [('1,807', '条', '信息总量'), ('361', '人', '注册用户'),
        ('1,518', '条', '招投标'), ('3,000', '次', 'AI 调用')]
x = 0.9
for num, unit, label in bigs:
    text(s, num, Inches(x), Inches(2.35), Inches(2.8), Inches(1.0), 46, True, GOLD)
    text(s, unit, Inches(x + 0.02), Inches(3.35), Inches(0.6), Inches(0.35), 13, False, GREY)
    text(s, label, Inches(x + 0.02), Inches(3.75), Inches(2.6), Inches(0.4), 14, False, LGREY)
    x += 3.05

rows = [
    ('招投标自动采集', '1,518 条（每日更新）'),
    ('用户 UGC 内容', '289 条（项目 149 · 贸易 87 · 活动 32 · 其他 21）'),
    ('政策数据', '185 条（浙江 40 + 杭州 26 + 通知 119）'),
    ('场景数据', '30 条（需求 10 + 能力方 20）'),
    ('其他', '资讯 1,575 · 文件 1,817 · 通知推送 64,063'),
]
y = 4.55
for k, v in rows:
    box(s, Inches(0.9), Inches(y + 0.06), Inches(0.05), Inches(0.22), CYAN)
    text(s, k, Inches(1.12), Inches(y), Inches(3.2), Inches(0.35), 13, True, WHITE)
    text(s, v, Inches(4.4), Inches(y), Inches(8.2), Inches(0.35), 13, False, LGREY)
    y += 0.42
page_no(s, 6)

# ---------------- 7 商业模式 ----------------
s = new_slide(prs)
bg(s, NAVY2)
slide_title(s, '05 / 商业模式', '五条收入线，从「不依赖交易」到「依赖交易」')

rev = [
    ('企业服务', '尽调报告 / 区域数据 / 私有化', '2—20 万/年', '可交付', GOLD),
    ('政策申报', '按到账补贴抽成 15%—20%', '按补贴额', '可交付', GOLD),
    ('会员订阅', '检索 / 高级筛选 / AI 解析', '999—4,999/年', '待上线', CYAN),
    ('合伙人', '城市 / 行业年度授权', '5—20 万/年', '已试点 1 家', CYAN),
    ('撮合佣金', '按成交额 3%—5%', '按项目', '待放量', GREY),
]
y = 2.5
text(s, '收入线', Inches(1.0), Inches(2.15), Inches(2.6), Inches(0.35), 12, True, GREY)
text(s, '收费方式', Inches(3.9), Inches(2.15), Inches(4.6), Inches(0.35), 12, True, GREY)
text(s, '客单价', Inches(9.0), Inches(2.15), Inches(1.8), Inches(0.35), 12, True, GREY)
text(s, '状态', Inches(11.0), Inches(2.15), Inches(1.6), Inches(0.35), 12, True, GREY)
for name, way, price, state, col in rev:
    box(s, Inches(0.9), Inches(y), Inches(11.5), Inches(0.72), RGBColor(0x17, 0x28, 0x48))
    box(s, Inches(0.9), Inches(y), Inches(0.05), Inches(0.72), col)
    text(s, name, Inches(1.2), Inches(y + 0.19), Inches(2.4), Inches(0.38), 15, True, WHITE)
    text(s, way, Inches(3.9), Inches(y + 0.21), Inches(4.8), Inches(0.35), 12.5, False, LGREY)
    text(s, price, Inches(9.0), Inches(y + 0.21), Inches(1.8), Inches(0.35), 12.5, False, WHITE)
    text(s, state, Inches(11.0), Inches(y + 0.21), Inches(1.6), Inches(0.35), 11.5, True, col)
    y += 0.82

text(s, '先证明「企业愿意为信息付钱」，再谈规模化',
     Inches(1.0), Inches(6.3), Inches(11.4), Inches(0.5), 14.5, True, GOLD)
page_no(s, 7)

# ---------------- 8 壁垒 ----------------
s = new_slide(prs)
bg(s, NAVY2)
slide_title(s, '06 / 壁垒', '数据飞轮已经转起来了')

# 飞轮四步
steps = [('招投标采集', '1,518 条'), ('用户来看', '361 人'), ('用户发布', '289 条'), ('信息更多', '飞轮加速')]
x = 1.0
for i, (n, d) in enumerate(steps):
    box(s, Inches(x), Inches(2.7), Inches(2.5), Inches(1.5), RGBColor(0x17, 0x28, 0x48))
    text(s, n, Inches(x + 0.2), Inches(2.95), Inches(2.1), Inches(0.45), 17, True, CYAN)
    text(s, d, Inches(x + 0.2), Inches(3.45), Inches(2.1), Inches(0.4), 13, False, LGREY)
    if i < 3:
        text(s, '→', Inches(x + 2.55), Inches(3.15), Inches(0.32), Inches(0.5), 22, True, GOLD)
    x += 2.88

bullets = [
    '工程效率：1 名创始人 + AI 工具，构建 62 个前端模块 / 三端（Web + H5 + 小程序）',
    '零依赖 Node.js 技术栈，服务器成本极低 —— 同样的钱能跑更久',
    '政策与场景数据 185 + 30 条，全部结构化并持续自动更新',
]
y = 4.9
for b in bullets:
    box(s, Inches(1.0), Inches(y + 0.09), Inches(0.06), Inches(0.24), GOLD)
    text(s, b, Inches(1.28), Inches(y), Inches(10.9), Inches(0.45), 13, False, LGREY)
    y += 0.62
page_no(s, 8)

# ---------------- 9 市场 ----------------
s = new_slide(prs)
bg(s, NAVY2)
slide_title(s, '07 / 市场', '先做深杭州，再复制到浙江与其他省份')

paths = [
    ('杭州', '180 万+ 市场主体\n100+ 项可申报政策', GOLD, '当前'),
    ('浙江 11 市', '政策与场景模式\n可直接迁移', CYAN, '2027'),
    ('其他省份', '地级市复制\n区域合伙人模式', GREY, '2028+'),
]
x = 1.0
for name, d, col, when in paths:
    box(s, Inches(x), Inches(2.6), Inches(3.5), Inches(2.5), RGBColor(0x17, 0x28, 0x48))
    box(s, Inches(x), Inches(2.6), Inches(3.5), Inches(0.07), col)
    text(s, name, Inches(x + 0.35), Inches(2.9), Inches(2.9), Inches(0.5), 24, True, col)
    text(s, d, Inches(x + 0.35), Inches(3.55), Inches(2.9), Inches(0.9), 13, False, LGREY, line=1.5)
    text(s, when, Inches(x + 0.35), Inches(4.6), Inches(2.9), Inches(0.35), 12, True, GREY)
    x += 3.85

text(s, '我们不做整个产业互联网，只切「中小企业信息获取与对接」这一层',
     Inches(1.0), Inches(5.55), Inches(11.4), Inches(0.5), 15, True, WHITE)
text(s, '这一层没有精确统计，但每个地级市都重复存在',
     Inches(1.0), Inches(6.15), Inches(11.4), Inches(0.5), 14, False, LGREY)
page_no(s, 9)

# ---------------- 10 团队 ----------------
s = new_slide(prs)
bg(s, NAVY2)
slide_title(s, '08 / 团队', '1 名创始人 + AI 工具的精简结构')

box(s, Inches(1.0), Inches(2.6), Inches(5.2), Inches(2.9), RGBColor(0x17, 0x28, 0x48))
text(s, '卢云', Inches(1.4), Inches(2.95), Inches(4.4), Inches(0.55), 26, True, WHITE)
text(s, '创始人 / CEO', Inches(1.4), Inches(3.55), Inches(4.4), Inches(0.4), 14, False, CYAN)
text(s, '法定代表人 · 产品 · 技术 · 商务', Inches(1.4), Inches(4.0), Inches(4.4), Inches(0.4), 12.5, False, LGREY)
text(s, '以 1 人 + AI 工具完成\n平台 62 个前端模块 / 三端构建', Inches(1.4), Inches(4.5), Inches(4.4), Inches(0.8), 12.5, False, LGREY, line=1.5)

box(s, Inches(6.6), Inches(2.6), Inches(5.7), Inches(2.9), RGBColor(0x1A, 0x2E, 0x52))
text(s, '本轮要补的三块人', Inches(7.0), Inches(2.95), Inches(5.0), Inches(0.5), 17, True, GOLD)
need = ['销售：主攻杭州中小企业', '内容与政策运营：政策库扩到全省', '政府与生态：区域合作与资质']
y = 3.6
for n in need:
    text(s, '· ' + n, Inches(7.0), Inches(y), Inches(5.0), Inches(0.4), 13, False, LGREY)
    y += 0.55

text(s, '产品验证阶段 1 人效率最高；规模化必须补人',
     Inches(1.0), Inches(5.95), Inches(11.4), Inches(0.5), 14.5, True, WHITE)
page_no(s, 10)

# ---------------- 11 融资 ----------------
s = new_slide(prs)
bg(s)
text(s, '09 / 融资', Inches(0.9), Inches(0.6), Inches(6), Inches(0.4), 14, True, CYAN)
text(s, '本轮融资 500 万元', Inches(0.9), Inches(1.05), Inches(11.5), Inches(1.0), 44, True, GOLD)
text(s, '出让 10%—15% 股份 · 对应投前估值 2,833 万—4,500 万元（可谈）',
     Inches(0.9), Inches(2.15), Inches(11.5), Inches(0.5), 15, False, LGREY)

uses = [('销售与获客', '35%', '175 万'), ('内容与政策运营', '25%', '125 万'),
        ('产品研发', '20%', '100 万'), ('政府与生态', '12%', '60 万'),
        ('合规与储备', '8%', '40 万')]
y = 3.0
for name, pct, amt in uses:
    text(s, name, Inches(1.0), Inches(y), Inches(3.4), Inches(0.4), 14, False, WHITE)
    # 进度条
    barw = 5.2 * (int(pct.rstrip('%')) / 35.0)
    box(s, Inches(4.6), Inches(y + 0.1), Inches(5.2), Inches(0.22), RGBColor(0x1B, 0x2A, 0x44))
    box(s, Inches(4.6), Inches(y + 0.1), Inches(barw), Inches(0.22), BLUE)
    text(s, pct, Inches(10.1), Inches(y), Inches(0.9), Inches(0.4), 14, True, CYAN)
    text(s, amt, Inches(11.2), Inches(y), Inches(1.3), Inches(0.4), 14, False, GOLD, PP_ALIGN.RIGHT)
    y += 0.68
page_no(s, 11)

# ---------------- 12 里程碑 ----------------
s = new_slide(prs)
bg(s, NAVY2)
slide_title(s, '10 / 里程碑', '三步走')

ms = [
    ('当前', '2026-11', '361 用户\n1,807 信息\n零收入', GREY),
    ('第一里程碑', '2027-Q1', '付费企业 20 家\n月收入 20 万', CYAN),
    ('第二里程碑', '2027-Q2', '覆盖浙江 3 市\n注册用户 5,000', BLUE),
    ('第三里程碑', '2027-Q4', '年化收入 1,000 万\n启动 A 轮', GOLD),
]
x = 0.9
for name, when, target, col in ms:
    box(s, Inches(x), Inches(2.55), Inches(2.9), Inches(2.9), RGBColor(0x17, 0x28, 0x48))
    box(s, Inches(x), Inches(2.55), Inches(2.9), Inches(0.06), col)
    text(s, name, Inches(x + 0.28), Inches(2.85), Inches(2.4), Inches(0.4), 13, True, col)
    text(s, when, Inches(x + 0.28), Inches(3.25), Inches(2.4), Inches(0.35), 11.5, False, GREY)
    text(s, target, Inches(x + 0.28), Inches(3.75), Inches(2.4), Inches(1.3), 13.5, True, WHITE, line=1.5)
    x += 3.12
page_no(s, 12)

# ---------------- 13 结尾 ----------------
s = new_slide(prs)
bg(s)
box(s, Inches(8.5), Inches(0.5), Inches(5.5), Inches(5.5), None, None, shape=MSO_SHAPE.OVAL)
s.shapes[-1].fill.solid()
s.shapes[-1].fill.fore_color.rgb = RGBColor(0x14, 0x24, 0x44)

text(s, '谢谢', Inches(1.0), Inches(2.2), Inches(8), Inches(1.0), 54, True, WHITE)
text(s, '让每一条好项目，都被对的人看见', Inches(1.0), Inches(3.4), Inches(9), Inches(0.6), 22, False, CYAN)
box(s, Inches(1.0), Inches(4.3), Inches(1.4), Inches(0.06), GOLD)
text(s, '杭州硕鱼科技有限公司', Inches(1.0), Inches(4.7), Inches(8), Inches(0.4), 14, False, LGREY)
text(s, '卢云 · 134 5669 3544 · service@xiaoyulaile.online', Inches(1.0), Inches(5.2), Inches(9), Inches(0.4), 14, False, LGREY)
text(s, 'www.xiaoyulaile.online', Inches(1.0), Inches(5.7), Inches(8), Inches(0.4), 14, False, GREY)

out_dir = os.path.join(os.getcwd(), 'docs')
os.makedirs(out_dir, exist_ok=True)
out = os.path.join(out_dir, '小鱼来了-路演PPT-2026-11.pptx')
prs.save(out)
print('已生成:', out)
print('页数:', len(prs.slides))
