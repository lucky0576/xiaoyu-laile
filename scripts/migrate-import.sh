#!/bin/bash
# 小鱼来了 · 迁移还原脚本（在【新服务器】上跑）
#
# 前置：已经解包到 /opt/xiaoyu-laile
#   cd /opt && tar -xzf /tmp/xyll-migrate-*.tar.gz
#
# 用法：
#   cd /opt/xiaoyu-laile && bash scripts/migrate-import.sh
#   SITE_DOMAIN=xiaoyulaile.icu PUBLIC_BASE_URL=https://xiaoyulaile.icu \
#     bash scripts/migrate-import.sh          # 顺便把域名一起切了
#
# 做五件事：
#   1. 校验还原结果（必需目录 / .env）
#   2. 装依赖并拉最新代码
#   3. 装 systemd 服务并启动
#   4. 写 nginx 站点配置（不覆盖已存在的证书）
#   5. 恢复定时任务
#
set -uo pipefail

APP_DIR=/opt/xiaoyu-laile
LOG="/tmp/xyll-import-$(date +%Y%m%d-%H%M).log"

log() { echo "[$(date +%H:%M:%S)] $*" | tee -a "$LOG"; }
die() { log "❌ $*"; exit 1; }

cd "$APP_DIR" || die "找不到 $APP_DIR（先解包）"

# ================================================================ 1 校验
log "① 校验还原结果"
REQUIRED=(
  .env
  data/collections
  data/uploads
  server.js
  package.json
)
for p in "${REQUIRED[@]}"; do
  [ -e "$p" ] || die "缺 $p —— 打包时漏了？"
done
log "  必需文件齐全"

COLL=$(ls -1 data/collections/*.json 2>/dev/null | wc -l)
UP=$(find data/uploads -type f 2>/dev/null | wc -l)
log "  collections: $COLL 个 JSON"
log "  uploads:     $UP 个文件"

# ================================================================ 2 代码
log "② 拉最新代码"
if [ -d .git ]; then
  git fetch origin main -q && git reset --hard FETCH_HEAD
  log "  已同步到 $(git rev-parse --short HEAD)"
else
  log "  ⚠️ 没有 .git —— 代码是解包带过来的，后续更新要手工"
fi

if [ -d node_modules ]; then
  log "  node_modules 已随包带来，跳过 npm install"
else
  log "  安装依赖"
  npm install --omit=dev --no-audit --no-fund 2>&1 | tail -3
fi

# 系统依赖：中文字体是短视频生成 / 封面渲染 / 公众号图文的前提。
# 新装的 Ubuntu 不预装 —— 漏了会报「服务器缺少中文字体，暂时无法生成视频」
# （2026-12-08 迁移后踩过一次；字体是系统包，不在数据包里）
if command -v apt-get >/dev/null 2>&1; then
  if [ -f /usr/share/fonts/truetype/wqy/wqy-zenhei.ttc ] \
     || [ -f /usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc ]; then
    log "  中文字体已就位，跳过"
  else
    log "  安装系统依赖（中文字体 / ffmpeg / poppler / zip）"
    sudo -n apt-get install -y -qq \
      fonts-wqy-zenhei fonts-wqy-microhei fonts-noto-cjk fonts-arphic-uming \
      ffmpeg poppler-utils zip 2>&1 | tail -2
    sudo -n fc-cache -f >/dev/null 2>&1 || true
    if [ -f /usr/share/fonts/truetype/wqy/wqy-zenhei.ttc ]; then
      log "  中文字体安装成功"
    else
      log "  ⚠️ 中文字体仍缺失，视频生成会失败：sudo apt install fonts-wqy-zenhei"
    fi
  fi
fi

# ================================================================ 3 域名（可选）
if [ -n "${SITE_DOMAIN:-}" ]; then
  log "③ 切换域名 → $SITE_DOMAIN"
  cp .env ".env.bak.migrate.$(date +%Y%m%d%H%M%S)"
  sed -i "s|^SITE_DOMAIN=.*|SITE_DOMAIN=${SITE_DOMAIN}|" .env
  if [ -n "${PUBLIC_BASE_URL:-}" ]; then
    sed -i "s|^PUBLIC_BASE_URL=.*|PUBLIC_BASE_URL=${PUBLIC_BASE_URL}|" .env
  fi
  # 缺键就补上
  grep -q '^SITE_DOMAIN=' .env || echo "SITE_DOMAIN=${SITE_DOMAIN}" >> .env
  grep -q '^PUBLIC_BASE_URL=' .env || echo "PUBLIC_BASE_URL=${PUBLIC_BASE_URL:-https://$SITE_DOMAIN}" >> .env
  log "  .env 已更新："
  grep -E '^(SITE_DOMAIN|PUBLIC_BASE_URL)=' .env | sed 's/^/    /'
else
  log "③ 域名未指定（沿用包里的 .env）"
  grep -E '^(SITE_DOMAIN|PUBLIC_BASE_URL)=' .env | sed 's/^/    /'
fi

# ================================================================ 4 systemd
log "④ 安装 systemd 服务"
cat > /etc/systemd/system/xiaoyu-laile.service <<'UNIT'
[Unit]
Description=Xiaoyu Laile Platform
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=/opt/xiaoyu-laile
ExecStart=/usr/bin/node server.js --port 8787
Restart=always
RestartSec=5
StandardOutput=append:/var/log/xiaoyu-laile.log
StandardError=append:/var/log/xiaoyu-laile.log

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable xiaoyu-laile >/dev/null 2>&1
systemctl restart xiaoyu-laile
sleep 4
if systemctl is-active --quiet xiaoyu-laile; then
  log "  服务已启动"
else
  log "  ❌ 服务启动失败，最近日志："
  journalctl -u xiaoyu-laile -n 25 --no-pager | sed 's/^/    /'
  tail -25 /var/log/xiaoyu-laile.log 2>/dev/null | sed 's/^/    /'
  die "先修服务再继续"
fi

# 本地健康检查
for i in $(seq 1 20); do
  CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 http://127.0.0.1:8787/api/health 2>/dev/null)
  [ "$CODE" = "200" ] && { log "  /api/health 200（${i}s）"; break; }
  sleep 1
done
[ "$CODE" = "200" ] || log "  ⚠️ /api/health 非 200（$CODE）"

# ================================================================ 5 反向代理
# 2026-12-07 实测：新服务器 110.40.188.37 上已经在跑 Caddy，
# 且已为 xiaoyulaile.icu 配了站点（Host 命中时 308 跳 https）。
# 所以优先沿用 Caddy，不硬塞 nginx 进去打架。
log "⑤ 配置反向代理"
DOMAIN=$(grep -E '^SITE_DOMAIN=' .env | cut -d= -f2 | tr -d '[:space:]')
CERT_BASE="${DOMAIN#www.}"

if command -v caddy >/dev/null 2>&1 && systemctl is-active --quiet caddy 2>/dev/null; then
  log "  检测到 Caddy 正在运行 → 用 Caddy（自动 HTTPS，不需要手工证书）"
  CADDYFILE=/etc/caddy/Caddyfile
  if [ ! -f "$CADDYFILE" ]; then
    log "  ⚠️ 找不到 $CADDYFILE，先备份后新建"
    mkdir -p /etc/caddy
    echo '# 由 migrate-import.sh 创建' > "$CADDYFILE"
  else
    cp "$CADDYFILE" "${CADDYFILE}.bak.$(date +%Y%m%d%H%M%S)"
    log "  已备份 $CADDYFILE"
    # 去掉旧的同域名 site block（粗略：删掉以该域名开头的块）
    log "  ⚠️ 若旧配置里已有 $DOMAIN 的 site block，请手工核对 $CADDYFILE"
  fi

  cat > /etc/caddy/sites-xyll.caddy <<CADDY
${DOMAIN}, www.${DOMAIN} {
	encode gzip zstd
	request_body {
		max_size 100MB
	}
	reverse_proxy 127.0.0.1:8787 {
		header_up Host {host}
		flush_interval -1
	}
	@headers {
		header Strict-Transport-Security *
	}
	header {
		Strict-Transport-Security "max-age=31536000; includeSubDomains"
		-Server
	}
}
CADDY

  # 把 sites 目录纳入主 Caddyfile（只加一次）
  if ! grep -q 'sites-xyll.caddy' "$CADDYFILE" 2>/dev/null; then
    printf '\nimport /etc/caddy/sites-xyll.caddy\n' >> "$CADDYFILE"
    log "  已在 Caddyfile 里 import sites-xyll.caddy"
  fi

  if caddy validate --config "$CADDYFILE" >/dev/null 2>&1; then
    systemctl reload caddy && log "  Caddyfile 校验通过并已重载"
  else
    log "  ❌ Caddyfile 校验失败："
    caddy validate --config "$CADDYFILE" 2>&1 | tail -10 | sed 's/^/    /'
  fi

  log "  ℹ️ Caddy 用的是自动 HTTPS（Let's Encrypt / ZeroSSL）"
  log "     前提：DNS 的 $DOMAIN 必须指向本机公网 IP，否则签发会失败"
  log "     不想等自动签发，也可以换成本地证书（见 docs/腾讯云迁移方案.md）"

else
  log "  没检测到 Caddy → 用 nginx"
  CERT_DIR=/etc/nginx/ssl
  mkdir -p "$CERT_DIR"

  if [ ! -f "$CERT_DIR/${CERT_BASE}.pem" ]; then
    log "  ⚠️ 没找到 $CERT_DIR/${CERT_BASE}.pem"
    log "     先在腾讯云申请免费证书放到该路径（见 迁移人工待办清单.md 阶段 1）"
    log "     先写一份仅 80 端口的配置"
    cat > /etc/nginx/sites-available/xiaoyu-laile <<NGINX
server {
    listen 80;
    server_name ${DOMAIN} ${CERT_BASE} www.${CERT_BASE};
    client_max_body_size 100m;
    location / {
        proxy_pass http://127.0.0.1:8787;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
NGINX
  else
    log "  找到证书，写 HTTPS 配置"
    cat > /etc/nginx/sites-available/xiaoyu-laile <<NGINX
server {
    listen 80;
    server_name ${DOMAIN} ${CERT_BASE} www.${CERT_BASE};
    return 301 https://\$host\$request_uri;
}

server {
    listen 443 ssl http2;
    server_name ${DOMAIN} ${CERT_BASE} www.${CERT_BASE};
    ssl_certificate     ${CERT_DIR}/${CERT_BASE}.pem;
    ssl_certificate_key ${CERT_DIR}/${CERT_BASE}.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_session_cache shared:SSL:10m;
    client_max_body_size 100m;
    location / {
        proxy_pass http://127.0.0.1:8787;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 300s;
    }
}
NGINX
  fi

  ln -sf /etc/nginx/sites-available/xiaoyu-laile /etc/nginx/sites-enabled/xiaoyu-laile
  [ -L /etc/nginx/sites-enabled/ip-redirect ] && rm -f /etc/nginx/sites-enabled/ip-redirect
  nginx -t 2>&1 | sed 's/^/    /'
  if nginx -t >/dev/null 2>&1; then
    systemctl reload nginx && log "  nginx 已重载"
  else
    log "  ❌ nginx 配置有错"
  fi
fi

# ================================================================ 6 定时任务
log "⑥ 恢复定时任务"
CRON_FILE=/tmp/xyll-crontab.txt
if [ -f "$CRON_FILE" ]; then
  crontab "$CRON_FILE" && log "  已从 $CRON_FILE 恢复"
else
  log "  没找到 $CRON_FILE，手工装这 7 条："
  cat <<'CRON' | sed 's/^/    /'
0 10 * * *   cd /opt/xiaoyu-laile && /usr/bin/node scripts/contest-reminder.mjs >> /var/log/xiaoyu-contest-reminder.log 2>&1
30 9 * * *   cd /opt/xiaoyu-laile && /usr/bin/node scripts/fund-collect.mjs 6 >> /var/log/xiaoyu-fund-collect.log 2>&1
0 3  * * *   /bin/bash /opt/xiaoyu-laile/scripts/backup.sh daily >> /var/log/xyll-backup.log 2>&1
30 3 * * 0   /bin/bash /opt/xiaoyu-laile/scripts/backup.sh full >> /var/log/xyll-backup.log 2>&1
0 */3 * * *  cd /opt/xiaoyu-laile && /usr/bin/node scripts/inquiry-digest.mjs >> /var/log/xiaoyu-inquiry.log 2>&1
5 3  * * *   cd /opt/xiaoyu-laile && /usr/bin/node scripts/backup-cos.mjs --latest >> /var/log/xyll-cos.log 2>&1
20 3 * * 0   cd /opt/xiaoyu-laile && /usr/bin/node scripts/backup-cos.mjs --prune 30 >> /var/log/xyll-cos.log 2>&1
CRON
fi

# ================================================================ 完成
cat <<EOF | tee -a "$LOG"

────────────────────────────────────────────────
✅ 还原完成

  服务：$(systemctl is-active xiaoyu-laile)
  域名：$DOMAIN
  健康：$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 http://127.0.0.1:8787/api/health 2>/dev/null)

接下来手工做（脚本做不了）：

  1) 用 IP + Host 头验证（Caddy 会 308 跳 https，跟不到就用 http）：
       curl -I -H "Host: $DOMAIN" http://<服务器IP>/

  2) 微信后台改配置（IP 白名单 / JS 安全域名 / 网页授权域名 / 业务域名）
     ⚠️ 微信域名校验靠根目录的 MP_verify_*.txt 文件，
        当前旧服务器上没有这个文件，需要先在微信后台下载再放上来。

  3) DNS 切 A 记录到本机 IP —— 这一步之后 Caddy 才会自动签出证书

  4) 提交公安联网备案

  验收清单见 docs/腾讯云迁移方案.md §五
────────────────────────────────────────────────
EOF
