"""Poster daemon: scheduler, browser and run lock on the poster machine, plus a token-protected JSON API
on the home network for the dashboard.  python -m whatitcost.posting.postd"""
import hmac
import json
import os
import queue as q
import subprocess
import threading
import time
from datetime import datetime
from pathlib import Path

from flask import Flask, Response, abort, jsonify, request, send_from_directory

from . import config, queue, tiktok, youtube
from .steps import Browser, Stop, run_steps

FLOWS = {"youtube": youtube.steps, "tiktok": tiktok.steps}
RUN_FILES = {"error.json", "run.log", "page.png", "page.html", "trace.zip"}

cfg = config.load()
app = Flask(__name__)
jobs = q.Queue()
subscribers, sub_lock = [], threading.Lock()
state = {"paused": False, "current": None, "last_check": None, "next_check": None, "last_error": None}
wake = threading.Event()


def emit(ev):
    ev = {**ev, "t": datetime.now().isoformat(timespec="seconds")}
    if ev["event"] == "step":
        state["current"] = {**(state["current"] or {}), "step": ev}
    with sub_lock:
        for s in subscribers:
            s.put(ev)


def git(*args):
    return subprocess.run(["git", *args], cwd=config.REPO, capture_output=True, text=True, timeout=120)


class Lock:
    """One run at a time on this machine, also against a second daemon started by mistake."""
    path = Path(cfg["posts_dir"]) / ".run.lock"

    def __enter__(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        try:
            fd = os.open(self.path, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
        except FileExistsError:
            pid = int(self.path.read_text() or 0)
            try:
                os.kill(pid, 0)
                raise RuntimeError(f"run lock held by pid {pid}")
            except ProcessLookupError:
                self.path.unlink()
                return self.__enter__()
        os.write(fd, str(os.getpid()).encode())
        os.close(fd)

    def __exit__(self, *exc):
        self.path.unlink(missing_ok=True)


def run_one(browser, lead_id, platform):
    post_dir = Path(cfg["posts_dir"]) / lead_id
    run_id = f"{datetime.now():%Y%m%d-%H%M%S}-{platform}"
    run_dir = post_dir / "runs" / run_id
    state["current"] = {"lead_id": lead_id, "platform": platform, "run_id": run_id}
    emit({"event": "run", "state": "started", "lead_id": lead_id, "platform": platform, "run_id": run_id})
    try:
        post = queue.preflight(post_dir, platform)
        result = run_steps_for(browser, post, platform, run_dir)
    except Stop as e:
        run_dir.mkdir(parents=True, exist_ok=True)
        result = {"status": "stopped", "kind": e.kind, "message": e.message, **e.detail}
        (run_dir / "error.json").write_text(json.dumps(result, indent=2) + "\n")
    if result["status"] == "passed":
        scheduled = platform == "youtube" and youtube.scheduled(post)
        result = {"status": "scheduled" if scheduled else "live", "urls": result["captured"]}
    if result.get("kind") != "duplicate":
        queue.write_result(post_dir, platform, {**result, "run": run_id})
    if cfg["push_results"] and result["status"] != "stopped":
        git("add", str(post_dir / "result.json"))
        git("commit", "-m", f"Posting: {lead_id} {platform} {result['status']}")
        git("push")
    emit({"event": "run", "state": result["status"], "lead_id": lead_id, "platform": platform, "run_id": run_id,
          "kind": result.get("kind"), "step": result.get("step"), "message": result.get("message")})
    state["current"] = None


def run_steps_for(browser, post, platform, run_dir):
    return run_steps(browser, FLOWS[platform](post, cfg), run_dir, emit)


def worker():
    """The only thread that touches the browser."""
    browser = Browser(cfg["profile_dir"], cfg["channel"])
    while True:
        job = jobs.get()
        try:
            if job[0] == "show":
                browser.front()
                continue
            with Lock():
                if job[0] == "run":
                    run_one(browser, job[1], job[2])
                elif job[0] == "check":
                    pulled = git("pull", "--ff-only")
                    if pulled.returncode:
                        raise RuntimeError(f"git pull failed: {pulled.stderr.strip()}")
                    seen = set()
                    for row in queue.due(cfg):
                        if row["platform"] not in seen:      # at most one per platform per check
                            seen.add(row["platform"])
                            run_one(browser, row["lead_id"], row["platform"])
        except Exception as e:
            state["last_error"] = f"{type(e).__name__}: {e}"
            emit({"event": "error", "message": state["last_error"]})
            state["current"] = None


def scheduler():
    while True:
        state["next_check"] = time.time() + cfg["check_minutes"] * 60
        if not state["paused"]:
            state["last_check"] = time.time()
            jobs.put(("check",))
        wake.wait(cfg["check_minutes"] * 60)
        wake.clear()


@app.before_request
def auth():
    sent = request.headers.get("Authorization", "")
    if not hmac.compare_digest(sent.encode(), f"Bearer {cfg['token']}".encode()):
        abort(401)


@app.get("/status")
def status():
    head = git("rev-parse", "--short", "HEAD").stdout.strip()
    return jsonify({**state, "busy": state["current"] is not None or not jobs.empty(), "commit": head,
                    "check_minutes": cfg["check_minutes"]})


@app.get("/queue")
def get_queue():
    return jsonify(queue.listing(cfg))


@app.get("/runs")
def runs():
    lead = request.args.get("lead")
    out = []
    for d in sorted(Path(cfg["posts_dir"]).glob(f"{lead or '*'}/runs/*"), key=lambda d: d.name, reverse=True)[:50]:
        err = queue.read_json(d / "error.json")
        out.append({"lead_id": d.parent.parent.name, "run_id": d.name, "error": err,
                    "files": sorted(f.name for f in d.iterdir() if f.name in RUN_FILES)})
    return jsonify(out)


@app.get("/runs/<lead_id>/<run_id>/<name>")
def run_file(lead_id, run_id, name):
    if name not in RUN_FILES or "/" in lead_id + run_id or ".." in lead_id + run_id:
        abort(404)
    return send_from_directory(Path(cfg["posts_dir"]) / lead_id / "runs" / run_id, name)


@app.get("/events")
def events():
    sub = q.Queue()
    with sub_lock:
        subscribers.append(sub)

    def stream():
        try:
            yield ": connected\n\n"
            while True:
                try:
                    yield f"data: {json.dumps(sub.get(timeout=15))}\n\n"
                except q.Empty:
                    yield ": keepalive\n\n"
        finally:
            with sub_lock:
                subscribers.remove(sub)
    return Response(stream(), mimetype="text/event-stream")


@app.post("/run")
def run_now():
    body = request.get_json(force=True)
    if body.get("platform") not in FLOWS or not (Path(cfg["posts_dir"]) / str(body.get("lead_id"))).is_dir():
        abort(400)
    if state["current"] or not jobs.empty():
        return jsonify({"error": "a run is in progress"}), 409
    jobs.put(("run", body["lead_id"], body["platform"]))
    return jsonify({"queued": True})


@app.post("/check")
def check_now():
    wake.set()
    return jsonify({"queued": True})


@app.post("/pause")
def pause():
    state["paused"] = True
    return jsonify(state)


@app.post("/resume")
def resume():
    state["paused"] = False
    return jsonify(state)


@app.post("/dismiss")
def dismiss():
    body = request.get_json(force=True)
    post_dir = Path(cfg["posts_dir"]) / str(body.get("lead_id"))
    r = queue.results(post_dir).get(body.get("platform"))
    if not r or r["status"] != "stopped":
        abort(400)
    queue.clear_result(post_dir, body["platform"])
    emit({"event": "dismissed", "lead_id": body["lead_id"], "platform": body["platform"]})
    return jsonify({"dismissed": True})


@app.post("/show")
def show():
    jobs.put(("show",))
    return jsonify({"queued": True})


def main():
    config.check_bind(cfg["bind"])
    if not cfg["token"]:
        raise SystemExit("no token: run python -m whatitcost.posting.config init <lan-address>")
    threading.Thread(target=worker, daemon=True).start()
    threading.Thread(target=scheduler, daemon=True).start()
    app.run(host=cfg["bind"], port=cfg["port"], threaded=True)


if __name__ == "__main__":
    main()
