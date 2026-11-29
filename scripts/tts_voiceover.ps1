# Generate Chinese TTS voiceover WAV files via the WinRT speech API.
#
# Why not System.Speech: the installed Chinese voice (Microsoft Huihui Desktop)
# ships as a OneCore engine (MSTTSEngine_OneCore.dll). Classic SAPI cannot load
# it, so SpeechSynthesizer.Speak() fails with "no voice installed".
# Windows.Media.SpeechSynthesis talks to the OneCore voice stack directly.
#
# Source is pure ASCII; Chinese narration lives in UTF-8 .txt files.

$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Runtime.WindowsRuntime

# --- WinRT async helper -------------------------------------------------
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]

function Await($op, [Type]$resultType) {
    $m = $asTaskGeneric.MakeGenericMethod($resultType)
    $task = $m.Invoke($null, @($op))
    $task.Wait(-1) | Out-Null
    return $task.Result
}

# --- Load WinRT types (order matters) -----------------------------------
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media, ContentType = WindowsRuntime]
$null = [Windows.Media.SpeechSynthesis.SpeechSynthesisStream, Windows.Media, ContentType = WindowsRuntime]

$root = Split-Path -Parent $PSScriptRoot
$narrationDir = Join-Path $root 'data-video\narration'
$audioDir = Join-Path $root 'data-video\audio'

if (-not (Test-Path $narrationDir)) {
    Write-Error "narration dir not found: $narrationDir"
    exit 1
}
New-Item -ItemType Directory -Force -Path $audioDir | Out-Null

$synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer

$allVoices = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices
Write-Output ("voices on this machine:")
foreach ($v in $allVoices) {
    Write-Output ("  - " + $v.DisplayName + "  [" + $v.Language + "]")
}

$zh = $allVoices | Where-Object { $_.Language -like 'zh-CN*' } | Select-Object -First 1
if (-not $zh) {
    $zh = $allVoices | Where-Object { $_.Language -like 'zh*' } | Select-Object -First 1
}
if (-not $zh) {
    Write-Error 'no Chinese voice available'
    exit 1
}
$synth.Voice = $zh
Write-Output ("using voice: " + $zh.DisplayName + " [" + $zh.Language + "]")
Write-Output ''

$files = Get-ChildItem -Path $narrationDir -Filter '*.txt' | Sort-Object Name
if ($files.Count -eq 0) {
    Write-Error 'no narration .txt files found'
    exit 1
}

foreach ($f in $files) {
    $text = (Get-Content -Path $f.FullName -Encoding UTF8 -Raw).Trim()
    if ([string]::IsNullOrWhiteSpace($text)) {
        Write-Output ("  SKIP " + $f.BaseName)
        continue
    }
    $out = Join-Path $audioDir ($f.BaseName + '.wav')

    $stream = Await ($synth.SynthesizeTextToStreamAsync($text)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
    $size = [uint32]$stream.Size
    $reader = New-Object Windows.Storage.Streams.DataReader($stream)
    $null = Await ($reader.LoadAsync($size)) ([uint32])
    $buffer = New-Object byte[] $size
    $reader.ReadBytes($buffer)
    $reader.Dispose()
    $stream.Dispose()

    [System.IO.File]::WriteAllBytes($out, $buffer)
    Write-Output ("  " + $f.BaseName + "  " + $text.Length + " chars  ->  " + $buffer.Length + " bytes")
}

Write-Output ''
Write-Output 'done'
