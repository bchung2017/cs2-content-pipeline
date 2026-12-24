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

A post is due when `approved` exists and `result.json` does not, or `result.json` says `stopped`. Oldest approval first.

## post.json

Built by `posting/package.py` from `briefs/<lead_id>.md` and the video files. No model calls; a field that does not
fit is an error for the operator, never rewritten.

```json
{
  "lead_id": "rouse-1861",
  "brief_sha": "…",
  "long": {"file": "three_studio/samples/rouse_long_land.mp4", "sha256": "…"},
  "short": {"file": "three_studio/samples/oil_1861_15s.mp4", "sha256": "…"},
  "thumbnail": {"file": "…", "sha256": "…"},
  "publish_at": "2027-01-07T15:00:00-05:00",
  "youtube": {
    "title": "…", "description": "…  + Sources, appended by code", "tags": ["…"],
    "short_title": "…", "short_description": "…",
    "made_for_kids": false,
    "altered_content": false,
    "pinned_comment": "…"
  },
  "tiktok": {"caption": "short_title + hashtags", "ai_generated_label": "operator decides"}
}
```

Rules:

- Title, Short title, description, hashtags and pinned comment come verbatim from the brief's `## Post` section, which
  passed `script.check` and was approved with the script.
- Sources are appended to the description by code from the brief's `## Sources`, in a fixed format.
- `made_for_kids`, `altered_content` and the TikTok AI label are the operator's answers, set once in a config and copied
  in; the script never decides them. (Platforms ask both at upload. Whether a narrated animation needs a synthetic-content
  label is the operator's call against each platform's current wording; it is not the same as saying how the video is
  made in its text, which CLAUDE.md rules out.)
- Limits are checked against each platform's current limits, kept in one table in `package.py`.
- `publish_at` comes from a fixed weekly slot list unless the operator sets it.

## A run, YouTube

1. `git pull`; pick the due post; check the video and thumbnail hashes against `post.json`.
2. Open YouTube Studio. If it is not signed in to the expected channel, stop.
3. Upload the long video. Fill title, description, thumbnail, tags; answer the audience and altered-content questions
   from `post.json`.
4. Visibility: Schedule at `publish_at`. Never Public, never "publish now".
5. The Short: same, with its own title and description, scheduled at its own slot.
6. Read back: reopen each video's details page and compare every field to `post.json`, character for character.
7. Write `result.json` (status `scheduled`, video URLs, what was checked), commit and push it.
8. Pinned comment: a second run after `publish_at` (commenting on a scheduled video is probably not possible before it
   goes live; unverified). Post the comment, pin it, check it reads as approved, update `result.json` to `live`.

## A run, TikTok

Same shape through TikTok's web uploader: upload the Short, caption from `post.json`, schedule if the web uploader offers
it (unverified), read back, record. If the web uploader cannot do something the post needs, the run stops and says so
rather than falling back to the phone.

## Stops

The run stops, writes `result.json` with status `stopped` and the reason, and notifies the operator. It does not retry
in a loop or try another route. It stops on:

- a captcha, login, 2FA or "confirm it's you" prompt
- the wrong channel or account signed in
- a hash mismatch, a missing file, or a brief that changed since `post.json` was built
- a field the page will not accept, or a read-back that does not match
- any page, dialog or warning it was not told about (copyright claim, policy notice, a new required question)
- anything already posted for this lead (`result.json` exists with a URL): never post twice

It never disguises that it is automated and never works around a platform check. A stop costs one notification; a
wrong post costs the channel.

## Report

One line per run to the operator: lead, platform, `scheduled` / `live` / `stopped` + reason, links. The same lines
appear on the research stage's review page from `result.json`.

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

## Open

- The weekly slots, and whether the Short and the long video go out the same day.
- Whether the operator approves the final video by creating `approved` by hand or from the review page.
- The answers to the audience, altered-content and AI-label questions.
- The step list's exact screen wording: written after one supervised run, not guessed.
