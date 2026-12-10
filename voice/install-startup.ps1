# Starts the Kwentong Bayan Tagalog voice every time you log in to Windows, with no window, and restarts it if it stops.
#   powershell -ExecutionPolicy Bypass -File voice\install-startup.ps1            install (safe to run again)
#   powershell -ExecutionPolicy Bypass -File voice\install-startup.ps1 -Remove    uninstall
# The first install downloads PyTorch and the VoxCPM2 model (several GB).
param([switch]$Remove)
$ErrorActionPreference = 'Stop'
$name = 'KwentongBayanVoice'

# Stopping the task ends only its hidden PowerShell wrapper, not the voice under it. The voice is the process that
# holds its port, 17494.
function Stop-Voice {
  Stop-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
  $held = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 17494 -State Listen -ErrorAction SilentlyContinue
  foreach ($id in ($held.OwningProcess | Select-Object -Unique)) {
    Stop-Process -Id $id -Force -ErrorAction SilentlyContinue
    Write-Host "stopped the running voice (process $id)"
  }
  # Stopping a task is not instant: wait until it has really stopped, or its late stop can end the fresh start.
  foreach ($i in 1..30) {
    $busy = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 17494 -State Listen -ErrorAction SilentlyContinue
    if (-not $busy -and (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue).State -ne 'Running') { break }
    Start-Sleep 1
  }
}

function Wait-Listening {
  foreach ($i in 1..60) {
    $held = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 17494 -State Listen -ErrorAction SilentlyContinue
    if ($held) { return $held.OwningProcess | Select-Object -First 1 }
    Start-Sleep 1
  }
}

if ($Remove) {
  Stop-Voice
  Unregister-ScheduledTask -TaskName $name -Confirm:$false -ErrorAction SilentlyContinue
  Write-Host "removed $name"
  return
}
$python = "$PSScriptRoot\.venv\Scripts\python.exe"
if (-not (Test-Path $python)) {
  python -m venv "$PSScriptRoot\.venv"
  & $python -m pip install --quiet --upgrade pip
  & $python -m pip install --quiet torch torchaudio --index-url https://download.pytorch.org/whl/cu128
}
# Every run: anything new in requirements.txt, and the latest yt-dlp (video sites change often and break old ones).
& $python -m pip install --quiet --disable-pip-version-check -r "$PSScriptRoot\requirements.txt"
& $python -m pip install --quiet --disable-pip-version-check --upgrade yt-dlp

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
Stop-Voice    # a reinstall restarts the voice on the current code
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings `
  -Description 'The Tagalog voice for Kwentong Bayan reels (VoxCPM2)' -Force | Out-Null
Start-ScheduledTask -TaskName $name
$running = Wait-Listening
if (-not $running) { Start-ScheduledTask -TaskName $name; $running = Wait-Listening }     # one more try
if (-not $running) { throw "$name did not start: see voice\voice.log" }
Write-Host "installed and started $name, process $running (log: voice\voice.log)"
