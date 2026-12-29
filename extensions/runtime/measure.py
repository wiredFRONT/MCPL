"""MCPL draft measurement: write events to a local sink. Nothing leaves the machine.

Summaries are made in one place only: extensions/measure/lib/summarize.js.

    node extensions/measure/cli.js path/to/events.jsonl
"""
import datetime
import json
import pathlib
import uuid


class JsonlSink:
    """Append one event per line to a file the application owns."""

    def __init__(self, path):
        self.path = pathlib.Path(path)

    def __call__(self, event):
        with self.path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(event, sort_keys=True) + "\n")


def record(sink, event, action, environment, parts=None, control=None, session=None, audience=None):
    """Record a step after the decision: delivery.*, task.completed, view.shown or view.action.

    `parts` names the view parts on screen, so every measure can be split by experience.
    """
    out = {"schema": 1, "event": event, "id": str(uuid.uuid4()),
           "time": datetime.datetime.now(datetime.timezone.utc).isoformat(),
           "environment": environment, "action": action}
    for key, value in (("parts", list(parts) if parts else None), ("control", control), ("session", session), ("audience", audience)):
        if value:
            out[key] = value
    sink(out)
