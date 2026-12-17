# Installs the painter of the "pinta" style, once per PC (safe to run again):
#   powershell -ExecutionPolicy Bypass -File .claude\skills\pinta\install.ps1
# It makes its own Python in %LOCALAPPDATA%\KwentongBayan\pinta\.venv (outside the repo, so every copy of the repo
# shares it, and apart from the voice's, so neither can break the other) and downloads the two free models it paints
# with into the Hugging Face cache: DreamShaper XL Turbo (openrail++, about 7 GB) and Depth Anything V2 Small
# (Apache-2.0, about 100 MB), and the one that brings them to life (buhay.py): Wan 2.2 TI2V 5B (Apache-2.0, about
# 34 GB, plus a half-size copy of its video part, about 10 GB, next to the Python). The first run takes about an hour.
$ErrorActionPreference = 'Stop'
$home_ = Join-Path $env:LOCALAPPDATA 'KwentongBayan\pinta'
$python = Join-Path $home_ '.venv\Scripts\python.exe'

# pip stops at its first failure, and Windows PowerShell doesn't stop on a program's exit code by itself.
function Invoke-Pip {
  & $python -m pip --quiet --disable-pip-version-check @args
  if ($LASTEXITCODE -ne 0) { throw "pip $args failed (exit code $LASTEXITCODE)" }
}

if (-not (Test-Path $python)) {
  New-Item -ItemType Directory -Force $home_ | Out-Null
  python -m venv (Join-Path $home_ '.venv')
  if ($LASTEXITCODE -ne 0) { throw "python -m venv failed (exit code $LASTEXITCODE)" }
  Invoke-Pip install --upgrade pip
  Invoke-Pip install torch --index-url https://download.pytorch.org/whl/cu128
}
Invoke-Pip install -r "$PSScriptRoot\requirements.txt"

# Fetch the models now, so the first reel doesn't wait for them.
& $python "$PSScriptRoot\paint.py" --download
if ($LASTEXITCODE -ne 0) { throw "paint.py --download failed (exit code $LASTEXITCODE)" }
& $python "$PSScriptRoot\buhay.py" --download
if ($LASTEXITCODE -ne 0) { throw "buhay.py --download failed (exit code $LASTEXITCODE)" }
Write-Host "the painter is ready: $python"
