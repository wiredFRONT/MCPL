"""Run: python3 -m unittest extensions.views.test_views"""
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest

from jsonschema import Draft202012Validator

from extensions.views import check_views

HERE = pathlib.Path(__file__).resolve().parent


class Registry(unittest.TestCase):
    def copy(self):
        folder = pathlib.Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, folder)
        shutil.copytree(HERE / "parts", folder / "parts")
        shutil.copy(HERE / "registry.json", folder / "registry.json")
        return folder

    def test_repository_is_clean(self):
        self.assertEqual(check_views.check(), [])

    def test_editing_a_registered_part_fails(self):
        folder = self.copy()
        with (folder / "parts" / "wording.plain.v1.js").open("a", encoding="utf-8") as handle:
            handle.write("// small fix\n")
        self.assertIn("new version", " ".join(check_views.check(folder)))

    def test_deleting_a_registered_part_fails(self):
        folder = self.copy()
        (folder / "parts" / "layout.card.v1.js").unlink()
        self.assertIn("never deleted", " ".join(check_views.check(folder)))

    def test_unregistered_file_fails_then_registers_as_a_new_version(self):
        folder = self.copy()
        text = (folder / "parts" / "wording.plain.v1.js").read_text(encoding="utf-8").replace("wording.plain.v1", "wording.plain.v2")
        (folder / "parts" / "wording.plain.v2.js").write_text(text, encoding="utf-8")
        self.assertIn("not registered", " ".join(check_views.check(folder)))
        check_views.add("wording.plain.v2", "second wording", folder)
        self.assertEqual(check_views.check(folder), [])
        ids = [p["id"] for p in json.loads((folder / "registry.json").read_text())["parts"]]
        self.assertIn("wording.plain.v1", ids)

    def test_an_existing_id_cannot_be_registered_again(self):
        with self.assertRaises(SystemExit):
            check_views.add("wording.plain.v1", "overwrite", self.copy())


class Display(unittest.TestCase):
    def test_samples_are_current_and_match_the_schema(self):
        done = subprocess.run([sys.executable, str(HERE / "display.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(done.returncode, 0, done.stderr)
        validator = Draft202012Validator(json.loads((HERE / "display.schema.json").read_text()))
        for sample in json.loads((HERE / "samples" / "samples.json").read_text()):
            self.assertEqual([e.message for e in validator.iter_errors(sample["record"])], [], sample["id"])

    def test_a_refused_caller_sees_no_preview_and_no_screen(self):
        for sample in json.loads((HERE / "samples" / "samples.json").read_text()):
            if sample["record"]["outcome"] in ("denied", "unavailable"):
                self.assertNotIn("preview", sample["record"])
                self.assertNotIn("screen", sample["record"])


if __name__ == "__main__":
    unittest.main()
