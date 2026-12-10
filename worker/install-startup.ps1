# Starts the Kwentong Bayan worker every time you log in to Windows, hidden, and restarts it if it stops.
#   powershell -ExecutionPolicy Bypass -File worker\install-startup.ps1            install (safe to run again)
#   powershell -ExecutionPolicy Bypass -File worker\install-startup.ps1 -Remove    uninstall
param([switch]$Remove)
$ErrorActionPreference = 'Stop'
$name = 'KwentongBayanWorker'

# Stopping the task ends only its hidden PowerShell wrapper, not the worker under it. The worker is the process that
# holds its lock port (lib/lock.mjs); stopping it also ends the Claude run it started.
function Stop-Worker {
  Stop-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
  $held = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 47493 -State Listen -ErrorAction SilentlyContinue
  foreach ($id in ($held.OwningProcess | Select-Object -Unique)) {
    Stop-Process -Id $id -Force -ErrorAction SilentlyContinue
    Write-Host "stopped the running worker (process $id)"
  }
}

if ($Remove) {
  Stop-Worker
  Unregister-ScheduledTask -TaskName $name -Confirm:$false -ErrorAction SilentlyContinue
  Write-Host "removed $name"
  return
}
if (-not (Test-Path "$PSScriptRoot\.env")) { throw "worker\.env is missing: it holds the Supabase keys the worker needs" }
if (-not (Test-Path "$PSScriptRoot\node_modules")) { Push-Location $PSScriptRoot; npm install --silent; Pop-Location }

$action = New-ScheduledTaskAction -Execute 'powershell.exe' -WorkingDirectory $PSScriptRoot `
  -Argument "-NoProfile -WindowStyle Hidden -Command `"& '$PSScriptRoot\start.cmd'`""
$trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
Stop-Worker    # a reinstall restarts the worker on the current code
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings `
  -Description 'Makes Kwentong Bayan reels queued on the website' -Force | Out-Null
Start-ScheduledTask -TaskName $name
Write-Host "installed and started $name (log: worker\worker.log)"
