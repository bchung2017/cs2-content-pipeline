# CLAUDE.md

Seed context for sessions in this repo.

## Project

"What It Cost": short and long history videos about economic growth driven by technological change, what it
cost in lives, and what was learned. Single operator/builder.

| Path | What | State |
|---|---|---|
| `three_studio/` | Low-poly three.js films, rendered headlessly, narrated through ElevenLabs | In use |
| `whatitcost/` | Research stage: one lead -> sourced dossier -> deterministic checks -> review page. Deployed from `render.yaml` | New, not yet run against the API |
| `old/` | The CS2 demo pipeline (`cs2pipe`), Blender experiments, research notes, logo candidates | Archived. Don't extend it or read it for conventions |

`old/CLAUDE.md` holds the CS2 pipeline's rules, for anyone reviving it. The `demo-fixture` branch (Git LFS demos)
belongs to that pipeline; never merge it into main.

## whatitcost (research stage)

- One Messages API turn per lead (`claude-opus-5-5`, server-side web search and fetch, server-side refusal
  fallback); the model ends by calling `submit_dossier`. No agent loops, no retries: a failed lead waits for the operator.
- `verify.py` makes no model calls. A fact counts only if its quote is found on the page it cites.
- Spend is bounded by `MAX_SEARCHES`, `MAX_FETCHES`, `MAX_OUTPUT_TOKENS` and `MONTHLY_CAP_USD`; every run is logged with its cost.
- State is one ledger: SQLite by default, Postgres when `DATABASE_URL` is set, tables inside `DB_SCHEMA`.
- Tests use a fake client; never call the API or the network in tests. `pytest -q` at the repo root runs them.

## three_studio (the films)

Low-poly three.js films rendered headlessly (`node render.cjs --shot <name>`), narrated through ElevenLabs.
The 15 s film (`src/film.js`, sample in `three_studio/samples/`) is published and final; don't change it.

Rules set by the operator:

- Merge to main after every commit (deploy skill, `DEPLOY_VERIFY=".venv/bin/python -m pytest -q"`, never pipe its output).
- Infographic style only: machines, cross-sections, counts, charts, maps, objects. No rigged human figures;
  the drama cut (`src/drama.js`, `src/actor.js`) was rejected for that and is kept only as a code pattern.
- No on-screen stand-ins for text (dashes for handwriting read as fake). Show real words or show nothing.
- Captions sit at 68% of frame height; keep every shot's subject above that line.
- Lock the script before generating narration. Scripts live in `three_studio/scripts/` with their sources and
  single-source flags; state only what a source there supports.
- Check renders with a few contact sheets, not frame by frame. No multi-agent research workflows unless asked.
- Only final videos go in `three_studio/samples/`; everything else stays in the git-ignored `out/`.
- Don't mention how the videos are made in titles or descriptions.

Narration: `drama_audio.py` is the pattern (per-line TTS with word timings -> `src/*_timeline.json` -> cuts and
captions). Voice ID is in that file. The ElevenLabs key is injected by the environment's network proxy for
api.elevenlabs.io; there is no env var and none should be added.
