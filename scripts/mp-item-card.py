#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
给「没有封面的条目」画一张文字卡（900×500）。

为什么需要：新闻类条目平台没抓封面，直接发出去就是一堆纯文字段落，
用户明确要求「含图文」。这里按条目标题生成一张品牌感卡片，
比空白或盗图都稳，也不涉及版权。

用法：
    python scripts/mp-item-card.py --title "标题" --kicker "今日行业新闻" --out out.png
    python scripts/mp-item-card.py --title "..." --kicker "..." --out out.png --accent "#c2410c"
"""

import argparse
import os
import sys

from PIL import Image, ImageDraw, ImageFont

W, H = 900, 383
DEEP = (10, 34, 80)
BLUE = (28, 96, 190)

"""
字体按平台找：Windows 用雅黑，Linux 用 Noto Sans CJK / 文泉驿。
⚠️ DejaVu 没有中文字形，画出来是方块，只能当最后兜底。
"""
FONT_REG = [
    r"C:\Windows\Fonts\msyh.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
]
FONT_BOLD = [
    r"C:\Windows\Fonts\msyhbd.ttc",
    r"C:\Windows\Fonts\msyh.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
]


def font(size, bold=False):
    for p in (FONT_BOLD if bold else FONT_REG):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                continue
    return ImageFont.load_default()


def wrap(draw, text, f, max_w, max_lines):
    lines, cur = [], ""
    for ch in str(text):
        if draw.textlength(cur + ch, font=f) <= max_w:
            cur += ch
        else:
            lines.append(cur)
            cur = ch
            if len(lines) == max_lines:
                break
    if cur and len(lines) < max_lines:
        lines.append(cur)
    if len(lines) == max_lines:
        joined = "".join(lines)
        if len(joined) < len(str(text)):
            last = lines[-1]
            while last and draw.textlength(last + "…", font=f) > max_w:
                last = last[:-1]
            lines[-1] = last + "…"
    return lines


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--title", required=True)
    ap.add_argument("--kicker", default="小鱼来了")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    img = Image.new("RGB", (W, H), DEEP)
    d = ImageDraw.Draw(img)

    # 斜向渐变
    for x in range(W):
        t = x / (W - 1)
        d.line([(x, 0), (x, H)], fill=tuple(int(DEEP[i] + (BLUE[i] - DEEP[i]) * t) for i in range(3)))

    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    od.polygon([(W - 260, 0), (W, 0), (W, H), (W - 420, H)], fill=(255, 255, 255, 16))
    img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
    d = ImageDraw.Draw(img)

    # 900×383 是公众号封面的 2.35:1；版面按这个高度重排，别顶到页脚
    f_kick = font(22)
    d.text((52, 30), args.kicker, font=f_kick, fill=(206, 222, 250))
    d.line([(52, 66), (124, 66)], fill=(255, 255, 255), width=3)

    f_title = font(38, bold=True)
    lines = wrap(d, args.title, f_title, W - 104, 3)
    y = 96
    for line in lines:
        d.text((52, y), line, font=f_title, fill=(255, 255, 255))
        y += 52

    d.text((52, H - 44), "xiaoyulaile.online", font=font(18), fill=(226, 236, 255))

    os.makedirs(os.path.dirname(os.path.abspath(args.out)) or ".", exist_ok=True)
    img.save(args.out, "PNG", optimize=True)
    print(args.out)


if __name__ == "__main__":
    sys.exit(main())
