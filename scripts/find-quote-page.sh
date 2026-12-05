#!/bin/bash
# 逐页提取文字，找出「售卖政策 / 报价单」在哪一页
set -e

PDF=${1:-/tmp/tongan.pdf}
TOTAL=$(pdfinfo "$PDF" 2>/dev/null | awk '/^Pages:/{print $2}')
echo "  $PDF 共 $TOTAL 页"
echo

for p in $(seq 1 "$TOTAL"); do
  txt=$(pdftotext -f "$p" -l "$p" -enc UTF-8 "$PDF" - 2>/dev/null | tr -d '\n' | tr -s ' ' | head -c 400)
  # 打分：出现越多的关键词越可能是目标页
  score=0
  for kw in 售卖政策 报价 词条 价格 元 季 标准版 交付 政策; do
    case "$txt" in *"$kw"*) score=$((score+1));; esac
  done
  flag=""
  [ "$score" -ge 4 ] && flag="  ★★★"
  [ "$score" -ge 2 ] && [ "$score" -lt 4 ] && flag="  ★"
  printf '  p%-2s [%d]%s %s\n' "$p" "$score" "$flag" "$(echo "$txt" | head -c 110)"
done
