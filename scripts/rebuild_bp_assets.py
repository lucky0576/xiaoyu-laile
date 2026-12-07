# -*- coding: utf-8 -*-
"""
重建 bp-2026-12/assets —— 上次这批图连同目录一起丢了，用服务器新截的图补上

图位与比例（来自 make_bp_2026_12.py 的 add_picture 调用）：
  第 3 页  2.86 × 1.61 in → 比例 1.78（16:9）   4 张
  第 6 页  5.45 × 2.05 in → 比例 2.66           2 张（用 -wide 变体避免拉伸变形）
  第 9 页  5.50 × 4.80 in → 比例 1.15           1 张（需要裁宽度）

裁图策略：宽比例取顶部（页头 + 主视觉最能代表页面）；
         高比例居中裁宽度。
"""
import os
import shutil

from PIL import Image

RAW = '.tmp-shots/raw'
DEST = 'bp-2026-12/assets'
KEEP = 'bp-2026-12/素材截图'      # 原始整页截图留档


def crop_ratio(src, ratio, out, max_w=1400, quality=88):
    im = Image.open(src).convert('RGB')
    w, h = im.size
    src_ratio = w / h
    if ratio >= src_ratio:
        # 目标更宽 → 裁高度（从顶部）
        nh = min(int(w / ratio), h)
        nw = w
        box = (0, 0, nw, nh)
    else:
        # 目标更高 → 裁宽度（居中）
        nw = int(h * ratio)
        nh = h
        left = (w - nw) // 2
        box = (left, 0, left + nw, nh)
    im2 = im.crop(box)
    if im2.width > max_w:
        im2 = im2.resize((max_w, max(1, int(im2.height * max_w / im2.width))), Image.LANCZOS)
    im2.save(out, 'JPEG', quality=quality, optimize=True)
    return im2.size, os.path.getsize(out)


def main():
    os.makedirs(DEST, exist_ok=True)
    os.makedirs(KEEP, exist_ok=True)

    # 1) 原始整页截图留档
    for f in sorted(os.listdir(RAW)):
        shutil.copy2(os.path.join(RAW, f), os.path.join(KEEP, f))
    print(f'  原始截图留档 {len(os.listdir(RAW))} 张 → {KEEP}')

    # 2) 直接复制的现成素材
    for src, name in [
        ('xiaoyu-laile/public/static/logo-white.png', 'logo-white.png'),
        ('xiaoyu-laile/public/static/card-qr.png', 'card-qr.png'),
    ]:
        shutil.copy2(src, os.path.join(DEST, name))
        print(f'  复制 {name}')

    # 3) 按图位比例裁图
    jobs = [
        # (源截图, 输出名, 比例, 说明)
        ('tajian.png',    'tajian-case.jpg',          1.78, '第3页 塔建光伏'),
        ('brainco.png',   'brainco-product.jpg',      1.78, '第3页 强脑科技'),
        ('metaverse.png', 'metaverse.jpg',            1.78, '第3页 3D 展厅'),
        ('bidding.png',   'bidding.jpg',              1.78, '第3页 招投标'),
        ('tajian.png',    'tajian-case-wide.jpg',     2.66, '第6页 塔建（宽）'),
        ('brainco.png',   'brainco-product-wide.jpg', 2.66, '第6页 强脑（宽）'),
        ('home.png',      'home.jpg',                 1.15, '第9页 首页竖图'),
    ]
    print()
    for src, name, ratio, desc in jobs:
        p = os.path.join(RAW, src)
        if not os.path.exists(p):
            print(f'  MISS {src}')
            continue
        size, kb = crop_ratio(p, ratio, os.path.join(DEST, name))
        print(f'  {name:26s} {size[0]:>5d}x{size[1]:<5d} {kb//1024:>4d}KB  {desc}')

    print()
    print(f'  assets 目录共 {len(os.listdir(DEST))} 个文件')


if __name__ == '__main__':
    main()
