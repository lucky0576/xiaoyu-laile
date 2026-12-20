#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
把任意封面图裁成公众号要求的 900×383（2.35:1）。

为什么需要：平台抓的封面五花八门（1200×630、1707×1280…），
微信草稿封面按 2.35:1 展示，比例不对会被裁得很难看（标题被切掉）。
这里统一：等比放大到铺满 → 居中裁切 → 输出 900×383。

用法：
    python scripts/mp-fit-cover.py --in a.jpg --out a.png
"""

import argparse
import os
import sys

from PIL import Image

W, H = 900, 383


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="src", required=True)
    ap.add_argument("--out", dest="dst", required=True)
    args = ap.parse_args()

    img = Image.open(args.src)
    if img.mode not in ("RGB", "L"):
        img = img.convert("RGB")
    else:
        img = img.convert("RGB")

    sw, sh = img.size
    if not sw or not sh:
        print("空图片", file=sys.stderr)
        return 1

    # 等比放大到「铺满」，再居中裁
    scale = max(W / sw, H / sh)
    nw, nh = max(W, int(round(sw * scale))), max(H, int(round(sh * scale)))
    img = img.resize((nw, nh), Image.LANCZOS)
    left = (nw - W) // 2
    top = (nh - H) // 2
    img = img.crop((left, top, left + W, top + H))

    os.makedirs(os.path.dirname(os.path.abspath(args.dst)) or ".", exist_ok=True)
    img.save(args.dst, "PNG", optimize=True)
    print(args.dst)
    return 0


if __name__ == "__main__":
    sys.exit(main())
