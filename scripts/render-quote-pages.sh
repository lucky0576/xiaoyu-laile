#!/bin/bash
# 把产品通案里的报价/售卖政策页渲染成 PNG，放进站点静态目录
set -e

APP=/opt/xiaoyu-laile
OUT=$APP/public/static/geo-quote
mkdir -p "$OUT"

echo "=== 渲染 tongan.pdf 第 32 页（售卖政策 / 报价单）==="
pdftoppm -png -r 160 -f 32 -l 32 -singlefile /tmp/tongan.pdf "$OUT/tongan-p32" 2>&1 | tail -2
ls -lh "$OUT"/tongan-p32.png 2>/dev/null | awk '{print "  ", $9, $5}'

echo
echo "=== 顺带渲染第 33 页（媒体矩阵）和 31 页（案例），备用 ==="
pdftoppm -png -r 140 -f 31 -l 31 -singlefile /tmp/tongan.pdf "$OUT/tongan-p31" 2>&1 | tail -1
pdftoppm -png -r 140 -f 33 -l 33 -singlefile /tmp/tongan.pdf "$OUT/tongan-p33" 2>&1 | tail -1
ls -lh "$OUT"/tongan-p31.png "$OUT"/tongan-p33.png 2>/dev/null | awk '{print "  ", $9, $5}'

echo
echo "=== 渲染 dianshang.pdf 第 1 页（电商版标准版价格）==="
pdftoppm -png -r 160 -f 1 -l 1 -singlefile /tmp/dianshang.pdf "$OUT/dianshang-p1" 2>&1 | tail -1
ls -lh "$OUT"/dianshang-p1.png 2>/dev/null | awk '{print "  ", $9, $5}'

echo
echo "=== 图片规格 ==="
python3 - <<'PY'
from PIL import Image
import glob, os
for f in sorted(glob.glob('/opt/xiaoyu-laile/public/static/geo-quote/*.png')):
    im = Image.open(f).convert('RGB')
    small = im.resize((48, 27))
    px = list(small.getdata())
    uniq = len(set(px))
    lum = [0.299*r+0.587*g+0.114*b for r,g,b in px]
    name = os.path.basename(f)
    print(f'  {name}: {im.size[0]}x{im.size[1]}  {os.path.getsize(f)//1024}KB  颜色 {uniq}  亮度 {min(lum):.0f}~{max(lum):.0f}')
PY
