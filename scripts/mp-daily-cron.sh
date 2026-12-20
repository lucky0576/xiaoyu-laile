#!/bin/bash
# 小鱼来了 — 公众号「一期 8 篇」每日自动生成 + 推草稿箱
#
# 用法（由 ubuntu 用户 crontab 调用）：
#   mp-daily-cron.sh sub      每天 08:30 —— 订阅号（最近发布的 8 条信息）
#   mp-daily-cron.sh service  每月 1/8/15/22 号 08:30 —— 服务号（8 个板块）
#
# 环境：
#   ROOT = /home/ubuntu/workspaces/xiaoyu-laile  最新代码 + .secrets.env（双号凭据）
#   DATA = /opt/xiaoyu-laile/data                线上数据目录（只读）
#   日志 = $ROOT/data/mp-issues/cron.log
#
# 说明：
#   · 只推「草稿箱」，绝不群发；发表仍要人到公众号后台点
#   · 订阅号：若本次 8 篇的条目与上次完全相同（周末/节假日没有新数据），跳过，
#     避免草稿箱里堆出重复的一期
#   · 服务号：每月固定 4 期，8 个板块的链接是固定的，不做签名去重
#   · 调试：DRY=1 只生成 + 打印预览，不真推、不记状态；FORCE=1 强制推送
set -u

ROOT=/home/ubuntu/workspaces/xiaoyu-laile
DATA=/opt/xiaoyu-laile/data
ACCOUNT="${1:-sub}"
DATE="$(date +%F)"
OUT="$ROOT/data/mp-issues/${ACCOUNT}-${DATE}"
LOG="$ROOT/data/mp-issues/cron.log"
STATE="$ROOT/data/mp-issues/.state-${ACCOUNT}.json"
LOCK=/tmp/xiaoyu-mp-cron.lock

mkdir -p "$ROOT/data/mp-issues"
exec >> "$LOG" 2>&1

echo "=== [$(date '+%F %T')] 开始 ${ACCOUNT} ${DATE} ==="

# 防重入：上一轮还没跑完就跳过
exec 9>"$LOCK"
if ! flock -n 9; then
  echo "  上一轮还没跑完，跳过"
  exit 0
fi

cd "$ROOT" || exit 1
export DATA_DIR="$DATA"
export PATH="/usr/local/bin:/usr/bin:/bin"

# 当天已推过就不再推
if [ -f "$OUT/.pushed" ] && [ "${FORCE:-0}" != "1" ] && [ "${DRY:-0}" != "1" ]; then
  echo "  ${OUT} 今天已推送过，跳过"
  exit 0
fi

echo "  生成 issue…"
if ! node scripts/mp-build-issue.mjs --account="$ACCOUNT" --date="$DATE" --out="$OUT"; then
  echo "  ✗ 生成失败"
  exit 2
fi

# 订阅号：与上次推送的条目完全一样 → 没有新信息，不推
if [ "$ACCOUNT" = "sub" ] && [ "${FORCE:-0}" != "1" ]; then
  SIG=$(node -e "const j=require(process.argv[1]); console.log((j.articles||[]).map(a=>a.content_source_url||a.title).join('|'))" "$OUT/issue.json")
  LAST=$(node -e "try{const j=require(process.argv[1]); console.log(j.signature||'')}catch(e){console.log('')}" "$STATE")
  if [ -n "$SIG" ] && [ "$SIG" = "$LAST" ]; then
    echo "  内容与上次相同（没有新发布的信息），跳过推草稿"
    exit 0
  fi
fi

PUSH_ARGS=""
if [ "${DRY:-0}" = "1" ]; then
  PUSH_ARGS="--dry"
  echo "  （DRY=1：只预览，不真推）"
fi

echo "  推草稿箱…"
if ! node scripts/mp-push-issue.mjs --dir="$OUT" --account="$ACCOUNT" $PUSH_ARGS; then
  echo "  ✗ 推送失败"
  exit 3
fi

if [ "${DRY:-0}" != "1" ]; then
  if [ "$ACCOUNT" = "sub" ]; then
    node -e "const fs=require('fs'); const j=require(process.argv[1]); fs.writeFileSync(process.argv[2], JSON.stringify({date:process.argv[3], signature:(j.articles||[]).map(a=>a.content_source_url||a.title).join('|')}))" "$OUT/issue.json" "$STATE" "$DATE"
  fi
  touch "$OUT/.pushed"
fi
echo "=== [$(date '+%F %T')] ${ACCOUNT} ${DATE} 完成 ==="
