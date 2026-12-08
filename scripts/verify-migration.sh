#!/bin/bash
# 小鱼来了 · 迁移验收脚本（在【新服务器】上跑）
#
# 用法：
#   bash scripts/verify-migration.sh                    # 用 .env 里的 SITE_DOMAIN
#   bash scripts/verify-migration.sh xiaoyulaile.icu    # 指定域名
#
# 覆盖 docs/腾讯云迁移方案.md §五 的验收清单，逐项打勾。
# 只读检查，不改任何东西。
#
set -uo pipefail

APP_DIR=/opt/xiaoyu-laile
DOMAIN="${1:-$(grep -E '^SITE_DOMAIN=' "$APP_DIR/.env" 2>/dev/null | cut -d= -f2 | tr -d '[:space:]')}"
DOMAIN="${DOMAIN:-xiaoyulaile.icu}"

PASS=0
FAIL=0
WARN=0

ok()   { PASS=$((PASS+1)); printf '  \033[32m✅\033[0m %s\n' "$1"; }
bad()  { FAIL=$((FAIL+1)); printf '  \033[31m❌\033[0m %s\n' "$1"; }
warn() { WARN=$((WARN+1)); printf '  \033[33m⚠️\033[0m %s\n' "$1"; }
hdr()  { printf '\n\033[1m%s\033[0m\n' "$1"; }

cd "$APP_DIR" 2>/dev/null || { echo "找不到 $APP_DIR"; exit 1; }

hdr "一、服务与进程"

if systemctl is-active --quiet xiaoyu-laile; then
  ok "systemd xiaoyu-laile 运行中"
else
  bad "systemd xiaoyu-laile 未运行 —— journalctl -u xiaoyu-laile -n 50"
fi

if systemctl is-enabled --quiet xiaoyu-laile 2>/dev/null; then
  ok "开机自启已启用"
else
  warn "开机自启未启用：systemctl enable xiaoyu-laile"
fi

CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 http://127.0.0.1:8787/api/health 2>/dev/null)
[ "$CODE" = "200" ] && ok "本机 /api/health 200" || bad "本机 /api/health 返回 $CODE"

# 8787 不应该对公网开放
if ss -lntp 2>/dev/null | grep -q '0.0.0.0:8787'; then
  warn "8787 监听在 0.0.0.0 —— 建议只监听 127.0.0.1，靠反向代理"
else
  ok "8787 未对公网监听"
fi

hdr "二、反向代理与证书"

if systemctl is-active --quiet caddy 2>/dev/null; then
  ok "Caddy 运行中（自动 HTTPS）"
  caddy validate --config /etc/caddy/Caddyfile >/dev/null 2>&1 \
    && ok "Caddyfile 校验通过" || bad "Caddyfile 校验失败"
elif systemctl is-active --quiet nginx 2>/dev/null; then
  ok "nginx 运行中"
  nginx -t >/dev/null 2>&1 && ok "nginx 配置校验通过" || bad "nginx 配置有错"
else
  bad "既没跑 Caddy 也没跑 nginx —— 没有反向代理"
fi

# 本地带 Host 头走一遍
CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 -H "Host: $DOMAIN" http://127.0.0.1/ 2>/dev/null)
case "$CODE" in
  200) ok "反向代理转发正常（HTTP 200）" ;;
  308|301|302) ok "反向代理要求跳 HTTPS（$CODE），正常" ;;
  *) bad "带 Host: $DOMAIN 请求本机返回 $CODE" ;;
esac

# 证书（仅在 443 可连时检查）
if timeout 5 bash -c "echo > /dev/tcp/127.0.0.1/443" 2>/dev/null; then
  EXP=$(echo | timeout 10 openssl s_client -connect "127.0.0.1:443" -servername "$DOMAIN" 2>/dev/null \
        | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)
  if [ -n "$EXP" ]; then
    ok "TLS 证书有效期至：$EXP"
    END=$(date -d "$EXP" +%s 2>/dev/null || echo 0)
    DAYS=$(( (END - $(date +%s)) / 86400 ))
    [ "$DAYS" -lt 20 ] && warn "证书 ${DAYS} 天后过期" || ok "证书还有 $DAYS 天"
  else
    bad "443 端口在本机可连但取不到证书 —— 检查 Caddy 证书签发日志"
  fi
else
  bad "本机 443 未监听 —— 安全组/防火墙放行了吗？Caddy 拿到证书了吗？"
fi

hdr "三、外网可达（从本机请求公网域名）"

CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 12 "https://$DOMAIN/" 2>/dev/null)
[ "$CODE" = "200" ] && ok "https://$DOMAIN/ 200" || bad "https://$DOMAIN/ 返回 ${CODE:-超时}"

SITE=$(curl -s --max-time 12 "https://$DOMAIN/api/site" 2>/dev/null)
echo "$SITE" | grep -q "\"siteDomain\":\"$DOMAIN\"" \
  && ok "/api/site 的 siteDomain = $DOMAIN" \
  || bad "/api/site 的 siteDomain 不是 $DOMAIN —— 检查 .env 的 SITE_DOMAIN"

echo "$SITE" | grep -q '浙ICP备' && ok "备案号已下发到前端" || warn "接口里没有备案号"

hdr "四、页面与接口"

for p in "/" "/api/stats" "/api/taxonomy" "/#/bidding" "/#/geo" "/#/training" "/#/suppliers"; do
  C=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "https://$DOMAIN$p" 2>/dev/null)
  case "$CODE" in
    *) [ "$C" = "200" ] && ok "$p → 200" || bad "$p → $C" ;;
  esac
done

hdr "五、数据完整性"

COLL=$(ls -1 data/collections/*.json 2>/dev/null | wc -l)
[ "$COLL" -ge 40 ] && ok "collections 有 $COLL 个 JSON" || bad "collections 只有 $COLL 个，疑似没搬全"

# JSON 能不能解析
BADJSON=$(python3 - <<'PY' 2>/dev/null
import json, glob
bad = 0
for f in glob.glob('data/collections/*.json'):
    try:
        open(f, encoding='utf-8').read() and json.load(open(f, encoding='utf-8'))
    except Exception:
        bad += 1
print(bad)
PY
)
[ "${BADJSON:-1}" = "0" ] && ok "所有 collections JSON 可解析" || bad "$BADJSON 个 JSON 解析失败"

UP=$(find data/uploads -type f 2>/dev/null | wc -l)
[ "$UP" -ge 2000 ] && ok "uploads 有 $UP 个文件" || bad "uploads 只有 $UP 个文件，疑似没搬全"

# 关键集合条数与迁移前对比（迁移前：listings 2795 / users 361 / files 2164）
check_count() {
  local col=$1 expect=$2
  local n
  n=$(python3 -c "import json;print(len(json.load(open('data/collections/$col.json',encoding='utf-8'))))" 2>/dev/null)
  if [ -z "$n" ]; then bad "$col.json 读不到"; return; fi
  if [ "$n" -ge "$expect" ]; then ok "$col: $n 条（迁移前 $expect）"
  else warn "$col: $n 条，比迁移前的 $expect 少 —— 确认是不是导数据期间的新增量"; fi
}
check_count listings 2795
check_count users 361
check_count files 2164

hdr "六、配置与密钥"

[ -f .env ] && ok ".env 存在" || bad ".env 缺失"
for k in SITE_DOMAIN PUBLIC_BASE_URL WECHAT_APP_ID ICP_NUMBER COS_BUCKET; do
  if grep -q "^$k=" .env 2>/dev/null; then
    V=$(grep "^$k=" .env | cut -d= -f2- | sed 's/\(SECRET\|KEY\|ID\)=.*/***/')
    ok "$k 已配置"
  else
    warn "$k 未配置"
  fi
done

# 微信相关密钥长度是否合理
WL=$(grep '^WECHAT_APP_SECRET=' .env 2>/dev/null | cut -d= -f2 | tr -d '[:space:]' | wc -c)
[ "$WL" -ge 32 ] && ok "WECHAT_APP_SECRET 长度正常" || warn "WECHAT_APP_SECRET 可能不完整（$WL 字符）"

hdr "七、定时任务"

CRON_N=$(crontab -l 2>/dev/null | grep -vc '^#\|^$')
if [ "$CRON_N" -ge 7 ]; then
  ok "定时任务 $CRON_N 条"
  crontab -l 2>/dev/null | grep -v '^#' | sed 's/^/      /'
else
  warn "定时任务只有 $CRON_N 条（迁移前是 7 条）"
  crontab -l 2>/dev/null | grep -v '^#' | sed 's/^/      /'
fi

hdr "八、备份链路"

if [ -f scripts/backup-cos.mjs ]; then
  if grep -q '^COS_SECRET_ID=' .env && grep -q '^COS_SECRET_KEY=' .env; then
    ok "COS 凭据已配置（跑一次验证：node scripts/backup-cos.mjs --latest）"
  else
    warn "COS 凭据未配置，云端备份不可用"
  fi
fi

hdr "九、依赖"

for c in node ffmpeg zip; do
  if command -v "$c" >/dev/null 2>&1; then
    ok "$c 已安装（$(command -v $c)）"
  else
    bad "$c 未安装"
  fi
done
command -v pdftoppm >/dev/null 2>&1 && ok "poppler 已安装" || warn "poppler 未安装（PDF 转图会不可用）"

# 中文字体：短视频生成/封面/公众号图文全靠它。
# 新系统不预装，漏了会报「服务器缺少中文字体，暂时无法生成视频」。
CJK_FONT=""
for f in /usr/share/fonts/truetype/wqy/wqy-zenhei.ttc \
         /usr/share/fonts/truetype/wqy/wqy-microhei.ttc \
         /usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc; do
  [ -f "$f" ] && { CJK_FONT="$f"; break; }
done
if [ -n "$CJK_FONT" ]; then
  ok "中文字体已安装（$(basename "$CJK_FONT")）"
else
  bad "缺中文字体 —— 视频生成会失败：apt install fonts-wqy-zenhei fonts-noto-cjk"
fi

# 能真画出中文才算过（有些字体装了但缺字形）。
# 判据用「有字 vs 无字」两张同尺寸图对比 —— 绝对字节数不可靠，
# 受画布尺寸和字数影响很大（2026-12-08 就因为阈值差 10 字节误报过）。
if [ -n "$CJK_FONT" ] && command -v ffmpeg >/dev/null 2>&1; then
  T=$(mktemp -d)
  BASE="-f lavfi -i color=c=black:s=400x120:d=1 -frames:v 1 -y"
  # shellcheck disable=SC2086
  ffmpeg -hide_banner -loglevel error $BASE "$T/blank.png" 2>/dev/null
  # shellcheck disable=SC2086
  ffmpeg -hide_banner -loglevel error $BASE \
    -vf "drawtext=fontfile=${CJK_FONT}:text=小鱼来了浙江:fontcolor=white:fontsize=40:x=20:y=40" \
    "$T/text.png" 2>/dev/null
  if [ -s "$T/text.png" ] && [ -s "$T/blank.png" ]; then
    B=$(stat -c%s "$T/blank.png"); X=$(stat -c%s "$T/text.png")
    # 有字时 PNG 明显更大（纯色图压得极小）
    if [ "$X" -gt $(( B * 2 )) ] && [ "$X" -gt 1200 ]; then
      ok "ffmpeg 能渲染中文（有字 ${X} B / 无字 ${B} B）"
    else
      bad "ffmpeg 画不出中文字形（有字 ${X} B / 无字 ${B} B，差异太小）"
    fi
  else
    bad "ffmpeg 中文渲染测试失败（没产出图片）"
  fi
  rm -rf "$T"
fi

# fontconfig 兜底：sans-serif:lang=zh 不应解析到不含中文的 DejaVu
FCM=$(fc-match -f "%{file}" "sans-serif:lang=zh" 2>/dev/null || echo "")
case "$FCM" in
  *DejaVu*) warn "fc-match sans-serif:lang=zh 解析到 DejaVu（不含中文），建议加 fontconfig 优先级" ;;
  "") ;; 
  *) ok "fontconfig 中文兜底正常（$(basename "$FCM")）" ;;
esac

hdr "十、磁盘"

AVAIL=$(df -h / | awk 'NR==2 {print $4}')
USED=$(df -h / | awk 'NR==2 {print $5}')
echo "  根分区：已用 $USED，可用 $AVAIL"
AVAIL_GB=$(df --output=avail -BG / | tail -1 | tr -dc '0-9')
[ "${AVAIL_GB:-0}" -ge 20 ] && ok "磁盘余量充足（${AVAIL_GB}G）" || warn "磁盘余量偏少（${AVAIL_GB}G）"

# ================================================================ 汇总
printf '\n────────────────────────────────\n'
printf '  通过 %d   失败 %d   警告 %d\n' "$PASS" "$FAIL" "$WARN"
if [ "$FAIL" -eq 0 ]; then
  printf '  \033[32m可以切 DNS 了\033[0m（切完再跑一次本脚本确认外网可达）\n'
else
  printf '  \033[31m有 %d 项失败，先修完再切 DNS\033[0m\n' "$FAIL"
fi
printf '────────────────────────────────\n'
exit 0
