"""TikTok web uploader step list. URL and selectors unverified until the supervised run."""
from .config import REPO
from .steps import Step

UPLOAD = None   # the web uploader's URL, recorded during the supervised run

SELECTORS = {"account_name": None, "file_input": None, "caption": None, "ai_label": None,
             "schedule": None, "schedule_date": None, "schedule_time": None, "post": None, "done": None}
S = SELECTORS


def steps(post, cfg):
    t = post["tiktok"]
    return [
        Step("tt.open", "goto", value=UPLOAD) if UPLOAD else Step("tt.open", "wait", None, expect="uploader URL"),
        Step("tt.account", "wait", S["account_name"], expect="signed-in account", kind_on_fail="unexpected"),
        Step("tt.file", "upload", S["file_input"], str(REPO / post["short"]["file"]), expect="file input"),
        Step("tt.caption", "fill", S["caption"], t["caption"], expect="caption box"),
    ] + ([Step("tt.ai_label", "click", S["ai_label"], expect="AI-generated content toggle")]
         if t["ai_generated_label"] else []) + [
        Step("tt.schedule", "click", S["schedule"], expect="Schedule option"),
        Step("tt.schedule_date", "fill", S["schedule_date"], post["publish_at"][:10], expect="schedule date"),
        Step("tt.schedule_time", "fill", S["schedule_time"], post["publish_at"][11:16], expect="schedule time"),
        Step("tt.post", "click", S["post"], expect="Schedule / Post button"),
        Step("tt.done", "wait", S["done"], expect="upload confirmation"),
    ]
