#!/usr/bin/env bash
# ==========================================================================
# 小鱼来了 —— 生产机「挂了能自己起来」加固脚本（幂等，可重复执行）
#
# 背景：2026-12-02 22:05~22:17 站点整段不可访问，事后应用进程的
#       uptime 显示 22:17:15 才启动 —— 说明应用死了以后 systemd 没有把它
#       拉起来（默认 StartLimitBurst=5/10s，连续崩溃 5 次后单元进入 failed，
#       从此不再自动重启），必须人工上去 start 才恢复。
#
# 本脚本做四件事（都不动业务代码）：
#   1. 2G swap（2G 内存的机器上 Node + sharp 处理图片容易触发 OOM）
#   2. systemd drop-in：永不因启动次数进入 failed + 固定重启策略 + V8 堆上限
#   3. 每 2 分钟健康检查的 systemd timer，连续不健康就重启服务
#   4. 打印验证信息
#
# 用法（在服务器上，root）：
#   sudo bash harden-server.sh
#   sudo HEALTH_URL=http://127.0.0.1:8787/api/health bash harden-server.sh
# ==========================================================================
set -euo pipefail

SERVICE="${SERVICE:-xiaoyu-laile}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:8787/api/health}"
SWAP_FILE="${SWAP_FILE:-/swapfile}"
SWAP_SIZE="${SWAP_SIZE:-2G}"
NODE_HEAP_MB="${NODE_HEAP_MB:-1024}"

say() { printf '%s\n' "$*"; }
[ "$(id -u)" -eq 0 ] || { say "请用 root 运行（sudo bash $0）"; exit 1; }
systemctl cat "$SERVICE" >/dev/null 2>&1 || { say "找不到服务 $SERVICE"; exit 1; }

say "== 1/3 交换空间 =="
mem_mb=$(awk '/MemTotal/ {printf "%d", $2/1024}' /proc/meminfo)
if swapon --show --noheadings | grep -q .; then
  say "已有 swap：$(swapon --show --noheadings | tr '\n' ' ')"
elif [ "$mem_mb" -ge 4096 ]; then
  say "内存 ${mem_mb}MB，足够，跳过 swap"
elif [ -f "$SWAP_FILE" ]; then
  say "已存在 $SWAP_FILE，启用它"
  chmod 600 "$SWAP_FILE"; mkswap "$SWAP_FILE" >/dev/null; swapon "$SWAP_FILE"
  grep -q "^$SWAP_FILE" /etc/fstab || echo "$SWAP_FILE none swap sw 0 0" >> /etc/fstab
else
  say "创建 ${SWAP_SIZE} 的 $SWAP_FILE（内存 ${mem_mb}MB）"
  fallocate -l "$SWAP_SIZE" "$SWAP_FILE" 2>/dev/null || dd if=/dev/zero of="$SWAP_FILE" bs=1M count=2048 status=none
  chmod 600 "$SWAP_FILE"; mkswap "$SWAP_FILE" >/dev/null; swapon "$SWAP_FILE"
  grep -q "^$SWAP_FILE" /etc/fstab || echo "$SWAP_FILE none swap sw 0 0" >> /etc/fstab
fi
say "$(free -m | sed -n '3p')"

say ""
say "== 2/3 systemd drop-in（重启策略 + V8 堆上限）=="
DROPIN_DIR="/etc/systemd/system/${SERVICE}.service.d"
mkdir -p "$DROPIN_DIR"
cat > "$DROPIN_DIR/10-resilience.conf" <<EOF
# 由 harden-server.sh 生成：崩溃自动重启，且永不因为「启动太频繁」被 systemd 放弃。
[Unit]
StartLimitIntervalSec=0

[Service]
Restart=always
RestartSec=3
# 2G 内存的机器：限制 V8 老生代，让 GC 先动手，而不是被内核 OOM 直接杀进程。
Environment="NODE_OPTIONS=--max-old-space-size=${NODE_HEAP_MB} --unhandled-rejections=warn"
# 软限制：超过后内核优先回收而不是直接杀进程（不写 MemoryMax，避免误杀）。
MemoryHigh=1536M
EOF
systemctl daemon-reload
say "drop-in：$DROPIN_DIR/10-resilience.conf"

say ""
say "== 3/3 健康检查看门狗（每 2 分钟）=="
cat > /usr/local/bin/xiaoyu-laile-watchdog.sh <<EOF
#!/usr/bin/env bash
# 健康检查：连续 2 次不健康就重启服务；只在事件发生时写日志。
set -u
STATE=/run/${SERVICE}-watchdog.failures
code=\$(curl -s -o /dev/null -m 10 -w '%{http_code}' "${HEALTH_URL}" || echo 000)
if [ "\$code" = "200" ]; then
  rm -f "\$STATE"
  exit 0
fi
n=\$(( \$(cat "\$STATE" 2>/dev/null || echo 0) + 1 ))
echo "\$n" > "\$STATE"
echo "\$(date -Is) health=\$code failure=\$n" >> /var/log/${SERVICE}-watchdog.log
if [ "\$n" -ge 2 ]; then
  echo "\$(date -Is) restarting ${SERVICE}" >> /var/log/${SERVICE}-watchdog.log
  systemctl reset-failed "${SERVICE}" || true
  systemctl restart "${SERVICE}"
  rm -f "\$STATE"
fi
EOF
chmod +x /usr/local/bin/xiaoyu-laile-watchdog.sh

cat > /etc/systemd/system/${SERVICE}-watchdog.service <<EOF
[Unit]
Description=Health watchdog for ${SERVICE}

[Service]
Type=oneshot
ExecStart=/usr/local/bin/xiaoyu-laile-watchdog.sh
EOF

cat > /etc/systemd/system/${SERVICE}-watchdog.timer <<EOF
[Unit]
Description=Run ${SERVICE} health watchdog every 2 minutes

[Timer]
OnBootSec=90s
OnUnitActiveSec=120s
AccuracySec=10s

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
systemctl enable --now "${SERVICE}-watchdog.timer" >/dev/null
say "timer：$(systemctl is-enabled ${SERVICE}-watchdog.timer) / $(systemctl is-active ${SERVICE}-watchdog.timer)"

say ""
say "== 验证 =="
systemctl show "$SERVICE" -p Restart -p StartLimitIntervalUSec -p NRestarts -p ExecMainStartTimestamp
say "服务状态：$(systemctl is-active "$SERVICE")"
say "本地健康检查：curl -sS -m 10 ${HEALTH_URL}"
curl -sS -m 10 "${HEALTH_URL}" || say "（健康检查失败，看 /var/log/${SERVICE}.log）"
