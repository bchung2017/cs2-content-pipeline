"""research.py: one lead -> one dossier, in a single Messages API turn with server-side web search and fetch.

The model ends the turn by calling submit_dossier; nothing else it writes is kept.
"""
from __future__ import annotations

import json
import os

FALLBACK_BETA = "server-side-fallback-2026-07-01"
MODEL = os.environ.get("RESEARCH_MODEL", "claude-opus-5-5")
PRICE_IN, PRICE_OUT = 4.00, 20.00          # USD per million tokens, claude-opus-5-5 list price
PRICE_SEARCH = float(os.environ.get("PRICE_PER_SEARCH_USD", "0.01"))

SYSTEM = """You research one historical story for "What It Cost", a channel about economic growth driven by \
technological change, what it cost in lives, and what was learned.

Find out whether the lead is a usable story and record only what sources say. A story is usable when:
- a new technology or industrial change caused the event;
- the human cost is countable and a source states the number;
- a specific response followed (a law, standard, device or fund) and a source shows it still operates;
- the event is more than 50 years old and every person you name is dead;
- at least two independent sources support it, one of them primary (a contemporary newspaper, an official report,
  a statute, the institution's own records).

Rules for facts:
- Every fact carries the page URL you fetched and a quote copied exactly from that page, 8 to 40 words, that
  states the claim. The quote is checked by string comparison against the page, so never paraphrase or trim
  mid-sentence with an ellipsis.
- Fetch a page before quoting it. Search snippets are not sources.
- Prefer HTML pages; a quote from a PDF or scanned image cannot be checked.
- If the lead fails a rule, still submit what you found and say which rule fails in `summary`.
- Dialogue and last words count only if a source quotes them.

When you have enough, or have used your searches, call submit_dossier once. Do not write a prose answer."""

_INT_OR_NULL = {"type": ["integer", "null"]}
DOSSIER_TOOL = {
    "name": "submit_dossier",
    "description": "Submit the finished research dossier. Call exactly once, as the last action.",
    "strict": True,
    "input_schema": {
        "type": "object", "additionalProperties": False,
        "required": ["title", "event_year", "technology", "summary", "people", "deaths", "response", "facts", "related_leads"],
        "properties": {
            "title": {"type": "string"},
            "event_year": {"type": "integer"},
            "technology": {"type": "string", "description": "The technology or industrial change behind the event"},
            "summary": {"type": "string", "description": "Three or four sentences: what happened, what it cost, what changed"},
            "people": {"type": "array", "items": {
                "type": "object", "additionalProperties": False, "required": ["name", "role", "died_year"],
                "properties": {"name": {"type": "string"}, "role": {"type": "string"}, "died_year": _INT_OR_NULL}}},
            "deaths": {"type": "object", "additionalProperties": False, "required": ["count", "fact_id"],
                       "properties": {"count": _INT_OR_NULL, "fact_id": {"type": "string"}}},
            "response": {"type": "object", "additionalProperties": False,
                         "required": ["what", "year", "fact_id", "still_operating_fact_id"],
                         "properties": {"what": {"type": "string"}, "year": _INT_OR_NULL, "fact_id": {"type": "string"},
                                        "still_operating_fact_id": {"type": "string"}}},
            "facts": {"type": "array", "items": {
                "type": "object", "additionalProperties": False,
                "required": ["id", "claim", "quote", "url", "source_title", "primary"],
                "properties": {"id": {"type": "string", "description": "f1, f2, ..."}, "claim": {"type": "string"},
                               "quote": {"type": "string"}, "url": {"type": "string"},
                               "source_title": {"type": "string"}, "primary": {"type": "boolean"}}}},
            "related_leads": {"type": "array", "description": "Up to three other stories that fit the channel", "items": {
                "type": "object", "additionalProperties": False, "required": ["title", "hint"],
                "properties": {"title": {"type": "string"}, "hint": {"type": "string"}}}},
        },
    },
}


EXPAND_SYSTEM = """You are collecting the facts for a 9-minute narrated history video for "What It Cost". The story
has already passed an editor; you are given its summary and the facts found so far.

Collect 30 to 50 further facts so a writer can tell the whole story from your list alone, without looking anything
up: what life or the industry was like before, with figures; the event in order, with times, places and counts; the
people and what they did; the aftermath; the response that followed and what it is today, with figures.
Favour concrete numbers, dates, prices, objects and words that a source quotes someone saying.

The same rules apply to every fact: fetch the page first, then copy a quote of 8 to 40 words exactly as it appears
there. The quote is checked by string comparison. Prefer HTML pages; a quote from a PDF or scanned image cannot be
checked. Number new facts on from the last id you were given. When done, call submit_facts once."""

_FACT = DOSSIER_TOOL["input_schema"]["properties"]["facts"]
FACTS_TOOL = {
    "name": "submit_facts",
    "description": "Submit the additional facts. Call exactly once, as the last action.",
    "strict": True,
    "input_schema": {"type": "object", "additionalProperties": False, "required": ["facts"], "properties": {"facts": _FACT}},
}


def tools(submit: dict, searches: int, fetches: int) -> list[dict]:
    return [
        {"type": "web_search_20260318", "name": "web_search", "max_uses": searches},
        {"type": "web_fetch_20260318", "name": "web_fetch", "max_uses": fetches,
         "max_content_tokens": int(os.environ.get("MAX_FETCH_TOKENS", "12000"))},
        submit,
    ]


def _add(total: dict, usage) -> None:
    for k in ("input_tokens", "output_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"):
        total[k] = total.get(k, 0) + (getattr(usage, k, 0) or 0)
    server = getattr(usage, "server_tool_use", None)
    total["web_searches"] = total.get("web_searches", 0) + (getattr(server, "web_search_requests", 0) or 0)


def cost_usd(usage: dict) -> float:
    tokens_in = usage.get("input_tokens", 0) + usage.get("cache_creation_input_tokens", 0) + usage.get("cache_read_input_tokens", 0)
    return round(tokens_in * PRICE_IN / 1e6 + usage.get("output_tokens", 0) * PRICE_OUT / 1e6
                 + usage.get("web_searches", 0) * PRICE_SEARCH, 4)


def _turn(client, system: str, user: str, toolset: list[dict]) -> tuple[dict | None, dict, str]:
    """One web-research turn. Returns (the submit tool's input or None, usage totals, outcome)."""
    messages = [{"role": "user", "content": user}]
    usage: dict = {}
    container = None
    for _ in range(6):   # the first request plus up to five resumes of a paused server-tool turn
        kwargs = {"container": container} if container else {}
        with client.beta.messages.stream(
            model=MODEL, max_tokens=int(os.environ.get("MAX_OUTPUT_TOKENS", "16000")),
            betas=[FALLBACK_BETA], fallbacks="default",
            output_config={"effort": os.environ.get("RESEARCH_EFFORT", "medium")},
            system=system, tools=toolset, messages=messages, **kwargs,
        ) as stream:
            response = stream.get_final_message()
        _add(usage, response.usage)
        if getattr(response, "container", None):
            container = response.container.id
        if response.stop_reason != "pause_turn":
            break
        messages.append({"role": "assistant", "content": response.content})
    if response.stop_reason != "tool_use":
        return None, usage, response.stop_reason or "no_stop_reason"
    call = next((b for b in response.content if b.type == "tool_use" and b.name == toolset[-1]["name"]), None)
    return (call.input, usage, "ok") if call else (None, usage, "no_submit")


def research(client, lead: dict) -> tuple[dict | None, dict, str]:
    """Scout one lead: enough facts to pass or fail the admission rules."""
    user = f"Lead: {lead['title']}" + (f"\nHint: {lead['hint']}" if lead.get("hint") else "")
    toolset = tools(DOSSIER_TOOL, int(os.environ.get("MAX_SEARCHES", "8")), int(os.environ.get("MAX_FETCHES", "10")))
    return _turn(client, SYSTEM, user, toolset)


def expand(client, dossier: dict) -> tuple[list[dict] | None, dict, str]:
    """Collect the facts for the full script of an approved dossier."""
    user = json.dumps({k: dossier[k] for k in ("title", "event_year", "technology", "summary", "people", "response", "facts")}, indent=1)
    toolset = tools(FACTS_TOOL, int(os.environ.get("EXPAND_MAX_SEARCHES", "12")), int(os.environ.get("EXPAND_MAX_FETCHES", "20")))
    out, usage, outcome = _turn(client, EXPAND_SYSTEM, user, toolset)
    return (out["facts"] if out else None), usage, outcome
