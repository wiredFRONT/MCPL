"""MCPL draft measurement: a local sink and a summary. Nothing leaves the machine.

    python3 extensions/runtime/measure.py path/to/events.jsonl
"""
import collections
import datetime
import json
import pathlib
import statistics
import sys
import uuid


class JsonlSink:
    """Append one event per line to a file the application owns."""

    def __init__(self, path):
        self.path = pathlib.Path(path)

    def __call__(self, event):
        with self.path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(event, sort_keys=True) + "\n")


def record(sink, event, action, environment, parts=None, control=None):
    """Record a step after the decision: delivery.*, task.completed, view.shown or view.action.

    `parts` names the view parts on screen, so every measure can be split by experience.
    """
    out = {"schema": 1, "event": event, "id": str(uuid.uuid4()),
           "time": datetime.datetime.now(datetime.timezone.utc).isoformat(),
           "environment": environment, "action": action}
    if parts:
        out["parts"] = list(parts)
    if control:
        out["control"] = control
    sink(out)


def summarize(events):
    """Per action: how many decisions, how each ended, how often people backed out."""
    out = collections.defaultdict(lambda: {"decided": 0, "outcomes": collections.Counter(), "reasons": collections.Counter(),
                                           "cancelled": 0, "undone": 0, "completed": 0, "_ms": []})
    for e in events:
        row = out[e["action"]]
        if e["event"] == "proposal.decided":
            row["decided"] += 1
            row["outcomes"][e["outcome"]] += 1
            if "reason" in e:
                row["reasons"][e["reason"]] += 1
            row["_ms"].append(e["duration_ms"]["total"])
        elif e["event"].startswith("view."):
            key = " + ".join(e.get("parts", []))
            views = row.setdefault("views", {}).setdefault(key, {"shown": 0, "controls": {}})
            if e["event"] == "view.shown":
                views["shown"] += 1
            else:
                views["controls"][e["control"]] = views["controls"].get(e["control"], 0) + 1
        else:
            row[e["event"].split(".")[1]] += 1
    summary = {}
    for action, row in sorted(out.items()):
        ms = row.pop("_ms")
        accepted = row["outcomes"]["accepted"]
        summary[action] = {**row, "outcomes": dict(row["outcomes"]), "reasons": dict(row["reasons"]),
                           "refused_share": round(1 - accepted / row["decided"], 3) if row["decided"] else None,
                           "backed_out_share": round((row["cancelled"] + row["undone"]) / accepted, 3) if accepted else None,
                           "median_decide_ms": round(statistics.median(ms), 3) if ms else None}
    return summary


if __name__ == "__main__":
    lines = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8").splitlines()
    print(json.dumps(summarize(json.loads(line) for line in lines if line.strip()), indent=2))
