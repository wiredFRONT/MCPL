"""Print, as JSON, the texts the Python side of MCPL hands to a model. Run from the repository root."""
import datetime, json, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT))
from extensions.runtime import decide as runtime  # noqa: E402

APP = ROOT / "examples" / "firewall"
ACTIONS, GUARDS = runtime.load_app(APP)
POLICY = runtime.load(APP / "deployment.policy.json")
out = {}
for path in sorted((APP / "runtime-cases").glob("*.json")):
    case = runtime.load(path)
    decision, message, _ = runtime.decide(ACTIONS[case["action"]], GUARDS, POLICY, case["proposal"], actor=case.get("actor"), context=case.get("context"),
                                          environment=case["environment"], overrides=case.get("overrides"), today=datetime.date(2026, 12, 21))
    out[path.stem] = {"decision": decision, "message": message}
print(json.dumps(out))
