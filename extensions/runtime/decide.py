"""MCPL draft runtime: the one path every proposal takes.

Order of decision:
  1. flag    -> unavailable   the action does not exist in this deployment right now
  2. access  -> denied        the caller may not use it
  3. schema  -> rejected      the proposal is not well formed
  4. guards  -> rejected / ask / confirm
  5. otherwise accepted       ready for preview and approval; nothing is applied here

Flag and access come first because they need only the action's name and the caller. A caller
who may not use an action learns nothing about what it would have accepted.

The application supplies `actor`, `context` and `environment`. The AI supplies only `proposal`.
"""
import datetime
import importlib.util
import json
import pathlib
import time
import uuid

from jsonschema import Draft202012Validator

try:
    from extensions.runtime import envelope
except ImportError:  # run as a plain script from this folder
    import envelope

HERE = pathlib.Path(__file__).resolve().parent
ENVIRONMENTS = ("dev", "prod")


def load(path):
    return json.loads(pathlib.Path(path).read_text(encoding="utf-8"))


def load_app(app_dir):
    """Read an application folder laid out like examples/<app>/. Returns (actions, guards)."""
    app_dir = pathlib.Path(app_dir)
    guards = {}
    for guard_file in sorted(app_dir.glob("guards/*.guard.json")):
        guard = load(guard_file)
        impl = guard_file.parent / guard["implementation"]
        spec = importlib.util.spec_from_file_location(impl.stem, impl)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        guards[guard["id"]] = (guard, module.check)
    actions = {a["tool"]["name"]: a for a in map(load, sorted(app_dir.glob("*.action.json")))}
    return actions, guards


def flag_state(policy, key, environment, today, overrides=None):
    """Return (on, reason). A flag is on only if it is listed, not expired, and allowed in this environment.

    Reasons: not-listed, expired, dev-only (a dev flag outside dev), override (set by a dev override), default.
    """
    flag = policy["flags"].get(key)
    if flag is None:
        return False, "not-listed"
    if today > datetime.date.fromisoformat(flag["expires"]):
        return False, "expired"
    if flag["stage"] == "dev" and environment != "dev":
        return False, "dev-only"
    if environment == "dev" and overrides and key in overrides:
        return bool(overrides[key]), "override"
    return flag["default"], "default"


def flag_on(policy, key, environment, today, overrides=None):
    return flag_state(policy, key, environment, today, overrides)[0]


def check_policy(policy, actions, today):
    """Return a list of problems. Empty means the policy is fit to run."""
    problems = [e.message for e in Draft202012Validator(load(HERE / "policy.schema.json")).iter_errors(policy)]
    if problems:
        return problems
    for key, flag in policy["flags"].items():
        if today > datetime.date.fromisoformat(flag["expires"]):
            problems.append(f"flag {key} expired on {flag['expires']}: remove it or ship what it hides")
        if not any(entry.get("flag") == key for entry in policy["actions"].values()):
            problems.append(f"flag {key} is used by no action")
    for name, entry in policy["actions"].items():
        if name not in actions:
            problems.append(f"policy names action {name}, which the application does not declare")
        if "flag" in entry and entry["flag"] not in policy["flags"]:
            problems.append(f"action {name} needs flag {entry['flag']}, which is not listed")
    if "roles" in policy:
        granted = {p for perms in policy["roles"].values() for p in perms}
        needed = {e["permission"] for e in policy["actions"].values() if "permission" in e}
        staff = set(policy.get("staff_roles", []))
        problems += [f"staff role {role} is not in roles" for role in sorted(staff - set(policy["roles"]))]
        for name in actions:
            entry = policy["actions"].get(name, {})
            if "permission" not in entry and "public" not in entry:
                problems.append(f"action {name} names no permission and is not marked public")
            if "audience" not in entry:
                problems.append(f"action {name} does not say whether it is for user or staff")
            elif entry["audience"] == "staff":
                if entry.get("public"):
                    problems.append(f"staff action {name} is marked public")
                for role, perms in sorted(policy["roles"].items()):
                    if entry.get("permission") in perms and role not in staff:
                        problems.append(f"staff action {name} is granted to {role}, which is not a staff role")
        problems += [f"permission {p} is granted to no role" for p in sorted(needed - granted)]
        problems += [f"permission {p} is granted but no action needs it" for p in sorted(granted - needed)]
    return problems


def _access(policy, name, actor):
    """Deny by default. Returns None when allowed, otherwise a reason code."""
    if "roles" not in policy:
        return None
    entry = policy["actions"].get(name)
    if entry is None or ("permission" not in entry and "public" not in entry):
        return "not-declared"
    if entry.get("public"):
        return None
    if not actor:
        return "no-actor"
    # A staff action needs a staff role as well as the permission, so a wrong grant alone cannot open it.
    if entry.get("audience") == "staff" and not set(actor.get("roles", [])) & set(policy.get("staff_roles", [])):
        return "not-staff"
    held = {p for role in actor.get("roles", []) for p in policy["roles"].get(role, [])}
    return None if entry["permission"] in held else "no-permission"


def decide(action, guards, policy, proposal, *, actor=None, context=None, environment="prod",
           overrides=None, today=None, sink=None, session=None):
    """Return (decision, message, event). Decides only; never applies anything."""
    if environment not in ENVIRONMENTS:
        raise ValueError(f"environment must be one of {ENVIRONMENTS}")
    today = today or datetime.date.today()
    name = action["tool"]["name"]
    entry = policy["actions"].get(name, {})
    timings, flags, flag_reasons, started = {}, {}, {}, time.perf_counter()

    def stage(label, since):
        timings[label] = round((time.perf_counter() - since) * 1000, 3)

    def finish(decision, message, reason=None):
        stage("total", started)
        data = {**{k: v for k, v in decision.items()}, "roles": sorted((actor or {}).get("roles", [])),
                "flags": flags, "flag_reasons": flag_reasons, "duration_ms": timings}
        if reason:
            data["reason"] = reason
        event = envelope.envelope("proposal.decided", name, environment, source=policy.get("source"),
                                  audience=entry.get("audience", "user"), session=session, data=data)
        if sink:
            sink(event)
        return decision, message, event

    t = time.perf_counter()
    if "flag" in entry:
        flags[entry["flag"]], flag_reasons[entry["flag"]] = flag_state(policy, entry["flag"], environment, today, overrides)
    stage("flag", t)
    if not all(flags.values()):
        return finish({"outcome": "unavailable", "by": "flag"}, action["mcpl"]["outside_boundary"], "flag-off")

    t = time.perf_counter()
    refused = _access(policy, name, actor)
    stage("access", t)
    if refused:
        return finish({"outcome": "denied", "by": "access"}, "You do not have permission to do this.", refused)

    t = time.perf_counter()
    errors = list(Draft202012Validator(action["tool"]["inputSchema"]).iter_errors(proposal))
    stage("schema", t)
    if errors:
        return finish({"outcome": "rejected", "by": "schema"}, errors[0].message, "schema")

    t = time.perf_counter()
    try:
        for guard_id in action["mcpl"].get("guards", []):
            guard, check = guards[guard_id]
            result = check(proposal, context)
            if result == "fail":
                if guard["on_fail"] == "reject":
                    return finish({"outcome": "rejected", "by": "guard", "guard": guard_id}, guard["fail_message"], "guard-fail")
                return finish({"outcome": "confirm", "guard": guard_id}, guard["fail_message"], "guard-fail")
            if result == "unknown":
                if guard["on_unknown"] == "ask":
                    return finish({"outcome": "ask", "guard": guard_id}, guard["ask_message"], "guard-unknown")
                return finish({"outcome": "rejected", "by": "guard", "guard": guard_id}, "needed context is missing", "guard-unknown")
            if result != "pass":
                raise ValueError(f"guard {guard_id} returned {result!r}")
    finally:
        stage("guards", t)
    return finish({"outcome": "accepted"}, "")
