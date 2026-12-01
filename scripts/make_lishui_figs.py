# -*- coding: utf-8 -*-
"""
生成丽水招商申请书配图（4 张）

风格：深蓝科技风 + 品牌蓝，与文档配色一致
输出：docs/lishui-figs/
"""
import os
from PIL import Image, ImageDraw, ImageFont

F_B = 'C:/Windows/Fonts/msyhbd.ttc'
F_R = 'C:/Windows/Fonts/msyh.ttc'
OUT = 'docs/lishui-figs'
os.makedirs(OUT, exist_ok=True)

# 配色
NAVY = (13, 43, 78)
INK = (22, 32, 46)
BLUE = (26, 109, 255)
TEAL = (15, 123, 138)
GOLD = (180, 83, 9)
GREEN = (31, 138, 76)
RED = (192, 57, 43)
GREY = (122, 135, 152)
LGREY = (232, 238, 247)
BG = (247, 249, 252)
WHITE = (255, 255, 255)


def font(size, bold=False):
    return ImageFont.truetype(F_B if bold else F_R, size)


def rrect(d, box, r, fill=None, outline=None, w=2):
    d.rounded_rectangle(box, radius=r, fill=fill, outline=outline, width=w)


def txt(d, xy, s, size, color=INK, bold=False, anchor='lt'):
    d.text(xy, s, font=font(size, bold), fill=color, anchor=anchor)


def tw(d, s, size, bold=False):
    return d.textlength(s, font=font(size, bold))


def title(d, W, main, sub=''):
    txt(d, (46, 30), main, 30, NAVY, True)
    if sub:
        txt(d, (46, 72), sub, 15, GREY)


# ======================================================================
# 图1：AI 短剧 vs 真人短剧 对比
# ======================================================================
W, H = 960, 560
im = Image.new('RGB', (W, H), WHITE)
d = ImageDraw.Draw(im)
title(d, W, 'AI 短剧 vs 真人短剧：成本、周期、团队规模', '数据来源：2026 年公开行业报道')

rows = [
    ('单部成本', '60—100 万元', '2—5 万元（精品约 10 万）', '降低 80%—95%'),
    ('制作周期', '30—45 天', '10—15 天', '缩短 60%—70%'),
    ('团队规模', '30—50 人剧组', '6 人团队（可月产 5 部）', '减少 80% 以上'),
    ('场地依赖', '需实景 / 影棚', '不需要实景，纯生成', '彻底摆脱'),
    ('试错成本', '高，一部失手即亏损', '低，可批量测试后加码', '从赌一部到试十部'),
]

y = 118
# 表头
rrect(d, (46, y, W - 46, y + 44), 8, fill=NAVY)
txt(d, (70, y + 12), '对比维度', 15, WHITE, True)
txt(d, (240, y + 12), '真人短剧', 15, WHITE, True)
txt(d, (520, y + 12), 'AI 短剧', 15, WHITE, True)
txt(d, (790, y + 12), '变化', 15, WHITE, True)
y += 44

for i, (k, a, b, c) in enumerate(rows):
    h = 62
    rrect(d, (46, y, W - 46, y + h), 0, fill=BG if i % 2 == 0 else WHITE)
    txt(d, (70, y + 20), k, 15, INK, True)
    txt(d, (240, y + 20), a, 14, GREY)
    txt(d, (520, y + 20), b, 14, TEAL, True)
    txt(d, (790, y + 20), c, 14, GREEN, True)
    y += h

rrect(d, (46, y + 6, W - 46, y + 52), 8, fill=(253, 246, 236))
txt(d, (70, y + 20), '结论：AI 短剧把「固定成本」变成了「可变成本」，'
                    '可以低成本试错、按数据决定续拍——这是丽水能切入的根本原因', 14, GOLD, True)
im.save(os.path.join(OUT, 'fig1-ai-vs-real.png'))
print('fig1 saved')

# ======================================================================
# 图2：AI 短剧产业链 + 丽水优势环节
# ======================================================================
W, H = 960, 520
im = Image.new('RGB', (W, H), WHITE)
d = ImageDraw.Draw(im)
title(d, W, 'AI 短剧产业链：丽水在哪几环有优势', '绿色 = 丽水已有基础或有成本优势；灰色 = 需外部协作')

stages = [
    ('算力 / GPU', '丽水有智算中心\n+ 创新券抵扣', True),
    ('模型 / Token', '丽水有 AI 平台\n+ 创新券抵扣', True),
    ('内容生产', '低成本团队\n可规模化', True),
    ('配音 / 译配', '需引入\n配套服务商', False),
    ('剪辑 / 后期', '需引入\n配套服务商', False),
    ('发行 / 投流', '需对接\n平台渠道', False),
]

box_w, gap = 138, 18
total = len(stages) * box_w + (len(stages) - 1) * gap
x0 = (W - total) // 2
y0 = 150

for i, (name, desc, good) in enumerate(stages):
    x = x0 + i * (box_w + gap)
    color = GREEN if good else GREY
    rrect(d, (x, y0, x + box_w, y0 + 130), 10,
          fill=(240, 250, 244) if good else (245, 247, 250),
          outline=color, w=2)
    # 顶部色条
    d.rectangle((x, y0, x + box_w, y0 + 6), fill=color)
    txt(d, (x + box_w // 2, y0 + 28), name, 15, INK, True, anchor='mt')
    for j, line in enumerate(desc.split('\n')):
        txt(d, (x + box_w // 2, y0 + 62 + j * 22), line, 12,
            GREEN if good else GREY, False, anchor='mt')
    if i < len(stages) - 1:
        txt(d, (x + box_w + gap // 2, y0 + 58), '→', 18, GREY, True, anchor='mt')

# 底部说明
rrect(d, (46, 330, W - 46, 400), 10, fill=(240, 247, 255))
txt(d, (70, 345), '我们的角色：把绿电与产业两条线接起来', 15, BLUE, True)
txt(d, (70, 372), '丽水已有算力底座和 AI 公共服务平台，缺的是「把内容公司引进来、把配套补齐」的运营', 13, INK)

rrect(d, (46, 420, W - 46, 486), 10, fill=(253, 246, 236))
txt(d, (70, 434), '关键差异：AI 短剧不依赖实景，所以「山水优势」在这个赛道无效；'
                  '丽水真正的牌是「算力成本 + 运营成本 + 创新券」', 13, GOLD, True)
im.save(os.path.join(OUT, 'fig2-chain.png'))
print('fig2 saved')

# ======================================================================
# 图3：三年目标增长
# ======================================================================
W, H = 960, 500
im = Image.new('RGB', (W, H), WHITE)
d = ImageDraw.Draw(im)
title(d, W, '三年目标：引入 AI 短剧公司与年产剧集', '按 6 人团队月产 5 部测算，数据可论证')

years = [('第 1 年', 10, 15, 300, 500), ('第 2 年', 25, 40, 1500, 3000), ('第 3 年', 50, 80, 5000, 10000)]
base_y = 400
max_h = 200
max_val = 10000

x = 120
for label, c_lo, c_hi, p_lo, p_hi in years:
    # 柱子高度按产量
    h = int(max_h * (p_hi / max_val))
    rrect(d, (x, base_y - h, x + 100, base_y), 6, fill=(26, 109, 255, 255) if False else BLUE)
    txt(d, (x + 50, base_y - h - 30), f'{p_hi:,} 部', 16, BLUE, True, anchor='mt')
    txt(d, (x + 50, base_y + 14), label, 15, INK, True, anchor='mt')
    txt(d, (x + 50, base_y + 42), f'引入 {c_lo}—{c_hi} 家', 12, GREY, False, anchor='mt')
    x += 260

# 基线
d.line((90, base_y, W - 90, base_y), fill=(210, 220, 235), width=2)
txt(d, (90, base_y + 76), '说明：第 1 年重在跑通样板，不追求数量；'
                          '第 3 年 10000 部约占全国 AI 短剧年产量 2%', 12, GREY)

im.save(os.path.join(OUT, 'fig3-growth.png'))
print('fig3 saved')

# ======================================================================
# 图4：丽水已有 AI 基础设施 & 政策（卡片）
# ======================================================================
W, H = 960, 600
im = Image.new('RGB', (W, H), WHITE)
d = ImageDraw.Draw(im)
title(d, W, '丽水已有的 AI 底座与政策：不是从零开始', '这是本项目能落地的前提，也是相对其他城市的差异化优势')

cards = [
    ('01', '算力基础设施', '中国移动浙西南智算中心\n中国电信丽水分公司三江口核心机楼\n「一核两极三区」总体布局'),
    ('02', '算力公共服务平台', '统一接入 · 智能调度 · 一站通办\n与长三角、甘肃庆阳等国家算力枢纽协同'),
    ('03', '人工智能创新券', '可直接抵扣算力、Token 消费\n降低 AI 内容企业的生产成本'),
    ('04', '区级 AI 专项政策', '莲都区《加快发展新质生产力推进生态工业\n和数字经济高质量发展若干举措》\n（莲经信〔2025〕6 号）首次纳入 AI'),
    ('05', '人才与创业支持', '租房补贴 F 类 2 万/G1 类 0.8 万/年（最长 5 年）\n青年创业：三年免租场地 + 青创贷最高 80 万'),
    ('06', '短剧产业已有基础', '35 个摄影创作基地\n《促进网络文学发展扶持奖励办法》\n设「网络微短剧拍摄扶持」项目'),
]

cw, ch, gx, gy = 430, 140, 24, 18
x0, y0 = 46, 118
for i, (icon, name, desc) in enumerate(cards):
    col, row = i % 2, i // 2
    x = x0 + col * (cw + gx)
    y = y0 + row * (ch + gy)
    rrect(d, (x, y, x + cw, y + ch), 12, fill=BG, outline=LGREY, w=2)
    d.rectangle((x, y, x + 5, y + ch), fill=BLUE)
    # 编号徽章（不用 emoji，微软雅黑没有 emoji 字形会显示成方框）
    d.ellipse((x + 20, y + 16, x + 56, y + 52), fill=BLUE)
    txt(d, (x + 38, y + 34), icon, 13, WHITE, True, anchor='mm')
    txt(d, (x + 68, y + 22), name, 16, NAVY, True)
    for j, line in enumerate(desc.split('\n')):
        txt(d, (x + 22, y + 62 + j * 25), line, 12.5, INK)

im.save(os.path.join(OUT, 'fig4-infra.png'))
print('fig4 saved')

print('done ->', OUT)
