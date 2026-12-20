"""run.py: the cron entry point. Does one unit of work and stops: scripts an approved idea, else scouts a lead.

  python -m factory.run            script the oldest approved idea, else scout the next queued lead
  python -m factory.run seed       load leads.txt into the queue (title | hint per line); an empty ledger seeds itself
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

from . import script
from .research import cost_usd, expand, research
from .store import Store
from .verify import check_facts, gate, page_text


def _scout(store: Store, client, fetch) -> str:
    lead = store.next_lead()
    if not lead:
        return "skipped: nothing approved to script and no queued leads"
    dossier, usage, outcome = research(client, lead)
    cost = cost_usd(usage)
    store.record_run(lead["lead_id"], f"scout:{outcome}", usage, cost)
    if dossier is None:
        store.set_lead(lead["lead_id"], "failed")   # one attempt per lead; a failure waits for the operator
        return f"{lead['lead_id']}: scout failed ({outcome}), ${cost:.2f}"
    facts = check_facts(dossier, fetch)
    problems = gate(dossier, facts)
    store.save_dossier(lead["lead_id"], "gate_failed" if problems else "pending", dossier, {"facts": facts, "problems": problems})
    store.set_lead(lead["lead_id"], "researched")
    for r in dossier["related_leads"][:3]:
        store.add_lead(r["title"], r["hint"])
    return f"{lead['lead_id']}: dossier {'gate_failed' if problems else 'pending review'}, ${cost:.2f}"


def _brief(store: Store, client, fetch, row: dict) -> str:
    """An approved dossier -> more facts -> the script. One attempt; a failed check is kept for the operator to read."""
    lead_id, dossier = row["lead_id"], json.loads(row["dossier_json"])
    checks = json.loads(row["checks_json"])["facts"]
    more, usage, outcome = expand(client, dossier)
    cost = cost_usd(usage)
    store.record_run(lead_id, f"expand:{outcome}", usage, cost)
    known = {f["id"] for f in dossier["facts"]}
    more = [f for f in more or [] if f["id"] not in known]
    checks.update(check_facts({"facts": more}, fetch))
    dossier["facts"] += more
    verified = [f for f in dossier["facts"] if checks.get(f["id"]) == "ok"]
    store.save_dossier(lead_id, "approved", dossier, {"facts": checks, "problems": []})
    text, usage, outcome = script.write(client, dossier, verified)
    cost2 = cost_usd(usage)
    store.record_run(lead_id, f"script:{outcome}", usage, cost2)
    if text is None:
        store.save_brief(lead_id, "check_failed", {"title": dossier["title"], "post": {}, "sections": []}, {"problems": [f"no script: {outcome}"]}, "")
        return f"{lead_id}: script failed ({outcome}), ${cost + cost2:.2f}"
    problems = script.check(text, verified)
    store.save_brief(lead_id, "check_failed" if problems else "pending", text, {"problems": problems}, script.markdown(text, verified))
    return f"{lead_id}: brief {'check_failed' if problems else 'pending review'} from {len(verified)} verified facts, ${cost + cost2:.2f}"


def run_once(store: Store, client, fetch=page_text) -> str:
    """One unit of work per run: finish an approved idea before scouting a new one."""
    cap = float(os.environ.get("MONTHLY_CAP_USD", "20"))
    spent = store.spent_this_month()
    if spent >= cap:
        return f"skipped: ${spent:.2f} spent this month, cap is ${cap:.2f}"
    row = store.next_approved_without_brief()
    return _brief(store, client, fetch, row) if row else _scout(store, client, fetch)


def seed(store: Store) -> None:
    for line in (Path(__file__).parent.parent / "leads.txt").read_text().splitlines():
        if line.strip() and not line.startswith("#"):
            title, _, hint = line.partition("|")
            store.add_lead(title.strip(), hint.strip())


def main() -> None:
    store = Store()
    if sys.argv[1:] == ["seed"] or not store.q("SELECT 1 AS x FROM leads LIMIT 1"):
        seed(store)   # an empty ledger seeds itself, so the first cron run needs no shell access
        print(f"{len(store.q('SELECT 1 AS x FROM leads'))} leads in the queue")
        if sys.argv[1:] == ["seed"]:
            return
    import anthropic
    print(run_once(store, anthropic.Anthropic()))


if __name__ == "__main__":
    main()
