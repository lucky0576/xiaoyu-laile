#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""GEO 配图自检：不看图也能发现画坏的情况（溢出、空白、缺内容）。

检查项：
  1. 尺寸必须 1600×900
  2. 左右各 40px 边距内不能有深色像素（文字画到边上 = 排版炸了）
  3. 顶部 196px 是深色标题带，必须有内容
  4. 正文区必须有足够的非背景像素（不是空白图）
  5. 底部备注区要有点内容（说明没被截掉）
"""

import sys
from PIL import Image

BG_TOL = 12  # 与背景色的容差


def is_dark(px, thr=170):
    return sum(px[:3]) / 3 < thr


def main(paths):
    ok = True
    for p in paths:
        im = Image.open(p).convert("RGB")
        w, h = im.size
        px = im.load()
        problems = []

        if (w, h) != (1600, 900):
            problems.append(f"尺寸不对 {w}x{h}")

        # 左右边距：扫 40px 宽的竖条，统计深色像素
        def dark_ratio(x0, x1, y0, y1, step=3):
            dark = total = 0
            for y in range(y0, y1, step):
                for x in range(x0, x1, step):
                    total += 1
                    if is_dark(px[x, y]):
                        dark += 1
            return dark / max(1, total)

        # 左右边距：标题带是全宽渐变（故意出血），所以只查正文区 200~880
        left = dark_ratio(0, 40, 200, h)
        right = dark_ratio(w - 40, w, 200, h)
        if left > 0.05:
            problems.append(f"左侧边距有深色像素 {left:.0%}")
        if right > 0.05:
            problems.append(f"右侧边距有深色像素 {right:.0%}")

        # 标题带
        head = dark_ratio(88, w - 88, 40, 190, step=6)
        if head < 0.10:
            problems.append("标题带几乎没有内容（可能是空白图）")

        # 正文区（196~800）
        body = dark_ratio(88, w - 88, 230, 790, step=6)
        if body < 0.02:
            problems.append("正文区几乎是空白")

        # 底部备注
        foot = dark_ratio(88, w - 88, 800, 880, step=4)
        if foot < 0.002:
            problems.append("底部备注区没有内容（可能被截掉）")

        # 颜色数（纯色/单色说明没画上）
        colors = len(im.getcolors(maxcolors=200000) or [])
        if colors < 200:
            problems.append(f"颜色过少 {colors}，可能没画上")

        status = "OK" if not problems else "问题：" + "；".join(problems)
        if problems:
            ok = False
        print(f"  {p.split('/')[-1]:20} {w}x{h} 颜色{colors:6d}  {status}")

    print("\n全部通过" if ok else "\n有问题，需要修")
    return 0 if ok else 1


if __name__ == "__main__":
    args = sys.argv[1:]
    default = [
        "public/static/geo-quote/tongan-p30.png",
        "public/static/geo-quote/tongan-p31.png",
        "public/static/geo-quote/dianshang-p1.png",
    ]
    sys.exit(main(args or default))
