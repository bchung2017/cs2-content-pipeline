"""The queue is the repo: posts/<lead_id>/{post.json, approved, result.json, runs/}."""
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

from .config import REPO
from .steps import Stop

PLATFORMS = ("youtube", "tiktok")


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def read_json(path, default=None):
    return json.loads(path.read_text()) if path.exists() else default


def results(post_dir):
    return read_json(post_dir / "result.json", {})


def write_result(post_dir, platform, entry):
    res = results(post_dir)
    res[platform] = {**entry, "at": now()}
    (post_dir / "result.json").write_text(json.dumps(res, indent=2) + "\n")


def clear_result(post_dir, platform):
    res = results(post_dir)
    res.pop(platform, None)
    (post_dir / "result.json").write_text(json.dumps(res, indent=2) + "\n")


def listing(cfg):
    out = []
    for pj in sorted(Path(cfg["posts_dir"]).glob("*/post.json")):
        d = pj.parent
        post, res = read_json(pj), results(d)
        approved = (d / "approved").exists()
        for platform in PLATFORMS:
            if platform not in post:
                continue
            r = res.get(platform)
            state = r["status"] if r else ("due" if approved else "waiting approval")
            out.append({"lead_id": d.name, "platform": platform, "state": state,
                        "publish_at": post.get("publish_at"), "result": r,
                        "approved_at": datetime.fromtimestamp((d / "approved").stat().st_mtime, timezone.utc)
                        .isoformat(timespec="seconds") if approved else None})
    return out


def due(cfg):
    """Approved posts with no result for that platform, oldest approval first. A stop is not due
    again until the operator dismisses it: no automatic retries."""
    rows = [r for r in listing(cfg) if r["state"] == "due"]
    return sorted(rows, key=lambda r: r["approved_at"])


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def preflight(post_dir, platform):
    """Everything that can be checked before a browser opens. Raises Stop."""
    post = read_json(post_dir / "post.json")
    if post is None:
        raise Stop("input", "post.json missing", step="preflight")
    if not (post_dir / "approved").exists():
        raise Stop("input", "not approved", step="preflight")
    r = results(post_dir).get(platform)
    if r and r["status"] in ("scheduled", "live"):
        raise Stop("duplicate", f"already {r['status']}: {r.get('urls')}", step="preflight")
    if platform not in post:
        raise Stop("input", f"post.json has no {platform} section", step="preflight")
    if "source" in post:
        from .package import current_item, item_sha
        item = current_item(post)
        if item is None:
            raise Stop("input", f"{post['lead_id']} is no longer in {post['source']}", step="preflight")
        if item_sha(item) != post["source_sha"]:
            raise Stop("input", f"publish notes changed since post.json was built; run package build {post['source']}",
                       step="preflight")
    else:
        brief = REPO / post["brief"]
        if not brief.exists():
            raise Stop("input", f"brief missing: {post['brief']}", step="preflight")
        if sha256(brief) != post["brief_sha"]:
            raise Stop("input", "brief changed since post.json was built", step="preflight",
                       expected=post["brief_sha"], found=sha256(brief))
    for key in ("long", "short", "thumbnail", "short_thumbnail"):
        if key not in post:
            continue
        f = REPO / post[key]["file"]
        if not f.exists():
            raise Stop("input", f"{key} file missing: {post[key]['file']}", step="preflight")
        got = sha256(f)
        if got != post[key]["sha256"]:
            raise Stop("input", f"{key} file differs from the approved one", step="preflight",
                       expected=post[key]["sha256"], found=got)
    return post
