"""run.py: the cron entry point. Researches one queued lead and stops.

  python -m factory.run            research the next queued lead
  python -m factory.run seed       load leads.txt into the queue (title | hint per line); an empty ledger seeds itself
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

from .research import cost_usd, research
from .store import Store
from .verify import check_facts, gate


def run_once(store: Store, client, fetch=None) -> str:
    cap = float(os.environ.get("MONTHLY_CAP_USD", "20"))
    spent = store.spent_this_month()
    if spent >= cap:
        return f"skipped: ${spent:.2f} spent this month, cap is ${cap:.2f}"
    lead = store.next_lead()
    if not lead:
        return "skipped: no queued leads"
    dossier, usage, outcome = research(client, lead)
    cost = cost_usd(usage)
    store.record_run(lead["lead_id"], outcome, usage, cost)
    if dossier is None:
        store.set_lead(lead["lead_id"], "failed")   # one attempt per lead; a failure waits for the operator
        return f"{lead['lead_id']}: failed ({outcome}), ${cost:.2f}"
    facts = check_facts(dossier, fetch) if fetch else check_facts(dossier)
    problems = gate(dossier, facts)
    store.save_dossier(lead["lead_id"], "gate_failed" if problems else "pending", dossier, {"facts": facts, "problems": problems})
    store.set_lead(lead["lead_id"], "researched")
    for r in dossier["related_leads"][:3]:
        store.add_lead(r["title"], r["hint"])
    return f"{lead['lead_id']}: {'gate_failed' if problems else 'pending review'}, ${cost:.2f}"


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
