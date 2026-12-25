"""Dashboard on the operator's machine. Calls the poster daemon from the server side, so the token stays
in local.json and never reaches browser JavaScript.  python -m whatitcost.posting.dashboard.app"""
import requests
from flask import Flask, Response, abort, jsonify, render_template, request

from .. import config

cfg = config.load()
app = Flask(__name__)
ALLOWED = {("GET", "status"), ("GET", "queue"), ("GET", "runs"), ("POST", "run"), ("POST", "check"),
           ("POST", "pause"), ("POST", "resume"), ("POST", "dismiss"), ("POST", "show")}


def poster(method, path, **kw):
    return requests.request(method, f"{cfg['poster_url']}/{path}", timeout=kw.pop("timeout", 5),
                            headers={"Authorization": f"Bearer {cfg['token']}"}, **kw)


@app.get("/")
def index():
    return render_template("index.html", poster=cfg["poster_url"])


@app.route("/api/<path:path>", methods=["GET", "POST"])
def api(path):
    head = path.split("/")[0]
    if (request.method, head) not in ALLOWED and not (request.method == "GET" and path.startswith("runs/")):
        abort(404)
    try:
        r = poster(request.method, path, params=request.args, json=request.get_json(silent=True),
                   stream=path.startswith("runs/"), timeout=30)
    except requests.RequestException as e:
        return jsonify({"unreachable": True, "error": f"{type(e).__name__}: {e}"}), 502
    return Response(r.iter_content(64 * 1024), status=r.status_code,
                    content_type=r.headers.get("Content-Type"),
                    headers={k: v for k, v in r.headers.items() if k == "Content-Disposition"})


@app.get("/events")
def events():
    def stream():
        try:
            with poster("GET", "events", stream=True, timeout=(5, 60)) as r:
                for line in r.iter_lines(decode_unicode=True):
                    yield line + "\n"
        except requests.RequestException as e:
            yield f"event: unreachable\ndata: {type(e).__name__}\n\n"
    return Response(stream(), mimetype="text/event-stream")


if __name__ == "__main__":
    if not cfg["token"]:
        raise SystemExit("no token: run python -m whatitcost.posting.config join <poster-url> <token>")
    app.run(host="127.0.0.1", port=cfg["dashboard_port"], threaded=True)
