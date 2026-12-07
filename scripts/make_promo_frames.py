# -*- coding: utf-8 -*-
"""
生成新《小鱼来了 · 品牌宣传片》画面帧（1920×1080）

与路演视频的区别：
  路演视频 = 给投资人讲「为什么投」，数据密度高
  宣传片   = 给客户 / 政府 / 合作伙伴讲「这是什么、能干什么」，
             宏观视角开场 + 落地实现实证

规格升级点：
  · 深色电影感底 + 径向光晕 + 暗角（不是纯色块）
  · 真实界面截图带圆角、投影、描边（不再是纯文字排版）
  · 大字号层级 + 细金色分隔线

输出：data-promo/frames/p01.png ... p13.png
"""
import math
import os

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1920, 1080
OUT = os.path.join(os.getcwd(), 'data-promo', 'frames')


def _find_shots():
    """截图目录：优先 data-promo/screens（稳定），再兜底若干相对位置

    踩过的坑：原来写成 os.getcwd()/.tmp-shots/raw，
    从 xiaoyu-laile 目录运行时找不到，shot() 静默画了「缺图」占位框，
    生成出来的帧看着有内容、其实没有截图。
    """
    here = os.path.dirname(os.path.abspath(__file__))
    cands = [
        os.path.join(os.getcwd(), 'data-promo', 'screens'),
        os.path.join(here, '..', 'data-promo', 'screens'),
        os.path.join(os.getcwd(), '.tmp-shots', 'raw'),
        os.path.join(here, '..', '.tmp-shots', 'raw'),
    ]
    for c in cands:
        if os.path.isdir(c):
            return os.path.abspath(c)
    return os.path.abspath(cands[0])


SHOTS = _find_shots()
os.makedirs(OUT, exist_ok=True)

FONT_R = 'C:/Windows/Fonts/msyh.ttc'
FONT_B = 'C:/Windows/Fonts/msyhbd.ttc'
FONT_L = 'C:/Windows/Fonts/msyhl.ttc'

# 电影感深色配色
BASE = (0x07, 0x0E, 0x1C)
BASE2 = (0x0B, 0x16, 0x2A)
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

_fc = {}


def F(size, bold=False, light=False):
    key = (size, bold, light)
    if key not in _fc:
        _fc[key] = ImageFont.truetype(FONT_B if bold else (FONT_L if light else FONT_R), size)
    return _fc[key]


def tw(d, s, size, bold=False, light=False):
    return d.textlength(s, font=F(size, bold, light))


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


def rrect(d, box, radius, fill=None, outline=None, width=2):
    d.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def accent_bar(d, x, y, w=76, h=6, color=GOLD):
    d.rectangle([x, y, x + w, y + h], fill=color)


# ------------------------------------------------------------------ 背景
def bg(kind='deep'):
    """深色电影感底：渐变 + 径向光晕 + 暗角"""
    im = Image.new('RGB', (W, H), BASE)
    d = ImageDraw.Draw(im)

    if kind == 'deep':
        # 主光晕在右上方
        cx, cy, rad = int(W * 0.72), int(H * 0.28), 1200
    elif kind == 'left':
        cx, cy, rad = int(W * 0.22), int(H * 0.30), 1100
    else:  # 'center'
        cx, cy, rad = int(W * 0.50), int(H * 0.42), 1350

    glow = Image.new('L', (W, H), 0)
    gd = ImageDraw.Draw(glow)
    steps = 46
    for i in range(steps, 0, -1):
        r = int(rad * i / steps)
        v = int(46 * (1 - i / steps) ** 1.8)
        gd.ellipse([cx - r, cy - r, cx + r, cy + r], fill=v)
    glow = glow.filter(ImageFilter.GaussianBlur(70))
    tint = Image.new('RGB', (W, H), (0x1B, 0x3A, 0x6E))
    im = Image.composite(tint, im, glow.point(lambda v: min(255, v * 3)))

    d = ImageDraw.Draw(im)
    # 顶部和底部压暗（电影感）
    for i in range(150):
        a = int(150 * (1 - i / 150))
        d.line([(0, i), (W, i)], fill=(max(0, BASE[0] - 0) + a // 12, BASE[1] + a // 20, BASE[2] + a // 14))
        d.line([(0, H - 1 - i), (W, H - 1 - i)], fill=(BASE[0] + a // 14, BASE[1] + a // 24, BASE[2] + a // 18))
    # 左侧细金线（品牌识别）
    d.rectangle([0, 0, 8, H], fill=GOLD)
    return im


def head(d, num, label, title, sub=None, y=88):
    accent_bar(d, 110, y + 6, 60, 5, GOLD)
    txt(d, (186, y - 6), f'{num}  /  {label}', 25, CYAN, bold=True)
    txt(d, (110, y + 48), title, 62, WHITE, bold=True)
    if sub:
        txt(d, (110, y + 132), sub, 27, GREY)
    d.line([(110, y + 186), (W - 110, y + 186)], fill=(0x24, 0x35, 0x52), width=2)


def pageno(d, n, total=13):
    txt(d, (W - 110, H - 52), f'{n:02d} / {total:02d}', 22, DIM, anchor='ra')


# ------------------------------------------------------------------ 截图
def shot(canvas, name, x, y, w, h, radius=18, shadow=True, blur=16, alpha=150):
    """把界面截图按目标比例 cover 裁切后，圆角 + 投影 + 描边贴上去"""
    p = os.path.join(SHOTS, name)
    if not os.path.exists(p):
        raise FileNotFoundError(f'截图不存在: {p}（SHOTS={SHOTS}）')
    im = Image.open(p).convert('RGB')
    src_r, dst_r = im.width / im.height, w / h
    if src_r > dst_r:                      # 源更宽 → 裁两边
        nw = int(im.height * dst_r)
        left = (im.width - nw) // 2
        im = im.crop((left, 0, left + nw, im.height))
    else:                                   # 源更高 → 裁上下（取顶部）
        nh = int(im.width / dst_r)
        im = im.crop((0, 0, im.width, min(nh, im.height)))
    im = im.resize((w, h), Image.LANCZOS)

    mask = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, w - 1, h - 1], radius=radius, fill=255)

    if shadow:
        pad = 30
        sh = Image.new('RGBA', (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
        ImageDraw.Draw(sh).rounded_rectangle(
            [pad, pad + 6, pad + w, pad + h + 6], radius=radius, fill=(0, 0, 0, alpha))
        sh = sh.filter(ImageFilter.GaussianBlur(blur))
        canvas.paste(sh, (x - pad, y - pad), sh)

    canvas.paste(im, (x, y), mask)
    ImageDraw.Draw(canvas).rounded_rectangle([x, y, x + w - 1, y + h - 1],
                                             radius=radius, outline=BORDER, width=2)


def save(im, name):
    im.save(os.path.join(OUT, name))
    return f'{name} {im.size[0]}x{im.size[1]}'


# ================================================================== P01 封面
im = bg('deep')
d = ImageDraw.Draw(im)
txt(d, (110, 208), 'AI 驱动的产业信息与对接平台', 30, CYAN, bold=True)
accent_bar(d, 110, 268, 96, 6, GOLD)
para(d, 110, 320, '让每一条好项目\n都被对的人看见', 108, WHITE, bold=True, maxw=1500, lh=1.24)
d.line([(110, 588), (760, 588)], fill=GOLD_D, width=3)
para(d, 110, 626, '把散落在微信群、政府网站、公告栏里的产业信息，用 AI 整理、匹配、对接。'
                  '从「看到」到「成交」，全程可追踪。',
     30, LGREY, maxw=1180, lh=1.7)
txt(d, (110, 908), '杭州硕鱼科技有限公司', 26, GREY)
txt(d, (110, 952), 'xiaoyulaile.online', 26, GOLD, bold=True)
pageno(d, 1)
save(im, 'p01.png')

# ================================================================== P02 宏观
im = bg('deep')
d = ImageDraw.Draw(im)
head(d, '01', '背景', '产业信息，散落在三个地方',
     '中国有 5,000 万家以上中小企业，每一天都在产生真实的产业需求与供给。')
cards = [
    ('微信社群', '几十个群，没有搜索', '信息发出去两天就沉底，新人根本翻不到'),
    ('政务与行业网站', '主管部门各自发布', '政策、招投标分头挂在十几个站点，没有人天天去刷'),
    ('公告栏与展会', '线下口头流转', '没有结构化，无法检索，也无法验证真实性'),
]
for i, (t, s, dsc) in enumerate(cards):
    x = 110 + i * 570
    rrect(d, [x, 380, x + 520, 700], 20, fill=CARD, outline=BORDER, width=2)
    d.rectangle([x, 380, x + 520, 386], fill=[GOLD, CYAN, BLUE][i])
    txt(d, (x + 34, 422), f'0{i+1}', 26, [GOLD, CYAN, BLUE][i], bold=True)
    txt(d, (x + 34, 470), t, 38, WHITE, bold=True)
    txt(d, (x + 34, 536), s, 25, LGREY, bold=True)
    para(d, x + 34, 586, dsc, 22, GREY, maxw=452, lh=1.65)
txt(d, (110, 768), '信息找不到 · 真伪难验证 · 很快沉底', 46, GOLD, bold=True)
txt(d, (110, 848), '信息不对称，是产业里最贵的一笔成本。', 30, GREY)
pageno(d, 2)
save(im, 'p02.png')

# ================================================================== P03 问题
im = bg('left')
d = ImageDraw.Draw(im)
head(d, '02', '问题', '两边都在等，就是接不上',
     '好项目找不到对的人，好供应商接不到对的项目。')
rrect(d, [110, 380, 900, 800], 20, fill=CARD, outline=BORDER, width=2)
txt(d, (146, 420), '项目方 / 业主', 30, GOLD, bold=True)
for i, t in enumerate(['发出去只有熟人看到，传播靠转发',
                       '收到的对接方层级不对、能力不匹配',
                       '每来一个人都要重新讲一遍，效率极低',
                       '资料散在聊天记录里，无从留痕与复盘']):
    para(d, 146, 486 + i * 74, '· ' + t, 24, LGREY, maxw=700, lh=1.5)
rrect(d, [960, 380, 1810, 800], 20, fill=CARD, outline=BORDER, width=2)
txt(d, (996, 420), '供应商 / 服务商', 30, CYAN, bold=True)
for i, t in enumerate(['不知道有哪些项目正在招采',
                       '找不到对的入口，白跑一遍流程',
                       '材料不成组，被判无效',
                       '做完一单，下一单又回到原点']):
    para(d, 996, 486 + i * 74, '· ' + t, 24, LGREY, maxw=740, lh=1.5)
txt(d, (110, 862), '小鱼来了做的事：把非标信息结构化，再用标准流程推到成交。', 34, GOLD, bold=True)
pageno(d, 3)
save(im, 'p03.png')

# ================================================================== P04 政策割裂
im = bg('deep')
d = ImageDraw.Draw(im)
head(d, '03', '政策', '8 个主管部门官网，一次抓取收齐',
     '杭州与浙江的政策分散在多个主管部门官网，我们把它们收拢、结构化、可检索。')
shot(im, 'hzpolicy.png', 110, 380, 1000, 606)
# 右侧数字
rrect(d, [1160, 380, 1810, 570], 18, fill=CARD, outline=BORDER, width=2)
txt(d, (1196, 414), '一次抓取', 24, GREY)
txt(d, (1196, 452), '119', 76, GOLD, bold=True)
txt(d, (1196, 546), '条有效通知', 26, LGREY)
rrect(d, [1160, 596, 1810, 786], 18, fill=CARD, outline=BORDER, width=2)
txt(d, (1196, 630), '已结构化政策', 24, GREY)
txt(d, (1196, 668), '215', 76, CYAN, bold=True)
txt(d, (1196, 762), '条 · 浙江 40 + 杭州 26 + 通知 119', 22, LGREY)
txt(d, (1160, 830), '按行业、区域、申报条件分类，', 24, GREY)
txt(d, (1160, 866), '配资格自测，企业不用逐站翻。', 24, GREY)
pageno(d, 4)
save(im, 'p04.png')

# ================================================================== P05 答案
im = bg('center')
d = ImageDraw.Draw(im)
head(d, '04', '方案', '用一套 AI，把产业信息结构化',
     '采集 → 匹配 → 对接，三层贯通，全程留痕。')
layers = [
    ('信息层', '采集与结构化', ['多源采集：政务 / 行业 / 社群 / UGC',
                             'AI 解析标题、摘要、品类、区域',
                             '统一入库，可检索、可订阅'], GOLD),
    ('匹配层', '可解释的推荐', ['按行业、区域、金额、阶段多维匹配',
                             '给出推荐理由，而不是黑盒排序',
                             '订阅提醒：新项目第一时间触达'], CYAN),
    ('对接层', '撮合与留痕', ['一项目一档案，关键节点可追踪',
                           '谁在看、谁在跟、卡在哪，全程可见',
                           '内容分发：图文 / 短视频 / 专题页'], BLUE),
]
for i, (name, sub, items, col) in enumerate(layers):
    x = 110 + i * 570
    rrect(d, [x, 372, x + 520, 812], 20, fill=CARD, outline=BORDER, width=2)
    d.rectangle([x, 372, x + 520, 380], fill=col)
    txt(d, (x + 34, 414), name, 40, col, bold=True)
    txt(d, (x + 34, 474), sub, 25, WHITE, bold=True)
    d.line([(x + 34, 522), (x + 486, 522)], fill=(0x25, 0x37, 0x56), width=2)
    for j, t in enumerate(items):
        para(d, x + 34, 552 + j * 84, '· ' + t, 22, LGREY, maxw=452, lh=1.5)
txt(d, (110, 866), '工程上零依赖 Node.js，服务器成本极低 —— 同样的钱能跑更久。', 30, GREY)
pageno(d, 5)
save(im, 'p05.png')

# ================================================================== P06 平台全景
im = bg('deep')
d = ImageDraw.Draw(im)
head(d, '05', '平台', '把信息，收进同一个平台',
     '项目、招投标、政策、贸易、活动、科技成果 —— 一个入口看完。')
shot(im, 'home.png', 110, 372, 1700, 620, radius=20)
txt(d, (110, 1012), 'xiaoyulaile.online · 网页 + 小程序 + 公众号，三端一致', 24, GREY)
pageno(d, 6)
save(im, 'p06.png')

# ================================================================== P07 模块矩阵
im = bg('deep')
d = ImageDraw.Draw(im)
head(d, '06', '模块', '13 个模块，已经上线',
     '从信息发布，到 GEO 推广、AI 培训、大厂供应商入库。')
mods = ['信息发布', '招投标专题', '需求广场', '浙江省政策', '杭州政策通',
        '场景广场交易', 'OPC 服务专区', 'GEO 推广', 'AI 培训', '大厂入库',
        'AI 能力', '短视频', '微信生态']
for i, m in enumerate(mods):
    col, row = i % 5, i // 5
    x = 110 + col * 348
    y = 388 + row * 176
    is_new = m in ('GEO 推广', 'AI 培训', '大厂入库')
    rrect(d, [x, y, x + 316, y + 148], 14, fill=CARD2 if is_new else CARD,
          outline=GOLD_D if is_new else BORDER, width=2)
    d.rectangle([x, y, x + 6, y + 148], fill=GOLD if is_new else CYAN)
    txt(d, (x + 30, y + 34), m, 30, WHITE, bold=True)
    txt(d, (x + 30, y + 92), '新增' if is_new else '已上线',
        20, GOLD if is_new else DIM, bold=is_new)
txt(d, (110, 982), '金框为 2026 年新增的三条业务线', 22, GOLD_D)
pageno(d, 7)
save(im, 'p07.png')

# ================================================================== P08 数据实证
im = bg('left')
d = ImageDraw.Draw(im)
head(d, '07', '实证', '平台真实运行，数据可核验',
     '截至 2026-12-07，来自生产环境的真实数据，不含演示数据。')
nums = [('2,591', '条已发布产业信息', '招投标 / 项目 / 贸易 / 活动', GOLD),
        ('2,501', '条招投标公告', '浙江 + 江苏，每天更新', CYAN),
        ('361', '位注册用户', '企业主 / 服务商 / 政府侧', BLUE),
        ('439', '条短视频', '项目内容化传播', GOLD)]
for i, (n, label, sub, col) in enumerate(nums):
    col_i, row = i % 2, i // 2
    x = 110 + col_i * 860
    y = 380 + row * 220
    rrect(d, [x, y, x + 800, y + 190], 18, fill=CARD, outline=BORDER, width=2)
    d.rectangle([x, y, x + 800, y + 186], outline=None)
    txt(d, (x + 36, y + 34), n, 82, col, bold=True)
    txt(d, (x + 380, y + 58), label, 28, WHITE, bold=True)
    txt(d, (x + 380, y + 104), sub, 22, GREY)
txt(d, (110, 858), '另有 6 项知识产权：5 项发明专利（申请中）+ 1 项软件著作权', 30, LGREY)
txt(d, (110, 918), '2026 杭州市电子商务创新创业大赛 · 三等奖', 26, GOLD_D, bold=True)
pageno(d, 8)
save(im, 'p08.png')

# ================================================================== P09 招投标
im = bg('deep')
d = ImageDraw.Draw(im)
head(d, '08', '招投标', '每天自动采集，并回填公告正文',
     '来源覆盖浙江与江苏 13 个设区市，47 个采集入口，每天自动更新。')
shot(im, 'bidding.png', 110, 380, 1120, 606)
for i, (n, label) in enumerate([('13', '个设区市'), ('47', '个来源入口'),
                                ('2,501', '条招投标公告'), ('每日', '自动更新')]):
    y = 380 + i * 156
    rrect(d, [1280, y, 1810, y + 136], 16, fill=CARD, outline=BORDER, width=2)
    txt(d, (1316, y + 30), n, 52, GOLD if i % 2 == 0 else CYAN, bold=True)
    txt(d, (1316, y + 92), label, 24, LGREY)
pageno(d, 9)
save(im, 'p09.png')

# ================================================================== P10 行业标杆
im = bg('deep')
d = ImageDraw.Draw(im)
head(d, '09', '行业样板', '两个行业样板，已经跑通',
     '从专题页到项目线索，形成可复制的行业打法。')
for i, (name, g, sub, dsc, col) in enumerate([
    ('强脑科技 BrainCo', 'brainco.png', '机器人 / 脑机接口',
     '专题页 + 产品矩阵 + 高校方案 + 合作申请；把「技术公司」翻译成「产业客户看得懂的产品」。', GOLD),
    ('杭州塔建新能源集团', 'tajian.png', '光伏 / 储能',
     '公开案例含 70+ 整村光伏、9.36MW 微电网、2MW/4MWh 储能；从专题页到项目线索。', CYAN),
]):
    x = 110 + i * 860
    rrect(d, [x, 380, x + 800, 940], 20, fill=CARD, outline=BORDER, width=2)
    shot(im, g, x + 26, 406, 748, 400, radius=14)
    txt(d, (x + 26, 830), name, 32, WHITE, bold=True)
    txt(d, (x + 26, 878), sub, 24, col, bold=True)
    para(d, x + 26, 916, dsc, 20, GREY, maxw=748, lh=1.5)
pageno(d, 10)
save(im, 'p10.png')

# ================================================================== P11 新业务
im = bg('center')
d = ImageDraw.Draw(im)
head(d, '10', '新业务', '三条新业务，已经上线',
     '从信息服务，走到可交付的产品与服务。')
newbiz = [
    ('GEO 推广', 'geo.png', '让品牌出现在 AI 的答案里',
     '知识底座 + 结构化内容 + 权威信源 + 数据看板；交付标准：推荐率 ≥50%、出卡率 ≥80%。', GOLD),
    ('AI 培训', 'training.png', '产教融合，跟机构一起培养',
     '中甲AI 授权合作，AIGC 与 AI 大模型两条课程线；共建产业学院、订单班、师资培训、就业对接。', CYAN),
    ('大厂供应商入库', 'suppliers.png', '帮企业进大厂采购体系',
     '一家大厂一条：准入条件 / 材料清单 / 报名入口 / 周期；已收录 7 家并持续更新。', BLUE),
]
for i, (name, g, sub, dsc, col) in enumerate(newbiz):
    x = 110 + i * 570
    rrect(d, [x, 376, x + 520, 944], 20, fill=CARD, outline=BORDER, width=2)
    d.rectangle([x, 376, x + 520, 382], fill=col)
    shot(im, g, x + 22, 404, 476, 268, radius=12, shadow=False)
    txt(d, (x + 22, 700), name, 34, col, bold=True)
    txt(d, (x + 22, 748), sub, 23, WHITE, bold=True)
    para(d, x + 22, 792, dsc, 20, LGREY, maxw=476, lh=1.6)
pageno(d, 11)
save(im, 'p11.png')

# ================================================================== P12 价值
im = bg('left')
d = ImageDraw.Draw(im)
head(d, '11', '价值', '谁在受益',
     '同一个平台，三种人各有收获。')
vals = [
    ('企业 / 项目方', ['多一条被看见的通道', '项目内容自动生成多形态物料', '对接过程可追踪、可复盘'], GOLD),
    ('政府 / 园区', ['多一个产业落地的抓手', '区域数据与项目画像可视化', '招商线索与场景对接更精准'], CYAN),
    ('服务商 / 合伙人', ['多一个真实的项目来源', '城市与行业授权合作', '共享内容与获客能力'], BLUE),
]
for i, (who, items, col) in enumerate(vals):
    x = 110 + i * 570
    rrect(d, [x, 384, x + 520, 840], 20, fill=CARD, outline=BORDER, width=2)
    d.rectangle([x, 384, x + 6, 840], fill=col)
    txt(d, (x + 40, 424), who, 34, col, bold=True)
    d.line([(x + 40, 486), (x + 480, 486)], fill=(0x25, 0x37, 0x56), width=2)
    for j, t in enumerate(items):
        para(d, x + 40, 522 + j * 96, '· ' + t, 23, LGREY, maxw=440, lh=1.5)
txt(d, (110, 894), '让真实项目，走到真实成交。', 38, GOLD, bold=True)
pageno(d, 12)
save(im, 'p12.png')

# ================================================================== P13 收尾
im = bg('center')
d = ImageDraw.Draw(im)
accent_bar(d, 110, 300, 110, 7, GOLD)
para(d, 110, 356, '让每一条好项目\n都被对的人看见', 104, WHITE, bold=True, maxw=1500, lh=1.24)
d.line([(110, 636), (860, 636)], fill=GOLD_D, width=3)
txt(d, (110, 682), '小鱼来了  ·  AI 驱动的产业信息与对接平台', 34, LGREY)
rrect(d, [110, 790, 660, 896], 16, fill=CARD, outline=BORDER, width=2)
txt(d, (146, 812), 'xiaoyulaile.online', 30, GOLD, bold=True)
txt(d, (146, 856), '卢云  ·  15606768989', 24, LGREY)
txt(d, (740, 812), 'service@xiaoyulaile.online', 26, GREY)
txt(d, (740, 856), '杭州硕鱼科技有限公司', 26, GREY)
pageno(d, 13)
save(im, 'p13.png')

print('截图目录:', SHOTS)
print('完成，共 13 帧 ->', OUT)
