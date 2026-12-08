#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
小鱼来了 · 每日速览 · 公众号封面（900×383，微信推荐 2.35:1）

用法：
    python scripts/mp-daily-cover.py --date-dir data/mp/2026-12-01
    python scripts/mp-daily-cover.py --date-dir data/mp/2026-12-01 --title "自定义标题"

读 <date-dir>/article.json 拿标题，生成 <date-dir>/cover.png。
公众号后台上传封面时选这张；API 推草稿时要先把它传成永久素材换 thumb_media_id。
"""

import argparse
import json
import os
import sys

# 中文字体候选：先 Windows（本地开发），再 Linux 各种发行版常见路径
FONT_CANDIDATES = [
    # Windows
    r"C:\Windows\Fonts\msyhbd.ttc",
    r"C:\Windows\Fonts\msyh.ttc",
    r"C:\Windows\Fonts\simhei.ttf",
    # Linux · 文泉驿正黑（Ubuntu fonts-wqy-zenhei）
    "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
    "/usr/share/fonts/truetype/wqy/wqy-microhei.ttc",
    # Linux · Noto CJK
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc",
    # Linux · 思源黑体
    "/usr/share/fonts/opentype/source-han-sans/SourceHanSans-Bold.otf",
    # Linux · 文鼎
    "/usr/share/fonts/truetype/arphic/uming.ttc",
    "/usr/share/fonts/truetype/arphic/ukai.ttc",
    # 最后才用 DejaVu（无中文，仅兜底西文）
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]

from PIL import Image, ImageDraw, ImageFont

W, H = 900, 383
BLUE = (31, 111, 235)
DEEP = (12, 42, 96)



def load_font(size):
    """
    按顺序找可用的中文字体。

    注意：Linux 上如果没有中文字体，PIL 会退回 DejaVu，
    而 DejaVu 没有 CJK 字形 —— 中文会全变成 □（2026-12-03 线上踩过）。
    所以这里把中文字体排在前面，并且在全部找不到时**直接报错**，
    不要静默产出一张乱码封面。
    """
    for p in FONT_CANDIDATES:
        try:
            if os.path.exists(p):
                return ImageFont.truetype(p, size)
        except Exception:
            continue
    raise SystemExit(
        '没有找到可用的中文字体，生成的封面会全是方框。\n'
        '  请安装：apt install -y fonts-wqy-zenhei\n'
        '  已尝试：\n    ' + '\n    '.join(FONT_CANDIDATES)
    )


def wrap_cjk(text, per_line):
    """按字数折行，但优先在标点/空格处断，避免把「公告」「亿元」这种词劈开"""
    BREAKS = "，。｜、：；）】」》· 　"
    lines, cur = [], ""
    for ch in text:
        cur += ch
        if len(cur) >= per_line:
            cut = -1
            for i in range(len(cur) - 1, max(len(cur) // 2, 0) - 1, -1):
                if cur[i] in BREAKS:
                    cut = i
                    break
            if cut >= 0:
                lines.append(cur[: cut + 1].strip())
                cur = cur[cut + 1 :]
            else:
                lines.append(cur)
                cur = ""
    if cur.strip():
        lines.append(cur.strip())
    return lines


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date-dir", required=True)
    ap.add_argument("--title", default="")
    ap.add_argument("--out", default="")
    ap.add_argument("--kicker", default="小鱼来了 · 每日速览")
    ap.add_argument("--footer", default="www.xiaoyulaile.icu")
    args = ap.parse_args()

    art_path = os.path.join(args.date_dir, "article.json")
    article = {}
    if os.path.exists(art_path):
        with open(art_path, encoding="utf-8") as f:
            article = json.load(f)

    title = args.title or article.get("title") or "小鱼来了 · 每日速览"
    date = article.get("date") or ""

    img = Image.new("RGB", (W, H), DEEP)
    d = ImageDraw.Draw(img)

    # 斜向渐变底：左上深蓝 → 右下亮蓝
    for x in range(W):
        t = x / (W - 1)
        c = tuple(int(DEEP[i] + (BLUE[i] - DEEP[i]) * t) for i in range(3))
        d.line([(x, 0), (x, H)], fill=c)

    # 右侧色块压一层，避免纯渐变太单薄
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    od.polygon([(W - 260, 0), (W, 0), (W, H), (W - 380, H)], fill=(255, 255, 255, 18))
    img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
    d = ImageDraw.Draw(img)

    f_brand = load_font(26)
    f_date = load_font(30)
    f_title = load_font(46)

    d.text((48, 40), args.kicker, font=f_brand, fill=(255, 255, 255))
    if date:
        d.text((48, 80), date, font=f_date, fill=(255, 255, 255))

    # 标题折成最多 3 行，超了截断
    lines = wrap_cjk(title, 15)[:3]
    y = 132
    for line in lines:
        d.text((48, y), line, font=f_title, fill=(255, 255, 255))
        y += 60

    d.text((48, H - 62), args.footer, font=f_brand, fill=(226, 236, 255))

    out = args.out or os.path.join(args.date_dir, "cover.png")
    os.makedirs(os.path.dirname(os.path.abspath(out)) or ".", exist_ok=True)
    img.save(out, "PNG", optimize=True)
    print(f"cover -> {out}  ({W}x{H}, {os.path.getsize(out)//1024} KB)")


if __name__ == "__main__":
    sys.exit(main())
