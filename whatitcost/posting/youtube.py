"""YouTube Studio step list, from the recording in recorded/youtube.py (Rouse part 2, 2026-12-25).

Default is public at upload. A post whose publish_at is in the future is scheduled instead; those steps
were not recorded yet, so such a run stops at its first unrecorded selector."""
import re
import time
from datetime import datetime, timezone

from .config import REPO
from .steps import Step, Stop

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
    # The published confirmation's link ends in ?feature=share (recording, part 2). The details panel's #video-link
    # has no query and exists from the moment the file is in: matching it opened the video mid-upload (part 3).
    "video_link": r'internal:role=link[name=/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\/.*feature=share/]',
    # "We're still checking your content" box after Publish (part 3): Got it keeps the video unpublished.
    "checks_box": 'internal:text="still checking your content"i',
    "checks_got_it": 'internal:role=button[name="Got it"s]',
    "schedule": None,
    "schedule_date": None,
    "schedule_time": None,
    "schedule_save": None,
}
# Read-back is on the video's Studio details page, in the same title and description boxes the upload filled.
# The public Shorts page shows no visible heading for the title (part 4, 2026-12-26), so it can't be read there.
STUDIO_EDIT = "https://studio.youtube.com/video/{id}/edit"
S = SELECTORS


def scheduled(post):
    at = post.get("publish_at")
    return bool(at) and datetime.fromisoformat(at) > datetime.now(timezone.utc)


def _norm(text):
    return re.sub(r"\s+", " ", text).strip()


def equals(want):
    """The box's text equals the approved text, ignoring how whitespace and line breaks are laid out."""
    def check(loc):
        found = loc.first.inner_text()
        return _norm(found) == _norm(want), found
    return check


def video_id(url):
    m = re.search(r"(?:shorts/|[?&]v=|youtu\.be/)([\w-]{11})", url or "")
    if not m:
        raise ValueError(f"no video id in {url!r}")
    return m.group(1)


CHECKS_WAIT_S = 30        # between Publish attempts while YouTube's checks run
CHECKS_GIVE_UP_S = 20 * 60


def publish_after_checks(page, captured, step):
    """Click Publish. If YouTube says its checks are still running, answer Got it (never Publish anyway),
    wait and click Publish again, until the confirmation link shows or 20 minutes pass."""
    start = time.monotonic()
    attempts = 0
    while time.monotonic() - start < CHECKS_GIVE_UP_S:
        page.locator(S["publish"]).first.click(timeout=step.timeout_ms)
        attempts += 1
        for _ in range(60):
            if page.locator(S["video_link"]).first.is_visible():
                captured["publish_attempts"] = attempts
                return
            if page.locator(S["checks_box"]).first.is_visible():
                page.locator(S["checks_got_it"]).first.click(timeout=step.timeout_ms)
                break
            time.sleep(1)
        else:
            raise Stop("unexpected", "after Publish: neither the confirmation nor the checks box appeared",
                       expect="published confirmation with a ?feature=share link")
        time.sleep(CHECKS_WAIT_S)
    raise Stop("unexpected", f"YouTube's checks still running after {CHECKS_GIVE_UP_S // 60} minutes; "
               "the video is uploaded but not published", expect="checks complete")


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
            Step(f"{p}.publish", "run", value=publish_after_checks,
                 expect="Publish, waiting out YouTube's checks (Got it, never Publish anyway)"),
        ]
    steps += [
        Step(f"{p}.link", "capture", S["video_link"], expect="link to the new video in the confirmation",
             timeout_ms=180_000, extra={"key": key}),
    ]
    if not scheduled(post):
        steps += [
            Step(f"{p}.details", "new_tab", value=lambda c: STUDIO_EDIT.format(id=video_id(c[key])),
                 expect="the new video's Studio details page, in its own tab"),
            Step(f"{p}.readback_title", "check", S["title"], equals(title),
                 expect=f"title {title!r}", kind_on_fail="readback", timeout_ms=60_000),
            Step(f"{p}.readback_description", "check", S["description"], equals(description),
                 expect="the approved description, exactly", kind_on_fail="readback"),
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
