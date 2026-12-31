"""MCPL contract tool. Run from the repository root.

  python3 tools/contract.py --write   regenerate extensions/contract/contract.js from contract.json
  python3 tools/contract.py --check   fail if the generated file is stale, a schema's list differs from the contract,
                                      or a shared word is typed by hand where it should be read from the contract
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
HOME = ROOT / "extensions" / "contract"
C = json.loads((HOME / "contract.json").read_text())


def generated():
    e = C["events"]
    lines = ["// GENERATED from contract.json by tools/contract.py. Do not edit: change contract.json and run --write.",
             f"export const CONTRACT = {json.dumps(C, indent=2)};",
             "export const EVENTS = CONTRACT.events;",
             "export const TYPE_PREFIX = EVENTS.type_prefix;",
             "export const EVENT_NAMES = new Set(EVENTS.names);",
             "export const DEFAULTS = CONTRACT.defaults;",
             "export const FIELD_STATUSES = CONTRACT.fields.statuses;",
             "export const SKIPPED_BY = CONTRACT.fields.skipped_by;",
             "export const UNPLACED_CAUSES = CONTRACT.fields.unplaced_causes;",
             "export const RESOLVED_BY = CONTRACT.resolve.by;",
             "export const ENGINE_STATES = CONTRACT.resolve.states;",
             "export const EXAMPLE_KINDS = CONTRACT.resolve.kinds;",
             "export const GUIDE_CONTROLS = CONTRACT.guide.controls;",
             "export const MOVED_ON = new Set(CONTRACT.guide.moved_on);",
             "export const WENT_AHEAD = new Set(CONTRACT.views.went_ahead);",
             "export const CHOICE = new Set(CONTRACT.views.choice_outcomes);", ""]
    assert e["type_prefix"].endswith(".")
    return "\n".join(lines)


# Files allowed to hold the words themselves: the contract, schemas (checked against it below), tests, cases and samples.
ALLOWED = re.compile(r"(^|/)(contract/|node_modules/|samples/|cases/|runtime-cases/|budget\.json)|\.schema\.json$|(^|/)test_|[._]test\.(js|mjs|ts|py)$|/tests?/")
SOURCE = {".js", ".mjs", ".py", ".html"}


def problems():
    out = []
    if (HOME / "contract.js").read_text() != generated():
        out.append("extensions/contract/contract.js is stale: run python3 tools/contract.py --write")

    # 1. Schemas must list exactly what the contract lists.
    ev = json.loads((ROOT / "extensions/runtime/event.schema.json").read_text())["properties"]
    data = ev["data"]["properties"]
    pairs = [("event types", ev["type"]["enum"], [C["events"]["type_prefix"] + n for n in C["events"]["names"]]),
             ("environments", ev["environment"]["enum"], C["environments"]), ("audiences", ev["audience"]["enum"], C["audiences"]),
             ("outcomes", data["outcome"]["enum"], C["decision"]["outcomes"]), ("by", data["by"]["enum"], C["decision"]["by"]),
             ("reasons", data["reason"]["enum"], C["decision"]["reasons"]), ("field statuses", data["status"]["enum"], C["fields"]["statuses"]),
             ("unplaced causes", data["cause"]["enum"], C["fields"]["unplaced_causes"])]
    guide = json.loads((ROOT / "extensions/fields/guide.schema.json").read_text())["$defs"]
    pairs.append(("guide kinds", guide["look"]["properties"]["kind"]["enum"] + [guide["fields"]["properties"]["kind"]["const"]], C["guide"]["kinds"]))
    for name, got, want in pairs:
        if got != want:
            out.append(f"{name}: a schema lists {got}, the contract lists {want}")

    # 2. The type prefix is typed in one place. Fabric is installed on its own, so it keeps a copy, which must extend the contract's.
    prefix = C["events"]["type_prefix"]
    for path in sorted(p for p in ROOT.rglob("*") if p.suffix in SOURCE and p.is_file()):
        rel = path.relative_to(ROOT).as_posix()
        if ALLOWED.search(rel) or rel.startswith(".git/") or rel == "tools/contract.py":
            continue
        text = path.read_text(errors="replace")
        for match in re.finditer(re.escape(prefix) + r"[a-z.]*", text):
            if rel.startswith(".ai/fabric/") and match.group(0) == prefix + "fabric.":
                continue
            out.append(f"{rel}: types the event prefix by hand ({match.group(0)!r}); read it from the contract")
        # 3. A hand-typed list of two or more event names is a second copy of the contract's list.
        for found in re.finditer(r"\[[^\]]{0,400}\]", text):
            names = [n for n in C["events"]["names"] if f'"{n}"' in found.group(0)]
            if len(names) >= 2:
                out.append(f"{rel}: holds its own list of event names ({', '.join(names[:3])}...); read it from the contract")

    # 4. Every reason and outcome the decision path can return is in the contract.
    decide = (ROOT / "extensions/runtime/decide.py").read_text()
    for word in set(re.findall(r'"outcome": "(\w+)"', decide)) - set(C["decision"]["outcomes"]):
        out.append(f"decide.py returns outcome {word!r}, which the contract does not list")
    return out


if __name__ == "__main__":
    if "--write" in sys.argv:
        (HOME / "contract.js").write_text(generated())
    found = problems()
    for line in found:
        print(line)
    print(f"{len(found)} problem(s)." if found else "contract: every copy agrees.")
    sys.exit(1 if found and "--check" in sys.argv else 0)
