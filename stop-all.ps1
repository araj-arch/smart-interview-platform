# Stops all Smart Interview Platform services started by run-all.ps1.
# Usage: powershell -ExecutionPolicy Bypass -File .\stop-all.ps1

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$logs = Join-Path $root "logs"

# Stop the watchdog first so it does not restart the AI service.
$wdPidFile = Join-Path $logs "watchdog.pid"
if (Test-Path $wdPidFile) {
    $wd = (Get-Content $wdPidFile | Select-Object -First 1).Trim()
    if ($wd) {
        Write-Host "Stopping watchdog (PID $wd)..."
        taskkill /PID $wd /T /F 2>$null | Out-Null
    }
    Remove-Item $wdPidFile -Force -ErrorAction SilentlyContinue
}
Remove-Item (Join-Path $logs "watchdog.status.json") -Force -ErrorAction SilentlyContinue

foreach ($name in @("backend", "ai", "frontend")) {
    $pidFile = Join-Path $logs "$name.pid"
    if (Test-Path $pidFile) {
        $procId = (Get-Content $pidFile | Select-Object -First 1).Trim()
        if ($procId) {
            Write-Host "Stopping $name (PID $procId)..."
            taskkill /PID $procId /T /F 2>$null | Out-Null
        }
        Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
    }
}

# Fallback: release the three ports if anything is still listening.
foreach ($port in @(5000, 8000, 5173)) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
        if ($c.OwningProcess) {
            Write-Host "Releasing port $port (PID $($c.OwningProcess))..."
            taskkill /PID $c.OwningProcess /T /F 2>$null | Out-Null
        }
    }
}

Write-Host "All services stopped."
