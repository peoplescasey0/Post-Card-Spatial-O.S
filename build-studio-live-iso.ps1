<#
.SYNOPSIS
    Builds the self-contained Post Card 3D Spatial Studio Live ISO (Linux + KVM + QEMU + Chromium Kiosk).
.DESCRIPTION
    Creates target\postcard-studio-live.iso via WSL 2 so you can boot the full 3D Studio
    and run guest VMs off a USB drive with zero host OS, WSL, or QEMU dependencies.
#>
[CmdletBinding()]
param(
    [switch]$IncludeMasterImages
)

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
if (-not $root) { $root = Get-Location }

Write-Host "[1/2] Ensuring Spatial Studio UI (workspace-prototype/dist) is built..." -ForegroundColor Yellow
Push-Location (Join-Path $root "workspace-prototype")
try {
    & npm run build
    if ($LASTEXITCODE -ne 0) { throw "workspace-prototype build failed" }
} finally {
    Pop-Location
}

Write-Host "[2/2] Building self-contained Linux Live ISO via WSL..." -ForegroundColor Yellow
$inc = if ($IncludeMasterImages) { "1" } else { "0" }
& wsl bash -c "sed -i 's/\r$//' /mnt/g/micro-host/scripts/create_studio_live_iso.sh && INCLUDE_IMAGES=$inc bash /mnt/g/micro-host/scripts/create_studio_live_iso.sh"
if ($LASTEXITCODE -ne 0) {
    throw "Studio Live ISO build failed. See output above."
}
