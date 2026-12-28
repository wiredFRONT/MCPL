"""Run: python3 -m unittest extensions.measure.test_samples"""
import json
import pathlib
import unittest

from jsonschema import Draft202012Validator

HERE = pathlib.Path(__file__).resolve().parent


class Samples(unittest.TestCase):
    def test_every_generated_event_matches_the_event_schema(self):
        validator = Draft202012Validator(json.loads((HERE.parent / "runtime" / "event.schema.json").read_text()))
        events = json.loads((HERE / "samples" / "events.json").read_text())
        self.assertGreater(len(events), 500)
        for event in events:
            self.assertEqual([e.message for e in validator.iter_errors(event)], [], event["id"])


if __name__ == "__main__":
    unittest.main()
