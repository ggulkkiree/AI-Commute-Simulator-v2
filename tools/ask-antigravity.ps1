# Antigravity(Gemini)에게 검토를 받는 도우미 스크립트
# 사용법:
#   powershell -ExecutionPolicy Bypass -File tools/ask-antigravity.ps1 -PromptFile <질문.md> -OutFile <답변.md> [-Model gemini-4-neon-high]
# - 질문 파일 내용을 UTF-8 그대로 stdin으로 넘긴다 (명령줄 인자로 넘기면 한국어·따옴표가 깨짐).
# - plan 모드(읽기 전용)로 실행하고, 도구를 쓰지 말라고 안내한다. 검토에 필요한 내용(diff 등)은 질문 파일에 직접 넣는다.
param(
  [Parameter(Mandatory = $true)][string]$PromptFile,
  [Parameter(Mandatory = $true)][string]$OutFile,
  [string]$Model = 'gemini-4-neon-high',
  [int]$TimeoutSeconds = 900
)

$ErrorActionPreference = 'Stop'
$agy = Join-Path $env:LOCALAPPDATA 'agy\bin\agy.exe'
if (-not (Test-Path $agy)) { throw "agy.exe not found at $agy" }

$OutputEncoding = New-Object System.Text.UTF8Encoding $false
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$header = "도구나 셸 명령은 쓰지 말고, 아래 내용만 보고 답하세요. 답은 한국어 Markdown으로 쓰세요.`n`n"
$body = Get-Content $PromptFile -Raw -Encoding UTF8

$outDir = Split-Path $OutFile -Parent
if ($outDir -and -not (Test-Path $outDir)) { New-Item -ItemType Directory -Force $outDir | Out-Null }

($header + $body) | & $agy --model $Model --mode plan --output-format text --print-timeout "$($TimeoutSeconds)s" |
  Out-File -Encoding utf8 $OutFile

$len = (Get-Item $OutFile).Length
if ($len -lt 20) { Write-Error "Antigravity returned an empty answer (see $OutFile)"; exit 1 }
"saved: $OutFile ($len bytes)"
