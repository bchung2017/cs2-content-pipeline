"""Post one item now, from the command line, without the daemon (don't run both: they share the profile).

  python -m whatitcost.posting.post rouse-ch3 youtube
"""
import json
import sys
from pathlib import Path

from . import postd
from .steps import Browser


def show(ev):
    if ev["event"] == "step" and ev["state"] == "started":
        print(f"  {ev['n']:>2}/{ev['of']}  {ev['name']}", flush=True)
    elif ev["event"] == "run" and ev["state"] != "started":
        print(f"\n{ev['lead_id']} {ev['platform']}: {ev['state']}"
              + (f"  [{ev['kind']} at {ev['step']}] {ev['message']}" if ev["state"] == "stopped" else ""))


def main(lead_id, platform):
    postd.emit = show
    browser = Browser(postd.cfg["profile_dir"], postd.cfg["channel"])
    with postd.Lock():
        postd.run_one(browser, lead_id, platform)
    post_dir = Path(postd.cfg["posts_dir"]) / lead_id
    result = json.loads((post_dir / "result.json").read_text()).get(platform, {})
    print(json.dumps({k: v for k, v in result.items() if k != "traceback"}, indent=2))
    if result.get("status") == "stopped":
        print(f"\nError files: {post_dir / 'runs' / result['run']}")
        if result.get("kind") == "readback":
            print("READBACK: the video may already be public with wrong text. Check it in Studio now.")
    print("\nCommit the result so the queue knows:  git add posts && git commit -m \"Posted\" && git push origin HEAD:main")
    if browser.ctx:
        input("Press Enter to close the browser.")
        browser.ctx.close()
        browser.pw.stop()


if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[2] not in postd.FLOWS:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
