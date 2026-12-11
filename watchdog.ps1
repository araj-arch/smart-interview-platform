# Service supervisor for the Smart Interview Platform.
#
# WHY THIS EXISTS
# ---------------
# On Windows, a sleep/resume cycle can kill a listening socket while the
# process stays alive. FastAPI then logs:
#     OSError: [WinError 64] The specified network name is no longer available
#     Accept failed on a socket
# The process is alive but nothing listens on :8000, so every request fails
# ("AI service is not responding"). The same class of failure can affect the
# Node services if a terminal or child process dies.
#
# This supervisor probes each service's health endpoint and restarts the ones
# that stop answering. It supervises backend (:5000), AI (:8000) and frontend
# (:5173).
#
# Usage:  powershell -ExecutionPolicy Bypass -File .\watchdog.ps1
# Stop:   .\stop-all.ps1   (or kill the PID in logs\watchdog.pid)

param(
    [int]$IntervalSeconds = 10,
    [int]$FailuresBeforeRestart = 2,
    [int]$RestartWaitSeconds = 90
)

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$logs = Join-Path $root "logs"
New-Item -ItemType Directory -Force -Path $logs | Out-Null

$logFile = Join-Path $logs "watchdog.log"
$pidFile = Join-Path $logs "watchdog.pid"
$statusFile = Join-Path $logs "watchdog.status.json"

function Write-Log([string]$Message) {
    # Rotate at ~2 MB so the log never grows without bound.
    if ((Test-Path $logFile) -and ((Get-Item $logFile).Length -gt 2MB)) {
        Move-Item $logFile (Join-Path $logs "watchdog.old.log") -Force -ErrorAction SilentlyContinue
    }
    $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')  $Message"
    Add-Content -Path $logFile -Value $line
}

# --- Service definitions ----------------------------------------------------
$services = @(
    [pscustomobject]@{
        Name     = "backend"
        Port     = 5000
        Health   = "http://127.0.0.1:5000/api/health"
        PidFile  = "backend.pid"
        Kind     = "node"
        Dir      = "backend"
        Failures = 0
        Restarts = 0
        LastOk   = $null
    },
    [pscustomobject]@{
        Name     = "ai"
        Port     = 8000
        Health   = "http://127.0.0.1:8000/api/ai/health"
        PidFile  = "ai.pid"
        Kind     = "python"
        Dir      = "ai-service"
        Failures = 0
        Restarts = 0
        LastOk   = $null
    },
    [pscustomobject]@{
        Name     = "frontend"
        Port     = 5173
        Health   = "http://127.0.0.1:5173/"
        PidFile  = "frontend.pid"
        Kind     = "node"
        Dir      = "frontend"
        Failures = 0
        Restarts = 0
        LastOk   = $null
    }
)

function Test-ServiceHealth($svc) {
    try {
        $resp = Invoke-WebRequest -Uri $svc.Health -UseBasicParsing -TimeoutSec 6
        return ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 500)
    } catch {
        return $false
    }
}

function Test-IsServiceProcess($procId, $svc) {
    if (-not $procId) { return $false }
    $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
    if (-not $proc) { return $false }
    if ($svc.Kind -eq "python") {
        return ($proc.ProcessName -like "python*")
    }
    return ($proc.ProcessName -in @("node", "cmd"))
}

function Stop-ServiceTree($svc) {
    $pidFilePath = Join-Path $logs $svc.PidFile
    if (Test-Path $pidFilePath) {
        $oldPid = (Get-Content $pidFilePath | Select-Object -First 1).Trim()
        if (Test-IsServiceProcess $oldPid $svc) {
            taskkill /PID $oldPid /T /F 2>$null | Out-Null
        } elseif ($oldPid) {
            Write-Log "[$($svc.Name)] ignoring stale pid $oldPid (process not a $($svc.Kind) service)"
        }
        Remove-Item $pidFilePath -Force -ErrorAction SilentlyContinue
    }

    # Anything still listening on the port would block the new process.
    $conns = Get-NetTCPConnection -LocalPort $svc.Port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
        if (Test-IsServiceProcess $c.OwningProcess $svc) {
            taskkill /PID $c.OwningProcess /T /F 2>$null | Out-Null
        } elseif ($c.OwningProcess) {
            Write-Log "[$($svc.Name)] port $($svc.Port) held by unrelated PID $($c.OwningProcess) - not killing"
        }
    }

    # Wait for the port to be released (max ~10s).
    for ($i = 0; $i -lt 20; $i++) {
        if (-not (Get-NetTCPConnection -LocalPort $svc.Port -State Listen -ErrorAction SilentlyContinue)) { break }
        Start-Sleep -Milliseconds 500
    }
}

function Start-ServiceProc($svc) {
    $logOut = Join-Path $logs ("{0}.log" -f $svc.Name)
    $logErr = Join-Path $logs ("{0}.err.log" -f $svc.Name)
    $pidFilePath = Join-Path $logs $svc.PidFile
    $workDir = Join-Path $root $svc.Dir

    if ($svc.Kind -eq "python") {
        $py = Join-Path $root "ai-service\venv\Scripts\python.exe"
        if (-not (Test-Path $py)) {
            Write-Log "ERROR: venv python not found at $py"
            return $false
        }
        $p = Start-Process -FilePath $py `
            -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "$($svc.Port)" `
            -WorkingDirectory $workDir `
            -RedirectStandardOutput $logOut `
            -RedirectStandardError $logErr `
            -WindowStyle Hidden -PassThru
    } else {
        $p = Start-Process -FilePath "cmd.exe" `
            -ArgumentList "/c", "npm run dev" `
            -WorkingDirectory $workDir `
            -RedirectStandardOutput $logOut `
            -RedirectStandardError $logErr `
            -WindowStyle Hidden -PassThru
    }

    $p.Id | Out-File -Encoding ascii $pidFilePath
    return $true
}

function Restart-Service($svc) {
    $started = Get-Date
    Write-Log "[$($svc.Name)] stopping unresponsive process"
    Stop-ServiceTree $svc

    Write-Log "[$($svc.Name)] starting"
    if (-not (Start-ServiceProc $svc)) { return $false }

    # Wait until it answers again (or give up).
    $deadline = (Get-Date).AddSeconds($RestartWaitSeconds)
    while ((Get-Date) -lt $deadline) {
        Start-Sleep -Seconds 2
        if (Test-ServiceHealth $svc) {
            $elapsed = [math]::Round(((Get-Date) - $started).TotalSeconds, 1)
            $svc.Restarts++
            $svc.LastOk = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
            Write-Log "[$($svc.Name)] back UP after ${elapsed}s (restarts: $($svc.Restarts))"
            return $true
        }
    }

    Write-Log "[$($svc.Name)] still not responding after ${RestartWaitSeconds}s - will retry next cycle"
    return $false
}

function Write-Status {
    $payload = [ordered]@{
        updated  = (Get-Date).ToString("o")
        pid      = $PID
        interval = $IntervalSeconds
        services = [ordered]@{}
    }
    foreach ($svc in $services) {
        $payload.services[$svc.Name] = [ordered]@{
            healthy  = (Test-ServiceHealth $svc)
            failures = $svc.Failures
            restarts = $svc.Restarts
            lastOk   = $svc.LastOk
        }
    }
    try {
        $payload | ConvertTo-Json -Depth 5 | Out-File -Encoding utf8 $statusFile
    } catch { }
}

# --- Single instance --------------------------------------------------------
if (Test-Path $pidFile) {
    $existing = (Get-Content $pidFile | Select-Object -First 1).Trim()
    if ($existing -and (Get-Process -Id $existing -ErrorAction SilentlyContinue)) {
        Write-Log "watchdog already running (PID $existing) - exiting"
        exit 0
    }
}
$PID | Out-File -Encoding ascii $pidFile
Write-Log "supervisor started (PID $PID, interval ${IntervalSeconds}s, threshold $FailuresBeforeRestart)"

while ($true) {
    Start-Sleep -Seconds $IntervalSeconds

    foreach ($svc in $services) {
        if (Test-ServiceHealth $svc) {
            if ($svc.Failures -gt 0) { Write-Log "[$($svc.Name)] recovered on its own" }
            $svc.Failures = 0
            $svc.LastOk = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
            continue
        }

        $svc.Failures++
        Write-Log "[$($svc.Name)] health check failed ($($svc.Failures)/$FailuresBeforeRestart)"

        # Fast confirmation: re-probe after 2s instead of waiting a full
        # interval. A real outage then restarts in seconds, while a one-off
        # slow response is ignored.
        if ($svc.Failures -lt $FailuresBeforeRestart) {
            Start-Sleep -Seconds 2
            if (Test-ServiceHealth $svc) {
                Write-Log "[$($svc.Name)] recovered immediately"
                $svc.Failures = 0
                $svc.LastOk = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
                continue
            }
            $svc.Failures = $FailuresBeforeRestart
        }

        Restart-Service $svc | Out-Null
        $svc.Failures = 0
    }

    Write-Status
}
