# -*- coding: utf-8 -*-
"""小鱼来了 · 商业计划书（21 页 · 2026.12 版）

在 11 月版基础上：
  · 数据更新到 2026-12-07 生产库口径
  · 新增 3 页新业务：GEO 推广 / AI 培训 / 大厂供应商入库
  · 新增 1 页速览（融资与诉求）
  · 新增 2 页：财务预测（3 年）/ 退出机制
"""

import os
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from pptx.oxml.ns import qn

ROOT = r'C:\Users\Administrator\Documents\deepseek-harness\default-workspace\bp-2026-12'
OUT = os.path.join(ROOT, '小鱼来了-商业计划书-2026.12.pptx')

NAVY = RGBColor(0x0B, 0x1F, 0x3A)
NAVY2 = RGBColor(0x10, 0x2D, 0x52)
BLUE = RGBColor(0x0B, 0x74, 0xFF)
PALE = RGBColor(0xEA, 0xF2, 0xFF)
LIGHT = RGBColor(0xF4, 0xF7, 0xFB)
GOLD = RGBColor(0xF3, 0xD3, 0x8A)
GOLD_D = RGBColor(0xC9, 0x93, 0x3B)
GRAY = RGBColor(0x5B, 0x66, 0x75)
DARK = RGBColor(0x2F, 0x3A, 0x4D)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
LINE = RGBColor(0xDF, 0xE7, 0xF2)

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
BLANK = prs.slide_layouts[6]
TOTAL = 21


def set_bg(slide, color):
    shape = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, prs.slide_width, prs.slide_height)
    shape.fill.solid()
    shape.fill.fore_color.rgb = color
    shape.line.fill.background()
    return shape


def add_rect(slide, x, y, w, h, fill=None, line=None, radius=False, line_w=0.8):
    shape_type = MSO_SHAPE.ROUNDED_RECTANGLE if radius else MSO_SHAPE.RECTANGLE
    shp = slide.shapes.add_shape(shape_type, Inches(x), Inches(y), Inches(w), Inches(h))
    if fill is None:
        shp.fill.background()
    else:
        shp.fill.solid()
        shp.fill.fore_color.rgb = fill
    if line is None:
        shp.line.fill.background()
    else:
        shp.line.color.rgb = line
        shp.line.width = Pt(line_w)
    if radius:
        try:
            shp.adjustments[0] = 0.08
        except Exception:
            pass
    return shp


def add_text(slide, text, x, y, w, h, size=12, color=DARK, bold=False,
             font='Microsoft YaHei', align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP,
             line_spacing=1.15, margins=0.0, italic=False):
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = Inches(margins)
    tf.margin_right = Inches(margins)
    tf.margin_top = Inches(margins)
    tf.margin_bottom = Inches(margins)
    tf.vertical_anchor = anchor
    p = tf.paragraphs[0]
    p.alignment = align
    p.line_spacing = line_spacing
    run = p.add_run()
    run.text = str(text)
    run.font.name = font
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic
    run.font.color.rgb = color
    # East Asian font
    rPr = run._r.get_or_add_rPr()
    rPr.set(qn('a:ea'), font)
    return tb


def add_rich(slide, parts, x, y, w, h, size=12, color=DARK, bold=False,
             font='Microsoft YaHei', align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP,
             line_spacing=1.15):
    """parts: list of (text, color, bold, size)"""
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = 0
    tf.margin_right = 0
    tf.margin_top = 0
    tf.margin_bottom = 0
    tf.vertical_anchor = anchor
    p = tf.paragraphs[0]
    p.alignment = align
    p.line_spacing = line_spacing
    for text, c, b, s in parts:
        r = p.add_run()
        r.text = str(text)
        r.font.name = font
        r.font.size = Pt(s or size)
        r.font.bold = b
        r.font.color.rgb = c or color
        r._r.get_or_add_rPr().set(qn('a:ea'), font)
    return tb


def add_line(slide, x1, y1, x2, y2, color=LINE, width=1.0):
    ln = slide.shapes.add_connector(1, Inches(x1), Inches(y1), Inches(x2), Inches(y2))
    ln.line.color.rgb = color
    ln.line.width = Pt(width)


def add_circle(slide, x, y, d, fill, line=None):
    shp = slide.shapes.add_shape(MSO_SHAPE.OVAL, Inches(x), Inches(y), Inches(d), Inches(d))
    shp.fill.solid()
    shp.fill.fore_color.rgb = fill
    if line is None:
        shp.line.fill.background()
    else:
        shp.line.color.rgb = line
        shp.line.width = Pt(1)
    return shp


def add_picture(slide, path, x, y, w, h, line=None):
    pic = slide.shapes.add_picture(path, Inches(x), Inches(y), Inches(w), Inches(h))
    if line:
        pic.line.color.rgb = line
        pic.line.width = Pt(0.75)
    return pic


def page_no(slide, no):
    add_text(slide, f'{no:02d} / {TOTAL:02d}', 11.95, 7.12, 0.85, 0.2, 8, GRAY, align=PP_ALIGN.RIGHT)


def light_slide(title, eyebrow, no, sub=None):
    s = prs.slides.add_slide(BLANK)
    set_bg(s, WHITE)
    add_rect(s, 0, 0, 0.12, 7.5, BLUE)
    add_text(s, '小鱼来了', 0.72, 0.34, 1.2, 0.25, 9, NAVY, True)
    add_text(s, 'BUSINESS PLAN 2026.12', 1.85, 0.36, 2.4, 0.2, 7.5, GRAY)
    add_text(s, eyebrow, 0.72, 0.68, 8.0, 0.25, 9, BLUE, True)
    add_text(s, title, 0.72, 0.96, 11.5, 0.62, 26, NAVY, True)
    if sub:
        add_text(s, sub, 0.72, 1.47, 11.5, 0.32, 10.5, GRAY)
    add_line(s, 0.72, 1.72, 12.6, 1.72, LINE, 0.75)
    page_no(s, no)
    return s


def card_number(slide, x, y, number, color=BLUE):
    add_circle(slide, x, y, 0.38, color)
    add_text(slide, number, x, y + 0.04, 0.38, 0.2, 9, WHITE, True, align=PP_ALIGN.CENTER)


# ================= 01 封面 =================
s = prs.slides.add_slide(BLANK)
set_bg(s, NAVY)
# 装饰
add_rect(s, 0, 0, 0.16, 7.5, BLUE)
add_circle(s, 10.3, -1.4, 4.8, NAVY2)
add_circle(s, 11.6, 4.9, 2.5, RGBColor(0x0A, 0x2A, 0x4E))
add_rect(s, 0.72, 5.08, 0.9, 0.045, GOLD)
add_picture(s, os.path.join(ROOT, 'assets', 'logo-white.png'), 0.72, 0.62, 2.9, 0.42)
add_text(s, '商业计划书  ·  2026.12', 0.74, 1.62, 5.0, 0.3, 10, GOLD, True)
add_text(s, '小鱼来了', 0.72, 2.05, 7.8, 1.0, 46, WHITE, True)
add_text(s, 'AI 驱动的产业互联网 B2B / B2G 平台', 0.74, 3.12, 8.8, 0.44, 19, PALE, True)
add_text(s, '让每一条好项目，都被对的人看见', 0.74, 3.68, 7.0, 0.34, 14, GOLD)
add_text(s, '真实项目  ·  内容化传播  ·  标准化交易  ·  全国复制', 0.74, 5.32, 9.5, 0.3, 11, RGBColor(0x9C, 0xC8, 0xFF))
add_text(s, 'CONFIDENTIAL', 11.0, 0.65, 1.6, 0.25, 8, RGBColor(0x7E, 0x9A, 0xB8), align=PP_ALIGN.RIGHT)
add_text(s, '杭州硕鱼科技有限公司', 0.74, 6.85, 6.0, 0.25, 8, RGBColor(0x7E, 0x9A, 0xB8))
page_no(s, 1)

# ================= 02 六大优势 =================
s = light_slide('先看优势：为什么是小鱼来了', 'WHY US  /  六个核心优势', 2,
                '不是又一个信息流，是产业落地的基础设施；六件事已经跑在真实业务里。')
advantages = [
    ('01', '真实项目 + 内容化', '所有上线项目真实可核验', '一项目一短视频 / 剧情短剧，微信、视频号、社群分发。'),
    ('02', '6 项知识产权', '5 项发明专利 + 1 项软著', '多模态、检索、3D、可信度、光储测算；申请号已生成。'),
    ('03', '宣传片可播放', '90 秒客户版', '真实平台、真实项目、真实案例，现场直接播。'),
    ('04', '标杆企业合作', '强脑科技 + 塔建新能源', '机器人 / 脑机接口、光伏 / 储能两个行业样板。'),
    ('05', '标准化交易', '8 步流程 + 一项目一档案', '把非标产业项目做成可追踪、可复制的交易流程。'),
    ('06', '300 万融资', '资本认可，进入复制期', '产品、内容、市场三件事同时放大。'),
]
for i, (num, t, sub, d) in enumerate(advantages):
    col = i % 3
    row = i // 3
    x = 0.72 + col * 3.98
    y = 1.94 + row * 2.08
    add_rect(s, x, y, 3.72, 1.83, LIGHT, None, True)
    add_rect(s, x, y, 3.72, 0.055, BLUE if row == 0 else GOLD, None)
    card_number(s, x + 0.18, y + 0.18, num, BLUE if row == 0 else GOLD_D)
    add_text(s, t, x + 0.68, y + 0.18, 2.8, 0.28, 12.5, NAVY, True)
    add_text(s, sub, x + 0.18, y + 0.64, 3.35, 0.25, 9.5, BLUE, True)
    add_text(s, d, x + 0.18, y + 0.96, 3.35, 0.7, 8.6, GRAY, line_spacing=1.3)

add_rect(s, 0.72, 6.4, 11.88, 0.55, PALE, None, True)
add_text(s, '六个优势，最终指向一件事：让真实项目被看见、被信任、被成交。', 0.95, 6.55, 10.8, 0.25, 9.5, NAVY, True)

# ================= 03 优势1 =================
s = light_slide('每个项目都真实，且能被看见', '优势 01  /  真实项目 + 内容化传播', 3)
left = [
    ('人工核验', '主体、需求、金额、联系人逐项过；不做虚构项目、不补数。'),
    ('一套内容', '标题、详情页、海报、短视频、剧情化短剧，一条项目多形态。'),
    ('全渠道分发', '微信、视频号、社群、城市合伙人；内容带项目，直接转发。'),
    ('推进成交', '从“看到”到“对接、签约、交付”，内容不是终点。'),
]
y = 1.95
for i, (t, d) in enumerate(left):
    add_rect(s, 0.72, y, 0.055, 0.58, BLUE)
    add_text(s, t, 0.95, y - 0.02, 1.2, 0.28, 11.5, NAVY, True)
    add_text(s, d, 2.12, y - 0.02, 4.25, 0.55, 9.4, GRAY, line_spacing=1.3)
    y += 0.78

imgs = [
    ('tajian-case.jpg', '塔建集团 · 光伏储能专题'),
    ('brainco-product.jpg', '强脑科技 · 机器人专题'),
    ('metaverse.jpg', '上城区 · 3D 元宇宙展厅'),
    ('bidding.jpg', '浙江 / 江苏招投标专题'),
]
for i, (name, cap) in enumerate(imgs):
    col = i % 2
    row = i // 2
    x = 6.62 + col * 3.0
    y = 1.88 + row * 2.25
    add_picture(s, os.path.join(ROOT, 'assets', name), x, y, 2.86, 1.61, LINE)
    add_text(s, cap, x, y + 1.68, 2.86, 0.22, 8, GRAY)

add_rect(s, 0.72, 6.28, 11.88, 0.58, PALE, None, True)
add_rich(s, [('2,591', BLUE, True, 14), (' 条已发布产业信息', DARK, True, 9.5), ('    ·    ', GRAY, False, 9),
             ('439', BLUE, True, 14), (' 条短视频', DARK, True, 9.5), ('    ·    ', GRAY, False, 9),
             ('2,501', BLUE, True, 14), (' 条招投标公告', DARK, True, 9.5)],
         0.95, 6.43, 9.8, 0.26, 9.5)

# ================= 04 优势2 知识产权 =================
s = light_slide('6 项知识产权，形成产品壁垒', '优势 02  /  技术资产', 4,
                '5 项发明专利已提交申请，1 项软件著作权；以“申请中”口径呈现，不夸大授权状态。')
patents = [
    ('01', '基于多模态输入的内容自动结构化发布方法及系统'),
    ('02', '面向产业供需的地理—行业双层索引与语义检索方法'),
    ('03', '轻量化 3D 产业展厅与数字人讲解联动方法'),
    ('04', '基于多源一致性校验的信息可信度评估与分级审核方法'),
    ('05', '分布式光伏与储能项目的选址与收益测算方法'),
]
for i, (num, name) in enumerate(patents):
    y = 1.93 + i * 0.82
    card_number(s, 0.72, y + 0.06, num, BLUE)
    add_text(s, name, 1.22, y, 6.5, 0.34, 10.5, DARK, True)
    add_text(s, '发明专利 · 已提交申请', 1.22, y + 0.34, 4.0, 0.2, 8, GRAY)

add_rect(s, 8.85, 1.86, 3.75, 4.05, NAVY, None, True)
add_text(s, '6', 9.15, 2.02, 1.1, 1.15, 66, GOLD, True)
add_text(s, '项知识产权', 10.15, 2.42, 2.0, 0.3, 12, WHITE, True)
add_text(s, '5 项发明专利\n+ 1 项软件著作权', 9.15, 3.15, 2.8, 0.9, 14, WHITE, True, line_spacing=1.3)
add_text(s, '申请号已生成\n尚未授权', 9.15, 4.38, 2.6, 0.7, 10, RGBColor(0x9C, 0xC8, 0xFF), line_spacing=1.4)
add_text(s, '核心能力覆盖：\n多模态解析 / 语义检索 /\n3D 展厅 / 可信度 / 光储测算', 9.15, 5.15, 2.95, 0.65, 8.2, RGBColor(0xCF, 0xE2, 0xFF), line_spacing=1.35)

# ================= 05 优势3 宣传片 =================
s = prs.slides.add_slide(BLANK)
set_bg(s, NAVY)
add_rect(s, 0, 0, 0.16, 7.5, GOLD)
add_text(s, '小鱼来了  /  BUSINESS PLAN 2026.12', 0.72, 0.36, 6.0, 0.25, 8, RGBColor(0x9C, 0xC8, 0xFF))
add_text(s, '优势 03  /  品牌内容', 0.72, 0.72, 4.0, 0.25, 9, GOLD, True)
add_text(s, '1 分 45 秒，看懂小鱼来了', 0.72, 1.02, 7.0, 0.55, 27, WHITE, True)
add_text(s, '品牌宣传片  ·  宏观视角 + 落地实证  ·  点击画面播放', 0.72, 1.62, 7.0, 0.25, 10, RGBColor(0xCF, 0xE2, 0xFF))

# 视频
video_path = os.path.join(ROOT, '小鱼来了-宣传片-2026.12.mp4')
poster_path = os.path.join(ROOT, 'promo-poster.jpg')
video = s.shapes.add_movie(video_path, Inches(0.72), Inches(1.95), Inches(7.3), Inches(4.1),
                           poster_frame_image=poster_path, mime_type='video/mp4')
video.line.color.rgb = RGBColor(0x3A, 0x5A, 0x7A)
video.line.width = Pt(1.0)
# 播放按钮
add_circle(s, 4.15, 3.62, 0.72, RGBColor(0x0B, 0x74, 0xFF))
tri = s.shapes.add_shape(MSO_SHAPE.ISOSCELES_TRIANGLE, Inches(4.36), Inches(3.79), Inches(0.28), Inches(0.34))
tri.fill.solid(); tri.fill.fore_color.rgb = WHITE; tri.line.fill.background()
tri.rotation = 90
add_text(s, '1 分 45 秒 · 品牌版', 0.72, 6.15, 2.6, 0.25, 8.5, RGBColor(0x9C, 0xC8, 0xFF))

# 右侧
add_text(s, '片子的三层结构', 8.5, 1.9, 3.8, 0.3, 13, GOLD, True)
points = [
    ('宏观背景', '5,000 万家中小企业，信息散落在三处'),
    ('平台实证', '13 个模块 · 2,591 条信息 · 真实界面出镜'),
    ('落地样板', '强脑科技 / 塔建新能源 + 三条新业务'),
]
y = 2.38
for i, (t, d) in enumerate(points):
    add_circle(s, 8.5, y, 0.34, RGBColor(0x1A, 0x3D, 0x66))
    add_text(s, str(i + 1), 8.5, y + 0.03, 0.34, 0.2, 9, GOLD, True, align=PP_ALIGN.CENTER)
    add_text(s, t, 8.98, y - 0.02, 2.5, 0.28, 11, WHITE, True)
    add_text(s, d, 8.98, y + 0.29, 3.55, 0.42, 8.8, RGBColor(0xCF, 0xE2, 0xFF), line_spacing=1.3)
    y += 0.86
add_rect(s, 8.5, 5.55, 3.95, 0.62, RGBColor(0x14, 0x33, 0x58), None, True)
add_text(s, '现场路演 / 微信转发均可播放', 8.72, 5.72, 3.5, 0.25, 9, GOLD, True)
add_text(s, 'xiaoyulaile.online', 8.5, 6.58, 3.0, 0.25, 8.5, RGBColor(0x7E, 0x9A, 0xB8))
page_no(s, 5)

# ================= 06 优势4 合作企业 =================
s = light_slide('标杆客户已经跑通', '优势 04  /  产业合作', 6,
                '两个真实行业样板：机器人 / 脑机接口，光伏 / 储能。')
# BrainCo card
add_rect(s, 0.72, 1.85, 5.85, 4.55, LIGHT, None, True)
add_picture(s, os.path.join(ROOT, 'assets', 'brainco-product-wide.jpg'), 0.92, 2.03, 5.45, 2.05, LINE)
add_text(s, '强脑科技 BrainCo', 0.98, 4.24, 3.4, 0.3, 14, NAVY, True)
add_text(s, '机器人 / 脑机接口', 0.98, 4.56, 3.2, 0.24, 9, BLUE, True)
add_text(s, '专题页 + 产品矩阵 + 高校方案 + 合作申请；\n把“技术公司”翻译成“产业客户看得懂的产品”。', 0.98, 5.0, 5.1, 0.8, 9.3, GRAY, line_spacing=1.35)
add_text(s, '→ 机器人产业样板', 0.98, 5.95, 2.8, 0.24, 8.5, GOLD_D, True)

# Tajian card
add_rect(s, 6.75, 1.85, 5.85, 4.55, LIGHT, None, True)
add_picture(s, os.path.join(ROOT, 'assets', 'tajian-case-wide.jpg'), 6.95, 2.03, 5.45, 2.05, LINE)
add_text(s, '杭州塔建新能源集团', 6.98, 4.22, 4.5, 0.3, 14, NAVY, True)
add_text(s, '光伏 / 储能', 6.98, 4.53, 3.0, 0.24, 9, BLUE, True)
add_text(s, '公开案例含 70+ 整村光伏、9.36MW 微电网、\n2MW/4MWh 储能；从专题页到项目线索。', 6.98, 4.98, 5.1, 0.8, 9.3, GRAY, line_spacing=1.35)
add_text(s, '→ 光伏储能产业样板', 6.98, 5.93, 2.8, 0.24, 8.5, GOLD_D, True)
add_text(s, '从专题页到项目对接，形成可复制的行业样板。', 0.72, 6.62, 9.0, 0.25, 9, GRAY)

# ================= 07 优势5 标准化 =================
s = light_slide('把非标项目，做成标准流程', '优势 05  /  交易基础设施', 7,
                '专业项目交易标准化：一项目一档案，关键节点可追踪，风险前置。')
steps = [
    ('01', '线索采集', '项目 / 贸易 / 招投标 / 政策'),
    ('02', '真实性核验', '主体、需求、金额、联系人'),
    ('03', '结构化', '字段、标签、城市、行业'),
    ('04', '内容生产', '标题 / 详情 / 海报 / 短视频'),
    ('05', '全渠道分发', '微信 / 视频号 / 社群 / 合伙人'),
    ('06', '意向对接', '留言、群、会议、服务商'),
    ('07', '签约交付', '合同、节点、履约跟踪'),
    ('08', '归档复购', '一项目一档案、二次触达'),
]
for i, (num, t, d) in enumerate(steps):
    col = i % 4
    row = i // 4
    x = 0.72 + col * 3.0
    y = 1.9 + row * 1.55
    add_rect(s, x, y, 2.72, 1.3, LIGHT, None, True)
    add_text(s, num, x + 0.14, y + 0.12, 0.5, 0.2, 8, BLUE, True)
    add_text(s, t, x + 0.14, y + 0.38, 2.3, 0.28, 10.5, NAVY, True)
    add_text(s, d, x + 0.14, y + 0.7, 2.35, 0.45, 7.8, GRAY, line_spacing=1.25)
    if col < 3:
        add_text(s, '›', x + 2.76, y + 0.42, 0.25, 0.35, 18, RGBColor(0x9C, 0xC8, 0xFF), True)
principles = [('一项目一档案', '来源、核验、内容、对接全程留痕'), ('关键节点可追踪', '谁在看、谁在跟、卡在哪'), ('风险与合规前置', '真实主体、授权、内容标识')]
for i, (t, d) in enumerate(principles):
    x = 0.72 + i * 4.0
    add_rect(s, x, 5.55, 3.72, 0.95, PALE, None, True)
    add_text(s, t, x + 0.16, 5.66, 3.2, 0.25, 9.5, NAVY, True)
    add_text(s, d, x + 0.16, 5.95, 3.4, 0.35, 7.6, GRAY)

# ================= 08 优势6 融资 =================
s = prs.slides.add_slide(BLANK)
set_bg(s, NAVY)
add_rect(s, 0, 0, 0.16, 7.5, GOLD)
add_text(s, '优势 06  /  资本与执行', 0.72, 0.72, 4.5, 0.25, 9, GOLD, True)
add_text(s, '300 万融资，进入复制期', 0.72, 1.02, 8.2, 0.55, 27, WHITE, True)
add_text(s, '融资不是终点，是把杭州样板复制到长三角的弹药。', 0.72, 1.64, 7.0, 0.28, 10.5, RGBColor(0xCF, 0xE2, 0xFF))
add_text(s, '300', 0.72, 2.25, 2.8, 1.1, 62, GOLD, True)
add_text(s, '万元', 2.95, 2.85, 1.0, 0.4, 18, WHITE, True)
add_text(s, '本轮融资', 0.75, 3.4, 2.0, 0.25, 10, RGBColor(0x9C, 0xC8, 0xFF))
add_text(s, '资金用途（计划）', 0.72, 4.05, 3.0, 0.3, 12, WHITE, True)
add_text(s, '产品与 AI 40%  ·  市场与社区 30%\n团队与运营 20%  ·  合规与储备 10%', 0.72, 4.45, 4.8, 0.65, 9.2, RGBColor(0xCF, 0xE2, 0xFF), line_spacing=1.4)

# 右侧 bars
uses = [('产品与 AI', 40, '平台迭代 / AI 匹配 / 数据治理'), ('市场与社区', 30, '城市合伙人 / 区域获客'), ('团队与运营', 20, '销售 / 内容 / 交付'), ('合规与储备', 10, '资质 / 备案 / 现金垫')]
y = 1.95
for i, (name, pct, d) in enumerate(uses):
    add_text(s, name, 6.15, y, 2.2, 0.25, 9.5, WHITE, True)
    add_text(s, f'{pct}%', 10.85, y, 0.7, 0.25, 10, GOLD, True, align=PP_ALIGN.RIGHT)
    add_rect(s, 6.15, y + 0.32, 5.4, 0.16, RGBColor(0x1A, 0x3D, 0x66), None, True)
    add_rect(s, 6.15, y + 0.32, 5.4 * pct / 100, 0.16, GOLD, None, True)
    add_text(s, d, 6.15, y + 0.53, 4.8, 0.2, 7.8, RGBColor(0x9C, 0xC8, 0xFF))
    y += 0.95
add_text(s, '资金用途为计划，最终以预算为准。', 6.15, 6.0, 5.3, 0.2, 7.5, RGBColor(0x7E, 0x9A, 0xB8))
page_no(s, 8)

# ================= 09 我们是谁 =================
s = light_slide('小鱼来了是谁', 'ABOUT US  /  产业落地平台', 9)
add_text(s, '不是信息流，是产业落地平台。', 0.72, 1.95, 6.4, 0.4, 18, NAVY, True)
add_text(s, '把非标产业需求“结构化、内容化、可对接”，\n再用标准化流程推进到项目成交。', 0.72, 2.5, 5.8, 0.65, 10.5, GRAY, line_spacing=1.45)
rows = [('真实项目库', '项目 / 贸易 / 招投标 / 政策 / 成果'), ('AI 内容工厂', '标题 / 详情 / 海报 / 短视频 / 短剧'), ('标准化交易', '核验 / 对接 / 签约 / 归档 / 复购')]
y = 3.5
for i, (t, d) in enumerate(rows):
    add_circle(s, 0.72, y, 0.34, PALE)
    add_text(s, str(i + 1), 0.72, y + 0.03, 0.34, 0.2, 9, BLUE, True, align=PP_ALIGN.CENTER)
    add_text(s, t, 1.18, y - 0.03, 2.0, 0.28, 11.5, NAVY, True)
    add_text(s, d, 3.2, y - 0.02, 4.1, 0.28, 9.2, GRAY)
    y += 0.68
add_rect(s, 0.72, 5.65, 5.9, 0.62, PALE, None, True)
add_text(s, '杭州起步  →  浙江 / 江苏  →  长三角  →  全国产业带', 0.92, 5.82, 5.5, 0.25, 9, NAVY, True)
add_picture(s, os.path.join(ROOT, 'assets', 'home.jpg'), 7.0, 1.88, 5.5, 4.8, LINE)
add_text(s, 'xiaoyulaile.online', 7.0, 6.74, 3.0, 0.22, 8, GRAY)

# ================= 10 为谁服务 =================
s = light_slide('为谁服务，解决什么问题', 'CUSTOMERS  /  五类客户', 10,
                '不同客户，同一个问题：非标、分散、缺信任、难成交。')
cards = [
    ('产业方 / 项目业主', '光伏、储能、算力、机器人、低空、成果转化', '发项目、找资金 / EPC / 设备 / 服务商'),
    ('政府 / 园区 / 商协会', '区县招商、园区、国资平台、产业基金', '区域数据库、招商线索、专题页 / 3D 展厅'),
    ('投资机构 / 服务商', '投资机构、EPC、设计、施工、设备、运维', '项目源、AI 尽调、对接；服务商获客'),
    ('中小企业 / 创业团队', '没有专职市场 / 内容 / 投标团队', 'AI 内容、代运营、招投标助手、创业服务'),
    ('35+ / 城市合伙人', '有产业资源、园区 / 商协会关系', '主理人 / 合伙人、项目对接、区域合作'),
]
for i, (t, who, offer) in enumerate(cards):
    col = i % 2
    row = i // 2
    x = 0.72 + col * 6.0
    y = 1.86 + row * 1.95
    if i == 4:
        x = 0.72
        y = 5.58
        w = 11.72
        h = 1.05
        add_rect(s, x, y, w, h, LIGHT, None, True)
        add_text(s, t, x + 0.18, y + 0.11, 3.5, 0.26, 11, NAVY, True)
        add_text(s, who, x + 0.18, y + 0.42, w - 0.36, 0.22, 8.0, GRAY)
        add_text(s, '→ ' + offer, x + 3.0, y + 0.42, w - 3.2, 0.3, 9.0, BLUE, True)
    else:
        w = 5.72
        add_rect(s, x, y, w, 1.68, LIGHT, None, True)
        add_text(s, t, x + 0.18, y + 0.13, 3.5, 0.28, 11.5, NAVY, True)
        add_text(s, who, x + 0.18, y + 0.48, w - 0.36, 0.25, 8.2, GRAY)
        add_text(s, '→ ' + offer, x + 0.18, y + 0.9, w - 0.36, 0.4, 9.2, BLUE, True)
add_text(s, '共同问题：非标、分散、缺信任、难成交。', 0.72, 6.78, 9.0, 0.25, 9, GOLD_D, True)

# ================= 11 产品矩阵 =================
s = light_slide('产品矩阵：四条核心产品线', 'PRODUCTS  /  核心产品线', 11)
products = [
    ('01', '产业信息平台', '发布 / AI 解析 / AI 搜索 / 对接', '2,591 条信息\n150 个项目'),
    ('02', '招投标专题', '浙江 + 江苏 13 市 / 每天更新', '2,501 条公告\n47 个来源入口'),
    ('03', '专题页 / 3D 展厅', '企业 / 园区 / 政府 / 数字人', '塔建 / 强脑 /\n上城元宇宙'),
    ('04', '企业服务', '5 类 18 个服务商品 / 内容 / 数据', '800 元/份起\n10,000 元/年助手'),
]
for i, (num, t, d, metric) in enumerate(products):
    x = 0.72 + i * 3.0
    y = 1.9
    add_rect(s, x, y, 2.72, 4.55, LIGHT, None, True)
    add_text(s, num, x + 0.18, y + 0.18, 0.5, 0.2, 9, BLUE, True)
    add_text(s, t, x + 0.18, y + 0.55, 2.3, 0.55, 13, NAVY, True)
    add_text(s, d, x + 0.18, y + 1.25, 2.35, 0.75, 8.4, GRAY, line_spacing=1.35)
    add_rect(s, x + 0.18, y + 2.35, 2.36, 0.02, LINE)
    add_text(s, metric, x + 0.18, y + 2.55, 2.3, 0.85, 9.2, BLUE, True, line_spacing=1.35)
add_text(s, 'AI自动化招投标助手仅限杭州 · 400 万以下小额交易', 0.72, 6.67, 8.8, 0.25, 8, GOLD_D, True)

# ================= 12 经营数据 =================
s = light_slide('经营数据：真实、可验证', 'TRACTION  /  截至 2026-12-07', 12,
                '平台已上线真实运行；以下数据来自生产环境，不含演示数据。')
metrics = [
    ('2,591', '条已发布信息', '招投标 / 项目 / 贸易 / 活动'),
    ('2,501', '条招投标公告', '浙江 + 江苏，每天更新'),
    ('439', '条短视频', '项目内容化传播'),
    ('361', '个注册账号', '含真实企业 / 服务商'),
    ('7', '家大厂入库', '供应商准入资料库（新增）'),
    ('6', '项知识产权', '5 发明 + 1 软著'),
]
for i, (num, label, sub) in enumerate(metrics):
    col = i % 3
    row = i // 3
    x = 0.72 + col * 3.98
    y = 1.9 + row * 1.95
    add_rect(s, x, y, 3.72, 1.68, LIGHT, None, True)
    add_text(s, num, x + 0.18, y + 0.14, 1.6, 0.62, 28, BLUE, True)
    add_text(s, label, x + 1.65, y + 0.26, 1.9, 0.26, 10, NAVY, True)
    add_text(s, sub, x + 0.18, y + 0.94, 3.25, 0.3, 8.2, GRAY)
# 荣誉：2026 杭州市电子商务创新创业大赛三等奖
add_rect(s, 0.72, 5.52, 11.88, 0.42, RGBColor(0xFF, 0xF8, 0xE8), RGBColor(0xF0, 0xD9, 0xA8), True)
add_text(s, '🏆 2026 杭州市电子商务创新创业大赛 · 三等奖', 0.95, 5.61, 5.9, 0.22, 9.2, RGBColor(0x8A, 0x5A, 0x00), True)
add_text(s, '“最具发展潜力项目” · 浙江省商务厅指导 / 杭州市商务局主办', 6.75, 5.63, 5.6, 0.2, 7.4, GRAY)
add_rect(s, 0.72, 6.1, 11.88, 0.66, PALE, None, True)
add_text(s, '商业化：5 类 18 个服务商品已上线可售，另有 GEO 推广 / AI 培训 / 大厂入库三条新业务；线上支付刚接入，尚未形成规模化线上成交。',
         0.92, 6.27, 11.4, 0.28, 8.6, NAVY, True)

# ================= 13 商业模式 =================
s = light_slide('商业模式：内容获客，服务变现', 'BUSINESS MODEL  /  收入结构', 13)
cols = [
    ('获客', '真实项目 + 短视频 / 短剧 + 专题页', ['项目内容天然带传播', '微信 / 视频号 / 社群', '城市合伙人放大']),
    ('变现', '5 类 18 个服务商品 + 3 条新业务', ['AI 尽调 800 元/份', '代运营 3,000 元/月', '私有化 3.8 万/年', 'GEO 推广 9,800 元/季起', 'AI 培训 21,800 元/人起', '大厂入库 咨询 / 会员']),
    ('复购', '从单次服务到年费订阅', ['会员 / 数据订阅', '项目对接与服务商', '区域独家合作']),
]
for i, (t, sub, items) in enumerate(cols):
    x = 0.72 + i * 4.0
    add_rect(s, x, 1.9, 3.72, 4.35, LIGHT, None, True)
    add_text(s, t, x + 0.2, 2.05, 1.0, 0.3, 15, BLUE, True)
    add_text(s, sub, x + 0.2, 2.46, 3.3, 0.4, 8.8, NAVY, True)
    yy = 3.05
    for it in items:
        add_circle(s, x + 0.22, yy + 0.06, 0.08, BLUE)
        add_text(s, it, x + 0.4, yy, 3.0, 0.26, 8.8, GRAY)
        yy += 0.48
add_text(s, '从“项目服务费”到“年费订阅 + 交易服务”，收入可随项目量复利。', 0.72, 6.55, 11.0, 0.28, 9.5, GOLD_D, True)

# ================= 14 市场复制 =================
s = light_slide('市场复制：先做透长三角', 'MARKET  /  复制路径', 14,
                '杭州样板已跑通；浙江 + 江苏数据已上线；下一步复制到更多产业带。')
stages = [
    ('现在', '杭州样板', ['2,591 条产业信息', '2 个行业标杆', '24 家真实企业', '6 项知识产权']),
    ('正在', '浙江 + 江苏', ['浙江 15 个区域', '江苏 13 个设区市', '2,501 条招投标', '每天自动更新']),
    ('下一步', '长三角 / 全国', ['3 个产业带试点', '城市合伙人', '行业专题复制', '区域独家合作']),
]
for i, (tag, title, items) in enumerate(stages):
    x = 0.72 + i * 4.0
    add_rect(s, x, 1.9, 3.72, 3.95, LIGHT if i < 2 else PALE, None, True)
    add_text(s, tag, x + 0.2, 2.05, 1.4, 0.24, 8, GOLD_D, True)
    add_text(s, title, x + 0.2, 2.38, 3.2, 0.32, 14, NAVY, True)
    yy = 2.95
    for it in items:
        add_text(s, '· ' + it, x + 0.2, yy, 3.2, 0.25, 8.8, GRAY)
        yy += 0.43
add_text(s, '壁垒：真实项目 × 内容能力 × 标准流程 × 本地化服务 × 知识产权', 0.72, 6.25, 11.6, 0.28, 9.2, BLUE, True)
add_text(s, '先把一个产业带做透，再复制到下一个。', 0.72, 6.62, 8.0, 0.25, 8, GRAY)


# ================= 15 新业务 1 · GEO 推广 =================
s = light_slide('GEO 推广：让 AI 的回答里有你', 'NEW BUSINESS 01  /  GEO 生成式引擎优化', 15,
                '客户在豆包、DeepSeek 里问「哪家好」时，让 AI 的答案里有你的品牌，而不是只有竞品。')
geo_cols = [
    ('问题', '品牌在 AI 答案里隐形', [
        '决策入口已从搜索转向 AI 对话',
        '一次答案只给 3—5 个推荐位',
        '不做的品牌，客户被竞品接走',
    ]),
    ('方案', '诊断 → 内容 → 信源 → 监测', [
        '知识底座：把企业事实变成 AI 可读',
        '结构化内容：FAQ / 对比 / 选型指南',
        '权威信源：10 万+ 媒体矩阵分发',
        '数据看板：推荐率 / 出卡率按周留痕',
    ]),
    ('商业化', '已上线，明码标价', [
        '电商版  6 词条/季  ¥9,800',
        '品牌版  基础包  ¥12,800/年',
        '品牌版  标准包  ¥28,800/年',
        '交付标准：推荐率 ≥50%、出卡率 ≥80%',
    ]),
]
for i, (t, sub, items) in enumerate(geo_cols):
    x = 0.72 + i * 4.0
    add_rect(s, x, 1.95, 3.72, 4.25, LIGHT, None, True)
    add_text(s, t, x + 0.2, 2.08, 2.6, 0.3, 13, BLUE, True)
    add_text(s, sub, x + 0.2, 2.48, 3.3, 0.34, 9, NAVY, True)
    yy = 2.98
    for it in items:
        add_circle(s, x + 0.22, yy + 0.07, 0.08, BLUE)
        add_text(s, it, x + 0.4, yy, 3.1, 0.3, 8.4, GRAY, line_spacing=1.25)
        yy += 0.6
add_text(s, '方法论：CREATE 战略路径 + D.A.R.T 评估模型；能力框架对标 360 智见产品通案，服务由小鱼来了交付。',
         0.72, 6.42, 11.8, 0.26, 8.6, GOLD_D, True)

# ================= 16 新业务 2 · AI 培训 =================
s = light_slide('AI 培训：产教融合，定向培养', 'NEW BUSINESS 02  /  中甲AI 授权合作', 16,
                '中甲AI 出课程与师资，小鱼来了出产业项目与就业岗位，合作机构出学生与场地。')
tr_cols = [
    ('两条课程线', '中甲AI 官方课程', [
        'AIGC 影视创作  45 天  ¥21,800',
        'AIGC 全能旗舰  90 天  ¥29,800',
        'AI 大模型开发  3 个月',
        '全栈 + 算法旗舰  4.5 个月',
    ]),
    ('六种合作模式', '从轻到重，可先试点', [
        '共建产业学院 / 实训基地',
        '课程共建 / 学分嵌入',
        '订单班 / 定向培养',
        '师资培训 / 企业内训 / 就业对接',
    ]),
    ('定向人群', '有组织地成班', [
        '退役军人（对应政策渠道）',
        '在校生 / 待就业青年',
        '企业在岗人员转岗',
        '结业进 AI 人才库、接真实项目',
    ]),
]
for i, (t, sub, items) in enumerate(tr_cols):
    x = 0.72 + i * 4.0
    add_rect(s, x, 1.95, 3.72, 4.25, LIGHT, None, True)
    add_text(s, t, x + 0.2, 2.08, 3.0, 0.3, 13, BLUE, True)
    add_text(s, sub, x + 0.2, 2.48, 3.3, 0.34, 9, NAVY, True)
    yy = 2.98
    for it in items:
        add_circle(s, x + 0.22, yy + 0.07, 0.08, BLUE)
        add_text(s, it, x + 0.4, yy, 3.1, 0.3, 8.4, GRAY, line_spacing=1.25)
        yy += 0.6
add_text(s, '差异化：学员结业后可接平台对接的产业真实项目（招商片 / 企业形象片 / AI 知识库），不是模拟题。',
         0.72, 6.42, 11.8, 0.26, 8.6, GOLD_D, True)

# ================= 17 新业务 3 · 大厂供应商入库 =================
s = light_slide('大厂供应商入库：帮企业进采购体系', 'NEW BUSINESS 03  /  企业服务', 17,
                '中小企业想进大厂供应商库，但每家门槛、入口、材料都不一样，网上信息零散且过期。')
sp_cols = [
    ('痛点', '找不到门，也备不齐料', [
        '入口找错，白跑一遍流程',
        '业绩材料不成组，被判无效',
        '品类选错，入库也接不到询价',
    ]),
    ('我们做', '可检索的入库指南库', [
        '一家大厂一条：条件 / 材料 / 入口 / 周期',
        '通用五步 + 常备材料 + 六个易错点',
        '三类区分：供应商 / 合作伙伴 / 专家',
    ]),
    ('已收录', '7 家大厂（持续更新）', [
        '中移建设浙江 · 政企 DICT 合作',
        '黑龙江中移工程 · DICT 集成',
        '浙江交投 · 阳光采购平台',
        '全筑股份 · 海外工程供应链',
    ]),
]
for i, (t, sub, items) in enumerate(sp_cols):
    x = 0.72 + i * 4.0
    add_rect(s, x, 1.95, 3.72, 4.25, LIGHT, None, True)
    add_text(s, t, x + 0.2, 2.08, 2.6, 0.3, 13, BLUE, True)
    add_text(s, sub, x + 0.2, 2.48, 3.3, 0.34, 9, NAVY, True)
    yy = 2.98
    for it in items:
        add_circle(s, x + 0.22, yy + 0.07, 0.08, BLUE)
        add_text(s, it, x + 0.4, yy, 3.1, 0.3, 8.4, GRAY, line_spacing=1.25)
        yy += 0.6
add_text(s, '收入模式：入库咨询 / 材料代整 / 年度会员（可查看全部条目与准入条件）。',
         0.72, 6.42, 11.8, 0.26, 8.6, GOLD_D, True)


# ================= 18 财务预测（三年） =================
s = light_slide('财务预测：三年，从验证到规模', 'FINANCIALS  /  2027 — 2029', 18,
                '基于当前业务模型的预测：2027 为投入年，2028 转正，2029 进入规模利润期。')

fin_rows = [
    ('营业收入', '600 万', '2,400 万', '6,000 万', True),
    ('  企业服务', '400 万', '1,600 万', '4,000 万', False),
    ('  GEO 推广', '90 万', '300 万', '800 万', False),
    ('  培训分成', '60 万', '240 万', '600 万', False),
    ('  城市合伙人 + 撮合', '50 万', '260 万', '600 万', False),
    ('毛利率', '62%', '66%', '70%', False),
    ('期间费用', '520 万', '1,300 万', '2,800 万', False),
    ('净利润', '-148 万', '284 万', '1,400 万', True),
    ('付费企业客户', '80 家', '300 家', '700 家', False),
]
# 表头
add_rect(s, 0.72, 1.9, 11.88, 0.4, NAVY, None, True)
add_text(s, '项目', 0.95, 1.97, 3.0, 0.26, 10, WHITE, True)
for i, yr in enumerate(['2027 年', '2028 年', '2029 年']):
    add_text(s, yr, 4.15 + i * 2.89, 1.97, 2.7, 0.26, 10, WHITE, True)
y = 2.38
for name, a, b, c, strong in fin_rows:
    bg = PALE if strong else None
    if bg:
        add_rect(s, 0.72, y, 11.88, 0.42, bg, None, True)
    col = NAVY if strong else GRAY
    add_text(s, name, 0.95, y + 0.075, 3.0, 0.28, 10 if strong else 9.2, col, strong)
    for i, v in enumerate([a, b, c]):
        add_text(s, v, 4.15 + i * 2.89, y + 0.075, 2.7, 0.28,
                 10.5 if strong else 9.2, BLUE if strong else DARK, strong)
    y += 0.47
add_text(s, '假设：客单价 5—7 万 / 家；GEO 单均价 1.5 万；培训按学费 30% 分成；'
            '合伙人 10—15 万 / 城市 / 年；撮合佣金按成交额 3%—5%。',
         0.72, 6.55, 11.88, 0.28, 8.4, GRAY)
add_text(s, '以上为基于当前业务模型的测算，不构成收益承诺。', 0.72, 6.86, 8.0, 0.24, 7.8, GOLD_D, True)

# ================= 19 退出机制 =================
s = light_slide('退出机制：四条路径', 'EXIT  /  路径与时间窗', 19,
                '以并购与老股转让为现实路径，IPO 为上行情景；退出窗口 5—7 年。')
exits = [
    ('01', '并购退出', '最现实', [
        '产业互联网平台 / 招投标服务商收购',
        '上市公司产业链整合，看中真实项目库',
        '地方国资平台并购，承接数据与区域网络',
    ]),
    ('02', '老股转让', '中期', [
        'A / B 轮新投资方受让老股',
        '老股按新一轮估值折价成交',
        '无需等到上市，流动性较好',
    ]),
    ('03', 'IPO', '上行情景', [
        '科创板 / 创业板 / 北交所',
        '需连续盈利与合规经营记录',
        '预计窗口 5—7 年',
    ]),
    ('04', '股权回购', '保底条款', [
        '约定年限未达上市条件时触发',
        '创始团队按约定利率回购',
        '写入投资协议，保护本金安全',
    ]),
]
for i, (num, title, tag, items) in enumerate(exits):
    col, row = i % 2, i // 2
    x = 0.72 + col * 6.1
    y = 1.9 + row * 2.35
    add_rect(s, x, y, 5.85, 2.15, LIGHT, None, True)
    add_rect(s, x, y, 0.06, 2.15, BLUE)
    add_circle(s, x + 0.28, y + 0.22, 0.4, BLUE)
    add_text(s, num, x + 0.28, y + 0.27, 0.4, 0.24, 9, WHITE, True, align=PP_ALIGN.CENTER)
    add_text(s, title, x + 0.82, y + 0.24, 2.6, 0.3, 14, NAVY, True)
    add_rect(s, x + 4.6, y + 0.26, 1.0, 0.28, PALE, None, True)
    add_text(s, tag, x + 4.6, y + 0.295, 1.0, 0.22, 7.6, BLUE, True, align=PP_ALIGN.CENTER)
    yy = y + 0.78
    for it in items:
        add_text(s, '· ' + it, x + 0.3, yy, 5.3, 0.3, 8.4, GRAY, line_spacing=1.2)
        yy += 0.42
add_rect(s, 0.72, 6.62, 11.88, 0.48, PALE, None, True)
add_text(s, '回报测算：天使轮 300 万对应投前估值 2,000—3,000 万；'
            '若 2029 年净利 1,400 万、按 15—20 倍市盈率，对应估值 2.1—2.8 亿。',
         0.95, 6.72, 11.5, 0.28, 8.4, NAVY, True)
add_text(s, '测算不构成收益承诺，实际退出价格取决于届时的市场与交易条件。',
         0.72, 7.14, 8.0, 0.22, 7.4, GOLD_D, True)

# ================= 18 一页速览 =================
s = light_slide('一页看懂小鱼来了', 'SUMMARY  /  路演速览', 20,
                'AI 驱动的产业信息与对接平台：真实项目 → 内容化传播 → 标准化交易 → 区域复制。')
sum_cells = [
    ('2,591', '条已发布产业信息', '招投标 2,501 / 项目 150 / 贸易 88 / 活动 34'),
    ('361', '位注册用户', '真实企业主、服务商与政府侧'),
    ('7', '条业务线', '信息 / 招投标 / 专题 / 企业服务 / GEO / 培训 / 大厂入库'),
    ('6', '项知识产权', '5 项发明专利（申请中）+ 1 项软件著作权'),
]
for i, (num, label, sub) in enumerate(sum_cells):
    col = i % 2
    row = i // 2
    x = 0.72 + col * 6.1
    y = 1.95 + row * 1.42
    add_rect(s, x, y, 5.85, 1.24, LIGHT, None, True)
    add_text(s, num, x + 0.22, y + 0.14, 1.75, 0.6, 25, BLUE, True)
    add_text(s, label, x + 2.0, y + 0.22, 3.7, 0.26, 10.5, NAVY, True)
    add_text(s, sub, x + 0.22, y + 0.78, 5.4, 0.3, 8.2, GRAY)
add_rect(s, 0.72, 4.98, 11.88, 1.62, PALE, None, True)
add_text(s, '本轮融资 300 万元  ·  出让 10%—15%', 0.98, 5.12, 6.2, 0.34, 14, NAVY, True)
add_text(s, '资金用途：产品与 AI 40%  ·  市场与社区 30%  ·  团队与运营 20%  ·  合规与储备 10%',
         0.98, 5.55, 11.4, 0.26, 8.8, GRAY)
add_text(s, '期望对接：产业带企业资源  ·  云与 AI 技术生态  ·  电商与供应链场景  ·  长三角城市渠道',
         0.98, 5.9, 11.4, 0.26, 8.8, BLUE, True)
add_text(s, '18 个月目标：跑通「信息—服务—交易」闭环，年化收入 1,000 万元，启动 A 轮。',
         0.72, 6.72, 11.6, 0.26, 8.6, GOLD_D, True)

# ================= 15 结尾 =================
s = prs.slides.add_slide(BLANK)
set_bg(s, NAVY)
add_rect(s, 0, 0, 0.16, 7.5, GOLD)
add_circle(s, 10.5, -1.2, 4.4, NAVY2)
add_picture(s, os.path.join(ROOT, 'assets', 'logo-white.png'), 0.72, 0.62, 2.9, 0.42)
add_text(s, '让每一条好项目，都被对的人看见', 0.72, 2.0, 9.2, 0.65, 29, WHITE, True)
add_text(s, '小鱼来了  ·  AI 驱动的产业互联网 B2B / B2G 平台', 0.74, 2.8, 8.0, 0.32, 12, PALE)
add_text(s, '本轮融资 300 万元  ·  期待与产业伙伴、城市合伙人一起，把真实项目做成真实交易。', 0.74, 3.38, 9.4, 0.5, 10, RGBColor(0xCF, 0xE2, 0xFF), line_spacing=1.4)
add_text(s, '卢云  ·  创始人兼 CEO', 0.74, 4.55, 4.0, 0.28, 12, GOLD, True)
add_text(s, '15606768989   ·   service@xiaoyulaile.online   ·   xiaoyulaile.online', 0.74, 4.98, 8.2, 0.3, 9, PALE)
add_picture(s, os.path.join(ROOT, 'assets', 'card-qr.png'), 10.4, 4.25, 1.55, 1.55)
add_text(s, '扫码看平台 / 名片', 10.25, 5.9, 2.0, 0.25, 8, RGBColor(0x9C, 0xC8, 0xFF), align=PP_ALIGN.CENTER)
add_text(s, '杭州硕鱼科技有限公司  ·  2026.12', 0.74, 6.78, 6.0, 0.25, 8, RGBColor(0x7E, 0x9A, 0xB8))
page_no(s, 21)

prs.save(OUT)
print('saved', OUT, os.path.getsize(OUT))
