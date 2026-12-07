# -*- coding: utf-8 -*-
"""
生成《小鱼来了 · 路演视频》画面帧（1920x1080 PNG）

为什么不用 PPT 转图片：
  本机没有 PowerPoint / LibreOffice / Ghostscript，
  office_render 只能看不能批量导出，所以直接用 PIL 按设计稿逐像素渲染。
  好处是能做动效（数字滚动、元素滑入），且完全可控。

输出：data-video/frames/f01.png ... f13.png
"""
import os
import math
from PIL import Image, ImageDraw, ImageFont

W, H = 1920, 1080
OUT = os.path.join(os.getcwd(), 'data-video', 'frames')
os.makedirs(OUT, exist_ok=True)

FONT_R = 'C:/Windows/Fonts/msyh.ttc'
FONT_B = 'C:/Windows/Fonts/msyhbd.ttc'
FONT_L = 'C:/Windows/Fonts/msyhl.ttc'

# 配色
NAVY = (0x0A, 0x14, 0x28)
NAVY2 = (0x0F, 0x1B, 0x33)
CARD = (0x17, 0x28, 0x48)
CARD2 = (0x1A, 0x2E, 0x52)
BLUE = (0x2F, 0x7B, 0xFF)
CYAN = (0x22, 0xD3, 0xEE)
GOLD = (0xF3, 0xD3, 0x8A)
WHITE = (0xFF, 0xFF, 0xFF)
GREY = (0x8E, 0x9C, 0xB4)
LGREY = (0xB9, 0xC5, 0xD8)
DIM = (0x5A, 0x6A, 0x85)

_fc = {}


def F(size, bold=False, light=False):
    key = (size, bold, light)
    if key not in _fc:
        _fc[key] = ImageFont.truetype(FONT_B if bold else (FONT_L if light else FONT_R), size)
    return _fc[key]


def tw(d, s, size, bold=False, light=False):
    """文本宽度"""
    return d.textlength(s, font=F(size, bold, light))


def txt(d, xy, s, size, color=WHITE, bold=False, light=False, anchor='la', spacing=1.0):
    """单行文本。spacing 是行内额外字距的近似（中文用不到，保留给数字）"""
    d.text(xy, s, font=F(size, bold, light), fill=color, anchor=anchor)


def para(d, x, y, s, size, color=LGREY, bold=False, maxw=None, lh=1.55, align='l', light=False):
    """自动折行文本，返回结束 y"""
    font = F(size, bold, light)
    lines = []
    for raw in str(s).split('\n'):
        if maxw is None:
            lines.append(raw)
            continue
        cur = ''
        for ch in raw:
            if d.textlength(cur + ch, font=font) <= maxw:
                cur += ch
            else:
                if cur:
                    lines.append(cur)
                cur = ch
        lines.append(cur)
    yy = y
    for ln in lines:
        if align == 'c':
            d.text((x, yy), ln, font=font, fill=color, anchor='ma')
        elif align == 'r':
            d.text((x, yy), ln, font=font, fill=color, anchor='ra')
        else:
            d.text((x, yy), ln, font=font, fill=color, anchor='la')
        yy += int(size * lh)
    return yy


def rrect(d, xy, r, fill=None, outline=None, w=2):
    d.rounded_rectangle(xy, radius=r, fill=fill, outline=outline, width=w)


def bg(style='navy', glow=True):
    im = Image.new('RGB', (W, H), NAVY if style == 'navy' else NAVY2)
    if glow:
        # 右上、左下两个大光斑，做出纵深
        ov = Image.new('RGB', (W, H), (0, 0, 0))
        gd = ImageDraw.Draw(ov)
        gd.ellipse([W - 620, -520, W + 480, 580], fill=(0x16, 0x28, 0x4C))
        gd.ellipse([-520, H - 480, 420, H + 560], fill=(0x11, 0x1F, 0x3A))
        from PIL import ImageFilter
        ov = ov.filter(ImageFilter.GaussianBlur(140))
        im = Image.blend(im, ov, 0.75)
    return im


def head(d, kicker, title, sub=''):
    if kicker:
        txt(d, (120, 92), kicker, 26, CYAN, bold=True)
    txt(d, (120, 148), title, 62, WHITE, bold=True)
    if sub:
        para(d, 120, 246, sub, 28, LGREY, maxw=1500)
    # 标题下细线
    d.rectangle([120, 236, 120 + 96, 241], fill=GOLD)


def pageno(d, n):
    txt(d, (W - 110, H - 66), f'{n:02d}', 24, DIM, anchor='ra')


def save(im, name):
    p = os.path.join(OUT, name)
    im.save(p, 'PNG')
    print('  ', name, im.size)


# ====================================================================== #
# 01 封面
# ====================================================================== #
im = bg('navy')
d = ImageDraw.Draw(im)
txt(d, (130, 232), '杭州硕鱼科技有限公司', 30, GREY)
txt(d, (128, 300), '小鱼来了', 132, WHITE, bold=True)
txt(d, (132, 500), 'AI 驱动的产业信息与场景对接平台', 46, CYAN)
d.rectangle([132, 592, 132 + 170, 599], fill=GOLD)
txt(d, (132, 646), '把散落的产业信息，用 AI 推给对的人', 34, LGREY)
txt(d, (132, 918), '2026 年 11 月 · 融资版', 26, GREY)
txt(d, (W - 132, 918), 'www.xiaoyulaile.online', 26, GREY, anchor='ra')
save(im, 'f01.png')

# ====================================================================== #
# 02 问题一
# ====================================================================== #
im = bg('navy2')
d = ImageDraw.Draw(im)
head(d, '01 / 问题', '中小企业找项目，靠的是微信群')

items = [
    ('信息是散的', '几十个微信群，没有搜索、没有归档，刷过去就没了'),
    ('信息不可验证', '分不清是真项目还是转发的传言，判断成本极高'),
    ('信息会沉底', '一条好项目两天就沉到群底，没人再翻得到'),
]
y = 392
for i, (h_, s_) in enumerate(items):
    d.rectangle([120, y + 4, 128, y + 104], fill=BLUE)
    txt(d, (168, y + 8), h_, 40, WHITE, bold=True)
    para(d, 760, y + 18, s_, 28, LGREY, maxw=980)
    y += 172

txt(d, (120, 900), '结果：项目方获客成本高，中小服务商被锁在大项目之外', 33, GOLD, bold=True)
pageno(d, 2)
save(im, 'f02.png')

# ====================================================================== #
# 03 问题二：政策
# ====================================================================== #
im = bg('navy2')
d = ImageDraw.Draw(im)
head(d, '01 / 问题', '政策信息同样割裂')

stats = [
    ('8', '个', '杭州 / 浙江主管部门官网\n需要分别去看'),
    ('119', '条', '我们一次抓取就拿到\n的有效通知'),
    ('0', '人', '大多数中小企业\n每天去刷这些网站'),
]
x = 120
for num, unit, desc in stats:
    rrect(d, [x, 356, x + 520, 736], 20, fill=CARD)
    d.rectangle([x, 356, x + 520, 364], fill=GOLD)
    txt(d, (x + 56, 400), num, 124, GOLD, bold=True)
    wnum = tw(d, num, 124, bold=True)
    txt(d, (x + 56 + wnum + 14, 500), unit, 34, GREY)
    para(d, x + 56, 596, desc, 25, LGREY, maxw=430, lh=1.6)
    x += 572

para(d, 120, 800, '政策窗口期短，错过等一年；条件专业，企业看不懂自己符不符合', 30, LGREY, maxw=1600)
txt(d, (120, 900), '→ 这正是「政策通」要解决的问题', 34, CYAN, bold=True)
pageno(d, 3)
save(im, 'f03.png')

# ====================================================================== #
# 04 解决方案
# ====================================================================== #
im = bg('navy2')
d = ImageDraw.Draw(im)
head(d, '02 / 解决方案', '一套 AI，把三类信息结构化再精准匹配')

layers = [
    ('信息层', '项目 / 招投标 / 贸易 / 政策 / 场景', '多源采集 + AI 结构化：标题、摘要、行业、城市、预算、资质'),
    ('匹配层', 'AI 搜索 + 双向匹配打分', '可解释推荐：告诉你为什么推这条'),
    ('对接层', '撮合 → 联系方式授权 → 七步留痕', '见到人、谈成事、有记录'),
]
y = 372
shades = [CARD, CARD2, (0x1D, 0x34, 0x5C)]
for i, (name, what, how) in enumerate(layers):
    rrect(d, [120, y, 1800, y + 168], 16, fill=shades[i])
    d.rectangle([120, y, 127, y + 168], fill=CYAN if i < 2 else GOLD)
    txt(d, (176, y + 34), name, 38, CYAN, bold=True)
    para(d, 176, y + 96, what, 26, GREY, maxw=560)
    para(d, 900, y + 58, how, 28, WHITE, maxw=850, lh=1.5)
    y += 196

txt(d, (120, 968), '信息本身不值钱，值钱的是「把对的信息在对的时间推给对的人」', 30, GOLD, bold=True)
pageno(d, 4)
save(im, 'f04.png')

# ====================================================================== #
# 05 产品矩阵
# ====================================================================== #
im = bg('navy2')
d = ImageDraw.Draw(im)
head(d, '03 / 产品', '已上线的 13 个模块')

mods = [
    ('信息发布', '项目·贸易·活动·成果'), ('招投标', '2,501 条自动采集'),
    ('需求广场', '9 分类浏览'), ('浙江省政策', '40 项 + 资格自测'),
    ('杭州政策通', '26 补贴 + 8 官网'), ('场景广场交易', '10 需求 + 20 能力方'),
    ('OPC 服务专区', '7 大方向 + 陪跑'), ('GEO 推广', '让 AI 答案里有你'),
    ('AI 培训', '中甲AI 授权 · 产教融合'), ('大厂入库', '7 家供应商准入'),
    ('AI 能力', '标题·摘要·匹配'), ('短视频', '信息转 15 秒视频'),
    ('微信生态', '服务号已接入'),
]
# 13 个模块：5 列 × 3 行，卡片压薄以避开页脚
cw, ch, gap = 316, 150, 22
x0, y0 = 120, 344
for i, (n, s_) in enumerate(mods):
    col, row = i % 5, i // 5
    x = x0 + col * (cw + gap)
    y = y0 + row * (ch + gap)
    rrect(d, [x, y, x + cw, y + ch], 14, fill=CARD)
    d.rectangle([x, y, x + 6, y + ch], fill=GOLD if row == 0 else CYAN)
    para(d, x + 30, y + 26, n, 27, WHITE, bold=True, maxw=cw - 46, lh=1.2)
    para(d, x + 30, y + 84, s_, 18, GREY, maxw=cw - 46, lh=1.35)

txt(d, (120, 905), '从信息发布工具，长成了「信息 + 政策 + 场景 + AI 服务」的产业服务平台', 30, GOLD, bold=True)
pageno(d, 5)
save(im, 'f05.png')

# ====================================================================== #
# 06 数据
# ====================================================================== #
im = bg('navy')
d = ImageDraw.Draw(im)
head(d, '04 / 数据', '截至 2026-12-07 的真实运营数据')

bigs = [('2,591', '条', '已发布信息'), ('361', '人', '注册用户'),
        ('2,501', '条', '招投标公告'), ('439', '条', '短视频')]
x = 120
for num, unit, label in bigs:
    txt(d, (x, 356), num, 104, GOLD, bold=True)
    wnum = tw(d, num, 104, bold=True)
    txt(d, (x + wnum + 12, 420), unit, 30, GREY)
    txt(d, (x, 486), label, 28, LGREY)
    x += 452

rows = [
    ('招投标自动采集', '2,501 条（每日更新，已回填正文）'),
    ('用户发布内容', '283 条（项目 150 · 贸易 88 · 活动 34 · 成果 11）'),
    ('政策与场景', '215 条（浙江 40 + 杭州 26 + 通知 119 + 场景 30）'),
    ('企业服务', '大厂入库 7 家 · 服务线 12 条（含 GEO / 培训 / 入库）'),
    ('其他', '资讯 1,575 · 文件 1,817 · 通知推送 64,110'),
]
y = 626
for k, v in rows:
    d.rectangle([120, y + 6, 126, y + 34], fill=CYAN)
    txt(d, (156, y), k, 26, WHITE, bold=True)
    txt(d, (600, y), v, 26, LGREY)
    y += 62
pageno(d, 6)
save(im, 'f06.png')

# ====================================================================== #
# 07 商业模式
# ====================================================================== #
im = bg('navy2')
d = ImageDraw.Draw(im)
head(d, '05 / 商业模式', '六类收入 · 存量 5 条 + 新业务 3 条')

rev = [
    ('企业服务', '尽调报告 / 区域数据 / 私有化', '2—20 万/年', '可交付', GOLD),
    ('政策申报', '按到账补贴抽成 15%—20%', '按补贴额', '可交付', GOLD),
    ('会员订阅', '检索 / 高级筛选 / AI 解析', '999—4,999/年', '待上线', CYAN),
    ('合伙人', '城市 / 行业年度授权', '5—20 万/年', '已试点 1 家', CYAN),
    ('撮合佣金', '按成交额 3%—5%', '按项目', '待放量', GREY),
    ('新业务三条', 'GEO 推广 / AI 培训 / 大厂入库', '已上线', '新增', GOLD),
]
y = 360
for name, way, price, state, col in rev:
    rrect(d, [120, y, 1800, y + 92], 12, fill=CARD)
    d.rectangle([120, y, 127, y + 92], fill=col)
    txt(d, (176, y + 26), name, 29, WHITE, bold=True)
    txt(d, (660, y + 28), way, 24, LGREY)
    txt(d, (1400, y + 28), price, 24, WHITE)
    txt(d, (1630, y + 28), state, 22, col, bold=True)
    y += 102

txt(d, (120, 968), '先证明「企业愿意为信息付钱」，再谈规模化', 30, GOLD, bold=True)
pageno(d, 7)
save(im, 'f07.png')

# ====================================================================== #
# 08 壁垒
# ====================================================================== #
im = bg('navy2')
d = ImageDraw.Draw(im)
head(d, '06 / 壁垒', '数据飞轮已经转起来了')

steps = [('招投标采集', '2,501 条'), ('用户来看', '361 人'), ('用户发布', '283 条'), ('信息更多', '飞轮加速')]
x = 120
for i, (n, s_) in enumerate(steps):
    rrect(d, [x, 360, x + 356, y if False else 560], 16, fill=CARD)
    txt(d, (x + 32, 396), n, 30, CYAN, bold=True)
    txt(d, (x + 32, 452), s_, 26, LGREY)
    if i < 3:
        txt(d, (x + 372, 440), '→', 44, GOLD, bold=True)
    x += 418

bl = [
    '工程效率：1 名创始人 + AI 工具，构建 62 个前端模块 / 三端（Web + H5 + 小程序）',
    '零依赖 Node.js 技术栈，服务器成本极低 —— 同样的钱能跑更久',
    '政策场景 215 条 + 大厂入库 7 家，全部结构化并持续自动更新',
]
y = 664
for b in bl:
    d.rectangle([120, y + 10, 126, y + 34], fill=GOLD)
    para(d, 156, y, b, 27, LGREY, maxw=1600)
    y += 82
pageno(d, 8)
save(im, 'f08.png')

# ====================================================================== #
# 09 市场
# ====================================================================== #
im = bg('navy2')
d = ImageDraw.Draw(im)
head(d, '07 / 市场', '先做深杭州，再复制到浙江与其他省份')

paths = [
    ('杭州', '180 万+ 市场主体\n100+ 项可申报政策', GOLD, '当前'),
    ('浙江 11 市', '政策与场景模式\n可直接迁移', CYAN, '2027'),
    ('其他省份', '地级市复制\n区域合伙人模式', GREY, '2028+'),
]
x = 120
for name, desc, col, when in paths:
    rrect(d, [x, 356, x + 500, 736], 20, fill=CARD)
    d.rectangle([x, 356, x + 500, 364], fill=col)
    txt(d, (x + 48, 402), name, 46, col, bold=True)
    para(d, x + 48, 486, desc, 26, LGREY, maxw=408, lh=1.65)
    txt(d, (x + 48, 668), when, 24, GREY, bold=True)
    x += 552

para(d, 120, 806, '我们不做整个产业互联网，只切「中小企业信息获取与对接」这一层', 30, WHITE, bold=True, maxw=1600)
para(d, 120, 872, '这一层没有精确统计，但每个地级市都重复存在', 28, LGREY, maxw=1600)
pageno(d, 9)
save(im, 'f09.png')

# ====================================================================== #
# 10 团队
# ====================================================================== #
im = bg('navy2')
d = ImageDraw.Draw(im)
head(d, '08 / 团队', '1 名创始人 + AI 工具的精简结构')

rrect(d, [120, 356, 880, 800], 20, fill=CARD)
txt(d, (176, 404), '卢云', 54, WHITE, bold=True)
txt(d, (176, 484), '创始人 / CEO', 28, CYAN)
para(d, 176, 540, '法定代表人 · 产品 · 技术 · 商务', 26, LGREY, maxw=640)
para(d, 176, 606, '以 1 人 + AI 工具完成平台 62 个前端模块 / 三端构建', 25, GREY, maxw=640, lh=1.6)

rrect(d, [940, 356, 1800, 800], 20, fill=CARD2)
txt(d, (996, 404), '本轮要补的三块人', 34, GOLD, bold=True)
need = ['销售：主攻杭州中小企业', '内容与政策运营：政策库扩到全省', '政府与生态：区域合作与资质']
y = 490
for n in need:
    txt(d, (996, y), '·  ' + n, 27, LGREY)
    y += 74

txt(d, (120, 872), '产品验证阶段 1 人效率最高；规模化必须补人', 30, WHITE, bold=True)
pageno(d, 10)
save(im, 'f10.png')

# ====================================================================== #
# 11 融资
# ====================================================================== #
im = bg('navy')
d = ImageDraw.Draw(im)
txt(d, (120, 92), '09 / 融资', 26, CYAN, bold=True)
txt(d, (120, 140), '本轮融资 500 万元', 88, GOLD, bold=True)
txt(d, (120, 268), '出让 10%—15% 股份 · 对应投前估值 2,833 万—4,500 万元（可谈）', 28, LGREY)

uses = [('销售与获客', 35, '175 万'), ('内容与政策运营', 25, '125 万'),
        ('产品研发', 20, '100 万'), ('政府与生态', 12, '60 万'),
        ('合规与储备', 8, '40 万')]
y = 404
for name, pct, amt in uses:
    txt(d, (120, y), name, 27, WHITE)
    bx, bw = 640, 760
    rrect(d, [bx, y + 8, bx + bw, y + 30], 11, fill=(0x1B, 0x2A, 0x44))
    rrect(d, [bx, y + 8, bx + int(bw * pct / 35.0), y + 30], 11, fill=BLUE)
    txt(d, (1440, y), f'{pct}%', 27, CYAN, bold=True)
    txt(d, (1780, y), amt, 27, GOLD, anchor='ra')
    y += 96
pageno(d, 11)
save(im, 'f11.png')

# ====================================================================== #
# 12 里程碑
# ====================================================================== #
im = bg('navy2')
d = ImageDraw.Draw(im)
head(d, '10 / 里程碑', '三步走')

ms = [
    ('当前', '2026-12', '361 用户\n2,591 信息\n零收入', GREY),
    ('第一里程碑', '2027-Q1', '付费企业 20 家\n月收入 20 万', CYAN),
    ('第二里程碑', '2027-Q2', '覆盖浙江 3 市\n注册用户 5,000', BLUE),
    ('第三里程碑', '2027-Q4', '年化收入 1,000 万\n启动 A 轮', GOLD),
]
x = 120
for name, when, target, col in ms:
    rrect(d, [x, 356, x + 396, 800], 18, fill=CARD)
    d.rectangle([x, 356, x + 396, 364], fill=col)
    txt(d, (x + 34, 400), name, 25, col, bold=True)
    txt(d, (x + 34, 446), when, 23, GREY)
    para(d, x + 34, 512, target, 28, WHITE, bold=True, maxw=330, lh=1.75)
    x += 424
pageno(d, 12)
save(im, 'f12.png')

# ====================================================================== #
# 13 结尾
# ====================================================================== #
im = bg('navy')
d = ImageDraw.Draw(im)
txt(d, (132, 320), '谢谢', 118, WHITE, bold=True)
txt(d, (136, 486), '让每一条好项目，都被对的人看见', 44, CYAN)
d.rectangle([136, 588, 136 + 170, 595], fill=GOLD)
txt(d, (136, 646), '杭州硕鱼科技有限公司', 28, LGREY)
txt(d, (136, 704), '卢云 · 134 5669 3544 · service@xiaoyulaile.online', 28, LGREY)
txt(d, (136, 762), 'www.xiaoyulaile.online', 26, GREY)
save(im, 'f13.png')

print('\n完成，共 13 帧 ->', OUT)
