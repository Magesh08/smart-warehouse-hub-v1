<#
.SYNOPSIS
    Stop all boulty-v1 Smart Warehouse services

.DESCRIPTION
    This script stops all services started by start-all.ps1.
    Works for both Docker and local modes (Windows PowerShell 5.1+ compatible).

.PARAMETER Mode
    'docker' - Stop Docker Compose services
    'local'  - Stop local services (PostgreSQL, FastAPI, Vite, Nginx)

.PARAMETER Profile
    Docker compose profile (for docker mode): 'default', 'tools'

.EXAMPLE
    .\stop-all.ps1 -Mode docker
    .\stop-all.ps1 -Mode local
    .\stop-all.ps1 -Mode docker -Profile tools
#>

param(
    [ValidateSet('docker', 'local')]
    [string]$Mode = 'docker',

    [ValidateSet('default', 'tools')]
    [string]$Profile = 'default'
)

$ErrorActionPreference = 'Continue'
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
Set-Location $ScriptDir

$Green = [ConsoleColor]::Green
$Yellow = [ConsoleColor]::Yellow
$Cyan = [ConsoleColor]::Cyan

function Write-Status { param([string]$msg) Write-Host "[$(Get-Date -Format 'HH:mm:ss')] $msg" -ForegroundColor $Cyan }
function Write-Success { param([string]$msg) Write-Host "  [OK] $msg" -ForegroundColor $Green }
function Write-WarningMsg { param([string]$msg) Write-Host "  [WARN] $msg" -ForegroundColor $Yellow }

function Find-PostgresBin {
    $psqlCmd = Get-Command psql -ErrorAction SilentlyContinue
    if ($psqlCmd) {
        return Split-Path -Parent $psqlCmd.Source
    }
    $portableBin = Join-Path $env:USERPROFILE 'postgresql-17\pgsql\bin'
    if (Test-Path (Join-Path $portableBin 'pg_ctl.exe')) {
        return $portableBin
    }
    return $null
}

Write-Host "=======================================================" -ForegroundColor $Cyan
Write-Host "  Stopping boulty-v1 Smart Warehouse Services" -ForegroundColor $Cyan
Write-Host "=======================================================" -ForegroundColor $Cyan
Write-Host "  Mode: $Mode" -ForegroundColor $Yellow
Write-Host ""

if ($Mode -eq 'docker') {
    Write-Status "Stopping Docker Compose services..."

    $composeArgs = @('compose')
    if ($Profile -eq 'tools') { $composeArgs += '--profile', 'tools' }
    $composeArgs += 'down'

    Write-Status "Running: docker $($composeArgs -join ' ')"
    & docker @composeArgs

    Write-Success "All Docker services stopped"

} else {
    Write-Status "Stopping local services..."

    # --- Stop FastAPI ---
    Write-Status "Stopping FastAPI..."
    $fastapiPidFile = "$env:TEMP\boulty_fastapi.pid"
    if (Test-Path $fastapiPidFile) {
        $procId = (Get-Content $fastapiPidFile -ErrorAction SilentlyContinue)
        if ($procId -match '^\d+$') {
            try { Stop-Process -Id ([int]$procId) -Force -ErrorAction Stop; Write-Success "FastAPI stopped (PID: $procId)" }
            catch { Write-WarningMsg "FastAPI process $procId not found" }
        }
        Remove-Item $fastapiPidFile -Force -ErrorAction SilentlyContinue
    }
    Get-CimInstance Win32_Process -Filter "Name = 'python.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -like '*uvicorn*' -and $_.CommandLine -like '*backend.main:app*' } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Write-Success "FastAPI processes stopped"

    # --- Stop Vite Dev Server ---
    Write-Status "Stopping Vite dev server..."
    $vitePidFile = "$env:TEMP\boulty_vite.pid"
    if (Test-Path $vitePidFile) {
        $viteProcId = (Get-Content $vitePidFile -ErrorAction SilentlyContinue)
        if ($viteProcId -match '^\d+$') {
            try {
                & taskkill /PID $viteProcId /T /F 2>$null | Out-Null
                Write-Success "Vite stopped (PID: $viteProcId)"
            } catch {
                Write-WarningMsg "Vite process $viteProcId not found"
            }
        }
        Remove-Item $vitePidFile -Force -ErrorAction SilentlyContinue
    }

    # --- Stop Nginx ---
    $nginxProc = Get-Process -Name nginx -ErrorAction SilentlyContinue
    if ($nginxProc) {
        Write-Status "Stopping Nginx..."
        $tempConf = "$env:TEMP\boulty_nginx.conf"
        if (Test-Path $tempConf) {
            & nginx -c $tempConf -s quit 2>$null
        }
        Get-Process -Name nginx -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
        Write-Success "Nginx processes stopped"
    }

    # --- Stop PostgreSQL ---
    Write-Status "Stopping PostgreSQL..."
    $pgBin = Find-PostgresBin
    $portableData = Join-Path $env:USERPROFILE 'postgresql-17\data'
    $localData = Join-Path $ScriptDir '.pgdata'
    $pgData = if (Test-Path $portableData) { $portableData } elseif (Test-Path $localData) { $localData } else { $null }

    if ($pgBin -and $pgData) {
        $pgCtlExe = Join-Path $pgBin 'pg_ctl.exe'
        & $pgCtlExe -D $pgData stop -m fast 2>$null | Out-Null
        Write-Success "PostgreSQL stopped"
    } else {
        Write-WarningMsg "PostgreSQL data directory not found"
    }

    Write-Host ""
    Write-Host "=======================================================" -ForegroundColor $Green
    Write-Host "  All boulty-v1 services stopped" -ForegroundColor $Green
    Write-Host "=======================================================" -ForegroundColor $Green
}
