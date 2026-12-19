# What It Cost

History videos about what technological progress cost and what it bought.

- `three_studio/`: the film renderer (three.js, headless Chromium, ElevenLabs narration).
- `whatitcost/`: the research stage. `python -m factory.run seed`, then `python -m factory.run` researches one
  lead; `gunicorn factory.web:app` serves the review page. `render.yaml` deploys both as a cron job and a web service.
- `old/`: the archived CS2 demo pipeline and earlier experiments.

Rules for working here are in `CLAUDE.md`.
