# -*- coding: utf-8 -*-
"""生成公章样章图片（红色圆章 + 环形文字 + 五角星 + 样章标记）"""
import math
import os
from PIL import Image, ImageDraw, ImageFont

OUT = 'docs/lishui-figs'
os.makedirs(OUT, exist_ok=True)

FONT_PATH = 'C:/Windows/Fonts/simhei.ttf'

RED = (200, 30, 30)
SIZE = 420
CX = CY = SIZE // 2
R_OUT = 190          # 外圈
R_IN = 178           # 内圈（双线章）
R_TEXT = 138         # 文字基线半径
R_STAR = 46          # 五角星外接半径


def make_seal(company='杭州硕鱼科技有限公司', sample='样章', fname='seal.png'):
    im = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # 双圈
    d.ellipse((CX - R_OUT, CY - R_OUT, CX + R_OUT, CY + R_OUT),
              outline=RED, width=9)
    d.ellipse((CX - R_IN, CY - R_IN, CX + R_IN, CY + R_IN),
              outline=RED, width=3)

    # ---- 环形文字（逐字旋转，沿上半圆弧排列）----
    n = len(company)
    # 起始角度：从左侧 200° 到 340°？统一用「9 点钟偏下开始，顺时针到 3 点钟」
    start_deg = 196.0
    end_deg = 344.0
    step = (end_deg - start_deg) / max(1, (n - 1))

    fsize = 40
    f = ImageFont.truetype(FONT_PATH, fsize)

    for i, ch in enumerate(company):
        deg = start_deg + step * i
        rad = math.radians(deg)
        # 字心位置
        tx = CX + R_TEXT * math.cos(rad)
        ty = CY + R_TEXT * math.sin(rad)

        # 单独渲染该字
        tmp = Image.new('RGBA', (fsize * 2, fsize * 2), (0, 0, 0, 0))
        td = ImageDraw.Draw(tmp)
        td.text((fsize, fsize), ch, font=f, fill=RED, anchor='mm')
        # 旋转：角度 = deg + 90（让字头朝外）
        rot = tmp.rotate(-(deg + 90), resample=Image.BICUBIC, expand=False)
        im.alpha_composite(rot, (int(tx - fsize), int(ty - fsize)))

    # ---- 五角星 ----
    pts = []
    for k in range(10):
        ang = math.radians(-90 + k * 36)
        r = R_STAR if k % 2 == 0 else R_STAR * 0.42
        pts.append((CX + r * math.cos(ang), CY + r * math.sin(ang)))
    d.polygon(pts, fill=RED)

    # ---- 底部样章标记 ----
    fs2 = ImageFont.truetype(FONT_PATH, 34)
    d.text((CX, CY + 108), sample, font=fs2, fill=RED, anchor='mm')

    # ---- 底部编号（模拟印章编码）----
    fs3 = ImageFont.truetype(FONT_PATH, 18)
    d.text((CX, CY + 148), '3301080000000', font=fs3, fill=RED, anchor='mm')

    p = os.path.join(OUT, fname)
    im.save(p)
    print(f'  {fname}  {im.size}')


make_seal(fname='seal-company.png')
print('完成')
