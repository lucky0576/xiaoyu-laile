#!/usr/bin/env bash
# 直连腾讯云部署（不经过 GitHub）
#
# 为什么需要这个脚本：这台机器到 GitHub 的 ssh(443) 不通、https 的 TLS 后端也坏，
# 推不上去；但服务器本身可以直连。所以用部署密钥把本地提交打成 bundle 传上去。
#
# 前置：.tools/keys/xyl-deploy 的公钥必须已在服务器 root 的 authorized_keys 里。
#
# 用法：
#   bash scripts/deploy-via-ssh.sh            # 部署并重启
#   bash scripts/deploy-via-ssh.sh --dry      # 只显示将部署哪些提交

set -euo pipefail

KEY="${XYL_DEPLOY_KEY:-/c/Users/Administrator/Documents/deepseek-harness/default-workspace/.tools/keys/xyl-deploy}"
HOST="${XYL_SSH_HOST:-root@110.40.188.37}"
REMOTE="${XYL_REMOTE_ROOT:-/opt/xiaoyu-laile}"
SERVICE="${XYL_SERVICE:-xiaoyu-laile}"
SSH_OPTS=(-i "$KEY" -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=12)

cd "$(dirname "$0")/.."

BASE=$(git rev-parse origin/main 2>/dev/null || echo "")
HEAD=$(git rev-parse HEAD)
if [[ -z "$BASE" ]]; then
  echo "✗ 拿不到 origin/main，先 git fetch（或手工指定基点）"; exit 1
fi
if [[ "$BASE" == "$HEAD" ]]; then
  echo "✓ 本地与远端记录一致，没有待部署的提交"
  exit 0
fi

echo "待部署提交（$BASE..$HEAD）："
git log --oneline "$BASE..$HEAD" | sed 's/^/  /'

if [[ "${1:-}" == "--dry" ]]; then
  echo ""; echo "（--dry：没有上传，也没有重启）"; exit 0
fi

echo ""
echo "① 打 bundle 并校验"
BUNDLE=$(mktemp -t xyl-deploy-XXXXXX.bundle)
git bundle create "$BUNDLE" "$BASE..$HEAD" >/dev/null
git bundle verify "$BUNDLE" >/dev/null
echo "  $(du -h "$BUNDLE" | cut -f1)  $BUNDLE"

echo "② 上传到服务器"
scp -q "${SSH_OPTS[@]}" "$BUNDLE" "$HOST:/tmp/xyl-deploy.bundle"
echo "  已上传 /tmp/xyl-deploy.bundle"

echo "③ 服务器上应用 + 重启"
ssh "${SSH_OPTS[@]}" "$HOST" bash -s <<EOF
set -euo pipefail
cd $REMOTE
git fetch /tmp/xyl-deploy.bundle HEAD:refs/heads/__deploy -f -q
git reset --hard __deploy -q
git branch -D __deploy -q 2>/dev/null || true
echo "  现在服务器版本: \$(git log --oneline -1)"
systemctl restart $SERVICE
EOF

echo "④ 等服务起来并自检"
for i in $(seq 1 20); do
  sleep 1.5
  if ssh "${SSH_OPTS[@]}" "$HOST" "curl -fsS -m 5 http://127.0.0.1:8787/api/health" >/dev/null 2>&1; then
    echo "  健康检查通过（第 ${i} 次尝试）"
    break
  fi
  if [[ $i -eq 20 ]]; then echo "  ✗ 健康检查没通过，去看 journalctl -u $SERVICE -n 50"; exit 1; fi
done

ssh "${SSH_OPTS[@]}" "$HOST" "cd $REMOTE && node scripts/geo-diagnose.mjs --list 2>&1 | head -5 || true"

rm -f "$BUNDLE"
ssh "${SSH_OPTS[@]}" "$HOST" "rm -f /tmp/xyl-deploy.bundle" || true

echo ""
echo "✓ 部署完成：$REMOTE @ $(git rev-parse --short HEAD)"
echo "  线上验证：curl -s https://www.xiaoyulaile.icu/api/geo/meta | head -c 200"
