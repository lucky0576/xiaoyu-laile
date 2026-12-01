#!/usr/bin/env bash
# 批量截取丽水招商平台各页面截图
set -u

EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
BASE="http://127.0.0.1:8901"
OUT="C:\Users\Administrator\Documents\deepseek-harness\default-workspace\xiaoyu-laile\docs\shots"
mkdir -p "$(dirname "/c/Users/Administrator/Documents/deepseek-harness/default-workspace/xiaoyu-laile/docs/shots/x")"

shot() {
  local name="$1" url="$2" h="${3:-2000}"
  timeout 70 "$EDGE" --headless=new --disable-gpu --no-sandbox --hide-scrollbars \
    --window-size=1440,"$h" --virtual-time-budget=7000 \
    --screenshot="$OUT\\$name.png" "$url" >/dev/null 2>&1
  if [ -f "/c/Users/Administrator/Documents/deepseek-harness/default-workspace/xiaoyu-laile/docs/shots/$name.png" ]; then
    local sz=$(du -h "/c/Users/Administrator/Documents/deepseek-harness/default-workspace/xiaoyu-laile/docs/shots/$name.png" | cut -f1)
    echo "  OK   $name.png  $sz"
  else
    echo "  FAIL $name.png"
  fi
}

echo "=== 截图 ==="
shot "01-home"      "$BASE/#/"                     2400
shot "02-industry"  "$BASE/#/industry"             1500
shot "03-policy"    "$BASE/#/policy"               2000
shot "04-carrier"   "$BASE/#/carrier"              2400
shot "05-ai"        "$BASE/?ai=%E6%88%91%E6%98%AF%E5%81%9A%E8%8A%AF%E7%89%87%E5%B0%81%E8%A3%85%E7%9A%84%EF%BC%8C%E4%B8%BD%E6%B0%B4%E6%9C%89%E4%BB%80%E4%B9%88%E6%94%BF%E7%AD%96#/ai" 1700
shot "06-projects"  "$BASE/#/projects"             2600
shot "07-apply"     "$BASE/#/apply"                1300
echo "done"
