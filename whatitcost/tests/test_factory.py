import base64
from types import SimpleNamespace as NS

import pytest

import json

from factory import research, run, script, verify, web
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
    assert outcome == "ok" and d["deaths"]["count"] == 179
    assert usage["input_tokens"] == 1000 and usage["web_searches"] == 2
    call = client.calls[0]
    assert call["model"] == "claude-opus-5-5" and call["fallbacks"] == "default"
    assert [t["name"] for t in call["tools"]] == ["web_search", "web_fetch", "submit_dossier"]
    assert "tool_choice" not in call and "thinking" not in call


def test_research_resumes_a_paused_turn_without_adding_a_user_message():
    paused = message("pause_turn", [NS(type="server_tool_use")])
    client = FakeClient(paused, submit(dossier()))
    d, usage, outcome = research.research(client, {"title": "Harwick", "hint": ""})
    assert outcome == "ok" and usage["input_tokens"] == 2000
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
    assert "scout failed (end_turn)" in run.run_once(store, FakeClient(message("end_turn", [])), fetch)
    assert store.next_lead() is None


def test_run_once_stops_at_the_monthly_cap_before_calling_the_api(store, monkeypatch):
    store.add_lead("Harwick", "")
    store.record_run("earlier", "scout:ok", {}, 20.0)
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


PAGE_C = "<p>By 1900 the United States mined 270 million tons of coal a year, and the Harwick mine employed about 200 men.</p>"
F3 = {"id": "f3", "claim": "US coal output in 1900 was 270 million tons", "url": "https://c.example/coal", "source_title": "C", "primary": False,
      "quote": "By 1900 the United States mined 270 million tons of coal a year, and the Harwick mine employed about 200 men."}
F4 = {**F3, "id": "f4", "quote": "This sentence about coal is not on the page it cites at all."}


def fetch2(url):
    return verify.norm(verify._TAGS.sub(" ", PAGE_C)) if url == F3["url"] else fetch(url)


def line(text, *ids):
    return {"text": text, "fact_ids": list(ids)}


def a_script(body_words=1190, **over):
    s = {"title": "Harwick", "post": {
        "title": "The mine that killed 179 men", "short_title": "179 men, one morning",
        "description": "In 1904 an explosion at the Harwick mine killed 179 men.",
        "hashtags": ["Harwick", "coalmining", "history"], "pinned_comment": "What is a rescuer owed?"}, "sections": [
        {"heading": "Cold open", "on_screen": "A counter climbs to 270.", "lines": [
            line("In 1900, America mined 270 million tons of coal.", "f3"), line("Start with a lamp.")]},
        {"heading": "The mine", "on_screen": "Cross-section of the shaft.", "lines": [
            line("The explosion killed 179 men.", "f1"), line(" ".join(["word"] * body_words), "f1")]},
    ]}
    s.update(over)
    return s


def script_reply(s):
    return message("end_turn", [NS(type="text", text=json.dumps(s))], o=2000)


def facts3():
    return dossier()["facts"] + [F3]


def test_expand_returns_the_new_facts_with_its_own_tool_and_budget():
    client = FakeClient(message("tool_use", [NS(type="tool_use", name="submit_facts", input={"facts": [F3]})]))
    facts, _, outcome = research.expand(client, dossier())
    assert outcome == "ok" and facts == [F3]
    tools = client.calls[0]["tools"]
    assert [t["name"] for t in tools] == ["web_search", "web_fetch", "submit_facts"] and tools[0]["max_uses"] == 12
    assert "related_leads" not in client.calls[0]["messages"][0]["content"]


def test_script_write_sends_only_the_given_facts_and_parses_the_json():
    client = FakeClient(script_reply(a_script()))
    s, usage, outcome = script.write(client, dossier(), facts3())
    assert outcome == "ok" and s["sections"][0]["heading"] == "Cold open" and usage["output_tokens"] == 2000
    call = client.calls[0]
    assert "tools" not in call and call["output_config"]["format"]["type"] == "json_schema"
    assert "https://" not in call["messages"][0]["content"]
    s, _, outcome = script.write(FakeClient(message("max_tokens", [])), dossier(), facts3())
    assert s is None and outcome == "max_tokens"


def test_script_check_passes_a_script_that_follows_every_rule():
    assert script.check(a_script(), facts3()) == []


@pytest.mark.parametrize("text, ids, expected", [
    ("The explosion killed 180 men.", ["f1"], "numbers not in its facts: ['180']"),
    ("The explosion killed 179 men.", ["f9"], "cites unverified facts ['f9']"),
    ("Nobody had thought to ask what a rescuer was owed.", [], "cites no fact"),
    ("About two hundred men worked there.", ["f3"], "writes a number in words"),
    ('The foreman said "we never saw it coming" that night.', ["f1"], "quotes words not found"),
])
def test_script_check_names_each_broken_line(text, ids, expected):
    s = a_script()
    s["sections"][1]["lines"].append(line(text, *ids))
    (problem,) = script.check(s, facts3())
    assert expected in problem


def test_script_check_allows_an_exact_quote_and_checks_length_and_cold_open():
    s = a_script()
    s["sections"][1]["lines"].append(line('The report says it "killed 179 men at the Harwick mine."', "f1"))
    assert script.check(s, facts3()) == []
    short = " | ".join(script.check(a_script(body_words=100), facts3()))
    assert "narration is 118 words" in short
    s = a_script()
    s["sections"][0]["heading"] = "Intro"
    assert 'not headed "Cold open"' in script.check(s, facts3())[0]
    s = a_script(body_words=1130)
    s["sections"][0]["lines"].append(line(" ".join(["word"] * 60), "f3"))
    assert "cold open is over 60 words" in script.check(s, facts3())[0]


def test_markdown_brief_has_tags_sources_and_single_source_lines():
    md = script.markdown(a_script(body_words=5), facts3())
    assert "## Cold open\n\n[A counter climbs to 270.]" in md
    assert "In 1900, America mined 270 million tons of coal. {f3}" in md and "Start with a lamp.\n" in md
    sources = md.split("## Sources")[1]
    assert "**f3**" in sources and "**f1**" in sources and "**f2**" not in sources and "(primary)" in sources
    assert "- The explosion killed 179 men." in md.split("## Lines resting on one source")[1]


def approve(store, client=None):
    store.add_lead("Harwick", "")
    run.run_once(store, client or FakeClient(submit(dossier())), fetch)
    store.review("harwick", "approved")


def test_run_once_scripts_an_approved_dossier_from_verified_facts_only(store):
    approve(store)
    store.add_lead("Another lead", "")
    more = message("tool_use", [NS(type="tool_use", name="submit_facts", input={"facts": [F3, F4, dossier()["facts"][0]]})])
    client = FakeClient(more, script_reply(a_script()))
    out = run.run_once(store, client, fetch2)
    assert "brief pending review from 3 verified facts" in out
    sent = client.calls[1]["messages"][0]["content"]
    assert '"f3"' in sent and '"f4"' not in sent
    (d,) = store.dossiers()
    assert json.loads(d["checks_json"])["facts"]["f4"] == "quote not found on page" and len(json.loads(d["dossier_json"])["facts"]) == 4
    (b,) = store.briefs()
    assert b["status"] == "pending" and "## Sources" in b["markdown"]
    assert [r["outcome"] for r in store.q("SELECT outcome FROM runs ORDER BY at")] == ["scout:ok", "expand:ok", "script:ok"]
    assert store.next_approved_without_brief() is None and store.next_lead()["title"] == "Monongah mine disaster"


def test_run_once_keeps_a_script_that_fails_its_checks_or_was_never_written(store):
    approve(store)
    more = message("tool_use", [NS(type="tool_use", name="submit_facts", input={"facts": [F3]})])
    bad = a_script()
    bad["sections"][1]["lines"][0]["text"] = "The explosion killed 181 men."
    assert "brief check_failed" in run.run_once(store, FakeClient(more, script_reply(bad)), fetch2)
    (b,) = store.briefs()
    assert b["status"] == "check_failed" and "181" in b["checks_json"]
    assert "script failed (refusal)" in run.run_once(*second(store), fetch2)
    assert json.loads(store.brief("monongah-mine-disaster")["checks_json"])["problems"] == ["no script: refusal"]


def second(store):
    d = dossier(title="Monongah")
    store.set_lead("harwick", "researched")
    run.run_once(store, FakeClient(submit(d)), fetch)
    store.review("monongah-mine-disaster", "approved")
    return store, FakeClient(message("end_turn", []), message("refusal", []))


class FakeGitHub:
    def __init__(self): self.puts = []
    def get(self, url, **kw): return NS(status_code=404)
    def put(self, url, **kw):
        self.puts.append((url, kw))
        return NS(raise_for_status=lambda: None)


def test_approving_a_brief_exports_it_to_the_repo_when_a_token_is_set(store, monkeypatch):
    approve(store)
    more = message("tool_use", [NS(type="tool_use", name="submit_facts", input={"facts": [F3]})])
    run.run_once(store, FakeClient(more, script_reply(a_script())), fetch2)
    gh = FakeGitHub()
    monkeypatch.setattr(web, "_store", store)
    monkeypatch.setattr(web, "requests", gh)
    monkeypatch.setenv("REVIEW_PASSWORD", "pw")
    monkeypatch.setenv("GITHUB_TOKEN", "t")
    monkeypatch.setenv("GITHUB_REPO", "me/repo")
    auth = {"Authorization": "Basic " + base64.b64encode(b"me:pw").decode()}
    c = web.app.test_client()
    page = c.get("/", headers=auth)
    assert b"Scripts" in page.data and b"Start with a lamp." in page.data
    assert c.post("/brief/harwick", data={"status": "approved"}, headers=auth).status_code == 302
    (url, kw), = gh.puts
    assert url.endswith("/repos/me/repo/contents/briefs/harwick.md") and kw["json"]["branch"] == "main"
    assert base64.b64decode(kw["json"]["content"]).decode() == store.brief("harwick")["markdown"]
    assert store.brief("harwick")["status"] == "approved" and store.brief("harwick")["exported_to"] == "briefs/harwick.md"


def test_approving_a_brief_without_a_token_only_records_the_decision(store, monkeypatch):
    approve(store)
    more = message("tool_use", [NS(type="tool_use", name="submit_facts", input={"facts": [F3]})])
    run.run_once(store, FakeClient(more, script_reply(a_script())), fetch2)
    monkeypatch.setattr(web, "_store", store)
    monkeypatch.setenv("REVIEW_PASSWORD", "pw")
    monkeypatch.delenv("GITHUB_TOKEN", raising=False)
    auth = {"Authorization": "Basic " + base64.b64encode(b"me:pw").decode()}
    web.app.test_client().post("/brief/harwick", data={"status": "approved"}, headers=auth)
    assert store.brief("harwick")["status"] == "approved" and store.brief("harwick")["exported_to"] is None


def test_script_check_covers_the_post_text():
    s = a_script()
    s["post"].update(title="x" * 61, description="It killed 181 men.", hashtags=["#Harwick", "coal mining"])
    text = " | ".join(script.check(s, facts3()))
    assert "post title is 61 characters" in text and "post description has numbers not in the facts: ['181']" in text
    assert "post hashtags must be" in text
    md = script.markdown(a_script(body_words=5), facts3())
    assert "- Title: The mine that killed 179 men" in md and "- Hashtags: #Harwick #coalmining #history" in md
    assert "Pinned comment:\n\nWhat is a rescuer owed?" in md
