# JARVIS installer for Windows 11.  Normally started by double-clicking install.bat
# (or:  powershell -ExecutionPolicy Bypass -File .\install.ps1 )
# NOTE: keep this file ASCII-only (Windows PowerShell 5.1 mangles UTF-8 without BOM).

$ErrorActionPreference = 'Stop'
Set-Location -Path $PSScriptRoot

function Step($text) { Write-Host ""; Write-Host "=== $text ===" -ForegroundColor Cyan }
function Warn($text) { Write-Host "[!] $text" -ForegroundColor Yellow }
function Fail($text) { Write-Host ""; Write-Host "[X] $text" -ForegroundColor Red; exit 1 }

Step '1/5  Checking Python 3.11 (64-bit)'
$havePy = $false
try { & py -3.11 --version *> $null; if ($LASTEXITCODE -eq 0) { $havePy = $true } } catch { }
if (-not $havePy) {
    Fail "Python 3.11 was not found. Install it from https://www.python.org/downloads/ (tick 'Add python.exe to PATH'), then run install.bat again."
}
& py -3.11 --version

if ($PSScriptRoot -like '*OneDrive*') {
    Warn 'This folder is inside OneDrive. The .venv folder (thousands of files) and your .env (API key) would be synced to the cloud.'
    Warn 'Recommended: move the whole JARVIS_v1 folder to C:\JARVIS and run install.bat again from there.'
}

Step '2/5  Creating the virtual environment (.venv)'
if (-not (Test-Path '.venv\Scripts\python.exe')) { & py -3.11 -m venv .venv }
$venvPy = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path $venvPy)) { Fail 'Could not create .venv' }

Step '3/5  Installing libraries (a few minutes the first time)'
& $venvPy -m pip install --upgrade pip
if ($LASTEXITCODE -ne 0) { Fail 'pip upgrade failed. Check your internet connection.' }
& $venvPy -m pip install -r requirements.txt
if ($LASTEXITCODE -ne 0) { Fail 'Library installation failed. Read the red error above and send it to Claude.' }
& $venvPy -m pip freeze | Out-File -Encoding ascii requirements.lock.txt

Step '4/5  Settings file (.env)'
if (-not (Test-Path '.env')) {
    Copy-Item '.env.example' '.env'
    Write-Host 'Created .env from .env.example (edit it only if you want the cloud AI).'
} else {
    Write-Host '.env already exists - left unchanged.'
}

Step '5/5  Checking everything (python -m jarvis.doctor)'
& $venvPy -m jarvis.doctor

Write-Host ""
Write-Host "Done. Start JARVIS with run.bat" -ForegroundColor Green
Write-Host "If the doctor says Ollama or the model is missing, install Ollama from https://ollama.com and run:  ollama pull qwen2.5:3b"
