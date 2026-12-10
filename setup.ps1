# One-time setup for the viral-shorts system on Windows. Safe to run again.
#   powershell -ExecutionPolicy Bypass -File setup.ps1
# Voicebox itself is a desktop app: install it from https://voicebox.sh (see README.md).
$ErrorActionPreference = 'Stop'
$ROOT = $PSScriptRoot
$ANIM = "$ROOT\claude-animation-skills"
$KIT = "$ANIM\kit"

if (-not (Test-Path $ANIM)) { git clone --depth 1 https://github.com/artemnovitckii/claude-animation-skills.git $ANIM }

# The kit's setup installs ffmpeg with winget, but some PATHs miss winget's folder (WindowsApps): call it directly then.
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
$winget = "$env:LOCALAPPDATA\Microsoft\WindowsApps\winget.exe"
if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue) -and -not (Get-Command winget -ErrorAction SilentlyContinue) -and (Test-Path $winget)) {
  & $winget install --id Gyan.FFmpeg -e --accept-source-agreements --accept-package-agreements --disable-interactivity
}

# three.js, Playwright, GSAP, HyperFrames, the Kokoro voice and the Parakeet word-timing model (~1 GB, once)
powershell -ExecutionPolicy Bypass -File "$KIT\setup.ps1" -Voice
if ($LASTEXITCODE -ne 0) { throw "kit setup failed (exit $LASTEXITCODE)" }

# The engines' bash scripts look for kit/.venv/bin/python (the macOS and Linux layout); on Windows it is in Scripts.
if (-not (Test-Path "$KIT\.venv\bin")) { New-Item -ItemType Junction -Path "$KIT\.venv\bin" -Target "$KIT\.venv\Scripts" | Out-Null }

# stick-figure's make.sh lists its shots by absolute Git Bash path (/c/..., /tmp/...), which Windows ffmpeg can't open:
# list them relative to the list file instead.
$mk = "$ANIM\skills\stick-figure\engine\make.sh"
$src = [IO.File]::ReadAllText($mk)
$old = 'echo "file ''$PWD/$f''"; done > seg/list.txt'
$new = 'echo "file ''${f#seg/}''"; done > seg/list.txt   # relative to list.txt, so Windows ffmpeg reads it too'
if ($src.Contains($old)) { [IO.File]::WriteAllText($mk, $src.Replace($old, $new)) }

# Make the animation skills available in this project as /stick-figure, /graph, /map-route ... next to /viral-short.
# Junctions, not copies, so the skills still find ..\..\kit and a git pull updates them.
New-Item -ItemType Directory -Force "$ROOT\.claude\skills" | Out-Null
foreach ($d in Get-ChildItem "$ANIM\skills" -Directory) {
  $dst = "$ROOT\.claude\skills\$($d.Name)"
  if (-not (Test-Path $dst)) { New-Item -ItemType Junction -Path $dst -Target $d.FullName | Out-Null; Write-Host "linked /$($d.Name)" }
}
New-Item -ItemType Directory -Force "$ROOT\reels" | Out-Null
Write-Host 'ready. Next: install and open Voicebox (README.md), then run /viral-short <topic> in Claude Code here.' -ForegroundColor Cyan
