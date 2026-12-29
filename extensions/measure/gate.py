"""MCPL draft: the only way measurement events leave the application.

Every read goes through the decision path as the declared action `read_measurements`, so the flag,
the staff check and the permission are enforced in the same place as for every other action, and
every read, allowed or refused, is itself measured.
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT))
from extensions.runtime import decide as runtime  # noqa: E402

APP = ROOT / "examples" / "measurements"
ACTION = "read_measurements"


class Refused(Exception):
    def __init__(self, decision, message):
        super().__init__(message)
        self.decision, self.message = decision, message


def who(policy, actor):
    """What the application may tell the page about the caller: staff or user, and the role names."""
    roles = sorted((actor or {}).get("roles", []))
    staff = bool(set(roles) & set(policy.get("staff_roles", [])))
    return {"audience": "staff" if staff else "user", "roles": roles, "signed_in": actor is not None}


def read_events(path, *, actor, environment, policy=None, overrides=None, today=None, sink=None):
    """Return the events in `path`, or raise Refused. `actor` comes from the application's own sign-in."""
    actions, guards = runtime.load_app(APP)
    policy = policy or runtime.load(APP / "deployment.policy.json")
    decision, message, _ = runtime.decide(actions[ACTION], guards, policy, {}, actor=actor, environment=environment,
                                          overrides=overrides, today=today, sink=sink)
    if decision["outcome"] != "accepted":
        raise Refused(decision, message)
    lines = pathlib.Path(path).read_text(encoding="utf-8").strip()
    if lines.startswith("["):
        return json.loads(lines)
    return [json.loads(line) for line in lines.splitlines() if line.strip()]
