"""research.py: one lead -> one dossier, in a single Messages API turn with server-side web search and fetch.

The model ends the turn by calling submit_dossier; nothing else it writes is kept.
"""
from __future__ import annotations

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


def tools() -> list[dict]:
    return [
        {"type": "web_search_20260318", "name": "web_search", "max_uses": int(os.environ.get("MAX_SEARCHES", "8"))},
        {"type": "web_fetch_20260318", "name": "web_fetch", "max_uses": int(os.environ.get("MAX_FETCHES", "10")),
         "max_content_tokens": int(os.environ.get("MAX_FETCH_TOKENS", "12000"))},
        DOSSIER_TOOL,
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


def research(client, lead: dict) -> tuple[dict | None, dict, str]:
    """Returns (dossier or None, usage totals, outcome)."""
    user = f"Lead: {lead['title']}" + (f"\nHint: {lead['hint']}" if lead.get("hint") else "")
    messages = [{"role": "user", "content": user}]
    usage: dict = {}
    container = None
    for _ in range(6):   # the first request plus up to five resumes of a paused server-tool turn
        kwargs = {"container": container} if container else {}
        with client.beta.messages.stream(
            model=MODEL, max_tokens=int(os.environ.get("MAX_OUTPUT_TOKENS", "16000")),
            betas=[FALLBACK_BETA], fallbacks="default",
            output_config={"effort": os.environ.get("RESEARCH_EFFORT", "medium")},
            system=SYSTEM, tools=tools(), messages=messages, **kwargs,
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
    call = next((b for b in response.content if b.type == "tool_use" and b.name == "submit_dossier"), None)
    return (call.input, usage, "dossier") if call else (None, usage, "no_dossier")
