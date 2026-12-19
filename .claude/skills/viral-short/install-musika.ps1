# Installs the music maker of a Drama (musika.py), once per PC (safe to run again):
#   powershell -ExecutionPolicy Bypass -File .claude\skills\viral-short\install-musika.ps1
# ACE-Step 1.5 (MIT; the music it makes may be used commercially) writes real-sounding instrumental music on this PC,
# with nobody's song in it. It lives in %LOCALAPPDATA%\KwentongBayan\musika, outside the repo and apart from the voice's
# and the painter's Pythons, so none can break another: uv (in its own small venv), Python 3.12 (ACE-Step needs 3.11 or
# 3.12; uv fetches it), ACE-Step at a fixed commit and its main models (about 10 GB: the 2B turbo music model, its sound
# decoder, its text encoder, and the 1.7B lyrics planner, which musika.py never loads but ACE-Step wants on disk).
# The first run takes 20 to 40 minutes.
$ErrorActionPreference = 'Stop'
$home_ = Join-Path $env:LOCALAPPDATA 'KwentongBayan\musika'
$repo = Join-Path $home_ 'ACE-Step-1.5'
$commit = '2e59c9d00d62c86ddb3d3b779203a20663f001f7'     # main on 2026-12-14
$uv = Join-Path $home_ 'tools\Scripts\uv.exe'
$env:UV_PYTHON_INSTALL_DIR = Join-Path $home_ 'python'
$env:UV_CACHE_DIR = Join-Path $home_ 'uv-cache'

# Windows PowerShell doesn't stop on a program's exit code by itself.
function Invoke-Step($what, [scriptblock]$run) {
  & $run
  if ($LASTEXITCODE -ne 0) { throw "$what failed (exit code $LASTEXITCODE)" }
}

New-Item -ItemType Directory -Force $home_ | Out-Null
if (-not (Test-Path $uv)) {
  Invoke-Step 'python -m venv' { python -m venv (Join-Path $home_ 'tools') }
  Invoke-Step 'pip install uv' { & (Join-Path $home_ 'tools\Scripts\python.exe') -m pip install --quiet --disable-pip-version-check uv }
}
if (-not (Test-Path (Join-Path $repo '.git'))) {
  Invoke-Step 'git clone' { git clone --quiet https://github.com/ACE-Step/ACE-Step-1.5.git $repo }
}
Invoke-Step 'git fetch' { git -C $repo fetch --quiet origin }
Invoke-Step 'git checkout' { git -C $repo -c advice.detachedHead=false checkout --quiet $commit }
Push-Location $repo
try {
  Invoke-Step 'uv sync' { & $uv sync --python 3.12 }
  Invoke-Step 'model download' { & $uv run acestep-download }
} finally {
  Pop-Location
}
Write-Host "the music maker is ready: $repo"
