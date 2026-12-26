"""Builds the posting queue from a film's publish notes (three_studio/publish/<film>.md). No model calls:
text is copied verbatim, a field that breaks a platform limit is an error for the operator, never rewritten.

  python -m whatitcost.posting.package build three_studio/publish/rouse.md
  python -m whatitcost.posting.package approve rouse-ch3
  python -m whatitcost.posting.package mark-posted rouse-ch2 youtube https://youtube.com/shorts/...
  python -m whatitcost.posting.package list
"""
import hashlib
import json
import re
import sys
from pathlib import Path

from . import config, gitsync, queue

STUDIO = config.REPO / "three_studio"

# YouTube rejects these at upload; checked here so a bad post never reaches the browser.
LIMITS = {"title_chars": 100, "description_bytes": 5000, "forbidden": "<>"}


class Bad(Exception):
    pass


def _section(lines, start):
    """Lines after `start` up to the next '## ' heading."""
    out = []
    for line in lines[start + 1:]:
        if line.startswith("## "):
            break
        out.append(line)
    return out


def _after(lines, label):
    """Text after a 'Label:' line, up to the end of the section, stripped of surrounding blank lines."""
    for i, line in enumerate(lines):
        if line.strip() == label:
            return "\n".join(lines[i + 1:]).strip()
    raise Bad(f"no '{label}' line")


def _field(lines, name):
    for line in lines:
        m = re.match(rf"^{name}: (.+)$", line)
        if m:
            return m.group(1)
    raise Bad(f"no '{name}:' line")


def _bold(text):
    m = re.search(r"\*\*(.+?)\*\*", text)
    if not m:
        raise Bad(f"no **title** in {text!r}")
    return m.group(1)


def _code(text):
    m = re.search(r"`([^`]+)`", text)
    if not m:
        raise Bad(f"no `file` in {text!r}")
    return m.group(1)


def extract(md_path):
    """One item per video in the notes: {id, video, title, description, thumbnail or None, kind}."""
    md_path = Path(md_path)
    lines = md_path.read_text(encoding="utf-8").splitlines()
    film = md_path.stem
    items = []
    for i, line in enumerate(lines):
        if not line.startswith("## "):
            continue
        body = _section(lines, i)
        if line.startswith("## Chapter shorts"):
            rows = [l for l in body if re.match(r"^\| \d+ \|", l)]
            descs = {int(m.group(1)): m.group(2).strip()
                     for m in (re.match(r"^(\d+)\. (.+)$", l) for l in body) if m}
            for row in rows:
                cells = [c.strip() for c in row.strip("|").split("|")]
                n, file = int(cells[0]), _code(cells[1])
                thumb = f"{Path(file).stem}_thumb.jpg"
                if n not in descs:
                    raise Bad(f"chapter {n}: no description")
                items.append({"id": f"{film}-ch{n}", "kind": "short", "video": f"samples/{file}",
                              "title": _bold(cells[3]), "description": descs[n],
                              "thumbnail": f"publish/{thumb}" if (STUDIO / "publish" / thumb).exists() else None})
        elif "`samples/" in line:
            video = _code(line)
            kind = "long" if line.startswith("## Long") else "short"
            slug = "long" if kind == "long" else re.sub(r"^## (\w+).*", r"\1", line).lower() + "-short"
            items.append({"id": f"{film}-{slug}", "kind": kind, "video": video,
                          "title": _bold(_field(body, "Title")), "description": _after(body, "Description:"),
                          "thumbnail": "publish/" + _code(_field(body, "Thumbnail"))})
    return items


def check(item):
    errs = []
    for key in ("title", "description"):
        bad = [c for c in LIMITS["forbidden"] if c in item[key]]
        if bad:
            errs.append(f"{key} contains {''.join(bad)}")
    if len(item["title"]) > LIMITS["title_chars"]:
        errs.append(f"title is {len(item['title'])} characters (limit {LIMITS['title_chars']})")
    if len(item["description"].encode()) > LIMITS["description_bytes"]:
        errs.append(f"description is {len(item['description'].encode())} bytes (limit {LIMITS['description_bytes']})")
    for key in ("video", "thumbnail"):
        if item[key] and not (STUDIO / item[key]).exists():
            errs.append(f"{key} missing: three_studio/{item[key]}")
    return errs


def item_sha(item):
    return hashlib.sha256(json.dumps(item, sort_keys=True).encode()).hexdigest()


def post_json(item, source):
    f = lambda rel: {"file": f"three_studio/{rel}", "sha256": queue.sha256(STUDIO / rel)}
    key = "long" if item["kind"] == "long" else "short"
    post = {"lead_id": item["id"], "source": source, "source_sha": item_sha(item), "publish_at": None,
            key: f(item["video"])}
    yt = {"made_for_kids": False, "altered_content": False}
    if key == "long":
        yt.update(title=item["title"], description=item["description"])
        if item["thumbnail"]:
            post["thumbnail"] = f(item["thumbnail"])
    else:
        yt.update(short_title=item["title"], short_description=item["description"])
        if item["thumbnail"]:
            post["short_thumbnail"] = f(item["thumbnail"])
    post["youtube"] = yt
    return post


def build(md):
    cfg = config.load()
    source = Path(md).resolve().relative_to(config.REPO).as_posix()
    failed = False
    for item in extract(md):
        d = Path(cfg["posts_dir"]) / item["id"]
        errs = check(item)
        if errs:
            failed = True
            print(f"{item['id']:<22} ERROR  " + "; ".join(errs))
            continue
        new = post_json(item, source)
        old = queue.read_json(d / "post.json")
        posted = any(r.get("status") in ("live", "scheduled") for r in queue.results(d).values())
        if old == new:
            state = "unchanged"
        elif old and posted:
            failed = True
            print(f"{item['id']:<22} ERROR  changed after posting; edit it on the platform by hand, "
                  f"or delete posts/{item['id']}/ to post it again")
            continue
        else:
            d.mkdir(parents=True, exist_ok=True)
            (d / "post.json").write_text(json.dumps(new, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
            if (d / "approved").exists():
                (d / "approved").unlink()
                state = "updated, approval removed"
            else:
                state = "updated" if old else "new"
        print(f"{item['id']:<22} {state:<26} {item['title']}")
    return 1 if failed else 0


def current_item(post):
    """The post's item as the notes say it now; preflight compares it with source_sha."""
    for item in extract(config.REPO / post["source"]):
        if item["id"] == post["lead_id"]:
            return item
    return None


def main(argv):
    cfg = config.load()
    cmd, *args = argv or ["list"]
    if cmd == "build":
        return build(args[0])
    if cmd == "approve":
        d = Path(cfg["posts_dir"]) / args[0]
        if not (d / "post.json").exists():
            sys.exit(f"no posts/{args[0]}/post.json")
        (d / "approved").touch()
        print(f"approved {args[0]}")
    elif cmd == "mark-posted":
        lead, platform, url = args
        d = Path(cfg["posts_dir"]) / lead
        queue.write_result(d, platform, {"status": "live", "urls": {"by_hand": url}, "run": "by hand"})
        print(f"{lead} {platform}: live at {url}")
        print("pushed to main:", gitsync.commit_and_push([d / "result.json"], f"Posting: {lead} {platform} live (by hand)"))
    elif cmd == "list":
        for r in queue.listing(cfg):
            print(f"{r['lead_id']:<22} {r['platform']:<8} {r['state']}")
    else:
        sys.exit(__doc__)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
