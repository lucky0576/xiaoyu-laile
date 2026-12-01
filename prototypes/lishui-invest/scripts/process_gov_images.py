# -*- coding: utf-8 -*-
"""
处理丽水政府官网下载的图片
1. 16sjzd01.jpg（1920x400 城市全景，中间有"涉企重点政策问答"字）
   → 取左侧 + 右侧无字部分，无缝拼合成 Hero 背景
2. gov3.png（瓯江皮划艇）→ 裁成宽幅，做区块背景
"""
import os
from PIL import Image, ImageFilter, ImageEnhance

SRC = 'public/img'
OUT = 'public/img'

# ============ ① 城市全景：去掉中间文字 ============
pano = Image.open(os.path.join(SRC, 'test-banner.jpg')).convert('RGB')
W, H = pano.size
print(f'  原图 {W}x{H}')

# 文字大致在 x=560~1400
left = pano.crop((0, 0, 540, H))            # 左侧：桥、城市、江
right = pano.crop((1420, 0, W, H))          # 右侧：山峦、江
print(f'  左 {left.size}  右 {right.size}')

# 拼合：左 540 + 右 500 = 1040，中间用渐变过渡
gap = 60
canvas = Image.new('RGB', (left.width + right.width + gap, H))
canvas.paste(left, (0, 0))
canvas.paste(right, (left.width + gap, 0))

# 中间过渡：取左右边缘做水平渐变混合
blend = Image.new('RGB', (gap, H))
lx, ly = left.width - 1, 0
rx, ry = 0, 0
for x in range(gap):
    t = x / (gap - 1)
    for y in range(H):
        a = left.getpixel((lx, y))
        b = right.getpixel((ry, y))
        blend.putpixel((x, y), tuple(int(a[i] * (1 - t) + b[i] * t) for i in range(3)))
canvas.paste(blend, (left.width, 0))

# 放大到 1600x420 并轻微锐化
target = (1600, 420)
canvas = canvas.resize(target, Image.LANCZOS)
canvas = canvas.filter(ImageFilter.UnsharpMask(radius=1.4, percent=60, threshold=2))
canvas.save(os.path.join(OUT, 'lishui-city.jpg'), quality=88, optimize=True)
print(f'  → lishui-city.jpg {canvas.size}')

# ============ ② 瓯江皮划艇 → 宽幅区块背景 ============
river = Image.open(os.path.join(SRC, 'gov3.png')).convert('RGB')
rw, rh = river.size
# 取中间横向一条，比例 ~ 1600:500
ratio = 1600 / 500
crop_h = int(rw / ratio)
top = max(0, (rh - crop_h) // 2)
river2 = river.crop((0, top, rw, top + crop_h)).resize((1600, 500), Image.LANCZOS)
river2 = ImageEnhance.Color(river2).enhance(0.92)
river2.save(os.path.join(OUT, 'lishui-river.jpg'), quality=86, optimize=True)
print(f'  → lishui-river.jpg {river2.size}')

# ============ ③ 清理临时文件 ============
for f in ['test-banner.jpg', 'gov1.jpg', 'gov2.jpeg', 'gov3.png', 'gov4.jpg']:
    fp = os.path.join(SRC, f)
    if os.path.exists(fp):
        os.remove(fp)
        print(f'  删除 {f}')

print('完成')
