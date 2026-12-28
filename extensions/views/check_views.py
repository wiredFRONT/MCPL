"""MCPL draft: a view part is never overwritten.

    python3 extensions/views/check_views.py              check every part against the registry
    python3 extensions/views/check_views.py --add ID     register a new part file (refuses an ID that exists)
    python3 extensions/views/check_views.py --folder extensions/fields [--add ID]     the same, for another folder of parts

The registry holds the SHA-256 of each part file. Change a registered file and the check fails:
the change belongs in a new version (…v2.js) with its own entry. Old versions stay.
"""
import datetime
import hashlib
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
ID = re.compile(r"^(layout|wording|actions|pointer)\.[a-z0-9]+(-[a-z0-9]+)*\.v[1-9][0-9]*$")
STATUSES = ("experimental", "current", "retired")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check(folder=HERE):
    """Return a list of problems. Empty means every part is registered and unchanged."""
    registry = json.loads((folder / "registry.json").read_text(encoding="utf-8"))
    problems, seen = [], set()
    for entry in registry["parts"]:
        part_id, path = entry["id"], folder / "parts" / f"{entry['id']}.js"
        if not ID.match(part_id):
            problems.append(f"{part_id}: not a canonical id (kind.name.vN)")
        if part_id in seen:
            problems.append(f"{part_id}: registered twice")
        seen.add(part_id)
        if entry["kind"] != part_id.split(".")[0]:
            problems.append(f"{part_id}: kind {entry['kind']} does not match its id")
        if entry["status"] not in STATUSES:
            problems.append(f"{part_id}: status must be one of {STATUSES}")
        if not path.is_file():
            problems.append(f"{part_id}: file is missing; a registered part is never deleted, retire it instead")
        elif digest(path) != entry["sha256"]:
            problems.append(f"{part_id}: file changed after it was registered; put the change in a new version")
        elif f'export const id = "{part_id}";' not in path.read_text(encoding="utf-8"):
            problems.append(f"{part_id}: file does not declare this id")
    for path in sorted((folder / "parts").glob("*.js")):
        if path.stem not in seen:
            problems.append(f"{path.stem}: file is not registered (run --add {path.stem})")
    return problems


def add(part_id, summary, folder=HERE):
    registry_path = folder / "registry.json"
    registry = json.loads(registry_path.read_text(encoding="utf-8"))
    if any(entry["id"] == part_id for entry in registry["parts"]):
        sys.exit(f"{part_id} is already registered and cannot be registered again: make a new version")
    if not ID.match(part_id):
        sys.exit(f"{part_id} is not a canonical id (kind.name.vN)")
    registry["parts"].append({"id": part_id, "kind": part_id.split(".")[0], "status": "experimental",
                              "added": datetime.date.today().isoformat(), "sha256": digest(folder / "parts" / f"{part_id}.js"), "summary": summary})
    registry["parts"].sort(key=lambda entry: entry["id"])
    registry_path.write_text(json.dumps(registry, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    args, folder = sys.argv[1:], HERE
    if args[:1] == ["--folder"]:
        folder, args = pathlib.Path(args[1]).resolve(), args[2:]
    if len(args) >= 2 and args[0] == "--add":
        add(args[1], " ".join(args[2:]) or "TODO: one line on what this part is for", folder)
    found = check(folder)
    print("\n".join(found) if found else "views: every part is registered and unchanged")
    sys.exit(1 if found else 0)
