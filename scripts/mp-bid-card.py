#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
招投标「要点卡」图片（900×620）。

为什么做图：公众号里纯表格在手机上要来回滑，一张要点卡能让读者三秒看懂
「什么项目、谁招的、多少钱、什么时候截止」。

同时正文里还会保留表格（可复制、可搜索）和公告原文（完整）。

用法：
    python scripts/mp-bid-card.py --out a.png \
        --title "富阳区环山乡乌珠堰修复工程" \
        --kicker "招投标 · 剩余 1 天" \
        --lines "建设单位|杭州市富阳区环山乡环联村集体经济组织" \
                "项目编号|M3301000765063576" \
                "投标截止|2026/12/21 16:00:00" \
                "开标时间|2026/12/24 9:30:00" \
                "资质要求|施工总承包 水利水电工程 三级" \
                "代理公司|建业工程咨询集团有限公司"
"""

import argparse
import os
import sys

from PIL import Image, ImageDraw, ImageFont

W, H = 900, 620
DEEP = (12, 38, 88)
BLUE = (31, 100, 196)

FONT_REG = [r"C:\Windows\Fonts\msyh.ttc", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]
FONT_BOLD = [r"C:\Windows\Fonts\msyhbd.ttc", r"C:\Windows\Fonts\msyh.ttc"]


def font(size, bold=False):
    for p in (FONT_BOLD if bold else FONT_REG):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                continue
    return ImageFont.load_default()


def wrap(draw, text, f, max_w, max_lines=2):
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
    if len(lines) == max_lines and "".join(lines) != str(text):
        last = lines[-1]
        while last and draw.textlength(last + "…", font=f) > max_w:
            last = last[:-1]
        lines[-1] = last + "…"
    return lines


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--title", required=True)
    ap.add_argument("--kicker", default="小鱼来了 · 招投标")
    ap.add_argument("--lines", nargs="*", default=[])
    args = ap.parse_args()

    img = Image.new("RGB", (W, H), DEEP)
    d = ImageDraw.Draw(img)

    # 顶部渐变条
    for x in range(W):
        t = x / (W - 1)
        d.line([(x, 0), (x, 150)], fill=tuple(int(DEEP[i] + (BLUE[i] - DEEP[i]) * t) for i in range(3)))

    d.text((48, 30), args.kicker, font=font(24), fill=(198, 216, 246))
    f_title = font(36, bold=True)
    y = 66
    for line in wrap(d, args.title, f_title, W - 96, 2):
        d.text((48, y), line, font=f_title, fill=(255, 255, 255))
        y += 46

    # 白色信息区
    top = 190
    d.rounded_rectangle([36, top, W - 36, H - 96], radius=18, fill=(255, 255, 255))

    f_lab = font(21)
    f_val = font(22, bold=True)
    row_y = top + 26
    for raw in args.lines[:6]:
        if "|" not in raw:
            continue
        k, v = raw.split("|", 1)
        d.text((62, row_y), k, font=f_lab, fill=(140, 150, 165))
        val_lines = wrap(d, v.strip(), f_val, W - 320, 1)
        d.text((236, row_y - 1), val_lines[0] if val_lines else "", font=f_val, fill=(30, 38, 52))
        row_y += 52
        if row_y > H - 150:
            break

    d.text((48, H - 58), "xiaoyulaile.online", font=font(20), fill=(206, 222, 250))

    os.makedirs(os.path.dirname(os.path.abspath(args.out)) or ".", exist_ok=True)
    img.save(args.out, "PNG", optimize=True)
    print(args.out)


if __name__ == "__main__":
    sys.exit(main())
