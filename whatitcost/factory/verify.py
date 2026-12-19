"""verify.py: deterministic checks on a dossier. No model calls.

Every quote must appear on the page it cites; then the admission rules are applied to what survived.
"""
from __future__ import annotations

import html
import re
from datetime import datetime, timezone
from urllib.parse import urlparse

MIN_AGE_YEARS = 50
_TAGS = re.compile(r"<(script|style)\b.*?</\1>|<[^>]+>", re.S | re.I)
_QUOTES = str.maketrans({"\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"', "\u2013": "-", "\u2014": "-", "\u00a0": " "})


def norm(text: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(text).translate(_QUOTES)).strip().lower()


def page_text(url: str) -> str:
    import requests
    r = requests.get(url, timeout=30, headers={"User-Agent": "research-verifier/1.0"})
    r.raise_for_status()
    if "html" not in r.headers.get("content-type", "") and "text/plain" not in r.headers.get("content-type", ""):
        raise ValueError(f"unsupported content type {r.headers.get('content-type')!r}")
    return norm(_TAGS.sub(" ", r.text))


def check_facts(dossier: dict, fetch=page_text) -> dict[str, str]:
    """fact id -> 'ok' or the reason it failed."""
    pages: dict[str, str | Exception] = {}
    out = {}
    for f in dossier["facts"]:
        if f["url"] not in pages:
            try:
                pages[f["url"]] = fetch(f["url"])
            except Exception as e:   # a dead link or a PDF is a failed fact, not a crashed run
                pages[f["url"]] = e
        page = pages[f["url"]]
        if isinstance(page, Exception):
            out[f["id"]] = f"fetch failed: {page}"
        elif len(f["quote"].split()) < 8:
            out[f["id"]] = "quote shorter than 8 words"
        else:
            out[f["id"]] = "ok" if norm(f["quote"]) in page else "quote not found on page"
    return out


def gate(dossier: dict, facts: dict[str, str], year: int | None = None) -> list[str]:
    """Admission rules. Returns the problems; empty means the dossier goes to review."""
    year = year or datetime.now(timezone.utc).year
    ok = {f["id"]: f for f in dossier["facts"] if facts.get(f["id"]) == "ok"}
    problems = []
    if year - dossier["event_year"] < MIN_AGE_YEARS:
        problems.append(f"event is {year - dossier['event_year']} years old; the minimum is {MIN_AGE_YEARS}")
    living = [p["name"] for p in dossier["people"] if p["died_year"] is None]
    if living:
        problems.append("no death year for: " + ", ".join(living))
    if dossier["deaths"]["count"] is None or dossier["deaths"]["fact_id"] not in ok:
        problems.append("death toll has no verified source")
    if dossier["response"]["fact_id"] not in ok:
        problems.append("the response (law, standard, device or fund) has no verified source")
    if dossier["response"]["still_operating_fact_id"] not in ok:
        problems.append("no verified source that the response still operates")
    if len({urlparse(f["url"]).hostname for f in ok.values()}) < 2:
        problems.append("fewer than two independent verified sources")
    if not any(f["primary"] for f in ok.values()):
        problems.append("no verified primary source")
    return problems
