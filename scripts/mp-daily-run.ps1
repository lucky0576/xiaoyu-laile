<#
.SYNOPSIS
    小鱼来了 · 每日速览 → 公众号图文：一键生成（供 Windows 计划任务调用）

.DESCRIPTION
    做四件事：
      1. 调 scripts/mp-daily-build.mjs 出稿到 data/mp/<日期>/
      2. 调 scripts/mp-daily-cover.py 出 900×383 封面
      3. 把当天概览追加到 data/mp/run.log
      4. 可选：把概览推到一个 webhook（飞书 / 企业微信 / 自定义）

    幂等：同一天重复跑只覆盖文件，不会产生重复文章。

.PARAMETER Date
    要生成的日期（yyyy-MM-dd），默认北京时间今天。

.PARAMETER Webhook
    机器人 webhook 地址。给了就推，不给只落盘。

.PARAMETER WebhookType
    feishu（默认）或 wecom，两者 payload 结构不同。

.PARAMETER InstallTask
    注册「每天 08:00」的 Windows 计划任务，注册完立刻跑一次验证。

.EXAMPLE
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/mp-daily-run.ps1

.EXAMPLE
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/mp-daily-run.ps1 -InstallTask
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/mp-daily-run.ps1 -Webhook "https://open.feishu.cn/open-apis/bot/v2/hook/xxx"
#>
param(
    [string]$Date = "",
    [string]$Webhook = "",
    [ValidateSet('feishu', 'wecom')][string]$WebhookType = 'feishu',
    [switch]$InstallTask,
    [switch]$Quiet
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$Root = Split-Path $PSScriptRoot -Parent
$LogPath = Join-Path $Root 'data/mp/run.log'

function Say($m) { if (-not $Quiet) { Write-Host $m } }
function Ok($m) { if (-not $Quiet) { Write-Host "  [OK] $m" -ForegroundColor Green } }
function Warn($m) { if (-not $Quiet) { Write-Host "  [!!] $m" -ForegroundColor Yellow } }
function Fail($m) { Write-Host "  [XX] $m" -ForegroundColor Red }

# 飞书自定义机器人 / 企业微信群机器人，两家 payload 不一样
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

# ---------- 定位运行时（优先用 DSH 自带的，服务器/新机也能跑） ----------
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
if (-not $Node) { Fail '找不到 node（DSH 运行时装了吗？）'; exit 1 }

if (-not $Date) {
    $Date = [DateTime]::UtcNow.AddHours(8).ToString('yyyy-MM-dd')
}

# ---------- 注册计划任务 ----------
if ($InstallTask) {
    $self = $MyInvocation.MyCommand.Path
    $taskName = 'XYLL-MpDaily'
    Say "注册计划任务 $taskName（每天 08:00，错过则开机后补跑）"
    try {
        $arg = "-NoProfile -ExecutionPolicy Bypass -File `"$self`""
        if ($Webhook) { $arg += " -Webhook `"$Webhook`" -WebhookType $WebhookType" }
        $act = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $arg -WorkingDirectory $Root
        $trg = New-ScheduledTaskTrigger -Daily -At '08:00'
        $set = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
        Register-ScheduledTask -TaskName $taskName -Action $act -Trigger $trg -Settings $set `
            -Description '小鱼来了：每天 08:00 生成当日公众号速览图文（头条+城市速览）' -Force | Out-Null
        Ok '计划任务已注册'
        Say "  查看：schtasks /Query /TN $taskName /V /FO LIST"
        Say "  删除：schtasks /Delete /TN $taskName /F"
    } catch {
        Fail "注册失败：$($_.Exception.Message)"
        Say '  （普通用户任务通常不用管理员；若报拒绝访问，请用管理员 PowerShell 重跑）'
    }
    Say ''
    # 注册后继续往下跑一次，方便马上验证产物
}

Set-Location $Root

# ---------- 1. 出稿 ----------
Say "[$Date] 1/3 取材 + 成文…"
# 注意：$ErrorActionPreference=Stop 时，原生命令往 stderr 写一行（哪怕是正常提示）
# 会被 PowerShell 当成 NativeCommandError 抛出来直接中断，所以这一段先放宽
$prevEap = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
$buildOut = & $Node 'scripts/mp-daily-build.mjs' "--date=$Date" 2>&1
$buildCode = $LASTEXITCODE
$ErrorActionPreference = $prevEap
$buildText = ($buildOut | Out-String).Trim()

if ($buildCode -eq 2) {
    $msg = "[$Date] 小鱼来了今天没有新增已发布信息，公众号文章未生成。"
    Warn $msg
    Add-Content -Path $LogPath -Value "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $msg" -Encoding UTF8
    if ($Webhook) { Send-Webhook $msg }
    exit 0
}
if ($buildCode -ne 0) {
    Fail "出稿失败（exit $buildCode）"
    Write-Host $buildText
    Add-Content -Path $LogPath -Value "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] 出稿失败 exit=$buildCode`n$buildText" -Encoding UTF8
    if ($Webhook) { Send-Webhook "[$Date] 公众号速览生成失败（exit $buildCode），见 data/mp/run.log" }
    exit 1
}
$OutDir = Join-Path $Root "data/mp/$Date"
if (-not (Test-Path (Join-Path $OutDir 'article.json'))) {
    Fail "没生成 article.json：$OutDir"
    exit 1
}
Ok "出稿完成：$OutDir"

# ---------- 2. 封面 ----------
Say '2/3 生成封面…'
if ($Py) {
    & $Py '-X' 'utf8' 'scripts/mp-daily-cover.py' '--date-dir' $OutDir | Out-Null
    if ($LASTEXITCODE -eq 0 -and (Test-Path (Join-Path $OutDir 'cover.png'))) {
        Ok '封面完成 cover.png（900×383）'
    } else {
        Warn '封面生成失败，文章可用但需要手动配封面'
    }
} else {
    Warn '没找到 python，跳过封面'
}

# ---------- 3. 概览 + 通知 ----------
Say '3/3 汇总…'
$summaryPath = Join-Path $OutDir 'summary.md'
$summary = if (Test-Path $summaryPath) { Get-Content $summaryPath -Raw -Encoding UTF8 } else { '' }
$article = Get-Content (Join-Path $OutDir 'article.json') -Raw -Encoding UTF8 | ConvertFrom-Json

$msg = @"
【小鱼来了·$Date 公众号速览】
标题：$($article.title)
$($article.digest)
产物：data/mp/$Date/（article.paste.html + cover.png）
下一步：浏览器打开 article.paste.html → 复制 → 公众号编辑器粘贴 → 传 cover.png → 原文链接 $($article.content_source_url)
"@

Add-Content -Path $LogPath -Value "`n[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $Date`n$msg" -Encoding UTF8
Ok '已写入 data/mp/run.log'
Say ''
Say $msg

if ($Webhook) {
    Send-Webhook $msg
}
