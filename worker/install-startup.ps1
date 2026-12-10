# Starts the Kwentong Bayan worker every time you log in to Windows, hidden, and restarts it if it stops.
#   powershell -ExecutionPolicy Bypass -File worker\install-startup.ps1            install (safe to run again)
#   powershell -ExecutionPolicy Bypass -File worker\install-startup.ps1 -Remove    uninstall
param([switch]$Remove)
$ErrorActionPreference = 'Stop'
$name = 'KwentongBayanWorker'

if ($Remove) {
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
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings `
  -Description 'Makes Kwentong Bayan reels queued on the website' -Force | Out-Null
Start-ScheduledTask -TaskName $name
Write-Host "installed and started $name (log: worker\worker.log)"
