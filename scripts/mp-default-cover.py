#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
生成「通用兜底封面」（900×383），供服务器在没有 Pillow 时使用。

为什么需要：服务器上的封面是 python + Pillow 画的，机器没装 Pillow 时
整条草稿推送会卡在封面上（2026-12-08、2026-12-19 各踩一次）。
这里预先画一张**不带具体标题**的品牌底图随仓库发布，
服务器直接拿它当 thumb_media_id，不再依赖任何 Python 库。
用户在后台确认内容时可以顺手换掉封面。

用法：
    python scripts/mp-default-cover.py
    # → public/static/mp/default-cover.png
"""

import os
import sys

from PIL import Image, ImageDraw, ImageFont

W, H = 900, 383
DEEP = (10, 34, 80)
BLUE = (28, 96, 190)

FONTS_REG = [r"C:\Windows\Fonts\msyh.ttc", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]
FONTS_BOLD = [r"C:\Windows\Fonts\msyhbd.ttc", r"C:\Windows\Fonts\msyh.ttc"]


def font(size, bold=False):
    for p in (FONTS_BOLD if bold else FONTS_REG):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                continue
    return ImageFont.load_default()


def main():
    img = Image.new("RGB", (W, H), DEEP)
    d = ImageDraw.Draw(img)

    # 左深右亮的渐变
    for x in range(W):
        t = x / (W - 1)
        d.line([(x, 0), (x, H)], fill=tuple(int(DEEP[i] + (BLUE[i] - DEEP[i]) * t) for i in range(3)))

    # 右侧一层淡白斜带，避免纯渐变太单薄
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    od.polygon([(W - 240, 0), (W, 0), (W, H), (W - 360, H)], fill=(255, 255, 255, 16))
    img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
    d = ImageDraw.Draw(img)

    d.text((64, 92), "小鱼来了", font=font(64, bold=True), fill=(255, 255, 255))
    d.text((66, 178), "AI 产业信息 · GEO 推广", font=font(30), fill=(206, 222, 250))

    d.line([(66, 246), (330, 246)], fill=(255, 255, 255), width=3)
    d.text((66, 266), "让每一条好项目，都被对的人看见", font=font(24), fill=(190, 212, 248))

    d.text((66, H - 58), "www.xiaoyulaile.icu", font=font(22), fill=(226, 236, 255))

    out = os.path.join("public", "static", "mp", "default-cover.png")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    img.save(out, "PNG", optimize=True)
    print(f"default cover -> {out}  ({W}x{H}, {os.path.getsize(out) // 1024} KB)")


if __name__ == "__main__":
    sys.exit(main())
