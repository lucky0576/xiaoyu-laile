# -*- coding: utf-8 -*-
"""
生成《小鱼来了 · 品牌宣传片》竖版画面帧（1080×1920）

为什么重新排版而不是给横版加边框：
  横版 1920×1080 放进 1080×1920 只剩 607px 高，上下要留 1300px 空白，
  加模糊底也救不回来。竖版必须按 9:16 重新排。

与横版的对应关系：同一套旁白（data-promo/narration/01..13.txt），
内容一一对应，只是版式换成竖屏节奏：标题在上、内容在中、品牌在下。

输出：data-promo/frames-v/p01.png ... p13.png
"""
import os

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1080, 1920
OUT = os.path.join(os.getcwd(), 'data-promo', 'frames-v')


def _find_shots():
    here = os.path.dirname(os.path.abspath(__file__))
    for c in [os.path.join(os.getcwd(), 'data-promo', 'screens'),
              os.path.join(here, '..', 'data-promo', 'screens')]:
        if os.path.isdir(c):
            return os.path.abspath(c)
    return os.path.abspath(os.path.join(os.getcwd(), 'data-promo', 'screens'))


SHOTS = _find_shots()
os.makedirs(OUT, exist_ok=True)

FONT_R = 'C:/Windows/Fonts/msyh.ttc'
FONT_B = 'C:/Windows/Fonts/msyhbd.ttc'
FONT_L = 'C:/Windows/Fonts/msyhl.ttc'

BASE = (0x07, 0x0E, 0x1C)
CARD = (0x11, 0x1E, 0x36)
CARD2 = (0x15, 0x25, 0x42)
GOLD = (0xF3, 0xD3, 0x8A)
GOLD_D = (0xC9, 0x93, 0x3B)
CYAN = (0x35, 0xD6, 0xEE)
BLUE = (0x2F, 0x7B, 0xFF)
WHITE = (0xFF, 0xFF, 0xFF)
LGREY = (0xC3, 0xCF, 0xE0)
GREY = (0x8B, 0x9A, 0xB2)
DIM = (0x51, 0x61, 0x7C)
BORDER = (0x2A, 0x3E, 0x60)
M = 80          # 左右安全边距

_fc = {}


def F(size, bold=False, light=False):
    key = (size, bold, light)
    if key not in _fc:
        _fc[key] = ImageFont.truetype(FONT_B if bold else (FONT_L if light else FONT_R), size)
    return _fc[key]


def txt(d, xy, s, size, color=WHITE, bold=False, light=False, anchor='la'):
    d.text(xy, s, font=F(size, bold, light), fill=color, anchor=anchor)


def para(d, x, y, s, size, color=LGREY, bold=False, maxw=None, lh=1.6, light=False):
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
        d.text((x, yy), ln, font=font, fill=color)
        yy += int(size * lh)
    return yy


def bg(kind='deep'):
    im = Image.new('RGB', (W, H), BASE)
    if kind == 'deep':
        cx, cy, rad = int(W * 0.72), int(H * 0.22), 1100
    elif kind == 'left':
        cx, cy, rad = int(W * 0.25), int(H * 0.30), 1000
    else:
        cx, cy, rad = int(W * 0.5), int(H * 0.45), 1250

    glow = Image.new('L', (W, H), 0)
    gd = ImageDraw.Draw(glow)
    steps = 40
    for i in range(steps, 0, -1):
        r = int(rad * i / steps)
        gd.ellipse([cx - r, cy - r, cx + r, cy + r], fill=int(44 * (1 - i / steps) ** 1.8))
    glow = glow.filter(ImageFilter.GaussianBlur(80))
    tint = Image.new('RGB', (W, H), (0x1B, 0x3A, 0x6E))
    im = Image.composite(tint, im, glow.point(lambda v: min(255, v * 3)))

    d = ImageDraw.Draw(im)
    for i in range(200):
        a = int(140 * (1 - i / 200))
        d.line([(0, i), (W, i)], fill=(BASE[0] + a // 16, BASE[1] + a // 24, BASE[2] + a // 18))
        d.line([(0, H - 1 - i), (W, H - 1 - i)], fill=(BASE[0] + a // 14, BASE[1] + a // 22, BASE[2] + a // 16))
    d.rectangle([0, 0, W, 8], fill=GOLD)
    return im


def head(d, num, label, title, sub=None, y=150):
    d.rectangle([M, y + 4, M + 56, y + 10], fill=GOLD)
    txt(d, (M + 76, y - 8), f'{num}  /  {label}', 26, CYAN, bold=True)
    yy = para(d, M, y + 46, title, 58, WHITE, bold=True, maxw=W - M * 2, lh=1.32)
    if sub:
        yy = para(d, M, yy + 18, sub, 26, GREY, maxw=W - M * 2, lh=1.6)
    d.line([(M, yy + 26), (W - M, yy + 26)], fill=(0x24, 0x35, 0x52), width=2)
    return yy + 26


def footer(d):
    """统一底栏 —— 解决「内容只占上半屏、下半屏空」的观感问题"""
    d.line([(M, H - 156), (W - M, H - 156)], fill=(0x24, 0x35, 0x52), width=2)
    txt(d, (M, H - 126), '小鱼来了', 27, GOLD, bold=True)
    txt(d, (W - M, H - 122), 'AI 驱动的产业信息与对接平台', 22, GREY, anchor='ra')


def pageno(d, n, total=13):
    txt(d, (W - M, H - 72), f'{n:02d} / {total:02d}', 22, DIM, anchor='ra')


def shot(canvas, name, x, y, w, h, radius=16, shadow=True, crop_top=True):
    p = os.path.join(SHOTS, name)
    if not os.path.exists(p):
        raise FileNotFoundError(f'截图不存在: {p}')
    im = Image.open(p).convert('RGB')
    sr, dr = im.width / im.height, w / h
    if sr > dr:
        nw = int(im.height * dr)
        left = (im.width - nw) // 2
        im = im.crop((left, 0, left + nw, im.height))
    else:
        im = im.crop((0, 0, im.width, min(int(im.width / dr), im.height)))
    im = im.resize((w, h), Image.LANCZOS)
    mask = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, w - 1, h - 1], radius=radius, fill=255)
    if shadow:
        pad = 26
        sh = Image.new('RGBA', (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
        ImageDraw.Draw(sh).rounded_rectangle([pad, pad + 5, pad + w, pad + h + 5],
                                             radius=radius, fill=(0, 0, 0, 150))
        canvas.paste(sh.filter(ImageFilter.GaussianBlur(14)), (x - pad, y - pad), sh.filter(ImageFilter.GaussianBlur(14)))
    canvas.paste(im, (x, y), mask)
    ImageDraw.Draw(canvas).rounded_rectangle([x, y, x + w - 1, y + h - 1],
                                             radius=radius, outline=BORDER, width=2)


def save(im, name):
    im.save(os.path.join(OUT, name))
    return name


# ============================================================ P01 封面
im = bg('deep')
d = ImageDraw.Draw(im)
txt(d, (M, 430), 'AI 驱动的产业信息与对接平台', 28, CYAN, bold=True)
d.rectangle([M, 486, M + 90, 494], fill=GOLD)
yy = para(d, M, 560, '让每一条好项目\n都被对的人看见', 96, WHITE, bold=True, maxw=W - M * 2, lh=1.26)
d.line([(M, yy + 40), (M + 520, yy + 40)], fill=GOLD_D, width=3)
para(d, M, yy + 82, '把散落在微信群、政府网站、公告栏里的产业信息，用 AI 整理、匹配、对接。',
     28, LGREY, maxw=W - M * 2, lh=1.7)
txt(d, (M, 1660), '杭州硕鱼科技有限公司', 26, GREY)
txt(d, (M, 1712), 'xiaoyulaile.online', 30, GOLD, bold=True)
footer(d)
pageno(d, 1)
save(im, 'p01.png')

# ============================================================ P02 宏观
im = bg('deep')
d = ImageDraw.Draw(im)
y = head(d, '01', '背景', '产业信息，散落在三个地方', '中国有 5,000 万家以上中小企业，每天都在产生真实的产业需求与供给。')
cards = [
    ('微信社群', '几十个群，没有搜索', '信息发出去两天就沉底，新人根本翻不到', GOLD),
    ('政务与行业网站', '主管部门各自发布', '政策、招投标分头挂在十几个站点，没有人天天去刷', CYAN),
    ('公告栏与展会', '线下口头流转', '没有结构化，无法检索，也无法验证真实性', BLUE),
]
for t, s, dsc, col in cards:
    y += 42
    d.rounded_rectangle([M, y, W - M, y + 300], radius=20, fill=CARD, outline=BORDER, width=2)
    d.rectangle([M, y, M + 8, y + 300], fill=col)
    txt(d, (M + 34, y + 30), t, 38, WHITE, bold=True)
    txt(d, (M + 34, y + 92), s, 25, LGREY, bold=True)
    para(d, M + 34, y + 156, dsc, 24, GREY, maxw=W - M * 2 - 68, lh=1.7)
    y += 300
txt(d, (M, y + 60), '信息找不到 · 真伪难验证 · 很快沉底', 40, GOLD, bold=True)
footer(d)
pageno(d, 2)
save(im, 'p02.png')

# ============================================================ P03 问题
im = bg('left')
d = ImageDraw.Draw(im)
y = head(d, '02', '问题', '两边都在等，就是接不上', '好项目找不到对的人，好供应商接不到对的项目。')
for who, col, items in [
    ('项目方 / 业主', GOLD, ['发出去只有熟人看到，传播靠转发',
                           '收到的对接方层级不对、能力不匹配',
                           '每来一个人都要重新讲一遍，效率极低',
                           '资料散在聊天记录里，无从留痕与复盘']),
    ('供应商 / 服务商', CYAN, ['不知道有哪些项目正在招采',
                            '找不到对的入口，白跑一遍流程',
                            '材料不成组，被判无效',
                            '做完一单，下一单又回到原点']),
]:
    y += 34
    hh = 116 + len(items) * 74
    d.rounded_rectangle([M, y, W - M, y + hh], radius=20, fill=CARD, outline=BORDER, width=2)
    txt(d, (M + 34, y + 30), who, 34, col, bold=True)
    d.line([(M + 34, y + 86), (W - M - 34, y + 86)], fill=(0x25, 0x37, 0x56), width=2)
    for i, t in enumerate(items):
        para(d, M + 34, y + 114 + i * 74, '· ' + t, 25, LGREY, maxw=W - M * 2 - 68, lh=1.45)
    y += hh
txt(d, (M, y + 56), '把非标信息结构化，再用流程推到成交。', 32, GOLD, bold=True)
footer(d)
pageno(d, 3)
save(im, 'p03.png')

# ============================================================ P04 政策
im = bg('deep')
d = ImageDraw.Draw(im)
y = head(d, '03', '政策', '8 个主管部门官网\n一次抓取收齐')
shot(im, 'hzpolicy.png', M, y + 40, W - M * 2, 640)
box_y = y + 40 + 640 + 40
for i, (n, label, col) in enumerate([('119', '条有效通知（一次抓取）', GOLD),
                                     ('215', '条已结构化政策', CYAN)]):
    yy = box_y + i * 190
    d.rounded_rectangle([M, yy, W - M, yy + 166], radius=18, fill=CARD, outline=BORDER, width=2)
    txt(d, (M + 34, yy + 26), n, 76, col, bold=True)
    txt(d, (M + 300, yy + 62), label, 27, LGREY, bold=True)
footer(d)
pageno(d, 4)
save(im, 'p04.png')

# ============================================================ P05 方案
im = bg('center')
d = ImageDraw.Draw(im)
y = head(d, '04', '方案', '用一套 AI，把产业信息结构化', '采集 → 匹配 → 对接，三层贯通，全程留痕。')
for name, sub, items, col in [
    ('信息层', '采集与结构化', ['多源采集：政务 / 行业 / 社群 / UGC',
                             'AI 解析标题、摘要、品类、区域',
                             '统一入库，可检索、可订阅'], GOLD),
    ('匹配层', '可解释的推荐', ['按行业、区域、金额、阶段多维匹配',
                             '给出推荐理由，而不是黑盒排序',
                             '订阅提醒：新项目第一时间触达'], CYAN),
    ('对接层', '撮合与留痕', ['一项目一档案，关键节点可追踪',
                           '谁在看、谁在跟、卡在哪，全程可见',
                           '内容分发：图文 / 短视频 / 专题页'], BLUE),
]:
    y += 30
    hh = 116 + len(items) * 68
    d.rounded_rectangle([M, y, W - M, y + hh], radius=20, fill=CARD, outline=BORDER, width=2)
    d.rectangle([M, y, W - M, y + 8], fill=col)
    txt(d, (M + 34, y + 30), name, 38, col, bold=True)
    txt(d, (M + 220, y + 40), sub, 25, WHITE, bold=True)
    for i, t in enumerate(items):
        para(d, M + 34, y + 106 + i * 68, '· ' + t, 24, LGREY, maxw=W - M * 2 - 68, lh=1.45)
    y += hh
txt(d, (M, y + 46), '零依赖 Node.js，服务器成本极低。', 28, GREY)
footer(d)
pageno(d, 5)
save(im, 'p05.png')

# ============================================================ P06 平台全景
im = bg('deep')
d = ImageDraw.Draw(im)
y = head(d, '05', '平台', '把信息，收进同一个平台', '项目、招投标、政策、贸易、活动、科技成果。')
shot(im, 'home.png', M, y + 50, W - M * 2, 1180)
txt(d, (M, y + 50 + 1180 + 40), 'xiaoyulaile.online · 网页 + 小程序 + 公众号', 25, GREY)
footer(d)
pageno(d, 6)
save(im, 'p06.png')

# ============================================================ P07 模块矩阵
im = bg('deep')
d = ImageDraw.Draw(im)
y = head(d, '06', '模块', '13 个模块，已经上线', '从信息发布，到 GEO 推广、AI 培训、大厂供应商入库。')
mods = ['信息发布', '招投标专题', '需求广场', '浙江省政策', '杭州政策通', '场景广场交易', 'OPC 服务专区',
        'GEO 推广', 'AI 培训', '大厂入库', 'AI 能力', '短视频', '微信生态']
for i, m in enumerate(mods):
    col_i, row = i % 2, i // 2
    x = M + col_i * 466
    yy = y + 40 + row * 152
    is_new = m in ('GEO 推广', 'AI 培训', '大厂入库')
    d.rounded_rectangle([x, yy, x + 434, yy + 128], radius=14,
                        fill=CARD2 if is_new else CARD,
                        outline=GOLD_D if is_new else BORDER, width=2)
    d.rectangle([x, yy, x + 6, yy + 128], fill=GOLD if is_new else CYAN)
    txt(d, (x + 30, yy + 28), m, 30, WHITE, bold=True)
    txt(d, (x + 30, yy + 78), '新增' if is_new else '已上线', 20, GOLD if is_new else DIM, bold=is_new)
txt(d, (M, y + 40 + 7 * 152 + 16), '金框为 2026 年新增的三条业务线', 22, GOLD_D)
footer(d)
pageno(d, 7)
save(im, 'p07.png')

# ============================================================ P08 数据实证
im = bg('left')
d = ImageDraw.Draw(im)
y = head(d, '07', '实证', '平台真实运行\n数据可核验', '截至 2026-12-07，生产环境真实数据，不含演示数据。')
for n, label, sub, col in [('2,591', '条已发布产业信息', '招投标 / 项目 / 贸易 / 活动', GOLD),
                           ('2,501', '条招投标公告', '浙江 + 江苏，每天更新', CYAN),
                           ('361', '位注册用户', '企业主 / 服务商 / 政府侧', BLUE),
                           ('439', '条短视频', '项目内容化传播', GOLD)]:
    y += 28
    d.rounded_rectangle([M, y, W - M, y + 206], radius=18, fill=CARD, outline=BORDER, width=2)
    txt(d, (M + 34, y + 34), n, 84, col, bold=True)
    txt(d, (M + 34, y + 138), label, 28, WHITE, bold=True)
    txt(d, (M + 420, y + 146), sub, 22, GREY)
    y += 206
txt(d, (M, y + 46), '另有 6 项知识产权：5 项发明专利（申请中）+ 1 项软件著作权', 24, LGREY)
footer(d)
pageno(d, 8)
save(im, 'p08.png')

# ============================================================ P09 招投标
im = bg('deep')
d = ImageDraw.Draw(im)
y = head(d, '08', '招投标', '每天自动采集\n并回填公告正文')
shot(im, 'bidding.png', M, y + 40, W - M * 2, 620)
by = y + 40 + 620 + 40
for i, (n, label) in enumerate([('13', '个设区市'), ('47', '个来源入口'),
                                ('2,501', '条招投标公告'), ('每日', '自动更新')]):
    col_i, row = i % 2, i // 2
    x = M + col_i * 466
    yy = by + row * 176
    d.rounded_rectangle([x, yy, x + 434, yy + 150], radius=16, fill=CARD, outline=BORDER, width=2)
    txt(d, (x + 30, yy + 28), n, 50, GOLD if i % 2 == 0 else CYAN, bold=True)
    txt(d, (x + 30, yy + 100), label, 24, LGREY)
footer(d)
pageno(d, 9)
save(im, 'p09.png')

# ============================================================ P10 行业标杆
im = bg('deep')
d = ImageDraw.Draw(im)
y = head(d, '09', '行业样板', '两个行业样板，已经跑通', '从专题页到项目线索，形成可复制的打法。')
for name, g, sub, dsc, col in [
    ('强脑科技 BrainCo', 'brainco.png', '机器人 / 脑机接口',
     '专题页 + 产品矩阵 + 高校方案 + 合作申请。', GOLD),
    ('杭州塔建新能源集团', 'tajian.png', '光伏 / 储能',
     '70+ 整村光伏、9.36MW 微电网、2MW/4MWh 储能。', CYAN),
]:
    y += 30
    d.rounded_rectangle([M, y, W - M, y + 470], radius=20, fill=CARD, outline=BORDER, width=2)
    shot(im, g, M + 24, y + 24, W - M * 2 - 48, 300, radius=12, shadow=False)
    txt(d, (M + 24, y + 344), name, 32, WHITE, bold=True)
    txt(d, (M + 24, y + 392), sub, 24, col, bold=True)
    para(d, M + 24, y + 428, dsc, 21, GREY, maxw=W - M * 2 - 48, lh=1.4)
    y += 470
footer(d)
pageno(d, 10)
save(im, 'p10.png')

# ============================================================ P11 新业务
im = bg('center')
d = ImageDraw.Draw(im)
y = head(d, '10', '新业务', '三条新业务，已经上线', '从信息服务，走到可交付的产品与服务。')
for name, g, sub, dsc, col in [
    ('GEO 推广', 'geo.png', '让品牌出现在 AI 的答案里',
     '知识底座 + 结构化内容 + 权威信源 + 数据看板；交付标准：推荐率 ≥50%、出卡率 ≥80%。', GOLD),
    ('AI 培训', 'training.png', '产教融合，跟机构一起培养',
     '中甲AI 授权合作，AIGC 与 AI 大模型两条课程线；共建产业学院、订单班、师资培训。', CYAN),
    ('大厂供应商入库', 'suppliers.png', '帮企业进大厂采购体系',
     '一家大厂一条：准入条件 / 材料清单 / 报名入口 / 周期；已收录 7 家并持续更新。', BLUE),
]:
    y += 26
    d.rounded_rectangle([M, y, W - M, y + 400], radius=20, fill=CARD, outline=BORDER, width=2)
    d.rectangle([M, y, W - M, y + 8], fill=col)
    shot(im, g, M + 24, y + 30, W - M * 2 - 48, 230, radius=12, shadow=False)
    txt(d, (M + 24, y + 278), name, 34, col, bold=True)
    txt(d, (M + 24, y + 326), sub, 23, WHITE, bold=True)
    y += 400
footer(d)
pageno(d, 11)
save(im, 'p11.png')

# ============================================================ P12 价值
im = bg('left')
d = ImageDraw.Draw(im)
y = head(d, '11', '价值', '谁在受益', '同一个平台，三种人各有收获。')
for who, items, col in [
    ('企业 / 项目方', ['多一条被看见的通道', '项目内容自动生成多形态物料', '对接过程可追踪、可复盘'], GOLD),
    ('政府 / 园区', ['多一个产业落地的抓手', '区域数据与项目画像可视化', '招商线索与场景对接更精准'], CYAN),
    ('服务商 / 合伙人', ['多一个真实的项目来源', '城市与行业授权合作', '共享内容与获客能力'], BLUE),
]:
    y += 30
    hh = 104 + len(items) * 74
    d.rounded_rectangle([M, y, W - M, y + hh], radius=20, fill=CARD, outline=BORDER, width=2)
    d.rectangle([M, y, M + 8, y + hh], fill=col)
    txt(d, (M + 36, y + 28), who, 34, col, bold=True)
    for i, t in enumerate(items):
        para(d, M + 36, y + 94 + i * 74, '· ' + t, 24, LGREY, maxw=W - M * 2 - 72, lh=1.45)
    y += hh
txt(d, (M, y + 50), '让真实项目，走到真实成交。', 36, GOLD, bold=True)
footer(d)
pageno(d, 12)
save(im, 'p12.png')

# ============================================================ P13 收尾
im = bg('center')
d = ImageDraw.Draw(im)
d.rectangle([M, 470, M + 100, 478], fill=GOLD)
yy = para(d, M, 540, '让每一条好项目\n都被对的人看见', 92, WHITE, bold=True, maxw=W - M * 2, lh=1.28)
d.line([(M, yy + 44), (M + 600, yy + 44)], fill=GOLD_D, width=3)
txt(d, (M, yy + 86), '小鱼来了  ·  AI 驱动的产业信息与对接平台', 30, LGREY)
d.rounded_rectangle([M, 1420, W - M, 1560], radius=16, fill=CARD, outline=BORDER, width=2)
txt(d, (M + 36, 1448), 'xiaoyulaile.online', 32, GOLD, bold=True)
txt(d, (M + 36, 1494), '卢云  ·  15606768989', 24, LGREY)
txt(d, (M, 1620), 'service@xiaoyulaile.online', 24, GREY)
txt(d, (M, 1664), '杭州硕鱼科技有限公司', 24, GREY)
footer(d)
pageno(d, 13)
save(im, 'p13.png')

print('截图目录:', SHOTS)
print('完成，共 13 帧 ->', OUT)
