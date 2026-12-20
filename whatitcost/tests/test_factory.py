import base64
from types import SimpleNamespace as NS

import pytest

from factory import research, run, verify, web
from factory.store import Store

PAGE_A = "<p>The explosion killed 179 men   at the Harwick mine on January 25, 1904, near Cheswick.</p>"
PAGE_B = "<html><script>var x='ignored'</script><p>Andrew Carnegie established the Carnegie Hero Fund Commission in 1904 &amp; it still makes awards today.</p></html>"


def dossier(**over):
    d = {
        "title": "Harwick", "event_year": 1904, "technology": "coal mining", "summary": "s",
        "people": [{"name": "Selwyn Taylor", "role": "rescuer", "died_year": 1904}],
        "deaths": {"count": 179, "fact_id": "f1"},
        "response": {"what": "Carnegie Hero Fund", "year": 1904, "fact_id": "f2", "still_operating_fact_id": "f2"},
        "facts": [
            {"id": "f1", "claim": "179 died", "quote": "The explosion killed 179 men at the Harwick mine on January 25, 1904",
             "url": "https://a.example/harwick", "source_title": "A", "primary": True},
            {"id": "f2", "claim": "fund founded and active", "url": "https://b.example/fund", "source_title": "B", "primary": False,
             "quote": "Andrew Carnegie established the Carnegie Hero Fund Commission in 1904 & it still makes awards today."},
        ],
        "related_leads": [{"title": "Monongah mine disaster", "hint": "1907"}],
    }
    d.update(over)
    return d


def fetch(url):
    return verify.norm(verify._TAGS.sub(" ", {"https://a.example/harwick": PAGE_A, "https://b.example/fund": PAGE_B}[url]))


def message(stop_reason, content, **usage):
    return NS(stop_reason=stop_reason, content=content, container=None,
              usage=NS(input_tokens=usage.get("i", 1000), output_tokens=usage.get("o", 100),
                       cache_creation_input_tokens=0, cache_read_input_tokens=0,
                       server_tool_use=NS(web_search_requests=usage.get("s", 2))))


class Stream:
    def __init__(self, response): self.response = response
    def __enter__(self): return NS(get_final_message=lambda: self.response)
    def __exit__(self, *a): return False


class FakeClient:
    def __init__(self, *responses):
        self.responses, self.calls = list(responses), []
        self.beta = NS(messages=NS(stream=self._stream))

    def _stream(self, **kwargs):
        self.calls.append(kwargs)
        return Stream(self.responses.pop(0))


def submit(d):
    return message("tool_use", [NS(type="tool_use", name="submit_dossier", input=d)])


@pytest.fixture
def store(tmp_path, monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("SQLITE_PATH", str(tmp_path / "t.db"))
    return Store()


def test_research_returns_the_submitted_dossier_and_usage():
    client = FakeClient(submit(dossier()))
    d, usage, outcome = research.research(client, {"title": "Harwick", "hint": "1904"})
    assert outcome == "dossier" and d["deaths"]["count"] == 179
    assert usage["input_tokens"] == 1000 and usage["web_searches"] == 2
    call = client.calls[0]
    assert call["model"] == "claude-opus-5-5" and call["fallbacks"] == "default"
    assert [t["name"] for t in call["tools"]] == ["web_search", "web_fetch", "submit_dossier"]
    assert "tool_choice" not in call and "thinking" not in call


def test_research_resumes_a_paused_turn_without_adding_a_user_message():
    paused = message("pause_turn", [NS(type="server_tool_use")])
    client = FakeClient(paused, submit(dossier()))
    d, usage, outcome = research.research(client, {"title": "Harwick", "hint": ""})
    assert outcome == "dossier" and usage["input_tokens"] == 2000
    assert [m["role"] for m in client.calls[1]["messages"]] == ["user", "assistant"]


def test_research_without_a_dossier_call_is_a_failure():
    d, _, outcome = research.research(FakeClient(message("end_turn", [NS(type="text", text="done")])), {"title": "x"})
    assert d is None and outcome == "end_turn"
    d, _, outcome = research.research(FakeClient(message("refusal", [])), {"title": "x"})
    assert d is None and outcome == "refusal"


def test_cost_counts_tokens_and_searches():
    assert research.cost_usd({"input_tokens": 1_000_000, "output_tokens": 100_000, "web_searches": 5}) == 4 + 2 + 0.05


def test_quotes_are_matched_after_whitespace_entity_and_tag_normalisation():
    assert verify.check_facts(dossier(), fetch) == {"f1": "ok", "f2": "ok"}


def test_a_paraphrased_short_or_unfetchable_quote_fails():
    d = dossier()
    d["facts"][0]["quote"] = "The blast killed 179 men at the Harwick mine on January 25, 1904"
    d["facts"][1]["quote"] = "it still makes awards today."
    d["facts"].append({**d["facts"][0], "id": "f3", "url": "https://gone.example/x"})
    out = verify.check_facts(d, fetch)
    assert out["f1"] == "quote not found on page" and out["f2"] == "quote shorter than 8 words"
    assert out["f3"].startswith("fetch failed")


def test_gate_passes_a_fully_verified_dossier():
    assert verify.gate(dossier(), {"f1": "ok", "f2": "ok"}, year=2026) == []


def test_gate_names_each_broken_rule():
    d = dossier(event_year=1988, people=[{"name": "A Survivor", "role": "witness", "died_year": None}])
    problems = verify.gate(d, {"f1": "ok", "f2": "quote not found on page"}, year=2026)
    text = " | ".join(problems)
    for expected in ("38 years old", "A Survivor", "response (law", "still operates", "fewer than two"):
        assert expected in text
    assert "death toll" not in text and "primary" not in text


def test_run_once_saves_a_pending_dossier_logs_cost_and_queues_related_leads(store):
    store.add_lead("Harwick mine disaster", "1904")
    line = run.run_once(store, FakeClient(submit(dossier())), fetch)
    assert "pending review" in line
    (row,) = store.dossiers()
    assert row["status"] == "pending"
    assert store.spent_this_month() == pytest.approx(0.026)
    assert store.next_lead()["title"] == "Monongah mine disaster"


def test_run_once_marks_gate_failures_and_failed_research(store):
    store.add_lead("First", "")
    bad = dossier()
    bad["facts"][1]["quote"] = "Carnegie founded a fund that still exists and makes awards now"
    assert "gate_failed" in run.run_once(store, FakeClient(submit(bad)), fetch)
    store.q("UPDATE leads SET status = 'researched'")
    store.add_lead("Second", "")
    assert "failed (end_turn)" in run.run_once(store, FakeClient(message("end_turn", [])), fetch)
    assert store.next_lead() is None


def test_run_once_stops_at_the_monthly_cap_before_calling_the_api(store, monkeypatch):
    store.add_lead("Harwick", "")
    store.record_run("earlier", "dossier", {}, 20.0)
    client = FakeClient()
    assert run.run_once(store, client, fetch).startswith("skipped: $20.00 spent")
    assert client.calls == []


def test_review_page_requires_the_password_and_records_a_decision(store, monkeypatch):
    store.add_lead("Harwick", "")
    run.run_once(store, FakeClient(submit(dossier())), fetch)
    monkeypatch.setattr(web, "_store", store)
    monkeypatch.setenv("REVIEW_PASSWORD", "pw")
    c = web.app.test_client()
    assert c.get("/").status_code == 401
    auth = {"Authorization": "Basic " + base64.b64encode(b"me:pw").decode()}
    page = c.get("/", headers=auth)
    assert page.status_code == 200 and b"Carnegie Hero Fund" in page.data and b"[ok]" in page.data
    assert c.post("/review/harwick", data={"status": "approved"}, headers=auth).status_code == 302
    assert store.dossiers()[0]["status"] == "approved"


def test_seed_loads_leads_txt_once(store):
    run.seed(store)
    run.seed(store)
    leads = store.q("SELECT title, hint FROM leads")
    assert len(leads) == 5 and store.next_lead()["hint"].startswith("1904")
