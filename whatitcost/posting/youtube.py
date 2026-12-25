"""YouTube Studio step list. Selectors are recorded during the first supervised run; until then
each is None and a run stops at the first one with kind "selector"."""
from .config import REPO
from .steps import Step

STUDIO = "https://studio.youtube.com"

SELECTORS = {
    "channel_name": None,
    "create": None,
    "upload_videos": None,
    "file_input": None,
    "title": None,
    "description": None,
    "thumbnail_input": None,
    "not_made_for_kids": None,
    "made_for_kids": None,
    "show_more": None,
    "tags": None,
    "altered_yes": None,
    "altered_no": None,
    "next": None,
    "schedule": None,
    "schedule_date": None,
    "schedule_time": None,
    "save": None,
    "video_url": None,
    "close": None,
}

S = SELECTORS


def text_is(want):
    def check(loc):
        found = loc.inner_text().strip()
        return found == want, found
    return check


def value_is(want):
    def check(loc):
        found = loc.input_value() if loc.evaluate("e => 'value' in e") else loc.inner_text()
        return found.strip() == want.strip(), found
    return check


def upload(prefix, post, file, title, description, cfg):
    y = post["youtube"]
    p = f"yt.{prefix}"
    steps = [
        Step(f"{p}.open", "goto", value=STUDIO),
        Step(f"{p}.channel", "check", S["channel_name"], text_is(cfg["youtube_channel"] or ""),
             expect=f"Studio signed in to {cfg['youtube_channel']!r}", kind_on_fail="unexpected"),
        Step(f"{p}.create", "click", S["create"], expect="Create button"),
        Step(f"{p}.upload_menu", "click", S["upload_videos"], expect="Upload videos menu item"),
        Step(f"{p}.file", "upload", S["file_input"], str(REPO / file), expect="file input"),
        Step(f"{p}.title", "fill", S["title"], title, expect="title box"),
        Step(f"{p}.description", "fill", S["description"], description, expect="description box"),
    ]
    if prefix == "long" and "thumbnail" in post:
        steps.append(Step(f"{p}.thumbnail", "upload", S["thumbnail_input"], str(REPO / post["thumbnail"]["file"]),
                          expect="thumbnail input"))
    steps += [
        Step(f"{p}.audience", "click", S["made_for_kids" if y["made_for_kids"] else "not_made_for_kids"],
             expect="audience radio"),
        Step(f"{p}.show_more", "click", S["show_more"], expect="Show more"),
        Step(f"{p}.tags", "fill", S["tags"], ",".join(y.get("tags", [])), expect="tags box"),
        Step(f"{p}.altered", "click", S["altered_yes" if y["altered_content"] else "altered_no"],
             expect="altered content radio"),
        Step(f"{p}.next1", "click", S["next"], expect="Next (to Video elements)"),
        Step(f"{p}.next2", "click", S["next"], expect="Next (to Checks)"),
        Step(f"{p}.next3", "click", S["next"], expect="Next (to Visibility)"),
        Step(f"{p}.schedule", "click", S["schedule"], expect="Schedule option"),
        Step(f"{p}.schedule_date", "fill", S["schedule_date"], post["publish_at"][:10], expect="schedule date"),
        Step(f"{p}.schedule_time", "fill", S["schedule_time"], post["publish_at"][11:16], expect="schedule time"),
        Step(f"{p}.save", "click", S["save"], expect="Schedule button"),
        Step(f"{p}.url", "wait", S["video_url"], expect="link to the new video"),
        Step(f"{p}.close", "click", S["close"], expect="close dialog"),
        # read-back: reopen the video's details and compare every field (steps added after the supervised run)
    ]
    return steps


def steps(post, cfg):
    y = post["youtube"]
    out = upload("long", post, post["long"]["file"], y["title"], y["description"], cfg)
    if "short" in post:
        out += upload("short", post, post["short"]["file"], y["short_title"], y["short_description"], cfg)
    return out
