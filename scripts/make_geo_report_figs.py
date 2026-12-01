# -*- coding: utf-8 -*-
"""生成 GEO 诊断报告样本的配图（2 张）"""
import os
from PIL import Image, ImageDraw, ImageFont

OUT = 'docs/lishui-figs'
os.makedirs(OUT, exist_ok=True)

F_B = 'C:/Windows/Fonts/msyhbd.ttc'
F_R = 'C:/Windows/Fonts/msyh.ttc'
NAVY = (13, 43, 78)
INK = (22, 32, 46)
BLUE = (26, 95, 180)
TEAL = (14, 124, 134)
GOLD = (201, 146, 74)
GREEN = (31, 138, 76)
GREY = (122, 135, 152)
LINE = (226, 234, 244)
BG = (249, 251, 253)


def font(size, bold=False):
    return ImageFont.truetype(F_B if bold else F_R, int(size))


def title(d, W, main, sub=''):
    d.text((42, 26), main, font=font(26, True), fill=NAVY)
    if sub:
        d.text((42, 64), sub, font=font(13), fill=GREY)


# ======================================================================
# 图1：城市提及率对比（条形图，丽水高亮）
# ======================================================================
W, H = 960, 570
im = Image.new('RGB', (W, H), (255, 255, 255))
d = ImageDraw.Draw(im)
title(d, W, '丽水在 AI 回答中的提及率——与省内城市对比',
      '样本数据（模拟）· 测试问题 60 个 · 4 个主流 AI 平台')

data = [
    ('杭州', 63.3, 38), ('宁波', 35.0, 21), ('嘉兴', 30.0, 18),
    ('绍兴', 20.0, 12), ('湖州', 15.0, 9), ('丽水', 11.7, 7),
    ('衢州', 8.3, 5), ('舟山', 5.0, 3),
]

x0, y0 = 130, 120
row_h = 40
max_w = 620
max_v = 70

for i, (name, pct, cnt) in enumerate(data):
    y = y0 + i * row_h
    is_ls = name == '丽水'
    # 城市名
    d.text((42, y + 4), name, font=font(14, is_ls), fill=NAVY if is_ls else INK)
    # 底轨
    d.rounded_rectangle((x0, y + 6, x0 + max_w, y + 28), radius=5, fill=(240, 244, 249))
    # 值条
    w = int(max_w * pct / max_v)
    color = GOLD if is_ls else (BLUE if pct > 20 else (110, 150, 200))
    d.rounded_rectangle((x0, y + 6, x0 + max(w, 6), y + 28), radius=5, fill=color)
    # 数值
    d.text((x0 + w + 10, y + 7), f'{pct}%', font=font(13, is_ls),
           fill=GOLD if is_ls else INK)
    d.text((x0 + w + 62, y + 9), f'({cnt} 次)', font=font(11), fill=GREY)

# 丽水标记
d.rounded_rectangle((42, y0 + 5 * row_h - 4, W - 42, y0 + 6 * row_h - 4),
                    radius=8, outline=GOLD, width=2)

d.text((42, y0 + 8 * row_h + 22), '结论：丽水提及率 11.7%，在 8 个省内城市中排第 6。',
       font=font(13, True), fill=GOLD)
d.text((42, y0 + 8 * row_h + 46),
       '与杭州（63.3%）相差 51.6 个百分点——这是 GEO 优化要补的差距。',
       font=font(12), fill=GREY)

im.save(os.path.join(OUT, 'geo-city-compare.png'))
print('geo-city-compare.png saved')

# ======================================================================
# 图2：按问题类型拆解（分组柱状，显示丽水在哪些问题上缺席）
# ======================================================================
W, H = 960, 520
im = Image.new('RGB', (W, H), (255, 255, 255))
d = ImageDraw.Draw(im)
title(d, W, '按问题类型拆解——丽水在哪些问题上完全缺席',
      '样本数据（模拟）· 每类问题的丽水被提及率')

types = [
    ('政策询问类', 14, 28.6),
    ('产业对比类', 18, 16.7),
    ('选址建议类', 12, 0.0),
    ('成本对比类', 9, 0.0),
    ('产业配套类', 7, 0.0),
]

base_y = 330
max_h = 190
bw = 96
gap = 52
start_x = 120

# 基准线
d.line((70, base_y, W - 40, base_y), fill=LINE, width=2)

for i, (name, total, pct) in enumerate(types):
    x = start_x + i * (bw + gap)
    h = int(max_h * pct / 30)
    missing = pct == 0

    if missing:
        # 缺席用虚线框表示
        d.rounded_rectangle((x, base_y - 14, x + bw, base_y), radius=4,
                            outline=(210, 90, 80), width=2)
        d.text((x + bw // 2, base_y - 40), '缺席', font=font(13, True),
               fill=(192, 57, 43), anchor='mt')
    else:
        color = GOLD if pct > 20 else BLUE
        d.rounded_rectangle((x, base_y - h, x + bw, base_y), radius=5, fill=color)
        d.text((x + bw // 2, base_y - h - 24), f'{pct}%', font=font(14, True),
               fill=color, anchor='mt')

    # 类目名
    d.text((x + bw // 2, base_y + 14), name, font=font(12, True),
           fill=INK, anchor='mt')
    d.text((x + bw // 2, base_y + 36), f'{total} 题', font=font(11),
           fill=GREY, anchor='mt')

# 标注（放在类目文字下方，避免重叠）
d.line((70, 408, W - 40, 408), fill=LINE, width=1)
d.text((70, 418), '橙色 = 提及率 >20%    蓝色 = 有提及    红色虚线框 = 完全缺席',
       font=font(11), fill=GREY)
d.text((70, 446),
       '关键发现：选址建议、成本对比、产业配套三类全部缺席——',
       font=font(12, True), fill=(192, 57, 43))
d.text((70, 468),
       '这三类恰好是企业做决策时最关键的（问「去哪建厂」「哪里成本低」）。',
       font=font(12, True), fill=(192, 57, 43))

im.save(os.path.join(OUT, 'geo-type-gap.png'))
print('geo-type-gap.png saved')
print('done')
