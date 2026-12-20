"""web.py: the review queue. Approve or kill each idea (dossier), then each script (brief).

HTTP Basic auth, password in REVIEW_PASSWORD. Approving a brief commits it to GITHUB_REPO as briefs/<lead_id>.md
when GITHUB_TOKEN is set; that file is what production reads.
"""
from __future__ import annotations

import base64
import hmac
import json
import os

import requests

from flask import Flask, Response, redirect, render_template_string, request

from .store import Store

app = Flask(__name__)
_store = None

PAGE = """<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>What It Cost: review</title>
<style>body{font:16px/1.5 system-ui;max-width:820px;margin:2rem auto;padding:0 1rem;background:#091932;color:#f8e3c4}
a{color:#fda22d}article{border-top:1px solid #33456a;padding:1rem 0}.bad{color:#ed5a17}.ok{color:#8fd19e}
blockquote{margin:.2rem 0 .8rem 1rem;opacity:.85}pre{white-space:pre-wrap;font:14px/1.5 ui-monospace,monospace}button{font:inherit;padding:.3rem .9rem;margin-right:.5rem}</style>
<h1>Review queue</h1><p>Spent this month: ${{ '%.2f'|format(spent) }}</p>
<h2>Scripts</h2>
{% for b in briefs %}<article><h3>{{ b.title }} <small>({{ b.status }}{{ ', exported to ' ~ b.exported_to if b.exported_to }})</small></h3>
{% for p in b.checks.problems %}<p class=bad>Check: {{ p }}</p>{% endfor %}
<details><summary>{{ b.words }} words, {{ b.script.sections|length }} sections</summary><pre>{{ b.markdown }}</pre></details>
{% if b.status in ('pending', 'check_failed') %}<form method=post action="/brief/{{ b.lead_id }}">
<button name=status value=approved>Approve</button><button name=status value=killed>Kill</button></form>{% endif %}
</article>{% else %}<p>Nothing yet.</p>{% endfor %}
<h2>Ideas</h2>
{% for d in rows %}<article><h3>{{ d.title }} <small>({{ d.status }})</small></h3>
<p>{{ d.dossier.summary }}</p>
<p>{{ d.dossier.event_year }} · deaths: {{ d.dossier.deaths.count }} · response: {{ d.dossier.response.what }}</p>
{% for p in d.checks.problems %}<p class=bad>Gate: {{ p }}</p>{% endfor %}
{% for f in d.dossier.facts %}<div><b>{{ f.id }}</b> {{ f.claim }}
<span class="{{ 'ok' if d.checks.facts[f.id] == 'ok' else 'bad' }}">[{{ d.checks.facts[f.id] }}]</span>
<blockquote>"{{ f.quote }}" <a href="{{ f.url }}">{{ f.source_title }}</a>{{ ' (primary)' if f.primary }}</blockquote></div>{% endfor %}
{% if d.status in ('pending', 'gate_failed') %}<form method=post action="/review/{{ d.lead_id }}">
<button name=status value=approved>Approve</button><button name=status value=killed>Kill</button></form>{% endif %}
</article>{% else %}<p>Nothing yet.</p>{% endfor %}"""


def store() -> Store:
    global _store
    _store = _store or Store()
    return _store


@app.before_request
def auth():
    password = os.environ.get("REVIEW_PASSWORD")
    given = request.authorization.password if request.authorization else ""
    if not password or not hmac.compare_digest(given or "", password):
        return Response("Sign in", 401, {"WWW-Authenticate": 'Basic realm="review"'})


def export(lead_id: str, markdown: str) -> str | None:
    """Commit the brief to the repo. Returns its path, or None when no token is configured."""
    token, repo = os.environ.get("GITHUB_TOKEN"), os.environ.get("GITHUB_REPO")
    if not token or not repo:
        return None
    path = f"briefs/{lead_id}.md"
    url = f"https://api.github.com/repos/{repo}/contents/{path}"
    headers = {"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"}
    branch = os.environ.get("GITHUB_BRANCH", "main")
    existing = requests.get(url, headers=headers, params={"ref": branch}, timeout=20)
    body = {"message": f"Add brief: {lead_id}", "branch": branch, "content": base64.b64encode(markdown.encode()).decode()}
    if existing.status_code == 200:
        body["sha"] = existing.json()["sha"]
    requests.put(url, headers=headers, json=body, timeout=20).raise_for_status()
    return path


@app.get("/")
def index():
    rows = [{**d, "dossier": json.loads(d["dossier_json"]), "checks": json.loads(d["checks_json"])} for d in store().dossiers()]
    briefs = [{**b, "script": json.loads(b["script_json"]), "checks": json.loads(b["checks_json"])} for b in store().briefs()]
    for b in briefs:
        b["words"] = sum(len(line["text"].split()) for s in b["script"]["sections"] for line in s["lines"])
    return render_template_string(PAGE, rows=rows, briefs=briefs, spent=store().spent_this_month())


@app.post("/brief/<lead_id>")
def review_brief(lead_id):
    status, brief = request.form["status"], store().brief(lead_id)
    if brief and status == "approved":
        store().review_brief(lead_id, status, export(lead_id, brief["markdown"]))
    elif brief and status == "killed":
        store().review_brief(lead_id, status)
    return redirect("/")
@app.post("/review/<lead_id>")
def review(lead_id):
    if request.form["status"] in ("approved", "killed"):
        store().review(lead_id, request.form["status"])
    return redirect("/")
