"""script.py: verified facts -> the video template (the full narration script), then deterministic checks.

The model sees only facts whose quotes were found on their pages. It has no web access here.
The first section is the cold open, which is also the Short.
"""
from __future__ import annotations

import json
import os
import re
from urllib.parse import urlparse

from .research import FALLBACK_BETA, MODEL
from .verify import norm

WORDS = (int(os.environ.get("SCRIPT_MIN_WORDS", "1200")), int(os.environ.get("SCRIPT_MAX_WORDS", "1400")))
COLD_OPEN_MAX_WORDS = 60

SYSTEM = f"""You write the narration script for a "What It Cost" video: about 9 minutes, {WORDS[0]} to {WORDS[1]} words
of narration. The channel tells how a technology made the world richer, what it cost in lives, and what was learned,
and it ends on what is better today because of it.

You are given a list of verified facts. They are everything you know. Rules, each one checked by a program:
- Every narration line lists the ids of the facts it rests on. A line with no fact may only be a short beat of
  8 words or fewer with no numbers ("Start with a lamp.").
- Write every number in digits (2,000 not two thousand; 270 million is fine, hundreds of men is not). Each number in a line must appear in a fact that line cites.
- Words inside quotation marks must be copied exactly from the quote of a fact that line cites. No invented speech.
- Do not state anything the facts do not support, including causes, motives and feelings.

Shape:
- The first section is headed "Cold open": at most {COLD_OPEN_MAX_WORDS} words that work alone as a 15-second Short. Open on a
  before-and-after number, then the turn, and end on the cost without resolving it.
- Then 8 to 12 sections. Each has a short heading, one `on_screen` sentence, and its narration lines.
- `on_screen` describes an infographic: machines, cross-sections, counts, charts, maps, objects. Never people or
  faces, and never text standing in for a document unless the words are quoted from a fact.
- One or two sentences per line, written to be spoken. Plain words, short sentences, no rhetorical questions after the cold open.
- End on the response that followed and what it does today.

Also write `post`, the text published with the video. The same fact rules apply: every number in it must be in the facts.
- `title`: at most 60 characters, a concrete object or number, no clickbait, no colon-subtitle.
- `short_title`: at most 40 characters, for the Short.
- `description`: 2 to 4 sentences on what the video covers. No hashtags, no links, no list of sources (those are appended later).
- `hashtags`: 3 to 5, each one word without the #, specific to the story before general ones.
- `pinned_comment`: one question to viewers that the facts raise and do not settle, at most 40 words.
Never say or hint at how the video was made."""

SCHEMA = {
    "type": "object", "additionalProperties": False, "required": ["title", "post", "sections"],
    "properties": {
        "title": {"type": "string"},
        "post": {"type": "object", "additionalProperties": False,
                 "required": ["title", "short_title", "description", "hashtags", "pinned_comment"],
                 "properties": {"title": {"type": "string"}, "short_title": {"type": "string"}, "description": {"type": "string"},
                                "hashtags": {"type": "array", "items": {"type": "string"}}, "pinned_comment": {"type": "string"}}},
        "sections": {"type": "array", "items": {
            "type": "object", "additionalProperties": False, "required": ["heading", "on_screen", "lines"],
            "properties": {
                "heading": {"type": "string"}, "on_screen": {"type": "string"},
                "lines": {"type": "array", "items": {
                    "type": "object", "additionalProperties": False, "required": ["text", "fact_ids"],
                    "properties": {"text": {"type": "string"}, "fact_ids": {"type": "array", "items": {"type": "string"}}}}}}}},
    },
}

_NUM = re.compile(r"\d[\d,]*(?:\.\d+)?")
_NUM_WORDS = re.compile(r"(?<!\d )\b(hundred|thousand|million|billion)s?\b", re.I)   # "270 million" is fine
_QUOTED = re.compile(r'"([^"]+)"')


def write(client, dossier: dict, facts: list[dict]) -> tuple[dict | None, dict, str]:
    """Returns (script or None, usage, outcome). `facts` must already be the verified ones."""
    user = json.dumps({"title": dossier["title"], "summary": dossier["summary"],
                       "facts": [{k: f[k] for k in ("id", "claim", "quote", "source_title")} for f in facts]}, indent=1)
    with client.beta.messages.stream(
        model=MODEL, max_tokens=32000, betas=[FALLBACK_BETA], fallbacks="default",
        output_config={"effort": os.environ.get("SCRIPT_EFFORT", "high"), "format": {"type": "json_schema", "schema": SCHEMA}},
        system=SYSTEM, messages=[{"role": "user", "content": user}],
    ) as stream:
        response = stream.get_final_message()
    usage = {k: getattr(response.usage, k, 0) or 0 for k in ("input_tokens", "output_tokens", "cache_creation_input_tokens", "cache_read_input_tokens")}
    if response.stop_reason != "end_turn":
        return None, usage, response.stop_reason or "no_stop_reason"
    return json.loads(next(b.text for b in response.content if b.type == "text")), usage, "ok"


def _numbers(text: str) -> set[str]:
    return {n.replace(",", "").rstrip(".") for n in _NUM.findall(text)}


def check(script: dict, facts: list[dict]) -> list[str]:
    """Deterministic checks. Returns the problems; empty means the script goes to review."""
    by_id = {f["id"]: f for f in facts}
    problems = []
    lines = [(s["heading"], line) for s in script["sections"] for line in s["lines"]]
    total = sum(len(line["text"].split()) for _, line in lines)
    if not WORDS[0] <= total <= WORDS[1]:
        problems.append(f"narration is {total} words; the range is {WORDS[0]} to {WORDS[1]}")
    first = script["sections"][0]
    if first["heading"].strip().lower() != "cold open":
        problems.append('the first section is not headed "Cold open"')
    elif sum(len(line["text"].split()) for line in first["lines"]) > COLD_OPEN_MAX_WORDS:
        problems.append(f"the cold open is over {COLD_OPEN_MAX_WORDS} words")
    post = script["post"]
    for field, limit in (("title", 60), ("short_title", 40)):
        if not 0 < len(post[field]) <= limit:
            problems.append(f"post {field} is {len(post[field])} characters; the limit is {limit}")
    if len(post["pinned_comment"].split()) > 40:
        problems.append("post pinned_comment is over 40 words")
    if not 3 <= len(post["hashtags"]) <= 5 or any(not re.fullmatch(r"\w+", h) for h in post["hashtags"]):
        problems.append("post hashtags must be 3 to 5 single words without #")
    all_numbers = _numbers(" ".join(f["claim"] + " " + f["quote"] for f in facts))
    for field in ("title", "short_title", "description", "pinned_comment"):
        missing = _numbers(post[field]) - all_numbers
        if missing:
            problems.append(f"post {field} has numbers not in the facts: {sorted(missing)}")
    for heading, line in lines:
        text, where = line["text"], f'{heading}: "{line["text"][:60]}"'
        unknown = [i for i in line["fact_ids"] if i not in by_id]
        if unknown:
            problems.append(f"{where} cites unverified facts {unknown}")
        cited = [by_id[i] for i in line["fact_ids"] if i in by_id]
        support = " ".join(f["claim"] + " " + f["quote"] for f in cited)
        if not line["fact_ids"] and (len(text.split()) > 8 or _NUM.search(text)):
            problems.append(f"{where} cites no fact")
        missing = _numbers(text) - _numbers(support)
        if cited and missing:
            problems.append(f"{where} has numbers not in its facts: {sorted(missing)}")
        if _NUM_WORDS.search(text):
            problems.append(f"{where} writes a number in words")
        quotes = norm(" ".join(f["quote"] for f in cited))
        for q in _QUOTED.findall(text.translate(str.maketrans({"\u201c": '"', "\u201d": '"'}))):
            if len(q.split()) >= 3 and norm(q).rstrip(".,;:!?") not in quotes:
                problems.append(f'{where} quotes words not found in its facts: "{q[:50]}"')
    return problems


def markdown(script: dict, facts: list[dict]) -> str:
    """The brief a production session reads. Same layout as three_studio/scripts/rouse_long.md, plus fact tags."""
    by_id = {f["id"]: f for f in facts}
    words = sum(len(line["text"].split()) for s in script["sections"] for line in s["lines"])
    out = [f"# {script['title']}", "",
           f"Narration only, {words} words. Bracketed lines are what is on screen. `{{f1,f2}}` after a line names the facts",
           "it rests on; strip the tags before narration. The cold open is also the Short.", ""]
    post = script["post"]
    out += ["## Post", "", f"- Title: {post['title']}", f"- Short title: {post['short_title']}",
            f"- Hashtags: {' '.join('#' + h for h in post['hashtags'])}", "", "Description:", "", post["description"], "",
            "Pinned comment:", "", post["pinned_comment"], ""]
    single, used = [], []
    for s in script["sections"]:
        out += [f"## {s['heading']}", "", f"[{s['on_screen']}]", ""]
        for line in s["lines"]:
            ids = [i for i in line["fact_ids"] if i in by_id]
            used += [i for i in ids if i not in used]
            out += [line["text"] + (f" {{{','.join(ids)}}}" if ids else ""), ""]
            if ids and len({urlparse(by_id[i]["url"]).hostname for i in ids}) == 1:
                single.append(line["text"])
    out += ["## Sources", ""]
    for i in used:
        f = by_id[i]
        out += [f"- **{i}** {f['claim']} \"{f['quote']}\" [{f['source_title']}]({f['url']}){' (primary)' if f['primary'] else ''}"]
    out += ["", "## Lines resting on one source", ""] + ([f"- {t}" for t in single] or ["None."])
    return "\n".join(out) + "\n"
