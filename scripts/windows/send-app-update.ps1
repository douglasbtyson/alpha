# Sends the iPhone app's latest changes as a quick update (no new build or TestFlight).
#
# It always uses Expo's production channel and production environment, so Expo never asks
# "Select an environment". (Apps on Expo SDK 55 or newer ask that on every `eas update`
# unless --environment is given, and eas.json has no setting that answers it for updates.)
#
# Usage, from the troonooz folder:
#   .\scripts\windows\send-app-update.cmd "what changed"
param([string]$Message = 'Update sent from the PC')

$ErrorActionPreference = 'Continue'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path

function Say([string]$message) { Write-Host "[app update] $message" }

# 1. Bring this folder up to date with GitHub, so the update has the latest app changes.
& (Join-Path $PSScriptRoot 'update.ps1')

# 2. Install the app's packages the first time, and again whenever they change.
$mobile = Join-Path $root 'mobile'
Set-Location $mobile
$lock = Join-Path $mobile 'package-lock.json'
$marker = Join-Path $mobile 'node_modules\.troonooz-lock-hash'
$want = (Get-FileHash $lock -Algorithm SHA256).Hash
$have = if (Test-Path $marker) { (Get-Content $marker -Raw).Trim() } else { '' }
if ($want -ne $have) {
    Say 'Installing the app''s packages (this can take a few minutes)...'
    npm.cmd ci --no-audit --no-fund --loglevel=error
    if ($LASTEXITCODE -ne 0) {
        Say 'Installing packages failed. Run "npm.cmd ci" in the mobile folder to see why.'
        exit 1
    }
    Set-Content -Path $marker -Value $want -NoNewline
}

# 3. Send the update.
Say 'Sending the quick update (this takes a minute or two)...'
npx.cmd eas-cli@latest update --channel production --environment production --platform ios --message $Message
if ($LASTEXITCODE -ne 0) {
    Say 'Sending the update failed. The messages above say why.'
    exit 1
}
Say 'Sent. On the iPhone: menu button (three bars, top right) > App updates > Check for updates.'
exit 0
