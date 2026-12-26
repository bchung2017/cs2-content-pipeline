"""Post one item, start to finish, without the daemon (don't run both: they share the profile).

  python -m whatitcost.posting.post rouse-ch4 [youtube]

Pulls the repo and the post's files, approves it (running this is the approval), posts, then commits and
pushes approved + result.json. On a stop the browser stays open until Enter, so the page can be looked at.
"""
import json
import sys
from pathlib import Path

from . import gitsync, postd
from .steps import Browser


def show(ev):
    if ev["event"] == "step" and ev["state"] == "started":
        print(f"  {ev['n']:>2}/{ev['of']}  {ev['name']}", flush=True)


def main(lead_id, platform):
    post_dir = Path(postd.cfg["posts_dir"]) / lead_id
    print("Pulling the repo...", flush=True)
    gitsync.pull()
    post = json.loads((post_dir / "post.json").read_text(encoding="utf-8"))
    files = [post[k]["file"] for k in ("long", "short", "thumbnail", "short_thumbnail") if k in post]
    print("Downloading " + ", ".join(Path(f).name for f in files), flush=True)
    gitsync.pull(files)
    (post_dir / "approved").touch()

    postd.emit = show
    browser = Browser(postd.cfg["profile_dir"], postd.cfg["channel"])
    with postd.Lock():
        postd.run_one(browser, lead_id, platform)
    result = json.loads((post_dir / "result.json").read_text(encoding="utf-8")).get(platform, {})

    status = result.get("status")
    if status == "stopped":
        print(f"\nSTOPPED [{result.get('kind')}] at {result.get('step')}: {result.get('message')}")
        if result.get("playwright"):
            print(result["playwright"].splitlines()[0])
        print(f"Error files: {post_dir / 'runs' / result['run']}")
        if result.get("kind") == "readback":
            print("READBACK: the video is public but its text didn't read back as approved. Check it in Studio now.")
    else:
        print(f"\n{lead_id} {platform}: {status}  {', '.join(str(u) for u in result.get('urls', {}).values())}")

    sha = gitsync.commit_and_push([post_dir / "approved", post_dir / "result.json"],
                                  f"Posting: {lead_id} {platform} {status}")
    print(f"Result pushed to main ({sha})")

    if browser.ctx:
        if status == "stopped":
            input("Browser left open on the stopped page. Press Enter to close it.")
        browser.ctx.close()
        browser.pw.stop()


if __name__ == "__main__":
    args = sys.argv[1:]
    if not 1 <= len(args) <= 2 or (len(args) == 2 and args[1] not in postd.FLOWS):
        sys.exit(__doc__)
    try:
        main(args[0], args[1] if len(args) == 2 else "youtube")
    except gitsync.GitError as e:
        sys.exit(f"STOPPED on git: {e}")
