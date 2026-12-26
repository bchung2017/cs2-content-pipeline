# Posting, v1: local

Stage 3. A script on the operator's laptop posts approved videos through the operator's own browser session. It makes
no model calls: fixed steps, fixed selectors, the same run every time. It publishes exactly what was approved,
generates nothing, and stops at anything unexpected. The platform APIs are a later
upgrade once their audits pass (weeks, no published timeline); this version needs no audit.

Status: design. Nothing here is built or tested.

## Where it runs

- `posting/run.py` on the laptop, started by the laptop's scheduler (launchd or cron) every 15 minutes. It drives a
  headed Chromium through Playwright, using a persistent browser profile kept only on the laptop and signed in once by
  hand to YouTube and TikTok. No agent and no model call at run time.
- A run starts with `git pull`. It posts only what is due and at most one video per platform per run.
- No passwords, cookies or tokens are stored by this stage beyond that browser profile. The profile never leaves the
  laptop and is never committed.
- Each platform is a fixed step list (`posting/youtube.py`, `posting/tiktok.py`): go to this URL, wait for this
  selector, fill this field from `post.json`, click this button. Selectors live in one file per platform so a Studio
  redesign is a one-file fix.
- Needs on the laptop: awake, lid open or on power with sleep off, the profile still signed in.
- Claude's part is build time only: writing the step lists from the first supervised run, and fixing a selector when a
  run stops on a changed page. A broken selector stops the run; it is never guessed around at run time.

## The queue is the repo

```
posts/<lead_id>/
  post.json          what to publish, built by code from the approved brief (below)
  approved           empty file; its presence is the operator's approval of the final video
  result.json        written by the run: what was posted, where, and what was checked
```

The videos themselves stay where production puts them (`three_studio/samples/`); `post.json` names them by path and
SHA-256, so a re-rendered file that was not approved is refused.

A post is due on a platform when `approved` exists and `result.json` has no entry for that platform. Oldest approval
first. A stopped post is not due again until the operator dismisses the stop: no automatic retries.

## post.json

Built by `posting/package.py` from a film's publish notes, `three_studio/publish/<film>.md`, one post per video:
the long film (`<film>-long`), the 15 s short (`<film>-fire-short`), and each chapter short (`<film>-ch<N>`). No model
calls: title and description are copied verbatim, the thumbnail is the one the notes name (a chapter gets
`publish/<video>_thumb.jpg` if that file exists).

```json
{
  "lead_id": "rouse-ch2",
  "source": "three_studio/publish/rouse.md",
  "source_sha": "hash of this post's own title, description, video and thumbnail in the notes",
  "publish_at": null,
  "short": {"file": "three_studio/samples/rouse_ch2.mp4", "sha256": "…"},
  "short_thumbnail": {"file": "three_studio/publish/rouse_ch2_thumb.jpg", "sha256": "…"},
  "youtube": {"made_for_kids": false, "altered_content": false,
              "short_title": "…", "short_description": "…"}
}
```

A long film has `long`, `thumbnail`, `title` and `description` instead. No `tiktok` section yet: its steps aren't
recorded.

```
python -m whatitcost.posting.package build three_studio/publish/rouse.md   # writes posts/<id>/post.json
python -m whatitcost.posting.package approve rouse-ch3                      # the operator's approval
python -m whatitcost.posting.package mark-posted rouse-ch2 youtube <url>    # posted by hand: never post again
python -m whatitcost.posting.package list
```

Rules:

- A title over 100 characters, a description over 5,000 bytes, or `<` or `>` in either is an error at build, never
  shortened. A missing video or thumbnail is an error too.
- Rebuilding after the notes change rewrites `post.json` and removes `approved`: changed text needs a new approval. A
  post already live is never rewritten; the build says so and the change is made on the platform by hand.
- Preflight re-reads the notes and stops (`input`) if this post's part of them changed since the build. An edit to
  another post in the same file doesn't touch it.
- `made_for_kids` and `altered_content` are `false` for every post; they are the operator's answers, set here once.

## A run, YouTube

From the recording in `recorded/youtube.py` (Rouse part 2, posted 2026-12-25). Steps in `youtube.py`.

1. `git pull`; pick the due post; check the video and thumbnail hashes against `post.json`.
2. Open Studio. It must land on `/channel/<youtube_channel_id>` (config); any other channel stops the run.
3. Upload videos; set the file; fill title and description; set the thumbnail (`thumbnail` for the long film,
   `short_thumbnail` for a Short); "not made for kids"; Next three times.
4. Public, then Publish: the operator's default is to post at upload. A `publish_at` in the future schedules instead
   (those selectors aren't recorded yet, so such a run stops at the first one).
5. Capture the new video's URL from the confirmation.
6. Read back on the public page: the heading contains the title, the description snippet starts with the description.
7. Write `result.json` (`live` with the URL), commit and push it if `push_results` is on.

Not recorded yet, so not done: tags ("Show more" was never opened), the altered-content question (a post that sets
`altered_content: true` stops), scheduling, and the pinned comment.

## A run, TikTok

Same shape through TikTok's web uploader: upload the Short, caption from `post.json`, schedule if the web uploader offers
it (unverified), read back, record. If the web uploader cannot do something the post needs, the run stops and says so
rather than falling back to the phone.

## Stops

The run stops, writes `result.json` with status `stopped` and the error files below, and notifies the operator. It does not retry
in a loop or try another route. It stops on:

- a captcha, login, 2FA or "confirm it's you" prompt
- the wrong channel or account signed in
- a hash mismatch, a missing file, or a brief that changed since `post.json` was built
- a field the page will not accept, or a read-back that does not match
- any page, dialog or warning it was not told about (copyright claim, policy notice, a new required question)
- anything already posted for this lead (`result.json` exists with a URL): never post twice

It never disguises that it is automated and never works around a platform check. A stop costs one notification; a
wrong post costs the channel.

## Errors

Breakage is expected while the pages are scripted by hand; what matters is that a stop says exactly where and why.
Every step in a step list has a name (`yt.upload.title`), and a stop writes `posts/<lead_id>/runs/<timestamp>/`:

- `error.json`: platform, step name, step number of total, the action (fill / click / wait), the selector, what was
  expected vs found, page URL, the exception class and message, elapsed time, and the git commit of the step list.
- `page.png`: a full-page screenshot at the moment of the stop.
- `page.html`: the page's DOM, so a changed selector can be found without rerunning.
- `trace.zip`: the Playwright trace of the whole run (opens in `playwright show-trace`; every step, screenshot and
  network call).
- `run.log`: one line per step with timing, so a stop at step 14 shows steps 1 to 13 passed.

Stops are sorted into kinds so the dashboard can say what to do:

| Kind | Meaning | Operator does |
|---|---|---|
| `selector` | an element the step waits for never appeared | fix the selector from `page.html` |
| `unexpected` | a dialog or page the steps don't know (captcha, sign-in, policy notice) | handle it in the browser, rerun |
| `input` | hash mismatch, missing file, changed brief | fix the post, rebuild `post.json` |
| `readback` | a saved field doesn't match `post.json` | check the video in Studio by hand; nothing is retried |
| `duplicate` | already posted for this lead | nothing |
| `crash` | anything else | read `trace.zip` |

A `readback` stop means something may already be live and wrong, so it is the one kind the dashboard shows in red until
the operator dismisses it.

## Two machines on the LAN

The poster machine posts; a separate dashboard, on whatever machine the operator sits at, controls and watches it.
They talk over the home network only: no port forwarding, no tunnel, nothing reachable from the internet.

### Poster daemon (`posting/postd.py`, on the poster machine)

Owns the scheduler, the browser profile and the run lock. Starts at login; runs the scheduled checks itself. Exposes a
JSON API on one LAN port and nothing else (no pages):

| Call | Does |
|---|---|
| `GET /status` | paused or running, current run (lead, platform, step n of N, step name), next scheduled check, poster commit |
| `GET /queue` | each post: due, scheduled, live, stopped (+ kind) |
| `GET /runs?lead=` | past runs with their result |
| `GET /runs/<id>/<file>` | `error.json`, `run.log`, `page.png`, `page.html`, `trace.zip` |
| `GET /events` | server-sent events: one per step started, passed or stopped, so the dashboard updates live |
| `POST /run` | `{lead_id, platform}`: run now; refused if a run holds the lock |
| `POST /pause`, `POST /resume` | the scheduler |
| `POST /dismiss` | `{run_id}`: clear a stop |
| `POST /show` | bring the browser window to the front at the stopped page, on the poster's own screen |

Every call needs `Authorization: Bearer <token>`: anyone on the Wi-Fi can reach the port and a `POST /run` posts to
the channel. The token is a long random value made once on the poster and entered once in the dashboard's config.
The daemon binds only to the one LAN address set in `local.json` (never `0.0.0.0`), so on another network, where the
laptop has a different address, it doesn't start.

### Dashboard (`posting/dashboard/`, on the operator's machine)

A standalone Flask app run locally (`http://localhost:8766`), matching the rest of the stack. It holds the poster's
address (`poster.local:8765`, or a fixed IP) and the token in a local config file, and calls the daemon from the server
side, so the token never sits in browser JavaScript and the daemon needs no CORS.

- Queue view: every post with status, publish time, and its links once scheduled.
- Live run: the step list with a tick per passed step, from `/events`.
- Stop view: kind, step name, expected vs found, message, `page.png` inline, `run.log`; download trace and DOM.
  `readback` stops stay red until dismissed.
- Buttons: run now, pause/resume, dismiss, show on poster.
- Poster unreachable: a banner saying so (and since when), not an empty page.
- Notifications: a desktop notification on the dashboard machine for every stop (it listens on `/events`). The poster
  also shows one locally. Phone push needs a service outside the LAN; later.

Later the dashboard can list more than one poster, and the Render service can take the daemon's place as the source
of what is due; the API stays the same.

## Report

One line per run: lead, platform, `scheduled` / `live` / `stopped` + kind and step, links. Shown on the dashboard, and
from `result.json` on the research stage's review page.

## Later: triggered from the Render service

Pull, not push. The Render service marks a post due in the ledger (`approved`, `publish_at`). The laptop's scheduled
script asks the Render service for due posts over HTTPS with a read-only token, runs the fixed flow, and reports the
result back. No inbound connection to the laptop, no model in the loop, and the Render service never drives a browser.

Not used: a Claude agent driving the browser, and the API's MCP connector. Both put a model call (tokens, and
non-determinism) on every post for work a fixed script does.

The step after that is no laptop: YouTube Data API from the Render service once the audit passes, the script kept
only for what the API can't do (pinning the comment).

Also later: TikTok's Content Posting API once audited, and checks on the rendered video before approval (loudness,
black or frozen frames, captions against facts) from the post-production evaluation pinned earlier.

## Posting one video by hand

```
.\post.ps1 rouse-ch4
```

Checks no Chrome holds the poster profile, pulls the repo and only that post's files from LFS, approves the post
(running it is the approval), posts, commits and pushes `approved` and `result.json` to main. The browser closes on
success and stays open on a stop. `package mark-posted` pushes its result the same way.

## Setup

Same repo on both machines. Poster:

```
pip install -r whatitcost/posting/requirements.txt && playwright install chromium
python -m whatitcost.posting.config init 192.168.1.20      # this machine's LAN address; prints the token
python -m whatitcost.posting.postd                          # then sign in to YouTube and TikTok once in its window
```

Dashboard machine:

```
pip install Flask requests
python -m whatitcost.posting.config join http://192.168.1.20:8765 <token>
python -m whatitcost.posting.dashboard.app                  # http://localhost:8766
```

`local.json` holds the token and is git-ignored. So are `posts/*/runs/` (screenshots, DOM, traces); `result.json` is
committed only if `push_results` is on.

Built so far: the daemon, the dashboard, the runner and error capture, and both step lists with every selector empty.
Until the supervised run records them, a run stops at its first step that needs a selector, with kind `selector`.

## Open

- The weekly slots, and whether the Short and the long video go out the same day.
- Whether the operator approves the final video by creating `approved` by hand or from the review page.
- The answers to the audience, altered-content and AI-label questions.
- The step list's exact screen wording: written after one supervised run, not guessed.
