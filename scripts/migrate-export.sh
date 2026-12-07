#!/bin/bash
# 小鱼来了 · 迁移打包脚本（在【旧服务器】上跑）
#
# 用途：把迁移必需的数据打成一个 tar.gz，供新服务器还原。
#
# 用法：
#   bash scripts/migrate-export.sh              # 打包
#   bash scripts/migrate-export.sh --dry-run    # 彩排：不停服务、不产出包，只核对清单与体积
#   bash scripts/migrate-export.sh --with-backup # 额外带上最近 2 份本地备份（多约 1G）
#
# 为什么必须先停服务：
#   src/store/db.js 是「全内存 + 关停时覆盖写」的设计。
#   服务在跑的时候拷 data/collections/*.json，可能拿到写了一半的文件。
#   所以先 stop，等它 flush 完，再打包，最后无论成败都 start 回来。
#
set -uo pipefail

APP_DIR=/opt/xiaoyu-laile
STAMP=$(date +%Y%m%d-%H%M)
OUT="/tmp/xyll-migrate-${STAMP}.tar.gz"
LOG="/tmp/xyll-migrate-${STAMP}.log"

WITH_BACKUP=0
DRY_RUN=0
for a in "$@"; do
  [ "$a" = "--with-backup" ] && WITH_BACKUP=1
  [ "$a" = "--dry-run" ] && DRY_RUN=1
done

log() { echo "[$(date +%H:%M:%S)] $*" | tee -a "$LOG"; }

# ---------------------------------------------------------------- 彩排模式
if [ "$DRY_RUN" = "1" ]; then
  cd "$APP_DIR" || exit 1
  log "彩排模式：不停止服务、不产出迁移包"
  echo "" | tee -a "$LOG"
  TOTAL=0
  for t in .env data/collections data/uploads data/doc-images data/geo-cache models public/docs public/static; do
    if [ -e "$t" ]; then
      SZ=$(du -sb "$t" 2>/dev/null | cut -f1)
      TOTAL=$((TOTAL + SZ))
      echo "  有   $(du -sh "$t" 2>/dev/null | cut -f1)	$t" | tee -a "$LOG"
    else
      echo "  缺  	$t   ← 注意：这个路径不存在" | tee -a "$LOG"
    fi
  done
  echo "" | tee -a "$LOG"
  echo "  合计约 $(numfmt --to=iec --suffix=B "$TOTAL" 2>/dev/null || echo "$((TOTAL/1024/1024))MB")（压缩后约 60%）" | tee -a "$LOG"
  echo "  磁盘可用：$(df -h /tmp | awk 'NR==2 {print $4}')" | tee -a "$LOG"
  echo "" | tee -a "$LOG"
  echo "  确认无误后执行：bash scripts/migrate-export.sh" | tee -a "$LOG"
  exit 0
fi

# ---------------------------------------------------------------- 停服务
log "停止 xiaoyu-laile（等 db.js flush 到磁盘）"
systemctl stop xiaoyu-laile
sleep 3

# 无论后面成功失败，都要把服务拉起来
restore_up() {
  log "恢复启动 xiaoyu-laile"
  systemctl start xiaoyu-laile
  sleep 2
  if systemctl is-active --quiet xiaoyu-laile; then
    log "服务已恢复运行"
  else
    log "⚠️ 服务恢复失败！手工执行：systemctl start xiaoyu-laile"
  fi
}
trap restore_up EXIT

# ---------------------------------------------------------------- 打包
cd "$APP_DIR" || { log "找不到 $APP_DIR"; exit 1; }

log "开始打包 → $OUT"

# 组装要打包的路径（都是相对 APP_DIR）
TARGETS=(
  .env
  data/collections      # 78M  全部业务数据
  data/uploads          # 2.3G 用户附件与短视频
  data/doc-images       # 344K 文档配图
  data/geo-cache        # 412K 地理编码缓存（搬了省 API 调用）
  models                # 389M kokoro TTS 模型
  public/docs           # 3.8M 未纳入 git 的产品文档视频
  public/static         # 前端静态资源（含构建产物，保险起见）
)

# 可选：带上最近 2 份本地备份
EXTRA=()
if [ "$WITH_BACKUP" = "1" ]; then
  log "额外带上最近 2 份本地备份"
  mapfile -t LATEST < <(ls -1t backups/xyll-*.tar.gz 2>/dev/null | head -2)
  for f in "${LATEST[@]:-}"; do
    [ -n "$f" ] && EXTRA+=("$f")
  done
fi

# 排除项：可再生成的缓存、体积大的无关内容
EXCLUDES=(
  --exclude='data/uploads/tmp'
  --exclude='data/previews'
  --exclude='data/thumbs'
  --exclude='data/photo-cache'
  --exclude='data/tmp'
  --exclude='data/amap-usage.json'
  --exclude='node_modules'
  --exclude='.git'
  --exclude='backups'
  --exclude='*.log'
)

tar -czf "$OUT" "${EXCLUDES[@]}" "${TARGETS[@]}" "${EXTRA[@]:-}" 2>>"$LOG"

if [ ! -s "$OUT" ]; then
  log "❌ 打包失败，看 $LOG"
  exit 1
fi

SIZE=$(du -h "$OUT" | cut -f1)
log "✅ 打包完成：$OUT（$SIZE）"

# ---------------------------------------------------------------- 附带配置留档
CONF="/tmp/xyll-migrate-${STAMP}-config"
mkdir -p "$CONF"
cp /etc/systemd/system/xiaoyu-laile.service "$CONF/" 2>/dev/null
cp -r /etc/nginx/sites-available "$CONF/nginx-sites-available" 2>/dev/null
cp -r /etc/nginx/sites-enabled "$CONF/nginx-sites-enabled" 2>/dev/null
crontab -l > "$CONF/crontab.txt" 2>/dev/null
tar -czf "${CONF}.tar.gz" -C /tmp "$(basename "$CONF")" 2>/dev/null
log "配置留档：${CONF}.tar.gz（systemd / nginx / crontab）"

# ---------------------------------------------------------------- 结果
cat <<EOF | tee -a "$LOG"

────────────────────────────────────────────────
迁移包已就绪

  数据包：$OUT
  配置包：${CONF}.tar.gz
  大小：  $SIZE

下一步（在新服务器上）：

  # 1) 拉过去（新服务器执行，比从本机中转快）
  scp root@<旧IP>:$OUT /tmp/

  # 2) 解包到 /opt
  cd /opt && tar -xzf /tmp/$(basename "$OUT")

  # 3) 还原环境与服务
  cd /opt/xiaoyu-laile && bash scripts/migrate-import.sh

────────────────────────────────────────────────
EOF

exit 0
