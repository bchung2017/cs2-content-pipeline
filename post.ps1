# Post one video, start to finish:  .\post.ps1 rouse-ch4
# (first run on a machine: powershell -ExecutionPolicy Bypass -File .\post.ps1 rouse-ch4)
param([Parameter(Mandatory = $true)][string]$Lead, [string]$Platform = "youtube")
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$py = Join-Path $PSScriptRoot ".venv-poster\Scripts\python.exe"
if (-not (Test-Path $py)) {
  Write-Host "Setting up .venv-poster (first run)..."
  python -m venv .venv-poster
  & $py -m pip install -q -r whatitcost\posting\requirements.txt
}

$open = Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like "*whatitcost-poster-profile*" }
if ($open) { Write-Host "STOP: a Chrome window is using the poster profile. Close it and run again." -ForegroundColor Red; exit 1 }

& $py -m whatitcost.posting.post $Lead $Platform
exit $LASTEXITCODE
