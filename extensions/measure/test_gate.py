"""Run: python3 -m unittest extensions.measure.test_gate"""
import copy
import datetime
import http.server
import json
import pathlib
import subprocess
import sys
import threading
import unittest
import urllib.error
import urllib.request

from extensions.measure import gate, serve
from extensions.runtime import decide as runtime

HERE = pathlib.Path(__file__).resolve().parent
EVENTS = HERE / "samples" / "events.json"
TODAY = datetime.date(2026, 12, 28)
POLICY = runtime.load(gate.APP / "deployment.policy.json")
STAFF, MEMBER = {"roles": ["staff"]}, {"roles": ["member"]}


def read(actor, environment="dev", policy=None, **more):
    seen = []
    try:
        return gate.read_events(EVENTS, actor=actor, environment=environment, policy=policy, today=TODAY, sink=seen.append, **more), seen
    except gate.Refused as refused:
        return refused, seen


class Gate(unittest.TestCase):
    def test_policy_is_clean(self):
        actions, _ = runtime.load_app(gate.APP)
        self.assertEqual(runtime.check_policy(POLICY, actions, TODAY), [])

    def test_staff_reads_in_dev_and_the_read_is_measured_as_staff(self):
        events, seen = read(STAFF)
        self.assertGreater(len(events), 500)
        self.assertEqual([(e["subject"], e["data"]["outcome"], e["audience"]) for e in seen], [("read_measurements", "accepted", "staff")])

    def test_a_user_is_refused_and_the_refusal_is_measured(self):
        refused, seen = read(MEMBER)
        self.assertEqual(refused.decision, {"outcome": "denied", "by": "access"})
        self.assertEqual(seen[0]["data"]["reason"], "not-staff")

    def test_nobody_signed_in_is_refused(self):
        self.assertEqual(read(None)[1][0]["data"]["reason"], "no-actor")

    def test_a_user_role_wrongly_given_the_permission_is_still_refused(self):
        policy = copy.deepcopy(POLICY)
        policy["roles"]["member"] = ["measurements.read"]
        self.assertEqual(read(MEMBER, policy=policy)[1][0]["data"]["reason"], "not-staff")
        actions, _ = runtime.load_app(gate.APP)
        self.assertIn("not a staff role", " ".join(runtime.check_policy(policy, actions, TODAY)))

    def test_staff_is_refused_in_prod_while_the_flag_is_a_dev_flag(self):
        refused, _ = read(STAFF, environment="prod", overrides={"dev.staff-measurements": True})
        self.assertEqual(refused.decision, {"outcome": "unavailable", "by": "flag"})

    def test_who(self):
        self.assertEqual(gate.who(POLICY, STAFF), {"audience": "staff", "roles": ["staff"], "signed_in": True})
        self.assertEqual(gate.who(POLICY, MEMBER)["audience"], "user")
        self.assertEqual(gate.who(POLICY, None), {"audience": "user", "roles": [], "signed_in": False})


class Server(unittest.TestCase):
    def get(self, actor, path):
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), serve.handler(EVENTS, actor, "dev"))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{server.server_address[1]}{path}") as response:
                return response.status, json.loads(response.read())
        except urllib.error.HTTPError as error:
            return error.code, json.loads(error.read())

    def test_staff_gets_events_and_is_told_staff(self):
        status, body = self.get(STAFF, "/events")
        self.assertEqual((status, len(body) > 500), (200, True))
        self.assertEqual(self.get(STAFF, "/whoami")[1]["audience"], "staff")

    def test_user_gets_403_with_no_events(self):
        status, body = self.get(MEMBER, "/events")
        self.assertEqual((status, sorted(body)), (403, ["message", "outcome"]))
        self.assertEqual(self.get(MEMBER, "/whoami")[1]["audience"], "user")

    def test_it_will_not_start_as_prod(self):
        done = subprocess.run([sys.executable, str(HERE / "serve.py"), "--events", str(EVENTS), "--role", "staff", "--environment", "prod"], capture_output=True, text=True)
        self.assertNotEqual(done.returncode, 0)
        self.assertIn("refusing to start", done.stderr)


if __name__ == "__main__":
    unittest.main()
