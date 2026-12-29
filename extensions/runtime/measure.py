"""MCPL draft measurement: write events to a local sink. Nothing leaves the machine.

Summaries are made in one place only: extensions/measure/lib/summarize.js.

    node extensions/measure/cli.js path/to/events.jsonl
"""
import json
import pathlib

from extensions.runtime import envelope


class JsonlSink:
    """Append one event per line to a file the application owns."""

    def __init__(self, path):
        self.path = pathlib.Path(path)

    def __call__(self, event):
        with self.path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(event, sort_keys=True) + "\n")


def record(sink, event, action, environment, parts=None, control=None, session=None, audience=None, source=None, **data):
    """Record a step after the decision: delivery.*, task.completed, view.* or field.*.

    `parts` names the view parts on screen, so every measure can be split by experience.
    """
    if parts:
        data["parts"] = list(parts)
    if control:
        data["control"] = control
    sink(envelope.envelope(event, action, environment, source=source, audience=audience, session=session, data=data))
