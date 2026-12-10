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
# pip stops at its first failure, and Windows PowerShell doesn't stop on a program's exit code by itself.
function Invoke-Pip {
  & $python -m pip --quiet --disable-pip-version-check @args
  if ($LASTEXITCODE -ne 0) { throw "pip $args failed (exit code $LASTEXITCODE)" }
}

# The voice is stopped, and its 5-minute check paused, while packages change: Windows can't replace a file that a
# running Python has loaded. If an update fails, the voice comes back on what was installed before.
Stop-Voice
Disable-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue | Out-Null
$python = "$PSScriptRoot\.venv\Scripts\python.exe"
try {
  if (-not (Test-Path $python)) {
    python -m venv "$PSScriptRoot\.venv"
    if ($LASTEXITCODE -ne 0) { throw "python -m venv failed (exit code $LASTEXITCODE)" }
    Invoke-Pip install --upgrade pip
    Invoke-Pip install torch torchaudio --index-url https://download.pytorch.org/whl/cu128
  }
  # Every run: anything new in requirements.txt, and the latest yt-dlp and its YouTube helper (video sites change
  # often and break old versions).
  Invoke-Pip install -r "$PSScriptRoot\requirements.txt"
  Invoke-Pip install --upgrade "yt-dlp[default]"
} catch {
  if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) {
    Enable-ScheduledTask -TaskName $name | Out-Null
    Start-ScheduledTask -TaskName $name
  }
  throw "$_ (the voice was started again on what was installed before)"
}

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
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings `
  -Description 'The Tagalog voice for Kwentong Bayan reels (VoxCPM2)' -Force | Out-Null
Start-ScheduledTask -TaskName $name
$running = Wait-Listening
if (-not $running) { Start-ScheduledTask -TaskName $name; $running = Wait-Listening }     # one more try
if (-not $running) { throw "$name did not start: see voice\voice.log" }
Write-Host "installed and started $name, process $running (log: voice\voice.log)"
