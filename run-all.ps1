# Starts all Smart Interview Platform services as detached background processes.
# Usage:  powershell -ExecutionPolicy Bypass -File .\run-all.ps1
# Stop:   powershell -ExecutionPolicy Bypass -File .\stop-all.ps1

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$logs = Join-Path $root "logs"
New-Item -ItemType Directory -Force -Path $logs | Out-Null

function Test-Port([int]$Port) {
    return [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

function Wait-Health([string]$Url, [int]$TimeoutSec) {
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    while ((Get-Date) -lt $deadline) {
        try {
            $r = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 5
            if ($r.StatusCode -ge 200 -and $r.StatusCode -lt 500) { return $true }
        } catch { }
        Start-Sleep -Seconds 2
    }
    return $false
}

Write-Host "Smart Interview Platform - starting services"
Write-Host ""

# --- Backend (port 5000) ---
if (Test-Port 5000) {
    Write-Host "[backend]  already running on :5000"
} else {
    $p = Start-Process -FilePath "cmd.exe" `
        -ArgumentList "/c", "npm run dev" `
        -WorkingDirectory (Join-Path $root "backend") `
        -RedirectStandardOutput (Join-Path $logs "backend.log") `
        -RedirectStandardError  (Join-Path $logs "backend.err.log") `
        -WindowStyle Hidden -PassThru
    $p.Id | Out-File -Encoding ascii (Join-Path $logs "backend.pid")
    Write-Host "[backend]  started (PID $($p.Id))"
}

# --- AI service (port 8000) ---
if (Test-Port 8000) {
    Write-Host "[ai]       already running on :8000"
} else {
    # Remove a stale/zombie AI process: alive but no longer listening
    # (Windows resets the socket after sleep/resume -> WinError 64).
    $aiPidFile = Join-Path $logs "ai.pid"
    if (Test-Path $aiPidFile) {
        $oldPid = (Get-Content $aiPidFile | Select-Object -First 1).Trim()
        if ($oldPid -and (Get-Process -Id $oldPid -ErrorAction SilentlyContinue)) {
            Write-Host "[ai]       removing stale process (PID $oldPid)"
            taskkill /PID $oldPid /T /F 2>$null | Out-Null
            Start-Sleep -Seconds 1
        }
        Remove-Item $aiPidFile -Force -ErrorAction SilentlyContinue
    }

    $py = Join-Path $root "ai-service\venv\Scripts\python.exe"
    if (-not (Test-Path $py)) {
        Write-Host "[ai]       ERROR: venv not found at $py" -ForegroundColor Red
    } else {
        $p = Start-Process -FilePath $py `
            -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000" `
            -WorkingDirectory (Join-Path $root "ai-service") `
            -RedirectStandardOutput (Join-Path $logs "ai.log") `
            -RedirectStandardError  (Join-Path $logs "ai.err.log") `
            -WindowStyle Hidden -PassThru
        $p.Id | Out-File -Encoding ascii (Join-Path $logs "ai.pid")
        Write-Host "[ai]       started (PID $($p.Id))"
    }
}

# --- Frontend (port 5173) ---
if (Test-Port 5173) {
    Write-Host "[frontend] already running on :5173"
} else {
    $p = Start-Process -FilePath "cmd.exe" `
        -ArgumentList "/c", "npm run dev" `
        -WorkingDirectory (Join-Path $root "frontend") `
        -RedirectStandardOutput (Join-Path $logs "frontend.log") `
        -RedirectStandardError  (Join-Path $logs "frontend.err.log") `
        -WindowStyle Hidden -PassThru
    $p.Id | Out-File -Encoding ascii (Join-Path $logs "frontend.pid")
    Write-Host "[frontend] started (PID $($p.Id))"
}

Write-Host ""
Write-Host "Waiting for services (AI can take ~30s to load models)..."
$b = Wait-Health "http://127.0.0.1:5000/api/health" 40
$a = Wait-Health "http://127.0.0.1:8000/api/ai/health" 150
$f = Wait-Health "http://127.0.0.1:5173/" 40

Write-Host ""
Write-Host ("[backend]  " + $(if ($b) { "UP    http://127.0.0.1:5000"  } else { "DOWN  see logs\backend.err.log" }))
Write-Host ("[ai]       " + $(if ($a) { "UP    http://127.0.0.1:8000"  } else { "DOWN  see logs\ai.err.log" }))
Write-Host ("[frontend] " + $(if ($f) { "UP    http://127.0.0.1:5173"  } else { "DOWN  see logs\frontend.err.log" }))

# --- Watchdog: keeps all services alive after crashes / Windows sleep ---
$wdPidFile = Join-Path $logs "watchdog.pid"
$wdStatusFile = Join-Path $logs "watchdog.status.json"
$wdRunning = $false
if (Test-Path $wdPidFile) {
    $wd = (Get-Content $wdPidFile | Select-Object -First 1).Trim()
    if ($wd -and (Get-Process -Id $wd -ErrorAction SilentlyContinue)) {
        # PID is alive - also make sure its loop is not wedged.
        if (Test-Path $wdStatusFile) {
            try {
                $st = Get-Content $wdStatusFile -Raw | ConvertFrom-Json
                $age = (New-TimeSpan -Start ([datetime]$st.updated) -End (Get-Date)).TotalSeconds
                if ($age -lt 120) { $wdRunning = $true }
            } catch { $wdRunning = $true }
        } else {
            $wdRunning = $true
        }
    }
}
if (-not $wdRunning) {
    if (Test-Path $wdPidFile) {
        $wd = (Get-Content $wdPidFile | Select-Object -First 1).Trim()
        if ($wd) { taskkill /PID $wd /T /F 2>$null | Out-Null }
        Remove-Item $wdPidFile -Force -ErrorAction SilentlyContinue
    }
    $watchdogPath = Join-Path $root "watchdog.ps1"
    Start-Process -FilePath "powershell.exe" `
        -ArgumentList "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$watchdogPath`"" `
        -WindowStyle Hidden
    Write-Host "[watchdog] started (auto-restarts any service that stops responding)"
} else {
    Write-Host "[watchdog] already running"
}

Write-Host ""
Write-Host "Open http://127.0.0.1:5173"
