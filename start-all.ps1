<#
.SYNOPSIS
    Start all boulty-v1 Smart Warehouse services (PostgreSQL, FastAPI, Frontend, Nginx/Vite)

.DESCRIPTION
    This script starts all required services for the Smart Warehouse Hub application.
    Supports both Docker-based and local development modes (Windows PowerShell 5.1+ compatible).

.PARAMETER Mode
    'docker' - Use Docker Compose (recommended for production-like environment)
    'local'  - Run services locally without Docker (PostgreSQL, Python, Node.js, and Nginx or Vite)

.PARAMETER Profile
    Docker compose profile to use: 'default', 'tools' (includes pgAdmin, Redis)

.EXAMPLE
    .\start-all.ps1 -Mode docker
    .\start-all.ps1 -Mode local
    .\start-all.ps1 -Mode local -NoBrowser
#>

param(
    [ValidateSet('docker', 'local')]
    [string]$Mode = 'docker',

    [ValidateSet('default', 'tools')]
    [string]$Profile = 'default',

    [switch]$Build,
    [switch]$Detach,
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
Set-Location $ScriptDir

$Green = [ConsoleColor]::Green
$Yellow = [ConsoleColor]::Yellow
$Red = [ConsoleColor]::Red
$Cyan = [ConsoleColor]::Cyan
$Gray = [ConsoleColor]::Gray

function Write-Status { param([string]$msg) Write-Host "[$(Get-Date -Format 'HH:mm:ss')] $msg" -ForegroundColor $Cyan }
function Write-Success { param([string]$msg) Write-Host "  [OK] $msg" -ForegroundColor $Green }
function Write-WarningMsg { param([string]$msg) Write-Host "  [WARN] $msg" -ForegroundColor $Yellow }
function Write-ErrorMsg { param([string]$msg) Write-Host "  [ERR] $msg" -ForegroundColor $Red }

function Get-EnvOrDefault {
    param([string]$Name, [string]$Default)
    $val = [Environment]::GetEnvironmentVariable($Name, 'Process')
    if ([string]::IsNullOrEmpty($val)) { return $Default }
    return $val
}

function Check-Command {
    param([string]$cmd, [string]$name)
    $found = Get-Command $cmd -ErrorAction SilentlyContinue
    if ($found) {
        Write-Success "$name found: $($found.Source)"
        return $true
    }
    Write-ErrorMsg "$name not found in PATH"
    return $false
}

function Load-Env {
    $envPath = Join-Path $ScriptDir 'env\.env'
    if (Test-Path $envPath) {
        Write-Status "Loading environment from env\.env..."
        foreach ($line in (Get-Content $envPath)) {
            if ($line -match '^\s*#') { continue }
            if ($line -match '^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$') {
                $key = $matches[1]
                $value = $matches[2].Trim().Trim('"', "'")
                if (-not [string]::IsNullOrEmpty($value)) {
                    [Environment]::SetEnvironmentVariable($key, $value, 'Process')
                }
            }
        }
        Write-Success "Environment loaded"
    } else {
        Write-ErrorMsg "env\.env not found! Copy env\.env.example to env\.env"
        exit 1
    }
}

function Find-PostgresBin {
    $psqlCmd = Get-Command psql -ErrorAction SilentlyContinue
    if ($psqlCmd) {
        return Split-Path -Parent $psqlCmd.Source
    }
    $portableBin = Join-Path $env:USERPROFILE 'postgresql-17\pgsql\bin'
    if (Test-Path (Join-Path $portableBin 'psql.exe')) {
        return $portableBin
    }
    $programFiles = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1
    if ($programFiles) {
        return Split-Path -Parent $programFiles.FullName
    }
    return $null
}

# ===============================================================
# DOCKER MODE
# ===============================================================

function Start-DockerMode {
    Write-Status "Starting services via Docker Compose..."

    if (-not (Check-Command 'docker' 'Docker')) { exit 1 }

    $composeFile = Join-Path $ScriptDir 'docker-compose.yml'
    if (-not (Test-Path $composeFile)) {
        Write-ErrorMsg "docker-compose.yml not found at $composeFile"
        exit 1
    }

    $composeArgs = @('compose')
    if ($Profile -eq 'tools') { $composeArgs += '--profile', 'tools' }
    $composeArgs += 'up'
    if ($Build) { $composeArgs += '--build' }
    if ($Detach) { $composeArgs += '-d' }

    Write-Status "Running: docker $($composeArgs -join ' ')"
    & docker @composeArgs

    if ($Detach -and -not $NoBrowser) {
        Start-Sleep -Seconds 5
        $nginxPort = Get-EnvOrDefault 'NGINX_PORT' '8080'
        Write-Status "Opening browser at http://localhost:$nginxPort/smartwarehousedata/"
        Start-Process "http://localhost:$nginxPort/smartwarehousedata/"
    }
}

# ===============================================================
# LOCAL MODE (No Docker)
# ===============================================================

function Start-LocalMode {
    Write-Status "Starting services locally (no Docker)..."
    Load-Env

    # Check prerequisites
    $allOk = $true
    if (-not (Check-Command 'python' 'Python')) { $allOk = $false }
    if (-not (Check-Command 'node' 'Node.js')) { $allOk = $false }
    if (-not (Check-Command 'npm' 'npm')) { $allOk = $false }

    $pgBin = Find-PostgresBin
    if ($pgBin) {
        Write-Success "PostgreSQL found: $pgBin"
    } else {
        Write-ErrorMsg "PostgreSQL (psql) not found in PATH or $env:USERPROFILE\postgresql-17\pgsql\bin"
        $allOk = $false
    }

    $hasNginx = $null -ne (Get-Command nginx -ErrorAction SilentlyContinue)
    if ($hasNginx) {
        Write-Success "Nginx found: $((Get-Command nginx).Source)"
    } else {
        Write-WarningMsg "Nginx not found in PATH - will use Vite dev server for the React frontend"
    }

    if (-not $allOk) {
        Write-ErrorMsg "Missing prerequisites. Install them or use -Mode docker"
        exit 1
    }

    # --- Python venv ---
    $venvPath = Join-Path $ScriptDir '.venv'
    $venvPython = Join-Path $venvPath 'Scripts\python.exe'
    $venvPip = Join-Path $venvPath 'Scripts\pip.exe'
    $venvAlembic = Join-Path $venvPath 'Scripts\alembic.exe'

    if (-not (Test-Path $venvPython)) {
        Write-Status "Creating Python virtual environment..."
        & python -m venv $venvPath
    }
    Write-Status "Ensuring Python dependencies..."
    & $venvPip install --disable-pip-version-check -q -r (Join-Path $ScriptDir 'requirements.txt')
    Write-Success "Python deps ready"

    # --- PostgreSQL ---
    Write-Status "Checking PostgreSQL..."
    $pgPort = Get-EnvOrDefault 'POSTGRES_PORT' '5432'
    $pgUser = Get-EnvOrDefault 'POSTGRES_USER' 'boulty'
    $pgDb = Get-EnvOrDefault 'POSTGRES_DB' 'boulty_db'
    $pgPassword = Get-EnvOrDefault 'POSTGRES_PASSWORD' 'changeme123'

    $portableData = Join-Path $env:USERPROFILE 'postgresql-17\data'
    $localData = Join-Path $ScriptDir '.pgdata'
    if (Test-Path $portableData) {
        $pgData = $portableData
    } else {
        $pgData = $localData
    }

    $initdbExe = Join-Path $pgBin 'initdb.exe'
    $pgCtlExe = Join-Path $pgBin 'pg_ctl.exe'
    $psqlExe = Join-Path $pgBin 'psql.exe'

    if (-not (Test-Path $pgData)) {
        Write-Status "Initializing PostgreSQL data directory at $pgData..."
        & $initdbExe -D $pgData -U postgres -A trust -E UTF8
    }

    $pgRunning = $false
    try {
        $tcp = New-Object System.Net.Sockets.TcpClient
        $tcp.Connect('127.0.0.1', [int]$pgPort)
        $tcp.Close()
        $pgRunning = $true
    } catch {
        $pgRunning = $false
    }

    if (-not $pgRunning) {
        Write-Status "Starting PostgreSQL on port $pgPort..."
        $pgLogFile = "$env:TEMP\boulty_pg.log"
        $postgresExe = Join-Path $pgBin 'postgres.exe'
        Start-Process -FilePath $postgresExe -ArgumentList '-D', $pgData, '-p', $pgPort `
            -RedirectStandardOutput $pgLogFile -RedirectStandardError "$env:TEMP\boulty_pg.err.log" -WindowStyle Hidden
        for ($i = 0; $i -lt 20; $i++) {
            Start-Sleep -Milliseconds 500
            try {
                $tcp = New-Object System.Net.Sockets.TcpClient
                $tcp.Connect('127.0.0.1', [int]$pgPort)
                $tcp.Close()
                break
            } catch { }
        }
    }
    Write-Success "PostgreSQL running on port $pgPort"

    # Ensure role & database exist
    $env:PGPASSWORD = $pgPassword
    $prevEAP = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $roleExists = & $psqlExe -U postgres -p $pgPort -tAc "SELECT 1 FROM pg_roles WHERE rolname='$pgUser';" 2>$null
    if ($roleExists -ne '1') {
        & $psqlExe -U postgres -p $pgPort -c "CREATE USER $pgUser WITH SUPERUSER PASSWORD '$pgPassword';" 2>$null | Out-Null
    }
    $dbExists = & $psqlExe -U postgres -p $pgPort -tAc "SELECT 1 FROM pg_database WHERE datname='$pgDb';" 2>$null
    if ($dbExists -ne '1') {
        & $psqlExe -U postgres -p $pgPort -c "CREATE DATABASE $pgDb OWNER $pgUser;" 2>$null | Out-Null
    }
    $ErrorActionPreference = $prevEAP

    Write-Status "Running Alembic migrations..."
    & $venvPython -m alembic upgrade head
    Write-Success "Migrations applied"

    # --- FastAPI Backend ---
    $fastapiPort = Get-EnvOrDefault 'FASTAPI_PORT' '8000'
    $fastapiHost = Get-EnvOrDefault 'FASTAPI_HOST' '0.0.0.0'
    $logLevel = Get-EnvOrDefault 'LOG_LEVEL' 'info'
    Write-Status "Starting FastAPI backend on port $fastapiPort..."

    $fastapiPidFile = "$env:TEMP\boulty_fastapi.pid"
    if (Test-Path $fastapiPidFile) {
        $oldPid = (Get-Content $fastapiPidFile -ErrorAction SilentlyContinue)
        if ($oldPid -match '^\d+$') {
            Stop-Process -Id ([int]$oldPid) -Force -ErrorAction SilentlyContinue
        }
    }

    $env:PYTHONPATH = $ScriptDir
    $fastapiLog = "$env:TEMP\boulty_fastapi.log"
    $fastapiErrLog = "$env:TEMP\boulty_fastapi.err.log"
    $uvicornCmd = "import asyncio, sys, uvicorn; sys.platform == 'win32' and asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy()); uvicorn.run('backend.main:app', host='$fastapiHost', port=$fastapiPort, log_level='$logLevel')"
    $fastapiProc = Start-Process -FilePath $venvPython `
        -ArgumentList '-c', "`"$uvicornCmd`"" `
        -WorkingDirectory $ScriptDir `
        -RedirectStandardOutput $fastapiLog -RedirectStandardError $fastapiErrLog -PassThru -WindowStyle Hidden
    $fastapiProc.Id | Out-File $fastapiPidFile -Encoding ascii
    Write-Success "FastAPI started (PID: $($fastapiProc.Id))"
    Start-Sleep -Seconds 2

    # --- Frontend (Nginx or Vite Dev Server) ---
    $frontendDir = Join-Path $ScriptDir 'frontend\smart-warehouse-hub'
    if (-not (Test-Path (Join-Path $frontendDir 'node_modules'))) {
        Write-Status "Installing npm dependencies..."
        Push-Location $frontendDir
        & npm install --silent
        Pop-Location
    }

    if ($hasNginx) {
        Write-Status "Building React frontend..."
        Push-Location $frontendDir
        & npm run build --silent
        Pop-Location
        Write-Success "Frontend built -> dist/"

        $nginxPort = Get-EnvOrDefault 'NGINX_PORT' '8080'
        Write-Status "Starting Nginx on port $nginxPort..."
        $nginxConf = Join-Path $ScriptDir 'nginx\nginx.conf'
        $tempConf = "$env:TEMP\boulty_nginx.conf"

        $frontendPath = Join-Path $ScriptDir 'frontend'
        (Get-Content $nginxConf) -replace 'FRONTEND_PATH', $frontendPath.Replace('\', '/') | Set-Content $tempConf

        Get-Process -Name nginx -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 1
        & nginx -c $tempConf
        Write-Success "Nginx started on port $nginxPort"
        $appUrl = "http://localhost:$nginxPort/smartwarehousedata/"
    } else {
        Write-Status "Starting Vite frontend dev server..."
        $vitePidFile = "$env:TEMP\boulty_vite.pid"
        if (Test-Path $vitePidFile) {
            $oldVitePid = (Get-Content $vitePidFile -ErrorAction SilentlyContinue)
            if ($oldVitePid -match '^\d+$') {
                if (Get-Process -Id ([int]$oldVitePid) -ErrorAction SilentlyContinue) {
                    Start-Process -FilePath 'taskkill.exe' -ArgumentList '/PID', $oldVitePid, '/T', '/F' -Wait -WindowStyle Hidden -ErrorAction SilentlyContinue
                }
            }
        }
        $viteLog = "$env:TEMP\boulty_vite.log"
        $viteErrLog = "$env:TEMP\boulty_vite.err.log"
        $viteProc = Start-Process -FilePath 'cmd.exe' `
            -ArgumentList '/c', 'npm run dev' `
            -WorkingDirectory $frontendDir `
            -RedirectStandardOutput $viteLog -RedirectStandardError $viteErrLog -PassThru -WindowStyle Hidden
        $viteProc.Id | Out-File $vitePidFile -Encoding ascii
        Write-Success "Vite dev server started (PID: $($viteProc.Id))"
        $appUrl = "http://localhost:8080/"
    }

    # --- Summary ---
    Write-Host ""
    Write-Host "=======================================================" -ForegroundColor $Green
    Write-Host "  boulty-v1 Smart Warehouse is running!" -ForegroundColor $Green
    Write-Host "=======================================================" -ForegroundColor $Green
    Write-Host "  Frontend             -> $appUrl"
    Write-Host "  FastAPI (API)        -> http://localhost:$fastapiPort"
    Write-Host "  API Docs (Swagger)   -> http://localhost:$fastapiPort/docs"
    Write-Host "  PostgreSQL           -> localhost:$pgPort (user: $pgUser, db: $pgDb)"
    Write-Host ""
    Write-Host "  Logs:" -ForegroundColor $Gray
    Write-Host "    FastAPI:    $fastapiLog" -ForegroundColor $Gray
    Write-Host "    PostgreSQL: $env:TEMP\boulty_pg.log" -ForegroundColor $Gray
    if (-not $hasNginx) {
        Write-Host "    Vite:       $env:TEMP\boulty_vite.log" -ForegroundColor $Gray
    }
    Write-Host ""
    Write-Host "  Stop all services: .\stop-all.ps1 -Mode local" -ForegroundColor $Gray

    if (-not $NoBrowser) {
        Write-Status "Opening browser..."
        Start-Process $appUrl
    }
}

# ===============================================================
# MAIN
# ===============================================================

Write-Host "=======================================================" -ForegroundColor $Cyan
Write-Host "  boulty-v1 Smart Warehouse Hub - Service Starter" -ForegroundColor $Cyan
Write-Host "=======================================================" -ForegroundColor $Cyan
Write-Host "  Mode: $Mode" -ForegroundColor $Yellow
if ($Mode -eq 'docker') { Write-Host "  Profile: $Profile" -ForegroundColor $Yellow }
Write-Host ""

if ($Mode -eq 'docker') {
    Start-DockerMode
} else {
    Start-LocalMode
}
