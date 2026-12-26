# Video packages, approval gate and twice-daily posting

* **Author:** bchung2017
* **Date:** 2026-12-26

## Overview

Each video becomes one package: a folder holding one record (`video.json`) with everything about that video, its text, the files it points to (by path and SHA-256), its approval and every posting attempt. The folder's location is its state. Packages move through piles:

`generated` (completed video generation) -> operator approval -> `queued` (ready for posting) -> `done` or `error`

Windows Task Scheduler on the poster laptop runs the poster at 6 AM and 6 PM. Each slot takes queued packages in order and posts until one succeeds. A package whose run fails goes to `error` and is never tried again; the next package is tried in the same slot, with no limit on attempts. A package that is already public when its run stops counts as done. There are no alerts: the operator reads the folders and a log.

Production makes shorts only. Each short is rendered twice from the same scene, upright (1080x1920) and wide (1920x1080, under the existing landscape framing rules). Every five approved shorts, their wide renders are joined into one long video with nothing added. The long gets its own package and goes through the same approval and queue.

Seven reviewers read this independently (design, codebase details, zoom-out, comprehension, implementation readiness, structural, inventive catalyst). The analysis below merges their findings. Where five or more reached the same point independently, that is noted.

## Analysis

### 1. Poster faults would empty the queue (raised by all seven)

The rule "a failed video goes to error, try the next one, no limit" is safe only when the failure belongs to that video. Most stops so far belonged to the poster, not the video. Part 3's title selector bug would have failed every video in turn, and the same goes for:

* the profile being signed out, or a sign-in or captcha prompt;
* Studio opening on the wrong channel;
* a Studio layout change;
* git or LFS failing;
* the operator having the poster's Chrome profile open.

At 6 AM, any of these moves the whole queue into `error` within minutes. Every attempt that got past the file step also leaves a private draft in Studio. Restoring the queue means moving each folder back by hand, in order.

The resolution that keeps the operator's decision: split stops into two classes.

* **Video faults:** the package's own files or text are wrong (hash mismatch, changed notes, a field YouTube rejects), or the read-back did not match. The package goes to `error` and the next one is tried.
* **Poster faults:** anything before the file is chosen, plus git, LFS, the profile lock and crashes. The slot ends, the package stays queued, and the slot log says why. Nothing was done on YouTube, so this is not a retry.

Before taking any package, the slot also runs a probe that uploads nothing: Studio opens on the configured channel and the Upload button is visible.

The reviewers split on `selector` stops after the upload has started: some count them as video faults, others as poster faults. Either way the record must say which class applied.

### 2. "Already public counts as done" needs evidence, and a killed run can post twice (five reviewers)

Today the outcome is written only after the run ends. If the laptop sleeps, reboots or loses power between the Publish click and that write, nothing is recorded. The package is still queued, and the next slot uploads it again.

The rule "public when stopped = done" can't be applied from the stop kind either. A timeout while capturing the link reports `selector`, but the video may be public. The 20-minute give-up while YouTube's checks run reports `unexpected` and leaves an unpublished draft.

Resolution:

* Record the YouTube video ID as soon as the file is in. The details panel's `#video-link` shows it from that moment, which part 3's saved page confirms.
* Write an "in flight" marker, committed before the browser opens, and a `publish_clicked` marker before clicking Publish.
* Decide `done` or `error` from the furthest point reached, never from the stop kind:
  * confirmation link captured: public, so `done`;
  * Publish clicked without confirmation: outcome unknown, so the slot ends;
  * upload done but not published: `error`, recording the draft's ID.
* At the start of every slot, settle any leftover marker. Either open the video by ID in Studio and read its visibility, or move it to `error` as "outcome unknown, check Studio". It is never uploaded again.
* An `error` package that has a draft ID refuses a move back to the queue until the operator deletes the draft or marks the package done.

### 3. Hidden problems inside `done` (six reviewers)

The read-back exists to catch wrong text going live. Under the new rule, a read-back mismatch lands quietly in `done` next to clean posts. Parts 4 and 5 are both in this state now: both are public, and their text was not read back.

Resolution: the record keeps `readback: match | mismatch | not_run`, and a mismatch is visible in a plain folder listing, as a marker file or a status line in the slot log.

### 4. Unattended blockers in today's code (five or more reviewers)

* **The run waits for Enter.** `post.py` waits for a keypress on any stop. Under Task Scheduler nobody presses it, so the run lock and the Chrome profile stay held and later slots fail. The scheduled entry point must never read input and must close the browser on every outcome.
* **The stale-lock check is broken on Windows.** The run lock checks a stale process with `os.kill(pid, 0)`. On Windows, signal 0 is `CTRL_C_EVENT`, so the call sends a Ctrl+C to the process group instead of checking anything, and a dead process ID raises `OSError`, which isn't caught. After any crash, `.run.lock` stays behind and every later slot fails silently. Replace it with a lock the OS releases when the process dies (`msvcrt.locking` on an open handle, or a named mutex). Also set Task Scheduler's "Do not start a new instance".
* **The hand-run path approves for you.** `post.py` marks what it runs as approved, which bypasses the gate. The scheduled runner takes only queued packages. A manual post of an unapproved package needs an explicit flag that records itself.
* **Text encoding on Windows.** `queue.py` reads JSON without `encoding="utf-8"`. Non-ASCII text (a curly quote, a dash) would be read in the Windows code page, typed into YouTube garbled, and then pass the read-back, which compares against the same garbled text.

### 5. Order (six reviewers)

"Default name order" means two different orders:

* Python sorts names character by character, so `ch10` comes before `ch2`. Windows Explorer, where the operator looks, sorts the numbers by value.
* The long's position depends on what it happens to be called.
* Today's code orders by the time the `approved` file was written, and git doesn't keep those times across machines.

Resolution: approval gives the package a zero-padded sequence prefix as it enters the queue (`0007-<id>`). Name order is then approval order in both tools, and "the long takes the next free slot" holds by construction.

### 6. Folder layout, single record, and git between two machines (five reviewers)

* **One source of truth.** The pile is the state. `video.json` holds a history of moves and attempts but no status field that could disagree with the folder. The `approved` marker file goes away.
* **IDs.** Every command finds a package by ID across all piles. An ID in `done`, `error` or `dropped` is never reused, so rebuilding notes can't recreate a posted video as a fresh package and post it twice. That is a concrete bug the new layout would introduce.
* **Run evidence.** The ignore rule `posts/*/runs/` stops matching one folder deeper, which would commit screenshots, traces and page dumps (one `error.json` was 6.5 MB). Keep run evidence outside the moving folders, in `posts/_runs/<id>/<run>/` under one ignore rule. The record stores a short self-contained stop summary, so the first look needs only the repo.
* **Writers.** The operator's machine only moves `generated` to `queued`. The laptop only moves `queued` to `done` or `error`. Each move is one commit, staged with `git add -A` over the old and new paths. A failed pull or push is a poster fault, so the slot ends, and the laptop pushes any unpushed commits at the start of the next slot before reading the queue.

### 7. Logs, since there are no alerts (four reviewers)

Nothing today shows that a slot ran. A sleeping laptop, a disabled task, an empty queue and a hang all look the same: nothing moved.

Resolution: an append-only slot log, committed, with one block per slot even when nothing is posted. Each block records:

* scheduled and actual start time, in local time with the offset;
* the poster's git commit;
* the pull result;
* the queue as read;
* each attempt, with its class, kind and step;
* the end time.

`post.ps1` writes its early exits to the same file. Every run record carries the poster commit too: part 3's record shows why, since only its selector text revealed which code had run.

### 8. Files the poster can fetch (four reviewers)

Unapproved renders live in the git-ignored `out/`, and the poster can only fetch files that are committed through LFS. Resolution:

* **Approval promotes the file.** It copies the upright render into `samples/`, checks it against the hash recorded at build, commits it through LFS and moves the package to the queue. A rejected video never enters LFS history.
* **Wide renders stay off LFS.** They are only an input to the join, which runs on the build machine, so they stay in `out/`. The long's record keeps their hashes as provenance, and only the joined long is committed.
* **Files are never overwritten.** Promoted files are named by content (for example `samples/<id>/<sha12>.mp4`), so re-rendering never breaks an approved package's hash.

### 9. The long video

* **Its text has no source.** The poster generates nothing, and a join of five separate shorts has no script. Options:
  * a description built by code: a timestamped chapter list from the five approved short titles and their exact durations. YouTube turns it into chapters, which partly answers "five hooks, no thread".
  * a title written by the operator at the long's approval.
  * Thumbnail: none, or a still taken from the wide renders.
* **Group membership is fixed at join time.** The long's record lists the five short IDs and their wide-render hashes, and each short records which long it went into. The count is "approved shorts that no long lists yet", with no counter file. Shorts approved before this change (all of Rouse) never count, otherwise the first long would rebuild the dropped Rouse film.
* **The wide renders need sound.** The sound step muxes only the upright file today, so five wide renders joined as they are give a silent long. The wide render needs the same mix, and the build refuses a wide file with no audio stream.
* **The wide frame needs checking at the short's approval.** `check.cjs --land` must pass at build. Otherwise wide-frame faults surface five shorts later, when the short may already be live.
* **The join re-encodes and normalises loudness.** A plain stream copy can drift at the joins, and the five mixes may differ in volume.
* **Length limits.** A channel that isn't verified can't upload more than 15 minutes, which is 5 x 180 s. The build rejects longs at that limit.
* **Possible policy issue.** A long made only of already-posted Shorts, with nothing added, may fall under YouTube's reused-content rule if the channel applies for monetization.

### 10. Mismatch upstream (two reviewers)

The research stage's script call still targets about 9 minutes (1,200 to 1,400 words) with a 15-second cold open. Shorts-only production needs a short-form target, about 220 to 280 words if five shorts are to reach 8 minutes. Otherwise each short has no defined source of text.

### Ideal final result

The operator does two things: approve, and look at `error`. Approval is one command that promotes the file, numbers the package, commits it, and on the fifth short joins the wide renders and leaves the long in `generated`. Each slot settles any unclear package by video ID, probes Studio, then posts in approval order. Poster faults end the slot without touching packages. Every package's folder and `video.json` say where it is, what was posted and what to check. There is no daemon and no dashboard.

## Goals vs. Non-Goals

* **In-Scope Goals:**
  * one record per video;
  * piles as folders (`generated`, `queued`, `done`, `error`, `dropped`);
  * approval tied to file hashes, which promotes the file;
  * sequence-numbered queue order;
  * two fixed daily slots from Task Scheduler;
  * the poster-fault and video-fault split;
  * no automatic retry of a package;
  * an "in flight" marker and settling unclear packages by video ID;
  * a read-back flag in `done`;
  * the slot log;
  * upright and wide renders from one scene;
  * a joined long every five approved shorts, through the same gate;
  * migrating the current Rouse state;
  * a Windows-safe lock and UTF-8 everywhere;
  * DESIGN.md and CLAUDE.md rewritten in the same change.
* **Out-of-Scope Non-Goals:**
  * TikTok;
  * alerts or notifications;
  * the `postd` daemon, its LAN API and the dashboard (to be deleted);
  * added content in the long;
  * a connecting thread across the five shorts (known limitation);
  * scheduled publish times;
  * pinned comments and tags;
  * API posting;
  * any model call at posting time;
  * making new videos as part of this change.

## Alternatives Weighed

* **Build straight into the queue.** Rejected by author: a typo or wrong render would go public within 12 hours with nobody having looked. The approval gate was kept.
* **Crop shorts from a landscape render.** Rejected by author: a 9:16 crop of 1080p is 608 pixels wide; the wide frame shows only the top four-fifths of the upright frame; and captions sit at different heights. Rendering twice from one scene was chosen.
* **Long film first, shorts cut from it (the Rouse method).** Rejected by author: Rouse was an experiment. Shorts-first keeps narration, mix and scenes per short.
* **Copy the rendered files into each package.** Rejected: it doubles LFS storage, and repo size was a past problem. Packages point by path and hash, and approval promotes the one posted file.
* **The daemon's 15-minute scheduler as the clock.** Rejected: a second clock could post twice in a slot. Task Scheduler is the only clock.
* **A limit on attempts per slot.** Not chosen by author: the queue is small. The poster-fault split is proposed instead, so a broken setup doesn't drain the queue while video faults still pass over.
* **Alerting** (a phone notification, email, a Windows notification). Rejected by author: the operator checks logs and folders.
* **Render the wide version only when a group of five is complete.** Possible, but reviewers recommend rendering both at build, so wide-frame faults show up at the short's approval.
* **A status field in the record, not the folder, as the state.** Possible, but folders were kept because they are what the operator looks at. The record keeps history only.
* **Fix the lock's stale-process check, or delete the lock.** One reviewer proposed relying on Task Scheduler's single instance and Chrome's own profile lock. The others want an OS-released lock. Undecided.

## Key Decisions & Staging for Next Steps

Decided:

* A failed video goes to `error`, is never retried, and the next video is tried in the same slot, with no cap.
* A video that is public when its run stops is `done`.
* No alerts.
* An approval gate between build and queue.
* Shorts only, each rendered upright and wide from one scene.
* Five approved shorts make one joined long, with nothing added, approved and queued like a short.
* The starting state:
  * the queue is empty;
  * Rouse parts 2 to 5 are live (part 5 at youtube.com/shorts/MrYMsFqD32U, recorded 2026-12-26; its text is not yet confirmed);
  * part 1 is unposted;
  * the fire short and the Rouse long film are dropped.

Open, for the operator:

1. Adopt the poster-fault and video-fault split? Which stop kinds after the upload has started count as poster faults?
2. Where do the long's title, description and thumbnail come from: a code-built chapter description plus an operator-written title, or something else?
3. Does approval promote the upright file from `out/` into `samples/` and LFS, with wide renders staying off LFS?
4. Sequence numbers assigned at approval, with the long numbered when it is approved?
5. Does the research stage change to short-form scripts, and is 8 minutes a target or whatever five shorts add up to?
6. Task Scheduler settings:
   * should a missed slot run when the laptop wakes, or be skipped?
   * run only while the user is logged on;
   * wake the computer;
   * do not start a new instance;
   * an overall deadline per slot.
7. Delete `postd`, the dashboard and `tiktok.py` outright?
8. Migration:
   * parts 2 to 5 go to `done`;
   * part 1 goes to `generated`;
   * the fire short and the long film go to `dropped`;
   * Rouse never counts toward a group.

Proposed build order (implementation-readiness reviewer):

1. The Windows lock, a scheduled runner that never prompts, the in-flight marker, and UTF-8.
2. The migration table, checked against the channel.
3. The layout and record, with a schema version, ported readers and the new ignore rule.
4. One supervised slot with a single queued short.
5. Only then the wide render, the join and the long.
