"""Tests for the draft runtime. Run: python3 -m unittest extensions.runtime.test_decide"""
import copy
import datetime
import json
import pathlib
import tempfile
import unittest

from jsonschema import Draft202012Validator, FormatChecker

from extensions.runtime import decide as runtime
from extensions.runtime import envelope, measure

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
APP = ROOT / "examples" / "firewall"
TODAY = datetime.date(2026, 12, 21)
ACTIONS, GUARDS = runtime.load_app(APP)
POLICY = runtime.load(APP / "deployment.policy.json")
EVENT = Draft202012Validator(runtime.load(ROOT / "extensions" / "runtime" / "event.schema.json"), format_checker=FormatChecker())


def run(case, policy=POLICY, sink=None, today=TODAY):
    return runtime.decide(ACTIONS[case["action"]], GUARDS, policy, case["proposal"], actor=case.get("actor"),
                          context=case.get("context"), environment=case["environment"],
                          overrides=case.get("overrides"), today=today, sink=sink)


class Cases(unittest.TestCase):
    def test_every_case_file(self):
        files = sorted((APP / "runtime-cases").glob("*.json"))
        self.assertGreaterEqual(len(files), 9)
        for path in files:
            with self.subTest(path.name):
                case = runtime.load(path)
                decision, _, event = run(case)
                self.assertEqual(decision, case["expect"])
                self.assertEqual(event["data"].get("reason"), case.get("reason"))
                self.assertEqual(list(EVENT.iter_errors(event)), [])


class Flags(unittest.TestCase):
    CASE = runtime.load(APP / "runtime-cases" / "accepted-admin-in-us.json")

    def test_expired_flag_is_off_even_in_dev(self):
        decision, _, _ = run(self.CASE, today=datetime.date(2027, 4, 1))
        self.assertEqual(decision, {"outcome": "unavailable", "by": "flag"})

    def test_release_flag_follows_its_default_in_prod_and_ignores_overrides(self):
        policy = copy.deepcopy(POLICY)
        policy["flags"]["dev.access-rules-by-ai"].update(stage="release", default=True)
        case = {**self.CASE, "environment": "prod", "overrides": {"dev.access-rules-by-ai": False}}
        self.assertEqual(run(case, policy)[0], {"outcome": "accepted"})

    def test_the_event_says_why_a_flag_had_its_value(self):
        key = "dev.access-rules-by-ai"
        why = lambda case, **more: run(case, **more)[2]["data"]["flag_reasons"][key]
        self.assertEqual(why(self.CASE), "override")
        self.assertEqual(why({**self.CASE, "overrides": None}), "default")
        self.assertEqual(why({**self.CASE, "environment": "prod"}), "dev-only")
        self.assertEqual(why(self.CASE, today=datetime.date(2027, 4, 1)), "expired")

    def test_unavailable_answers_like_an_undeclared_action(self):
        _, message, _ = run({**self.CASE, "overrides": None})
        self.assertEqual(message, ACTIONS["create_access_rule"]["mcpl"]["outside_boundary"])


class Access(unittest.TestCase):
    CASE = runtime.load(APP / "runtime-cases" / "accepted-admin-in-us.json")

    def policy(self):
        policy = copy.deepcopy(POLICY)
        policy["flags"], policy["actions"]["create_access_rule"] = {}, {"permission": "access_rule.create", "audience": "user"}
        return policy

    def test_no_roles_block_means_access_control_does_not_apply(self):
        policy = self.policy()
        del policy["roles"]
        self.assertEqual(run({**self.CASE, "actor": None}, policy)[0], {"outcome": "accepted"})

    def test_action_missing_from_policy_is_denied_when_roles_exist(self):
        policy = self.policy()
        policy["actions"] = {}
        decision, _, event = run(self.CASE, policy)
        self.assertEqual((decision["outcome"], event["data"]["reason"]), ("denied", "not-declared"))

    def test_public_must_be_stated_and_then_needs_no_actor(self):
        policy = self.policy()
        policy["actions"]["create_access_rule"] = {"public": True, "audience": "user"}
        self.assertEqual(run({**self.CASE, "actor": None}, policy)[0], {"outcome": "accepted"})

    def test_unknown_role_grants_nothing(self):
        self.assertEqual(run({**self.CASE, "actor": {"roles": ["root"]}}, self.policy())[0]["outcome"], "denied")

    def test_denial_message_does_not_describe_the_action(self):
        _, message, _ = run({**self.CASE, "actor": {"roles": ["viewer"]}}, self.policy())
        self.assertNotIn("country", message)


class PolicyCheck(unittest.TestCase):
    def test_example_policy_is_clean(self):
        self.assertEqual(runtime.check_policy(POLICY, ACTIONS, TODAY), [])

    def problems(self, change, today=TODAY):
        policy = copy.deepcopy(POLICY)
        change(policy)
        return " | ".join(runtime.check_policy(policy, ACTIONS, today))

    def test_expired_flag(self):
        self.assertIn("expired", self.problems(lambda p: None, datetime.date(2027, 4, 1)))

    def test_flag_nothing_uses(self):
        self.assertIn("used by no action", self.problems(lambda p: p["actions"]["create_access_rule"].pop("flag")))

    def test_action_without_permission_or_public(self):
        self.assertIn("not marked public", self.problems(lambda p: p["actions"]["create_access_rule"].pop("permission")))

    def test_grant_nothing_needs(self):
        self.assertIn("no action needs it", self.problems(lambda p: p["roles"]["viewer"].append("access_rule.delete")))

    def test_permission_no_role_holds(self):
        self.assertIn("granted to no role", self.problems(lambda p: p["roles"].update(admin=[])))

    def test_permission_and_public_together_is_refused(self):
        self.assertTrue(self.problems(lambda p: p["actions"]["create_access_rule"].update(public=True)))

    def test_action_without_audience(self):
        self.assertIn("user or staff", self.problems(lambda p: p["actions"]["create_access_rule"].pop("audience")))

    def test_staff_action_granted_to_a_user_role(self):
        self.assertIn("not a staff role", self.problems(lambda p: p["actions"]["create_access_rule"].update(audience="staff")))

    def test_staff_action_cannot_be_public(self):
        def change(p):
            p["actions"]["create_access_rule"] = {"public": True, "audience": "staff", "flag": "dev.access-rules-by-ai"}
            p["roles"] = {"admin": [], "viewer": []}
        self.assertIn("marked public", self.problems(change))

    def test_staff_role_must_exist(self):
        self.assertIn("is not in roles", self.problems(lambda p: p.update(staff_roles=["ghost"])))

    def test_policy_naming_an_undeclared_action(self):
        self.assertIn("does not declare", self.problems(lambda p: p["actions"].update(delete_everything={"public": True})))


class Measurement(unittest.TestCase):
    def test_event_carries_no_proposal_values_or_message(self):
        case = runtime.load(APP / "runtime-cases" / "rejected-guard-admin-outside-us.json")
        _, message, event = run(case)
        text = json.dumps(event)
        for leak in ("/admin", "not_in", "DE", message):
            self.assertNotIn(leak, text)

    def test_sink_and_summary(self):
        with tempfile.TemporaryDirectory() as folder:
            sink = measure.JsonlSink(pathlib.Path(folder) / "events.jsonl")
            for name in ("accepted-admin-in-us", "accepted-admin-in-us", "denied-viewer", "rejected-schema-admin"):
                run(runtime.load(APP / "runtime-cases" / f"{name}.json"), sink=sink)
            measure.record(sink, "delivery.undone", "create_access_rule", "dev")
            measure.record(sink, "task.completed", "create_access_rule", "dev")
            parts = ["layout.sheet.v1", "wording.plain.v1", "actions.buttons.v1"]
            measure.record(sink, "view.shown", "create_access_rule", "dev", parts=parts)
            measure.record(sink, "view.action", "create_access_rule", "dev", parts=parts, control="approve")
            events = [json.loads(line) for line in sink.path.read_text(encoding="utf-8").splitlines()]
            for event in events:
                self.assertEqual(list(EVENT.iter_errors(event)), [])
        self.assertEqual([envelope.name(e) for e in events].count("proposal.decided"), 4)
        self.assertEqual(events[-1]["data"]["parts"], parts)
        self.assertEqual({e.get("audience") for e in events[:4]}, {"user"})

    def test_every_event_is_a_cloudevent_with_the_deployments_source(self):
        case = runtime.load(APP / "runtime-cases" / "accepted-admin-in-us.json")
        _, _, event = run(case)
        unnamed = {k: v for k, v in POLICY.items() if k != "source"}
        self.assertEqual((event["specversion"], event["source"], event["type"], event["subject"]),
                         ("1.0", "/apps/firewall-example/dev", "io.github.wiredfront.mcpl.proposal.decided", "create_access_rule"))
        self.assertEqual(run(case, unnamed)[2]["source"], envelope.DEFAULT_SOURCE)
        for key, value in event.items():
            if key != "data":
                self.assertIsInstance(value, str, key)  # context attributes are scalars
            self.assertRegex(key, r"^[a-z0-9]{1,20}$")

    def test_python_has_no_summarizer(self):
        self.assertFalse(hasattr(measure, "summarize"))


if __name__ == "__main__":
    unittest.main()
