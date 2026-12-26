# One shot: record a YouTube upload with Playwright codegen, for the poster's step list.
# Uploads Rouse part 2 (video, thumbnail, title, description from three_studio/publish/rouse.md)
# to the signed-in channel as a scheduled test, then commits the recording.
#
#   powershell -ExecutionPolicy Bypass -File whatitcost\posting\record_youtube.ps1
#
# Sign in first with plain Chrome on the same profile, then close that Chrome:
#   & "C:\Program Files\Google\Chrome\Application\chrome.exe" --user-data-dir="$HOME\.whatitcost-poster-profile" https://studio.youtube.com

$ErrorActionPreference = "Stop"
$repo = (Resolve-Path "$PSScriptRoot\..\..").Path
Set-Location $repo
$profileDir = Join-Path $HOME ".whatitcost-poster-profile"
$outRel = "whatitcost\posting\recorded\youtube.py"
$notesRel = "whatitcost\posting\recorded\youtube_notes.txt"
$video = Join-Path $repo "three_studio\samples\rouse_ch2.mp4"
$thumb = Join-Path $repo "three_studio\publish\rouse_ch2_thumb.jpg"

function Step($msg) { Write-Host "`n== $msg" -ForegroundColor Cyan }
function Check($ok, $msg) { if (-not $ok) { Write-Host "STOP: $msg" -ForegroundColor Red; exit 1 } }

Step "Updating the repo"
git pull --ff-only
Check ($LASTEXITCODE -eq 0) "git pull failed; fix the checkout and run again"
git lfs pull --include "three_studio/samples/rouse_ch2.mp4"
Check ((Get-Item $video).Length -gt 1MB) "rouse_ch2.mp4 is still an LFS pointer; run git lfs install, then again"
Check (Test-Path $thumb) "missing $thumb"

Step "Python environment"
if (-not (Test-Path ".venv-poster")) { python -m venv .venv-poster }
$py = Join-Path $repo ".venv-poster\Scripts\python.exe"
& $py -m pip install -q -r whatitcost\posting\requirements.txt
Check ($LASTEXITCODE -eq 0) "pip install failed"

Step "Checking the profile"
Check (Test-Path $profileDir) "no profile at $profileDir; sign in with plain Chrome first (see the top of this file)"
$open = Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like "*whatitcost-poster-profile*" }
Check (-not $open) "a Chrome window is still using the poster profile; close it and run again"

# Title and description come from the publish notes, so the recording uses the real text.
$lines = Get-Content three_studio\publish\rouse.md -Encoding UTF8
$row = $lines | Where-Object { $_ -match '^\| 2 \| `rouse_ch2\.mp4`' } | Select-Object -First 1
$title = ($row -split '\|')[4].Trim().Trim('*')
$desc = ($lines | Where-Object { $_ -match '^2\. ' } | Select-Object -First 1) -replace '^2\. ', ''
Check ($title -and $desc) "could not read part 2's title and description from three_studio/publish/rouse.md"

New-Item -ItemType Directory -Force (Split-Path $outRel) | Out-Null
Set-Clipboard -Value $title

Step "Recording. Do this in the Chrome window, in order:"
@"
 1. Inspector: click 'Assert text', then the channel name. (Wrong channel? Close and stop.)
 2. Create > Upload videos > select:
      $video
 3. Title: paste (Ctrl+V). The clipboard holds: $title
 4. Description: press Enter in THIS terminal to copy it, then paste.
 5. Thumbnail: 'Upload file' > select:
      $thumb
    No thumbnail option? Carry on; you'll be asked at the end.
 6. Audience: 'No, it's not made for kids'. 'Show more': add the tag history. Altered content: No.
 7. Next, Next, Next. Visibility: Schedule, a date months out, then Schedule.
 8. In the confirmation, click the video link, then close the dialog.
 9. Open the video's Details. Inspector: 'Assert value' on the title box, then the description box.
10. Close the browser window. Then delete the test video in Studio (by hand, not while recording).
"@ | Write-Host

$codegen = Start-Process -FilePath $py -PassThru -NoNewWindow -ArgumentList @(
  "-m", "playwright", "codegen", "--channel", "chrome", "--target", "python",
  "-o", "`"$outRel`"", "--user-data-dir", "`"$profileDir`"", "https://studio.youtube.com")

Read-Host "`nPress Enter to copy the description" | Out-Null
Set-Clipboard -Value $desc
Write-Host "Description copied. Close the browser window when you're done."
$codegen.WaitForExit()

Step "Saving the recording"
Check (Test-Path $outRel) "codegen wrote nothing to $outRel"
# Keep the Windows username and local folders out of git.
$text = Get-Content $outRel -Raw -Encoding UTF8
$text = $text.Replace($repo.Replace('\', '\\'), '<repo>').Replace($repo, '<repo>')
$text = $text.Replace($HOME.Replace('\', '\\'), '<home>').Replace($HOME, '<home>')
Set-Content $outRel $text -Encoding UTF8
Write-Host $text

$notes = Read-Host "`nAnything that differed from the list (missing thumbnail button, extra dialog, a step you skipped)? Type it, or Enter for none"
Set-Content $notesRel ("Recorded " + (Get-Date -Format s) + "`r`nNotes: " + ($(if ($notes) { $notes } else { "none" }))) -Encoding UTF8

$ok = Read-Host "Commit and push the recording to main? Check the code above for anything private first. [y/N]"
if ($ok -ne "y") { Write-Host "Not committed. Files are in whatitcost\posting\recorded\"; exit 0 }
git add $outRel $notesRel
git commit -m "Posting: codegen recording of a YouTube upload (Rouse part 2)"
Check ($LASTEXITCODE -eq 0) "git commit failed (see above); the files are in whatitcost\posting\recorded\"
git pull --rebase
Check ($LASTEXITCODE -eq 0) "git pull --rebase failed; the commit is local"
git push origin HEAD:main
Check ($LASTEXITCODE -eq 0) "push failed; the commit is local, push it by hand"
Step "Pushed. Tell Claude it's in."
