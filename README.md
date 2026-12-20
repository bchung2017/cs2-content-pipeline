# What It Cost

History videos about what technological progress cost and what it bought.

- `three_studio/`: the film renderer (three.js, headless Chromium, ElevenLabs narration).
- `whatitcost/`: the research stage. Each `python -m factory.run` does one unit of work: writes the script for an
  idea you approved, else scouts the next lead. `gunicorn factory.web:app` serves the review page, where you approve
  ideas and then scripts. `render.yaml` deploys both as a cron job and a web service.
- `briefs/`: approved scripts, one Markdown file each, committed by the review page. Production starts from these.
- `old/`: the archived CS2 demo pipeline and earlier experiments.

Rules for working here are in `CLAUDE.md`.
