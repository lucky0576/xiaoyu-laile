#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
GEO 报价/交付说明配图（1600×900），替换原先引用的第三方通案截图。

三张图，内容**全部来自 src/data/geo.js**（先跑 scripts/geo-quote-data.mjs 导 JSON），
这样改价之后重跑一遍，图和页面永远一致。

用法：
    node scripts/geo-quote-data.mjs > .tmp/geo-quote.json
    python scripts/geo-quote-render.py --data .tmp/geo-quote.json
    # 默认输出到 public/static/geo-quote/{tongan-p30,tongan-p31,dianshang-p1}.png

为什么保留原文件名：src/data/geo.js 里按路径引用，换名要动数据层；
文件名只是槽位，内容已经是我们的了。
"""

import argparse
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

W, H = 1600, 900
NAVY = (12, 42, 96)
BLUE = (31, 111, 235)
INK = (24, 28, 36)
GREY = (120, 128, 140)
LINE = (226, 231, 238)
BG = (247, 249, 252)

FONT_REG = r"C:\Windows\Fonts\msyh.ttc"
FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"

_cache = {}


def font(size, bold=False):
    key = (size, bold)
    if key not in _cache:
        path = FONT_BOLD if bold else FONT_REG
        _cache[key] = ImageFont.truetype(path, size)
    return _cache[key]


def tw(draw, text, f):
    return draw.textlength(str(text), font=f)


def fit(draw, text, max_w, size, bold=False, min_size=14):
    """缩字号直到放得下（中文长串没有空格，只能靠缩字号兜住）"""
    s = size
    while s > min_size:
        f = font(s, bold)
        if tw(draw, text, f) <= max_w:
            return f
        s -= 1
    return font(min_size, bold)


def wrap(draw, text, max_w, size, bold=False, max_lines=2):
    """按宽度折行；超出行数就截断加省略号"""
    f = font(size, bold)
    text = str(text or "")
    lines, cur = [], ""
    for ch in text:
        if tw(draw, cur + ch, f) <= max_w:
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
        if len(joined) < len(text):
            last = lines[-1]
            while last and tw(draw, last + "…", f) > max_w:
                last = last[:-1]
            lines[-1] = last + "…"
    return lines


def gradient(img, box, c1, c2, horizontal=True):
    x0, y0, x1, y1 = box
    d = ImageDraw.Draw(img)
    if horizontal:
        for x in range(x0, x1):
            t = (x - x0) / max(1, (x1 - x0 - 1))
            d.line([(x, y0), (x, y1)],
                   fill=tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3)))
    else:
        for y in range(y0, y1):
            t = (y - y0) / max(1, (y1 - y0 - 1))
            d.line([(x0, y), (x1, y)],
                   fill=tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3)))


def header(img, brand, title, subtitle):
    gradient(img, (0, 0, W, 196), (10, 34, 80), (28, 96, 190))
    d = ImageDraw.Draw(img)
    d.text((88, 42), brand, font=font(24), fill=(214, 228, 255))
    f_title = fit(d, title, W - 176, 56, bold=True)
    d.text((88, 78), title, font=f_title, fill=(255, 255, 255))
    if subtitle:
        f_sub = fit(d, subtitle, W - 176, 24)
        d.text((88, 148), subtitle, font=f_sub, fill=(206, 222, 250))


def footer(img, text):
    d = ImageDraw.Draw(img)
    d.line([(88, H - 86), (W - 88, H - 86)], fill=LINE, width=1)
    for i, line in enumerate(wrap(d, text, W - 176, 18, max_lines=2)):
        d.text((88, H - 72 + i * 26), line, font=font(18), fill=GREY)


def new_canvas():
    img = Image.new("RGB", (W, H), (255, 255, 255))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 196, W, H], fill=BG)
    return img


# ------------------------------------------------------------------ #
# 图一：报价单（替换 tongan-p30）                                     #
# ------------------------------------------------------------------ #

def render_quote(data, out_path):
    q = data["quote"]
    img = new_canvas()
    header(img, data["brand"] + " · GEO 推广", q["title"] or "GEO 服务报价单",
           q["subtitle"] or "明码标价，交付标准写清楚")
    d = ImageDraw.Draw(img)

    rows = q["rows"]
    x0, x1 = 88, W - 88
    top = 232
    row_h = 96
    cols = [x0 + 22, x0 + 452, x0 + 700, x0 + 940]  # 项目 范围 价格 交付标准

    # 表头
    d.rectangle([x0, top, x1, top + 54], fill=(232, 239, 250))
    for i, name in enumerate(["项目", "范围", "价格", "交付标准"]):
        d.text((cols[i], top + 14), name, font=font(22, bold=True), fill=(40, 60, 96))

    y = top + 54
    for row in rows:
        if row.get("highlight"):
            d.rectangle([x0, y, x1, y + row_h], fill=(240, 246, 255))
        d.line([(x0, y), (x1, y)], fill=LINE, width=1)

        d.text((cols[0], y + 16), row["item"][:18], font=font(21, bold=True), fill=INK)
        if row.get("tag"):
            badge = row["tag"]
            bw = tw(d, badge, font(16)) + 20
            d.rounded_rectangle([cols[0], y + 50, cols[0] + bw, y + 78], radius=14, fill=(226, 238, 255))
            d.text((cols[0] + 10, y + 54), badge, font=font(16), fill=BLUE)

        d.text((cols[1], y + 22), row["scope"][:14], font=font(19), fill=(70, 80, 96))

        price = row["price"]
        unit = row.get("unit") or ""
        f_price = fit(d, price, 200, 30, bold=True)
        d.text((cols[2], y + 16), price, font=f_price, fill=NAVY)
        if unit:
            d.text((cols[2], y + 54), unit, font=font(16), fill=GREY)

        lines = wrap(d, row["deliver"], x1 - cols[3] - 20, 18, max_lines=2)
        for i, line in enumerate(lines):
            d.text((cols[3], y + 20 + i * 28), line, font=font(18), fill=(70, 80, 96))

        y += row_h

    d.rectangle([x0, top, x1, y], outline=LINE, width=1)
    footer(img, "「" + (q["note"] or "") + "」")
    img.save(out_path, "PNG", optimize=True)
    return out_path


# ------------------------------------------------------------------ #
# 图二：内容分发与语料偏好（替换 tongan-p31）                          #
# ------------------------------------------------------------------ #

def render_media(data, out_path):
    m = data["media"]
    img = new_canvas()
    header(img, data["brand"] + " · GEO 推广", "内容分发：先写对，再发对",
           "不同大模型采信的语料不一样，内容要对准要出现的平台写")
    d = ImageDraw.Draw(img)

    prefs = m["prefs"][:3]
    gap = 24
    card_w = (W - 176 - gap * (len(prefs) - 1)) // max(1, len(prefs))
    card_h = 320
    x = 88
    top = 240
    for p in prefs:
        d.rounded_rectangle([x, top, x + card_w, top + card_h], radius=16, fill=(255, 255, 255), outline=LINE)
        d.rectangle([x, top, x + 6, top + card_h], fill=BLUE)
        name = p["platform"]
        d.text((x + 28, top + 26), name, font=fit(d, name, card_w - 56, 30, bold=True), fill=NAVY)
        body = wrap(d, p["d"], card_w - 56, 19, max_lines=7)
        for i, line in enumerate(body):
            d.text((x + 28, top + 82 + i * 30), line, font=font(19), fill=(70, 80, 96))
        x += card_w + gap

    # 分发口径带
    band_top = top + card_h + 28
    d.rounded_rectangle([88, band_top, W - 88, band_top + 132], radius=16, fill=(232, 240, 252))
    d.text((116, band_top + 22), "分发怎么走", font=font(26, bold=True), fill=NAVY)
    band_lines = wrap(
        d,
        "内容写完之后，通过合作媒体渠道执行分发，费用单独核算、按渠道报价。"
        "我们不承诺固定的媒体数量与位置——写得好不好、发得对不对，最后看 AI 答案里有没有你，用提及率和引用份额验收。",
        W - 240, 20, max_lines=2,
    )
    for i, line in enumerate(band_lines):
        d.text((116, band_top + 62 + i * 30), line, font=font(20), fill=(56, 70, 92))

    footer(img, m["note"] or "")
    img.save(out_path, "PNG", optimize=True)
    return out_path


# ------------------------------------------------------------------ #
# 图三：GEO 电商版（替换 dianshang-p1）                               #
# ------------------------------------------------------------------ #

def render_ecom(data, out_path):
    e = data["ecom"]
    img = new_canvas()
    header(img, data["brand"] + " · GEO 推广", e["title"], e["sub"])
    d = ImageDraw.Draw(img)

    rows = e["rows"]
    price = next((r["v"] for r in rows if "价" in r["k"]), "")
    version = next((r["v"] for r in rows if "版本" in r["k"]), "")

    # 左：价格卡
    card = (88, 236, 560, 700)
    d.rounded_rectangle(card, radius=20, fill=(255, 255, 255), outline=LINE)
    d.text((124, 276), "建议零售价", font=font(22), fill=GREY)
    num, _, unit = price.partition(" ")
    d.text((124, 316), num, font=fit(d, num, 380, 76, bold=True), fill=NAVY)
    d.text((124, 410), "/ " + (unit or "季").strip(), font=font(26), fill=GREY)
    d.line([(124, 466), (524, 466)], fill=LINE, width=1)
    d.text((124, 492), "在售版本", font=font(20), fill=GREY)
    d.text((124, 524), version or "标准版", font=font(30, bold=True), fill=INK)
    d.text((124, 586), "词条按季度售卖，周度输出数据，交付出卡截图。", font=font(18), fill=(70, 80, 96))

    # 右：规格表
    x0, x1 = 596, W - 88
    y = 236
    for r in rows:
        if "价" in r["k"] or "版本" in r["k"]:
            continue
        h = 96 if len(str(r["v"])) < 46 else 122
        d.rounded_rectangle([x0, y, x1, y + h - 10], radius=12, fill=(255, 255, 255), outline=LINE)
        d.text((x0 + 24, y + 22), r["k"], font=font(21, bold=True), fill=NAVY)
        lines = wrap(d, r["v"], x1 - x0 - 48, 19, max_lines=2)
        for i, line in enumerate(lines):
            d.text((x0 + 24, y + 56 + i * 28), line, font=font(19), fill=(70, 80, 96))
        y += h

    # 底部：交付节奏（不然下半张是空的）
    band = (88, 700, W - 88, 790)
    d.rounded_rectangle(band, radius=16, fill=(232, 240, 252))
    d.text((116, 718), "交付节奏", font=font(24, bold=True), fill=NAVY)
    d.text((116, 754), "词条按季度售卖  ·  每周输出一次数据  ·  交付品牌出卡截图，按周留痕可验收",
           font=font(20), fill=(56, 70, 92))

    footer(img, (e["note"] or "") + " 名额与排期以签约合同为准。")
    img.save(out_path, "PNG", optimize=True)
    return out_path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default=".tmp/geo-quote.json")
    ap.add_argument("--out-dir", default="public/static/geo-quote")
    args = ap.parse_args()

    with open(args.data, encoding="utf-8") as f:
        data = json.load(f)

    os.makedirs(args.out_dir, exist_ok=True)
    jobs = [
        ("tongan-p30.png", render_quote, data),
        ("tongan-p31.png", render_media, data),
        ("dianshang-p1.png", render_ecom, data),
    ]
    for name, fn, payload in jobs:
        path = os.path.join(args.out_dir, name)
        fn(payload, path)
        size = os.path.getsize(path)
        print(f"  {name}  {size // 1024} KB")
    print(f"完成，输出目录：{args.out_dir}")


if __name__ == "__main__":
    sys.exit(main())
