# -*- coding: utf-8 -*-
"""
生成商标申请用的图样（JPG，400~1500px，<200KB，白底）

三类图样：
  ① 图形商标    —— 从 icon.svg 重绘（纯鱼形图标，蓝底白鱼）
  ② 文字商标    —— 「小鱼来了」用黑体（标准字体）
  ③ 组合商标    —— 鱼 + 文字（仅作参考，不建议单独申请）

为什么要重绘图形商标：
  icon.svg 是纯图形（方形蓝底 + 白色鱼），但仓库里的 PNG（icon-512.png 等）
  都是「鱼 + 文字」的组合图，宽高比 2.47，不能当纯图形商标用。
  SVG 里只有 6 个基本图元，用 Pillow 精确重绘比装 SVG 渲染库更省事。
"""
import io
import os

from PIL import Image, ImageDraw, ImageFont
import numpy as np

OUT_DIR = 'trademark/图样'
os.makedirs(OUT_DIR, exist_ok=True)

# icon.svg 的原始尺寸
SRC = 192
# 输出边长（落在商标网要求的 400~1500 之间）
TARGET = 800


def render_fish(side=TARGET):
    """
    按 icon.svg 重绘：圆角矩形渐变底 + 白鱼 + 蓝眼 + 蓝嘴弧。

    原始元素（viewBox 0 0 192 192）：
      rect   192x192 rx=42     渐变 #0b74ff → #00c2b2（左上到右下）
      ellipse cx=86 cy=96 rx=44 ry=35  白
      path    M126 96 L164 66 L164 126 Z   白色三角（鱼尾）
      circle  cx=70 cy=86 r=8    #0b74ff（眼睛）
      path    M52 128 q18 14 40 6  #0b74ff 宽6 透明度55%（嘴）
    """
    k = side / SRC
    im = Image.new('RGB', (side, side), (255, 255, 255))

    # ---- 渐变底（先铺满，再用圆角遮罩裁）----
    grad = Image.new('RGB', (side, side))
    px = grad.load()
    c1 = (0x0b, 0x74, 0xff)   # 左上
    c2 = (0x00, 0xc2, 0xb2)   # 右下
    for y in range(side):
        for x in range(side):
            # 沿对角线插值
            t = (x + y) / (2 * (side - 1))
            px[x, y] = (
                round(c1[0] + (c2[0] - c1[0]) * t),
                round(c1[1] + (c2[1] - c1[1]) * t),
                round(c1[2] + (c2[2] - c1[2]) * t),
            )

    # 圆角遮罩
    mask = Image.new('L', (side, side), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        [0, 0, side - 1, side - 1], radius=round(42 * k), fill=255
    )
    im.paste(grad, (0, 0), mask)

    d = ImageDraw.Draw(im, 'RGBA')

    # ---- 鱼身（白色椭圆）----
    d.ellipse(
        [round((86 - 44) * k), round((96 - 35) * k),
         round((86 + 44) * k), round((96 + 35) * k)],
        fill=(255, 255, 255),
    )

    # ---- 鱼尾（白色三角）----
    d.polygon(
        [(round(126 * k), round(96 * k)),
         (round(164 * k), round(66 * k)),
         (round(164 * k), round(126 * k))],
        fill=(255, 255, 255),
    )

    # ---- 眼睛（蓝点）----
    d.ellipse(
        [round((70 - 8) * k), round((86 - 8) * k),
         round((70 + 8) * k), round((86 + 8) * k)],
        fill=(0x0b, 0x74, 0xff),
    )

    # ---- 嘴（蓝色弧线，二次贝塞尔近似）----
    # M52 128 q18 14 40 6  → 起点(52,128) 控制点(70,142) 终点(92,134)
    pts = []
    for i in range(41):
        t = i / 40
        x = (1 - t) ** 2 * 52 + 2 * (1 - t) * t * 70 + t ** 2 * 92
        y = (1 - t) ** 2 * 128 + 2 * (1 - t) * t * 142 + t ** 2 * 134
        pts.append((round(x * k), round(y * k)))
    d.line(pts, fill=(0x0b, 0x74, 0xff, 140), width=max(2, round(6 * k)))

    return im


def render_text(text='小鱼来了', side=TARGET, font_path='C:/Windows/Fonts/simhei.ttf'):
    """
    文字商标：黑体（标准字体），纯黑字白底，无任何装饰。

    商标局要求文字商标不要变形、不要加图形，
    字体用黑体/宋体这类标准字，申请范围最宽。
    """
    im = Image.new('RGB', (side, side), (255, 255, 255))
    d = ImageDraw.Draw(im)

    # 找合适的字号：让文字占画布宽度的约 78%
    size = 10
    best = None
    for s in range(40, side):
        try:
            f = ImageFont.truetype(font_path, s)
        except Exception:
            return im
        box = d.textbbox((0, 0), text, font=f)
        w = box[2] - box[0]
        if w <= side * 0.78:
            best = (f, box, w)
            size = s
        else:
            break
    if not best:
        return im

    f, box, w = best
    h = box[3] - box[1]
    x = (side - w) // 2 - box[0]
    y = (side - h) // 2 - box[1]
    d.text((x, y), text, font=f, fill=(0, 0, 0))
    return im


def save(im, name, min_side=400):
    """存成 JPG，保证 400~1500px 且 <200KB"""
    side = im.size[0]
    assert min_side <= side <= 1500, f'{side} 不在 400~1500 之间'
    out = os.path.join(OUT_DIR, name)
    for q in (95, 92, 88, 85, 80, 75):
        im.save(out, 'JPEG', quality=q, optimize=True)
        if os.path.getsize(out) < 200 * 1024:
            break
    kb = os.path.getsize(out) / 1024
    a = np.array(im.resize((80, 80)))
    fill = (~((a > 245).all(axis=2))).mean()
    print(f'  {name}')
    print(f'     {side}x{side}  {kb:.0f}KB  内容占比 {fill*100:.1f}%')
    return out


print('=== 生成商标图样 ===')
save(render_fish(), '小鱼来了-图形商标（鱼形）-800.jpg')
print()
save(render_text(), '小鱼来了-文字商标（黑体）-800.jpg')
print()

# 组合图（仅参考）：鱼 + 文字横向排列
fish = render_fish(400)
txt = render_text('小鱼来了', 400)
combo = Image.new('RGB', (400 + 400, 400), (255, 255, 255))
combo.paste(fish, (0, 0))
combo.paste(txt, (400, 0))
save(combo, '小鱼来了-组合商标（鱼+文字）-参考.jpg')
