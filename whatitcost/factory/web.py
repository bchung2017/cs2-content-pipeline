"""web.py: the review queue. One page; approve or kill each dossier. HTTP Basic auth, password in REVIEW_PASSWORD."""
from __future__ import annotations

import hmac
import json
import os

from flask import Flask, Response, redirect, render_template_string, request

from .store import Store

app = Flask(__name__)
_store = None

PAGE = """<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>What It Cost: review</title>
<style>body{font:16px/1.5 system-ui;max-width:820px;margin:2rem auto;padding:0 1rem;background:#091932;color:#f8e3c4}
a{color:#fda22d}article{border-top:1px solid #33456a;padding:1rem 0}.bad{color:#ed5a17}.ok{color:#8fd19e}
blockquote{margin:.2rem 0 .8rem 1rem;opacity:.85}button{font:inherit;padding:.3rem .9rem;margin-right:.5rem}</style>
<h1>Review queue</h1><p>Spent this month: ${{ '%.2f'|format(spent) }}</p>
{% for d in rows %}<article><h2>{{ d.title }} <small>({{ d.status }})</small></h2>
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


@app.get("/")
def index():
    rows = [{**d, "dossier": json.loads(d["dossier_json"]), "checks": json.loads(d["checks_json"])} for d in store().dossiers()]
    return render_template_string(PAGE, rows=rows, spent=store().spent_this_month())


@app.post("/review/<lead_id>")
def review(lead_id):
    if request.form["status"] in ("approved", "killed"):
        store().review(lead_id, request.form["status"])
    return redirect("/")
