# Opens live log windows for the running services.
#
# Run this from an interactive PowerShell window (not a background/hidden one),
# then each service gets its own console window that follows its log.
#
# Usage:  powershell -ExecutionPolicy Bypass -File .\show-logs.ps1
#         powershell -ExecutionPolicy Bypass -File .\show-logs.ps1 -Service ai
# Stop:   close the log windows (services keep running)

param(
    [ValidateSet("backend", "ai", "frontend", "all")]
    [string]$Service = "all"
)

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$logs = Join-Path $root "logs"

$defs = @(
    [pscustomobject]@{ Name = "backend";  Title = "Backend :5000 - logs";       Log = "backend.log";  Err = "backend.err.log" },
    [pscustomobject]@{ Name = "ai";       Title = "AI Service :8000 - logs";    Log = "ai.log";       Err = "ai.err.log" },
    [pscustomobject]@{ Name = "frontend"; Title = "Frontend :5173 - logs";      Log = "frontend.log"; Err = "frontend.err.log" }
)

$selected = if ($Service -eq "all") { $defs } else { $defs | Where-Object { $_.Name -eq $Service } }

foreach ($svc in $selected) {
    $mainLog = Join-Path $logs $svc.Log
    $errLog = Join-Path $logs $svc.Err

    if (-not (Test-Path $mainLog)) {
        Write-Host "[$($svc.Name)] no log yet at $mainLog - is the service running?" -ForegroundColor Yellow
        continue
    }

    $cmd = @"
`$Host.UI.RawUI.WindowTitle = '$($svc.Title)';
Write-Host 'Following $mainLog' -ForegroundColor Cyan;
Write-Host 'Close this window (or Ctrl+C) to stop following. Services keep running.' -ForegroundColor DarkGray;
if (Test-Path '$errLog') {
    `$errTail = Get-Content -LiteralPath '$errLog' -Tail 15 -ErrorAction SilentlyContinue;
    if (`$errTail) { Write-Host '--- stderr (last 15) ---' -ForegroundColor DarkYellow; `$errTail }
}
Get-Content -LiteralPath '$mainLog' -Wait -Tail 40
"@

    Start-Process -FilePath "powershell.exe" -ArgumentList "-NoExit -NoProfile -Command `"$cmd`""
    Write-Host "[$($svc.Name)] log window opened"
}

Write-Host ""
Write-Host "Tip: run this script from your own PowerShell window so the log windows are visible."
