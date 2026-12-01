# -*- coding: utf-8 -*-
"""
处理「秀山丽水」页的官方图片
· daily-2（溶洞游船）→ 去掉右侧竖排文字 → Hero 背景
· daily-1（应星楼）  → 去掉右侧竖排文字 → 影像位
· county-*.jpg       → 直接用于载体卡片
"""
import os
from PIL import Image, ImageFilter, ImageEnhance

GOV = 'public/img/gov'
OUT = 'public/img'

# ---------- ① daily-2 → Hero 背景 ----------
p = os.path.join(GOV, 'daily-2.jpg')
im = Image.open(p).convert('RGB')
W, H = im.size
print(f'  daily-2 原图 {W}x{H}')

# 右侧约 22% 是竖排文字，裁掉
cut = int(W * 0.78)
im2 = im.crop((0, 0, cut, H))
print(f'  去文字后 {im2.size}')

# 裁成 2.5:1 的宽幅（取中间偏下，保留船和光效）
target_ratio = 2.5
th = int(im2.width / target_ratio)
if th < im2.height:
    top = int((im2.height - th) * 0.55)
    im2 = im2.crop((0, top, im2.width, top + th))
print(f'  裁宽幅 {im2.size}')

im2 = im2.resize((1600, int(1600 / target_ratio)), Image.LANCZOS)
im2 = im2.filter(ImageFilter.UnsharpMask(radius=1.3, percent=70, threshold=2))
im2 = ImageEnhance.Brightness(im2).enhance(0.94)
im2.save(os.path.join(OUT, 'hero-gov.jpg'), 'JPEG', quality=88, optimize=True)
print(f'  → hero-gov.jpg {im2.size}  {os.path.getsize(os.path.join(OUT, "hero-gov.jpg")) // 1024}K')

# ---------- ② daily-1 → 影像位 ----------
p = os.path.join(GOV, 'daily-1.jpg')
im = Image.open(p).convert('RGB')
W, H = im.size
print(f'\n  daily-1 原图 {W}x{H}')
cut = int(W * 0.80)                    # 右侧 20% 是竖排文字
im2 = im.crop((0, 0, cut, H))
# 4:3 裁剪已接近，直接缩到 1000 宽
im2 = im2.resize((1000, int(im2.height * 1000 / im2.width)), Image.LANCZOS)
im2 = im2.filter(ImageFilter.UnsharpMask(radius=1.2, percent=55, threshold=2))
im2.save(os.path.join(OUT, 'photo-yingxinglou.jpg'), 'JPEG', quality=86, optimize=True)
print(f'  → photo-yingxinglou.jpg {im2.size}')

# ---------- ③ 清理原始下载 ----------
for f in ['daily-1.jpg', 'daily-2.jpg', 'lishui-banner.jpg']:
    fp = os.path.join(GOV, f)
    if os.path.exists(fp):
        os.remove(fp)
        print(f'  删除 {f}')

print('\n完成')
