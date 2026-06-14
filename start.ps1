# NexaMind — start both services
# Usage: .\start.ps1
# Stop with Ctrl+C

$Root = $PSScriptRoot

Write-Host ""
Write-Host "  NexaMind Dev Server" -ForegroundColor Cyan
Write-Host "  API Gateway  ->  http://localhost:4000" -ForegroundColor Gray
Write-Host "  Dashboard    ->  http://localhost:3001" -ForegroundColor Gray
Write-Host ""

# Kill anything already on those ports
foreach ($port in @(4000, 3001)) {
  $pids = (netstat -ano 2>$null | Select-String ":$port\s" | ForEach-Object {
    ($_ -split '\s+')[-1]
  } | Select-Object -Unique)
  foreach ($p in $pids) {
    if ($p -match '^\d+$' -and $p -ne '0') {
      try { Stop-Process -Id ([int]$p) -Force -ErrorAction SilentlyContinue } catch {}
    }
  }
}

Start-Sleep -Milliseconds 500

# Start API gateway
$api = Start-Process -FilePath "cmd.exe" `
  -ArgumentList "/c cd `"$Root\apps\api-gateway`" && npx tsx src/server.ts" `
  -PassThru -WindowStyle Normal

# Start dashboard
$dash = Start-Process -FilePath "cmd.exe" `
  -ArgumentList "/c cd `"$Root\apps\dashboard`" && npm run dev" `
  -PassThru -WindowStyle Normal

Write-Host "  Started API (PID $($api.Id)) and Dashboard (PID $($dash.Id))" -ForegroundColor Green
Write-Host "  Press Ctrl+C to stop both." -ForegroundColor Gray
Write-Host ""

# Wait and watch both processes
try {
  while ($true) {
    Start-Sleep -Seconds 3
    if ($api.HasExited) {
      Write-Host "  [!] API gateway stopped (exit $($api.ExitCode)). Restarting..." -ForegroundColor Yellow
      $api = Start-Process -FilePath "cmd.exe" `
        -ArgumentList "/c cd `"$Root\apps\api-gateway`" && npx tsx src/server.ts" `
        -PassThru -WindowStyle Normal
    }
    if ($dash.HasExited) {
      Write-Host "  [!] Dashboard stopped (exit $($dash.ExitCode)). Restarting..." -ForegroundColor Yellow
      $dash = Start-Process -FilePath "cmd.exe" `
        -ArgumentList "/c cd `"$Root\apps\dashboard`" && npm run dev" `
        -PassThru -WindowStyle Normal
    }
  }
} finally {
  Write-Host "`n  Stopping services..." -ForegroundColor Yellow
  try { Stop-Process -Id $api.Id -Force -ErrorAction SilentlyContinue } catch {}
  try { Stop-Process -Id $dash.Id -Force -ErrorAction SilentlyContinue } catch {}
  Write-Host "  Done." -ForegroundColor Green
}
