"""The contract check must catch drift, or it protects nothing. Run: python3 -m pytest tools/test_contract.py"""
import importlib.util
import json
import pathlib
import shutil
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent


def tool_for(root):
    spec = importlib.util.spec_from_file_location("contract_tool", root / "tools" / "contract.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class Drift(unittest.TestCase):
    def setUp(self):
        self.dir = pathlib.Path(tempfile.mkdtemp())
        for part in ("extensions", "tools", ".ai"):
            shutil.copytree(ROOT / part, self.dir / part, ignore=shutil.ignore_patterns("node_modules", "__pycache__", "state"))
        self.addCleanup(shutil.rmtree, self.dir)

    def test_the_repository_as_committed_has_no_drift(self):
        self.assertEqual(tool_for(self.dir).problems(), [])

    def test_a_word_added_to_a_schema_but_not_the_contract_is_caught(self):
        path = self.dir / "extensions/runtime/event.schema.json"
        schema = json.loads(path.read_text())
        schema["properties"]["data"]["properties"]["reason"]["enum"].append("made-up")
        path.write_text(json.dumps(schema))
        self.assertTrue(any("reasons" in p for p in tool_for(self.dir).problems()))

    def test_a_hand_typed_prefix_or_event_list_in_source_is_caught(self):
        (self.dir / "extensions/kit/extra.js").write_text('const T = "io.github.wiredfront.mcpl.";\nconst L = ["field.filled", "guide.acted"];\n')
        found = tool_for(self.dir).problems()
        self.assertTrue(any("event prefix by hand" in p for p in found))
        self.assertTrue(any("own list of event names" in p for p in found))

    def test_editing_the_contract_without_regenerating_is_caught(self):
        path = self.dir / "extensions/contract/contract.json"
        c = json.loads(path.read_text())
        c["defaults"]["measure"]["min_n"] = 50
        path.write_text(json.dumps(c))
        self.assertTrue(any("stale" in p for p in tool_for(self.dir).problems()))


if __name__ == "__main__":
    unittest.main()
