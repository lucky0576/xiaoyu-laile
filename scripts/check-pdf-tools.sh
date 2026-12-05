#!/bin/bash
# 检查服务器上有哪些 PDF 渲染工具
echo "=== 命令行工具 ==="
for t in pdftoppm pdfimages gs convert magick; do
  p=$(command -v "$t" 2>/dev/null)
  if [ -n "$p" ]; then echo "  $t -> $p"; else echo "  $t 无"; fi
done

echo
echo "=== Python 库 ==="
python3 - <<'PY'
mods = ['fitz', 'pdf2image', 'PIL', 'reportlab']
for m in mods:
    try:
        __import__(m)
        print(f'  {m}: 有')
    except Exception:
        print(f'  {m}: 无')
PY

echo
echo "=== apt 里有没有 poppler-utils 可装 ==="
apt-cache policy poppler-utils 2>/dev/null | head -4
