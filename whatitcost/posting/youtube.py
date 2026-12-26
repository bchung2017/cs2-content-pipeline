"""YouTube Studio step list, from the recording in recorded/youtube.py (Rouse part 2, 2026-12-25).

Default is public at upload. A post whose publish_at is in the future is scheduled instead; those steps
were not recorded yet, so such a run stops at its first unrecorded selector."""
import re
from datetime import datetime, timezone

from .config import REPO
from .steps import Step

STUDIO = "https://studio.youtube.com"

# internal:role ... i is what codegen's get_by_role() means: case-insensitive substring of the accessible name.
# The plain role= engine matches the whole name exactly, so "Add a title that describes" found nothing (rouse-ch3, run 1).
SELECTORS = {
    "upload_videos": 'internal:role=button[name=\"Upload videos\"i]',
    "file_input": 'input[name="Filedata"]',
    "title": 'internal:role=textbox[name=\"Add a title that describes\"i]',
    "description": 'internal:role=textbox[name=\"Tell viewers about your video\"i]',
    "thumbnail_input": "#file-loader",
    "not_made_for_kids": '''internal:role=radio[name=\"No, it's not made for kids\"i]''',
    "made_for_kids": None,
    "next": 'internal:role=button[name=\"Next\"i]',
    "public": 'internal:role=radio[name=\"Public\"i]',
    "publish": 'internal:role=button[name=\"Publish\"i]',
    "video_link": r'internal:role=link[name=/^https:\/\/(youtube\.com|youtu\.be)\//]',   # the link that is its own URL
    "schedule": None,
    "schedule_date": None,
    "schedule_time": None,
    "schedule_save": None,
    # read-back, on the public page of the new video
    "watch_title": "internal:role=heading",
    "watch_description": "#snippet",
}
S = SELECTORS


def scheduled(post):
    at = post.get("publish_at")
    return bool(at) and datetime.fromisoformat(at) > datetime.now(timezone.utc)


def contains(want):
    def check(loc):
        found = " | ".join(t.strip() for t in loc.all_inner_texts())
        return want in found, found
    return check


def upload(prefix, post, file, title, description, cfg, thumbnail=None):
    y = post["youtube"]
    p = f"yt.{prefix}"
    key = f"{prefix}_url"
    steps = [
        Step(f"{p}.open", "goto", value=STUDIO),
        Step(f"{p}.channel", "url_has", value=f"/channel/{cfg['youtube_channel_id']}",
             expect=f"Studio open on channel {cfg['youtube_channel_id']}", kind_on_fail="unexpected"),
        Step(f"{p}.upload_button", "click", S["upload_videos"], expect="Upload videos button"),
        Step(f"{p}.file", "upload", S["file_input"], str(REPO / file), expect="file input of the upload dialog"),
        Step(f"{p}.title", "fill", S["title"], title, expect="title box (appears once the file is chosen)",
             timeout_ms=60_000),
        Step(f"{p}.description", "fill", S["description"], description, expect="description box"),
    ]
    if thumbnail:
        steps.append(Step(f"{p}.thumbnail", "upload", S["thumbnail_input"], str(REPO / thumbnail),
                          expect="thumbnail file input"))
    steps.append(Step(f"{p}.audience", "click", S["made_for_kids" if y["made_for_kids"] else "not_made_for_kids"],
                      expect="audience radio"))
    steps += [Step(f"{p}.next{n}", "click", S["next"], expect=f"Next ({n} of 3)") for n in (1, 2, 3)]
    if scheduled(post):
        steps += [
            Step(f"{p}.schedule", "click", S["schedule"], expect="Schedule option"),
            Step(f"{p}.schedule_date", "fill", S["schedule_date"], post["publish_at"][:10], expect="schedule date"),
            Step(f"{p}.schedule_time", "fill", S["schedule_time"], post["publish_at"][11:16], expect="schedule time"),
            Step(f"{p}.schedule_save", "click", S["schedule_save"], expect="Schedule button"),
        ]
    else:
        steps += [
            Step(f"{p}.public", "click", S["public"], expect="Public radio"),
            Step(f"{p}.publish", "click", S["publish"], expect="Publish button"),
        ]
    steps += [
        Step(f"{p}.link", "capture", S["video_link"], expect="link to the new video in the confirmation",
             timeout_ms=180_000, extra={"key": key}),
    ]
    if not scheduled(post):
        steps += [
            Step(f"{p}.watch", "goto", value=lambda c: c[key], expect="the new video's page"),
            Step(f"{p}.readback_title", "check", S["watch_title"], contains(title),
                 expect=f"title {title!r}", kind_on_fail="readback", timeout_ms=60_000),
            Step(f"{p}.readback_description", "check", S["watch_description"], contains(description[:80]),
                 expect="description starting " + repr(description[:80]), kind_on_fail="readback"),
        ]
    return steps


def steps(post, cfg):
    y = post["youtube"]
    if y.get("altered_content"):
        # the recording didn't answer the altered-content question; stop rather than guess
        return [Step("yt.altered_content", "wait", None, expect="altered-content step (not recorded)")]
    out = []
    if "long" in post:
        out += upload("long", post, post["long"]["file"], y["title"], y["description"], cfg,
                      thumbnail=post.get("thumbnail", {}).get("file"))
    if "short" in post:
        out += upload("short", post, post["short"]["file"], y["short_title"], y["short_description"], cfg,
                      thumbnail=post.get("short_thumbnail", {}).get("file"))
    return out
