# Starts the Kwentong Bayan worker every time you log in to Windows, with no window, and restarts it if it stops.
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
  # Stopping a task is not instant: wait until it has really stopped, or its late stop can end the fresh start.
  foreach ($i in 1..30) {
    $busy = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 47493 -State Listen -ErrorAction SilentlyContinue
    if (-not $busy -and (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue).State -ne 'Running') { break }
    Start-Sleep 1
  }
}

function Wait-Listening {
  foreach ($i in 1..60) {
    $held = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 47493 -State Listen -ErrorAction SilentlyContinue
    if ($held) { return $held.OwningProcess | Select-Object -First 1 }
    Start-Sleep 1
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

# conhost --headless gives it a console with no window at all. (Windows 11 opens a plain console program in Windows
# Terminal, which ignores powershell -WindowStyle Hidden, so that left a window open.)
$action = New-ScheduledTaskAction -Execute 'conhost.exe' -WorkingDirectory $PSScriptRoot `
  -Argument "--headless cmd.exe /c `"`"$PSScriptRoot\start.cmd`"`""
# At every sign-in (after a restart or a shutdown), and a watchdog every 5 minutes from now on: with -MultipleInstances
# IgnoreNew a check finds it running and does nothing, and if it has stopped for any reason, the check starts it again.
# (The watchdog is its own clock trigger: a repeat on the sign-in trigger only begins after the next sign-in, and
# Windows' restart-on-failure misses a process that was killed.)
$trigger = @(
  (New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"),
  (New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5))
)
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
Stop-Worker    # a reinstall restarts the worker on the current code
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings `
  -Description 'Makes Kwentong Bayan reels queued on the website' -Force | Out-Null
Start-ScheduledTask -TaskName $name
$running = Wait-Listening
if (-not $running) { Start-ScheduledTask -TaskName $name; $running = Wait-Listening }     # one more try
if (-not $running) { throw "$name did not start: see worker\worker.log" }
Write-Host "installed and started $name, process $running (log: worker\worker.log)"
