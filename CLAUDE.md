# CLAUDE.md

Seed context for sessions in this repo. Read `docs/` before proposing design changes.

## Project

Batch pipeline: pro CS2 match demo → ranked plays → grounded script → 2D radar
breakdown + 3 s POV hook → vertical MP4 → operator review → post at T+24h to
YouTube Shorts and TikTok. Single operator/builder. Stage: code end to end in
`cs2pipe/`, tested on synthetic timelines (`tests/conftest.py`) and parsed/rendered on one
real demo (branch `demo-fixture`, LFS: Imperial vs Liquid, Cache, 13-16). README "Not done"
lists the gaps.

## Code conventions

- Python 3.11+, package `cs2pipe`, one module per pipeline stage, SQLite ledger as the only state.
- Run tests with `.venv/bin/python -m pytest -q`; CI runs the same on push.
- Each stage enforces its own entry gate (README layout table). Keep gates at the point of
  action, e.g. `post.py` re-checks approval and the 24 h delay itself.
- demoparser2 column names live only in `parse.py`. They matched the first real demo
  (patch 14200). Admin round restarts log a self-kill per player at the restart tick;
  `parse.py` drops kills before freeze end for that reason.
- Demo fixtures live only on the `demo-fixture` branch (Git LFS, ~0.5 GB each). Never merge
  it into main; GitHub Free has 10 GiB LFS storage and 10 GiB/month bandwidth.
- Narration uses the Anthropic SDK (`claude-opus-5-5`, structured JSON output, server-side
  refusal fallback). Tests use `tests.conftest.FakeClient`; never call the API in tests.

## Hard constraints (decided by the operator)

- No broadcast video, no caster audio, no live capture. Footage comes from demos only.
- Format: first 3 s is the play, the rest is breakdown.
- Post no earlier than 24 h after the match ends.
- CS2 first; other games come later as adapters on the same timeline schema.

## Treat as proposals, not decisions

Component names, build order, Liquipedia as results source, the review gate,
hand-set ranking weights, the citation verifier, and every numeric threshold.
See `docs/decisions.md`. Flag when work depends on one of these.

## Unresolved — don't assume an answer

- Demo source and latency (HLTV / organizer / FACEIT unverified).
- Whether CS2 demo playback can be scripted for hands-free POV capture.
- LLM/TTS spend cap.

## Build order

Follow `docs/roadmap.md` section 3. Each step has a pass check; a step counts as
done only when its check passes. Code existing for a step is not the same as its
check passing: the only roadmap check passed so far is step 3 (`parse.py`: all 10 players' K-D matched
HLTV for Imperial vs Liquid, Cache, 2026-11-27), which confirms demoparser2 as the parser. Intake
automation (Liquipedia poll) is last; until then, demos and sidecars go into the
intake folder by hand.

## Narration rule

Every script sentence must cite an event ID from the timeline; the verifier
rejects uncited sentences. Feed the model callout names and derived facts, not
raw coordinates. 80–100 words, two or three causal beats.

## three_studio (history videos, separate from the CS2 pipeline)

Low-poly three.js films rendered headlessly (`node render.cjs --shot <name>`), narrated through ElevenLabs.
The 15 s film (`src/film.js`, sample in `three_studio/samples/`) is published and final; don't change it.
The 15 s fire short (`--shot fire_short`, sample `samples/rouse_fire_15s.mp4`) is an edit of the long film, not a film of its own:
`src/fire_short.json` places the long film's sentences and pictures, and `fire_short_audio.py mix` cuts its sound. It generates nothing.
The five chapter shorts (`--shot rouse_ch1` .. `rouse_ch5`, samples `samples/rouse_ch<N>.mp4`, 81 to 124 s) are runs of whole sections of the
long film, upright and unchanged: `src/rouse_chapters.json` names the sections and `rouse_chapters_audio.py mix` cuts the long film's own mix
to match. They generate nothing either.
Thumbnails, titles and descriptions for posting live in `three_studio/publish/` (`node rouse_thumbs.cjs` draws the thumbnails from the
films' own 2D scenes). The operator's reference for thumbnail formats is `three_studio/reference/thumbnail_formats/` (screenshots and a digest).

Rules set by the operator:

- Merge to main after every commit (deploy skill, `DEPLOY_VERIFY=".venv/bin/python -m pytest -q"`, never pipe its output).
- 2D stick-figure scenes are the main medium. 3D is used rarely, only where a render relays information: geography,
  cutaways, machines, counts, charts, maps (the 15 s film's derrick against the hills is the model). No humanoid models in 3D for now, moving or still, and no organic motion
  in 3D (animated figures were cut for clipping; costumed characters got `src/drama.js` rejected; the posed white figure
  at the lamp read as a mannequin and was cut). `statues()` in `src/long_kit.js` is no longer called
  from `rouse_long.js`: add none. People and human motion go in 2D interactions (`src/rouse_2d.js`, figures from
  `src/stick2d.js`): full-frame clips of characters talking and acting out the narration.
- One 3D environment at most 15 s at a stretch (`rouse_long.js` checks it); then cut to another environment that fits the
  topic, or to a 2D scene showing what happened there. 2D scenes may follow one another.
- No void in a 3D shot: every camera ray must end on modelled geometry (terrain, forest, water, banks) or on the sky, never
  on the bare ground plane beyond the set. Carry the terrain and forest further out, or widen the river and its banks,
  until the frame is covered in both shapes. `node check.cjs [--land]` casts the rays. Diagram sets on a dark
  backdrop (bottle, cutaway, book, lamp, stacks) are exempt: the check lists them and fails outdoor sets only.
- Contact: whenever a stick figure touches an object, the limb is solved backwards from the contact point on the object
  (`hold()` in `src/rouse_2d.js`), as hand-to-hand contact is between figures. An object never moves beside hands that mime.
  `hold()` reports a hand that cannot get to its object: change the pose or the object until `node check.cjs [--land]` reports nothing.
  stickbook's `roll_barrel` and `carry_person` stop short of their objects; they are posed here (`pushBarrel()`, `carry()`)
  until that is fixed in stickbook.
- Entrances: nobody appears inside the frame. A figure is in the picture from the first frame of its cut, or comes in over an
  edge of the frame (from beside or behind the camera), or was already drawn at a distance before the camera moved in on it.
  No figure pops up in a crowd, out of a fire or from behind scenery, and none is swapped for another mid-cut.
- Starts: a cut never opens on a figure in the rest pose (standing, arms down), nor on the first frames of a keyframed
  action that begins from it, nor on a figure that stands still and then starts to move. Cut in with the motion under
  way: time the cue before the cut, or start the action part-way in. Bystanders get a stance or an idle (`talk()`), not `STAND`.
  `node check.cjs [--land]` reports both faults (`entrance error`, `start error`) for every 2D cut; fix until it reports nothing.
- 2D figures and their actions come from stickbook (`three_studio/stickbook`, a git submodule of `bchung2017/stickbook`; run
  `git submodule update --init` before rendering). A scene plays an approved action from its dictionary wherever one exists
  (`act()` in `src/rouse_2d.js`) and only paints the place around it. Actions are added, changed and reviewed in stickbook,
  not here; motion with no entry yet (running, walking, sitting) is posed from stickbook's kit.
- Derricks are always the derrick model (`derrick()` in `src/rouse_fire.js`), never cone stand-ins; it is heavier, so
  draw fewer of them rather than substitute.
- 3D camera: the sweeping low wide-angle drone move (`DRONE` in `src/rouse_long.js`) only now and then (every fourth
  outdoor cut); constant drone moves are nauseating. Other shots use the plain lens and a slow push.
- Keep it moving: no view held longer than about 5 s without action or a cut. Populate sets with cheap scenery noise
  (trees, rocks, grass, smoke, birds).
- No on-screen stand-ins for text (dashes for handwriting read as fake). Show real words or show nothing.
- Captions sit at 68% of frame height; keep every shot's subject above that line.
- Landscape (`node render.cjs --shot rouse_long --land`, 1920 x 1080) is the same film, not a second one: a wide frame shows
  the top four-fifths of the portrait frame at the same lens with more to either side, so captions sit at 85% of its height.
  A 3D set that needs another window sets `crop`; a 2D scene has its window in `LANDVIEW` (`src/rouse_2d.js`) and its extra
  dressing behind `land`. Frame for portrait first, then check the wide frame.
- Lock the script before generating narration. Scripts live in `three_studio/scripts/` with their sources and
  single-source flags; state only what a source there supports.
- Check renders with a few contact sheets, not frame by frame. No multi-agent research workflows unless asked.
- Read `three_studio/eye-test.md` before staging, animating or cutting, and check every contact sheet against it. A new critique from the operator goes into that file the day it is made.
- Only final videos go in `three_studio/samples/`; everything else stays in the git-ignored `out/`.
- Don't mention how the videos are made in titles or descriptions.

Narration: `drama_audio.py` is the pattern (per-line TTS with word timings -> `src/*_timeline.json` -> cuts and
captions). Voice ID is in that file. The ElevenLabs key is injected by the environment's network proxy for
api.elevenlabs.io; there is no env var and none should be added.
