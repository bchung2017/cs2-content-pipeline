"""Local settings for the poster and the dashboard. Kept in posting/local.json, never committed."""
import ipaddress
import json
import os
import secrets
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
LOCAL = Path(os.environ.get("POSTING_CONFIG", Path(__file__).with_name("local.json")))

DEFAULTS = {
    "bind": None,                 # poster: this machine's LAN address, e.g. 192.168.1.20
    "port": 8765,
    "token": None,
    "check_minutes": 15,
    "profile_dir": str(Path.home() / ".whatitcost-poster-profile"),
    "channel": "chrome",          # browser for the profile: installed Chrome; None = Playwright's own Chromium
    "posts_dir": str(REPO / "posts"),
    "youtube_channel_id": "UCZ7UcafK2YnvaP4II-3BKbQ",   # Studio must open on this channel, or the run stops
    "push_results": False,
    "poster_url": "http://poster.local:8765",   # dashboard: where the poster is
    "dashboard_port": 8766,
}


def load():
    cfg = dict(DEFAULTS)
    if LOCAL.exists():
        cfg.update(json.loads(LOCAL.read_text()))
    return cfg


def check_bind(addr):
    if not addr:
        sys.exit(f"set 'bind' in {LOCAL} to this machine's LAN address")
    ip = ipaddress.ip_address(addr)
    if ip.is_unspecified or ip.is_global:
        sys.exit(f"bind {addr}: use this machine's address on the home network, not {addr}")


if __name__ == "__main__":
    # python -m whatitcost.posting.config init <lan-address>   (poster)
    # python -m whatitcost.posting.config join <poster-url> <token>   (dashboard machine)
    cmd, *args = sys.argv[1:] or ["show"]
    cfg = json.loads(LOCAL.read_text()) if LOCAL.exists() else {}
    if cmd == "init":
        cfg.update(bind=args[0], token=cfg.get("token") or secrets.token_urlsafe(32))
    elif cmd == "join":
        cfg.update(poster_url=args[0], token=args[1])
    if cmd in ("init", "join"):
        LOCAL.write_text(json.dumps(cfg, indent=2) + "\n")
        os.chmod(LOCAL, 0o600)
    print(json.dumps({**DEFAULTS, **cfg}, indent=2))
