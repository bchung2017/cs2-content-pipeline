"""Ledger: SQLite by default, Postgres when DATABASE_URL is set (search_path pinned to DB_SCHEMA)."""
from __future__ import annotations

import json
import os
import re
import sqlite3
from datetime import datetime, timezone

SCHEMA = """
CREATE TABLE IF NOT EXISTS leads (
    lead_id TEXT PRIMARY KEY,
    title TEXT NOT NULL, hint TEXT,
    status TEXT NOT NULL DEFAULT 'queued',   -- queued | researched | failed
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS dossiers (
    lead_id TEXT PRIMARY KEY REFERENCES leads(lead_id),
    status TEXT NOT NULL,                    -- pending | gate_failed | approved | killed
    dossier_json TEXT NOT NULL, checks_json TEXT NOT NULL,
    created_at TEXT NOT NULL, reviewed_at TEXT
);
CREATE TABLE IF NOT EXISTS briefs (
    lead_id TEXT PRIMARY KEY REFERENCES leads(lead_id),
    status TEXT NOT NULL,                    -- pending | check_failed | approved | killed
    script_json TEXT NOT NULL, checks_json TEXT NOT NULL, markdown TEXT NOT NULL,
    exported_to TEXT,
    created_at TEXT NOT NULL, reviewed_at TEXT
);
CREATE TABLE IF NOT EXISTS runs (
    run_id TEXT PRIMARY KEY,
    lead_id TEXT NOT NULL, at TEXT NOT NULL,
    outcome TEXT NOT NULL, usage_json TEXT NOT NULL, cost_usd REAL NOT NULL
);
"""
_IDENT = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="microseconds")


def slug(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:80]


class Store:
    def __init__(self):
        url = os.environ.get("DATABASE_URL")
        self.pg = bool(url)
        if self.pg:
            import psycopg
            from psycopg.rows import dict_row
            schema = os.environ.get("DB_SCHEMA", "public")
            if not _IDENT.match(schema):
                raise ValueError(f"Invalid DB_SCHEMA {schema!r}: must be a bare SQL identifier")
            sslmode = "disable" if os.environ.get("DATABASE_SSL") == "disable" else "require"
            self.db = psycopg.connect(url, sslmode=sslmode, options=f"-c search_path={schema}",
                                      autocommit=True, row_factory=dict_row)
            self.db.execute(f"CREATE SCHEMA IF NOT EXISTS {schema}")
            self.db.execute(SCHEMA)
        else:
            self.db = sqlite3.connect(os.environ.get("SQLITE_PATH", "whatitcost.db"), isolation_level=None)
            self.db.row_factory = sqlite3.Row
            self.db.executescript(SCHEMA)

    def q(self, sql: str, args: tuple = ()) -> list[dict]:
        cur = self.db.execute(sql.replace("?", "%s") if self.pg else sql, args)
        return [dict(r) for r in cur.fetchall()] if cur.description else []

    def add_lead(self, title: str, hint: str = "") -> None:
        self.q("INSERT INTO leads (lead_id, title, hint, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (lead_id) DO NOTHING",
               (slug(title), title, hint, now()))

    def next_lead(self) -> dict | None:
        rows = self.q("SELECT * FROM leads WHERE status = 'queued' ORDER BY created_at, lead_id LIMIT 1")
        return rows[0] if rows else None

    def set_lead(self, lead_id: str, status: str) -> None:
        self.q("UPDATE leads SET status = ? WHERE lead_id = ?", (status, lead_id))

    def save_dossier(self, lead_id: str, status: str, dossier: dict, checks: dict) -> None:
        self.q("DELETE FROM dossiers WHERE lead_id = ?", (lead_id,))
        self.q("INSERT INTO dossiers (lead_id, status, dossier_json, checks_json, created_at) VALUES (?, ?, ?, ?, ?)",
               (lead_id, status, json.dumps(dossier), json.dumps(checks), now()))

    def review(self, lead_id: str, status: str) -> None:
        self.q("UPDATE dossiers SET status = ?, reviewed_at = ? WHERE lead_id = ?", (status, now(), lead_id))

    def next_approved_without_brief(self) -> dict | None:
        rows = self.q("SELECT d.* FROM dossiers d LEFT JOIN briefs b USING (lead_id) "
                      "WHERE d.status = 'approved' AND b.lead_id IS NULL ORDER BY d.reviewed_at LIMIT 1")
        return rows[0] if rows else None

    def save_brief(self, lead_id: str, status: str, script: dict, checks: dict, markdown: str) -> None:
        self.q("DELETE FROM briefs WHERE lead_id = ?", (lead_id,))
        self.q("INSERT INTO briefs (lead_id, status, script_json, checks_json, markdown, created_at) VALUES (?, ?, ?, ?, ?, ?)",
               (lead_id, status, json.dumps(script), json.dumps(checks), markdown, now()))

    def review_brief(self, lead_id: str, status: str, exported_to: str | None = None) -> None:
        self.q("UPDATE briefs SET status = ?, reviewed_at = ?, exported_to = ? WHERE lead_id = ?", (status, now(), exported_to, lead_id))

    def briefs(self) -> list[dict]:
        return self.q("SELECT b.*, l.title FROM briefs b JOIN leads l USING (lead_id) ORDER BY b.created_at DESC")

    def brief(self, lead_id: str) -> dict | None:
        rows = self.q("SELECT * FROM briefs WHERE lead_id = ?", (lead_id,))
        return rows[0] if rows else None

    def dossiers(self) -> list[dict]:
        return self.q("SELECT d.*, l.title FROM dossiers d JOIN leads l USING (lead_id) ORDER BY d.created_at DESC")

    def record_run(self, lead_id: str, outcome: str, usage: dict, cost: float) -> None:
        at = now()
        self.q("INSERT INTO runs (run_id, lead_id, at, outcome, usage_json, cost_usd) VALUES (?, ?, ?, ?, ?, ?)",
               (f"{lead_id}@{at}", lead_id, at, outcome, json.dumps(usage), cost))

    def spent_this_month(self) -> float:
        return self.q("SELECT COALESCE(SUM(cost_usd), 0) AS s FROM runs WHERE at >= ?", (now()[:7],))[0]["s"]
