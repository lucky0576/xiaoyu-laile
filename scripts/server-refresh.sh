#!/usr/bin/env bash
# 在服务器上跑：拉代码 → 重启 → 自检（可反复执行）
#
# 为什么单独有这个脚本：`git fetch origin <分支>` 只写 FETCH_HEAD，
# 不一定更新 origin/main —— 用 `git reset --hard origin/main` 会静默地停在旧提交，
# 部署看起来"成功"但代码没变。2026-12-09 就是这么丢了一次部署。
#
# 用法（在服务器上）：
#   bash /opt/xiaoyu-laile/scripts/server-refresh.sh

set -uo pipefail

APP_DIR="${APP_DIR:-/opt/xiaoyu-laile}"
SVC="${SVC:-xiaoyu-laile}"
PORT="${PORT:-8787}"

cd "$APP_DIR" || { echo "✗ 找不到 $APP_DIR"; exit 1; }

echo "① 拉取"
before=$(git rev-parse --short HEAD)
if ! git fetch origin main; then
  echo "✗ git fetch 失败 —— 服务器到 GitHub 不通，检查网络/凭证"
  exit 1
fi
git reset --hard FETCH_HEAD
after=$(git rev-parse --short HEAD)
echo "   $before → $after"
[ "$before" = "$after" ] && echo "   （本来已是最新）"

echo "② 重启 $SVC"
systemctl restart "$SVC"

echo "③ 等健康检查"
ok=""
for i in $(seq 1 20); do
  sleep 1.5
  if curl -fsS -m 5 "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then ok=1; echo "   通过（第 ${i} 次）"; break; fi
done
[ -z "$ok" ] && { echo "✗ 健康检查没过，看 journalctl -u $SVC -n 50"; exit 1; }

echo "④ 自检关键改动"
meta=$(curl -s -m 8 "http://127.0.0.1:$PORT/api/geo/meta")
if echo "$meta" | grep -q '"diagnose"'; then
  echo "   ✅ GEO 自建入口已上线"
else
  echo "   ❌ meta 里没有 diagnose —— 代码还是旧的"
fi
if curl -s -o /dev/null -w '%{http_code}' -m 8 -X POST "http://127.0.0.1:$PORT/api/geo/diagnose" | grep -q '401'; then
  echo "   ✅ /api/geo/diagnose 已注册（401 = 要登录）"
else
  echo "   ❌ /api/geo/diagnose 还是 404"
fi

echo ""
echo "完成：$APP_DIR @ $after"
