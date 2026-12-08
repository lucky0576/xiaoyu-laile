<#
.SYNOPSIS
    小鱼来了 · GEO 推广：每日公众号获客文一键生成（供 Windows 计划任务调用）

.DESCRIPTION
    公众号是 GEO 推广平台的获客渠道。这个脚本每天出一篇「数据当钩子」的 GEO 文章：
      1. scripts/mp-geo-article.mjs   取材 + 按角度轮换成文 + 落地页入口
      2. scripts/mp-daily-cover.py    900×383 封面（kicker 用「AI 获客笔记」）
      3. 写概览到 data/mp-geo/run.log，可选推 webhook（飞书 / 企微群机器人）

    角度按日期自动轮换（gap/shelf/selfcheck/logic/cost/chaos/diagnose），
    当天平台没数据也能出稿（退化成纯干货），不会空跑。

.PARAMETER Date
    yyyy-MM-dd，默认北京时间今天。

.PARAMETER Angle
    指定角度，见 node scripts/mp-geo-article.mjs --list-angles

.PARAMETER Webhook
    机器人 webhook 地址，给了就推送。

.PARAMETER WebhookType
    feishu（默认）或 wecom。

.PARAMETER InstallTask
    注册/覆盖「每天 09:30」的计划任务。09:30 而不是 08:00：
    平台采集常常上午才跑，8 点常常还没数据。

.EXAMPLE
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/mp-geo-run.ps1
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/mp-geo-run.ps1 -InstallTask
#>
param(
    [string]$Date = "",
    [string]$Angle = "",
    [string]$Webhook = "",
    [ValidateSet('feishu', 'wecom')][string]$WebhookType = 'feishu',
    [switch]$InstallTask,
    [switch]$Quiet
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$Root = Split-Path $PSScriptRoot -Parent
$LogPath = Join-Path $Root 'data/mp-geo/run.log'
$Kicker = '小鱼来了 · AI 获客笔记'

function Say($m) { if (-not $Quiet) { Write-Host $m } }
function Ok($m) { if (-not $Quiet) { Write-Host "  [OK] $m" -ForegroundColor Green } }
function Warn($m) { if (-not $Quiet) { Write-Host "  [!!] $m" -ForegroundColor Yellow } }
function Fail($m) { Write-Host "  [XX] $m" -ForegroundColor Red }

function Send-Webhook([string]$text) {
    if (-not $Webhook) { return }
    try {
        if ($WebhookType -eq 'wecom') {
            $body = @{ msgtype = 'text'; text = @{ content = $text } } | ConvertTo-Json -Depth 5
        } else {
            $body = @{ msg_type = 'text'; content = @{ text = $text } } | ConvertTo-Json -Depth 5
        }
        $bytes = [System.Text.Encoding]::UTF8.GetBytes($body)
        Invoke-RestMethod -Uri $Webhook -Method Post `
            -ContentType 'application/json; charset=utf-8' -Body $bytes -TimeoutSec 20 | Out-Null
        Ok '已推送 webhook'
    } catch {
        Warn "webhook 推送失败：$($_.Exception.Message)"
    }
}

# ---------- 运行时 ----------
$DepsNode = Join-Path $env:USERPROFILE '.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
$DepsPy = Join-Path $env:USERPROFILE '.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe'

function Resolve-Tool([string]$preferred, [string]$name) {
    if ($preferred -and (Test-Path $preferred)) { return $preferred }
    $cmd = Get-Command $name -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    return ''
}

$Node = Resolve-Tool $DepsNode 'node'
$Py = Resolve-Tool $DepsPy 'python'
if (-not $Node) { Fail '找不到 node'; exit 1 }

if (-not $Date) { $Date = [DateTime]::UtcNow.AddHours(8).ToString('yyyy-MM-dd') }

# ---------- 注册计划任务 ----------
if ($InstallTask) {
    $self = $MyInvocation.MyCommand.Path
    $taskName = 'XYLL-GeoDaily'
    Say "注册计划任务 $taskName（每天 09:30，错过则开机后补跑）"
    try {
        $argLine = "-NoProfile -ExecutionPolicy Bypass -File `"$self`""
        if ($Webhook) { $argLine += " -Webhook `"$Webhook`" -WebhookType $WebhookType" }
        $act = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $argLine
        $trg = New-ScheduledTaskTrigger -Daily -At '09:30'
        $set = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
        Register-ScheduledTask -TaskName $taskName -Action $act -Trigger $trg -Settings $set `
            -Description '小鱼来了：每天 09:30 生成 GEO 推广公众号获客文' -Force | Out-Null
        Ok '计划任务已注册'
        Say "  查看：schtasks /Query /TN $taskName /V /FO LIST"
        Say "  删除：schtasks /Delete /TN $taskName /F"
    } catch {
        Fail "注册失败：$($_.Exception.Message)"
        Say '  （普通用户任务通常不用管理员；报拒绝访问就用完整权限的 shell 重跑）'
    }
    Say ''
}

Set-Location $Root

# ---------- 1. 出稿 ----------
Say "[$Date] 1/3 取材 + 成文…"
$prevEap = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
$buildArgs = @('scripts/mp-geo-article.mjs', "--date=$Date")
if ($Angle) { $buildArgs += "--angle=$Angle" }
$buildOut = & $Node @buildArgs 2>&1
$buildCode = $LASTEXITCODE
$ErrorActionPreference = $prevEap
$buildText = ($buildOut | Out-String).Trim()

if ($buildCode -ne 0) {
    Fail "出稿失败（exit $buildCode）"
    Write-Host $buildText
    Add-Content -Path $LogPath -Value "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] 出稿失败 exit=$buildCode`n$buildText" -Encoding UTF8
    if ($Webhook) { Send-Webhook "[$Date] GEO 公众号文章生成失败（exit $buildCode）" }
    exit 1
}

$OutDir = Join-Path $Root "data/mp-geo/$Date"
if (-not (Test-Path (Join-Path $OutDir 'article.json'))) {
    Fail "没生成 article.json：$OutDir"
    exit 1
}
Ok "出稿完成：$OutDir"

# ---------- 2. 封面 ----------
Say '2/3 生成封面…'
if ($Py) {
    & $Py '-X' 'utf8' 'scripts/mp-daily-cover.py' '--date-dir' $OutDir '--kicker' $Kicker | Out-Null
    if ($LASTEXITCODE -eq 0 -and (Test-Path (Join-Path $OutDir 'cover.png'))) {
        Ok '封面完成 cover.png（900×383）'
    } else {
        Warn '封面生成失败（缺 Pillow？），文章可用但需手动配图'
    }
} else {
    Warn '没找到 python，跳过封面'
}

# ---------- 3. 汇总 ----------
Say '3/3 汇总…'
$article = Get-Content (Join-Path $OutDir 'article.json') -Raw -Encoding UTF8 | ConvertFrom-Json

$msg = @"
【小鱼来了·GEO 获客文·$Date】
角度：$($article.angleName)（$($article.angle)）
标题：$($article.title)
摘要：$($article.digest)
产物：data/mp-geo/$Date/（article.paste.html + cover.png）
阅读原文：$($article.content_source_url)
下一步：浏览器打开 article.paste.html → 复制 → 公众号粘贴 → 传 cover.png → 原文链接填上面那个
"@

Add-Content -Path $LogPath -Value "`n[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $Date`n$msg" -Encoding UTF8
Ok '已写入 data/mp-geo/run.log'
Say ''
Say $msg

if ($Webhook) { Send-Webhook $msg }
