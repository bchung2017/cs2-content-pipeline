"""Fixed step lists and the runner that executes them. No model calls: each step is go to, wait for,
fill, upload, click or check, against a selector kept in the platform's SELECTORS table."""
import json
import time
import traceback
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Callable, Optional

KINDS = ("selector", "unexpected", "input", "readback", "duplicate", "crash")
TIMEOUT_MS = 20_000


class Stop(Exception):
    def __init__(self, kind, message, **detail):
        assert kind in KINDS, kind
        super().__init__(message)
        self.kind, self.message, self.detail = kind, message, detail


@dataclass
class Step:
    name: str                       # e.g. yt.long.title
    action: str                     # goto | new_tab | url_has | wait | fill | upload | click | check | capture | run
    selector: Optional[str] = None  # from SELECTORS; None = not recorded yet
    value: Any = None               # url (or fn(captured) -> url), text, file path, or for check: fn(locator) -> (ok, found)
    expect: str = ""                # what the step is looking for, in words, for the error report
    timeout_ms: int = TIMEOUT_MS
    kind_on_fail: str = "selector"  # readback steps fail as "readback"
    extra: dict = field(default_factory=dict)


def do(page, s: Step, captured: dict):
    """Runs one step; returns the page later steps act on (new_tab opens a fresh one)."""
    if s.action in ("goto", "new_tab"):
        if s.action == "new_tab":
            page = page.context.new_page()
        page.goto(s.value(captured) if callable(s.value) else s.value, timeout=s.timeout_ms)
        return page
    if s.action == "url_has":
        if s.value not in page.url:
            raise Stop(s.kind_on_fail, "page URL does not match", expect=s.expect, found=page.url)
        return page
    if s.action == "run":
        s.value(page, captured, s)
        return page
    if s.selector is None:
        raise Stop("selector", "selector not recorded yet (needs the supervised run)", expect=s.expect)
    loc = page.locator(s.selector)
    if s.action == "wait":
        loc.first.wait_for(state="visible", timeout=s.timeout_ms)
    elif s.action == "fill":
        loc.first.fill(s.value, timeout=s.timeout_ms)
    elif s.action == "upload":
        loc.first.set_input_files(s.value, timeout=s.timeout_ms)
    elif s.action == "click":
        loc.first.click(timeout=s.timeout_ms)
    elif s.action == "check":
        loc.first.wait_for(state="visible", timeout=s.timeout_ms)
        ok, found = s.value(loc)
        if not ok:
            raise Stop(s.kind_on_fail, "page does not match post.json", expect=s.expect, found=found)
    elif s.action == "capture":
        loc.first.wait_for(state="visible", timeout=s.timeout_ms)
        captured[s.extra["key"]] = loc.first.get_attribute(s.extra.get("attr", "href"))
    else:
        raise ValueError(s.action)
    return page


class Browser:
    """Owns the persistent, signed-in profile. Lives in one thread (Playwright's sync API requires it)
    and stays open after a stop, so the stopped page is still on the poster's screen."""

    def __init__(self, profile_dir, channel=None):
        self.profile_dir, self.channel, self.pw, self.ctx = profile_dir, channel, None, None

    def page(self):
        if self.ctx is None:
            from playwright.sync_api import sync_playwright
            self.pw = sync_playwright().start()
            self.ctx = self.pw.chromium.launch_persistent_context(self.profile_dir, headless=False,
                                                                  viewport=None, channel=self.channel)
        return self.ctx.pages[0] if self.ctx.pages else self.ctx.new_page()

    def front(self):
        if self.ctx and self.ctx.pages:
            self.ctx.pages[-1].bring_to_front()


def run_steps(browser: Browser, steps: list, run_dir: Path, emit: Callable):
    """Runs steps in order. Returns {"status": "passed", ...} or the error dict; writes run.log,
    trace.zip and, on a stop, error.json, page.png and page.html into run_dir."""
    run_dir.mkdir(parents=True, exist_ok=True)
    log = open(run_dir / "run.log", "w", encoding="utf-8")
    t_run = time.monotonic()
    page, i, s, error, captured = None, 0, None, None, {}
    try:
        page = browser.page()
        browser.ctx.tracing.start(screenshots=True, snapshots=True, sources=False)
        for i, s in enumerate(steps, 1):
            emit({"event": "step", "n": i, "of": len(steps), "name": s.name, "state": "started"})
            t = time.monotonic()
            try:
                page = do(page, s, captured)
            except Stop:
                raise
            except Exception as e:
                if type(e).__name__ == "TimeoutError":
                    raise Stop(s.kind_on_fail if s.action == "check" else "selector",
                               f"{s.action} timed out after {s.timeout_ms} ms", expect=s.expect,
                               playwright=str(e)) from e
                raise
            log.write(f"{i:>3}/{len(steps)} ok   {time.monotonic() - t:6.2f}s  {s.name}\n")
            log.flush()
            emit({"event": "step", "n": i, "of": len(steps), "name": s.name, "state": "passed"})
    except Stop as e:
        error = {"kind": e.kind, "message": e.message, **e.detail}
    except Exception as e:
        error = {"kind": "crash", "message": f"{type(e).__name__}: {e}", "traceback": traceback.format_exc()}
    finally:
        if error:
            if s is not None:
                error.update(step=s.name, n=i, of=len(steps), action=s.action, selector=s.selector,
                             expect=error.get("expect") or s.expect)
            error.update(url=page.url if page else None, elapsed_s=round(time.monotonic() - t_run, 2),
                         at=datetime.now().isoformat(timespec="seconds"))
            log.write(f"{i:>3}/{len(steps)} STOP {error['kind']}: {error['message']}  {error.get('step')}\n")
            try:
                if page is None:
                    raise RuntimeError("no browser page")
                page.screenshot(path=str(run_dir / "page.png"), full_page=True)
                (run_dir / "page.html").write_text(page.content(), encoding="utf-8")
            except Exception as e:
                error["capture_failed"] = repr(e)[:300]
            (run_dir / "error.json").write_text(json.dumps(error, indent=2) + "\n", encoding="utf-8")
        if page is not None:
            browser.ctx.tracing.stop(path=str(run_dir / "trace.zip"))
        log.close()
    if error:
        return {"status": "stopped", **error, "captured": captured}
    return {"status": "passed", "captured": captured}
