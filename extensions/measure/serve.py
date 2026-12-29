"""MCPL draft: a reference server for the staff view, for a developer's own machine.

    python3 extensions/measure/serve.py --events path/to/events.jsonl --role staff
    python3 extensions/measure/serve.py --events path/to/events.jsonl --role member     (shows the refusal)

It has no sign-in. `--role` stands in for the application's own sign-in, which is why it runs only as
a dev environment, binds only to this machine, and refuses to start as prod. A real application calls
gate.read_events() from its own route with the caller it authenticated.
"""
import argparse
import http.server
import json
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent))
from extensions.measure import gate  # noqa: E402
from extensions.runtime import decide as runtime  # noqa: E402
from extensions.runtime import measure  # noqa: E402

STATIC = {"/": ("index.html", "text/html"), "/index.html": ("index.html", "text/html"), "/lib/summarize.js": ("lib/summarize.js", "text/javascript")}


def handler(events_path, actor, environment, sink=None):
    policy = runtime.load(gate.APP / "deployment.policy.json")

    class Handler(http.server.BaseHTTPRequestHandler):
        def send(self, status, body, kind="application/json"):
            data = body if isinstance(body, bytes) else json.dumps(body).encode()
            self.send_response(status)
            self.send_header("Content-Type", f"{kind}; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            path = self.path.split("?")[0]
            if path in STATIC:
                name, kind = STATIC[path]
                return self.send(200, (HERE / name).read_bytes(), kind)
            if path == "/whoami":
                return self.send(200, {**gate.who(policy, actor), "environment": environment})
            if path == "/events":
                try:
                    return self.send(200, gate.read_events(events_path, actor=actor, environment=environment, policy=policy, sink=sink))
                except gate.Refused as refused:
                    return self.send(403, {"outcome": refused.decision["outcome"], "message": refused.message})
            self.send(404, {"message": "not found"})

        def log_message(self, *args):
            pass

    return Handler


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--events", required=True)
    parser.add_argument("--role", action="append", default=[], help="a role the stand-in caller holds; repeatable; none means not signed in")
    parser.add_argument("--environment", default="dev", choices=["dev", "prod"])
    parser.add_argument("--port", type=int, default=8787)
    args = parser.parse_args()
    if args.environment != "dev":
        sys.exit("refusing to start: this server has no sign-in, so it runs only as a dev environment")
    actor = {"roles": args.role} if args.role else None
    audit = measure.JsonlSink(pathlib.Path(args.events).with_suffix(".reads.jsonl"))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler(args.events, actor, "dev", audit))
    print(f"staff view on http://127.0.0.1:{args.port}/ as {gate.who(runtime.load(gate.APP / 'deployment.policy.json'), actor)}")
    server.serve_forever()


if __name__ == "__main__":
    main()
