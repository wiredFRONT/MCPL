// Run: node --test extensions/measure/summarize.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { MIN_N, parse, share, summarize } from "./lib/summarize.js";

import { TYPE_PREFIX } from "./lib/summarize.js";

// Tests are written as flat records and wrapped into CloudEvents here.
let serial = 0;
const ce = ({ event, action, environment, audience, session, time, ...data }) => ({
  specversion: "1.0", id: `t-${++serial}`, source: "/apps/test/dev", type: TYPE_PREFIX + event, time, subject: action,
  environment, ...(audience ? { audience } : {}), ...(session ? { session } : {}), data: { schema: 2, ...data } });
const wrap = (list) => list.map(ce);
const base = { environment: "dev", action: "a", session: "s1" };
const at = (seconds) => new Date(Date.UTC(2026, 11, 28, 12, 0, seconds)).toISOString();
const parts = ["layout.sheet.v1", "wording.plain.v1", "actions.buttons.v1"];

test("decisions: refused share, reasons and backed-out share", () => {
  const out = summarize(wrap([
    { ...base, time: at(0), event: "proposal.decided", outcome: "accepted", duration_ms: { total: 2 } },
    { ...base, time: at(1), event: "proposal.decided", outcome: "accepted", duration_ms: { total: 4 } },
    { ...base, time: at(2), event: "proposal.decided", outcome: "denied", by: "access", reason: "no-permission", duration_ms: { total: 1 } },
    { ...base, time: at(3), event: "proposal.decided", outcome: "rejected", by: "guard", reason: "guard-fail", duration_ms: { total: 9 } },
    { ...base, time: at(4), event: "delivery.undone" },
  ]));
  assert.equal(out.totals.refused_share.value, 0.5);
  assert.deepEqual([out.totals.refused_share.n, out.totals.refused_share.of, out.totals.refused_share.low], [2, 4, true]);
  assert.equal(out.totals.backed_out_share.value, 0.5);
  assert.deepEqual(out.actions[0].reasons, { "no-permission": 1, "guard-fail": 1 });
  assert.equal(out.actions[0].median_decide_ms, 3);
});

test("experiences: time from shown to action is paired inside a session", () => {
  const out = summarize(wrap([
    { ...base, time: at(0), event: "view.shown", parts },
    { ...base, time: at(6), event: "view.action", parts, control: "approve" },
    { ...base, session: "s2", time: at(10), event: "view.shown", parts },
    { ...base, session: "s2", time: at(12), event: "view.action", parts, control: "cancel" },
    { ...base, session: "s3", time: at(20), event: "view.shown", parts },
  ]));
  const row = out.experiences[0];
  assert.equal(row.parts, parts.join(" + "));
  assert.deepEqual([row.shown, row.acted, row.went_ahead_share.value, row.cancel_share.value, row.median_ms_to_action], [3, 2, 0.5, 0.5, 4000]);
  assert.equal(row.no_action_share.value, 1 / 3);
  assert.equal(out.sessions, 3);
});

test("experiences: dismissing a refusal does not count against going ahead", () => {
  const out = summarize(wrap([
    { ...base, time: at(0), event: "view.shown", parts, outcome: "denied" },
    { ...base, time: at(1), event: "view.action", parts, control: "dismiss", outcome: "denied" },
    { ...base, session: "s2", time: at(2), event: "view.shown", parts, outcome: "accepted" },
    { ...base, session: "s2", time: at(3), event: "view.action", parts, control: "approve", outcome: "accepted" },
  ]));
  assert.deepEqual([out.experiences[0].acted, out.experiences[0].choices, out.experiences[0].went_ahead_share.value], [2, 1, 1]);
});

test("fields: statuses, discards and dwell by lexicon term; a skipped field adds no dwell", () => {
  const f = (seconds, event, field, term, status) => ({ ...base, time: at(seconds), event, field, term, ...(status ? { status } : {}) });
  const out = summarize(wrap([
    f(0, "field.pointed", "email", "email"), f(3, "field.filled", "email", "email", "confirmed"),
    f(4, "field.discarded", "key", "secret"), f(4, "field.pointed", "key", "secret"), f(14, "field.filled", "key", "secret", "entered"),
    f(15, "field.pointed", "pw", "secret"), f(16, "field.filled", "pw", "secret", "skipped"),
  ]));
  const secret = out.terms.find((t) => t.term === "secret");
  assert.deepEqual([secret.pointed, secret.entered, secret.skipped, secret.discarded, secret.skip_share.value, secret.median_dwell_ms], [2, 1, 1, 1, 0.5, 10000]);
  assert.equal(out.totals.discarded, 1);
});

test("lines that are not CloudEvents of a known type are counted and ignored; the environment filter applies", () => {
  const good = ce({ event: "task.completed", action: "a", environment: "prod", time: "2026-12-28T00:00:00Z" });
  const raw = parse([JSON.stringify(good), "not json", '{"specversion":"0.3"}', JSON.stringify({ ...good, type: `${TYPE_PREFIX}made.up` }),
    JSON.stringify({ ...good, type: "com.example.other" }), '{"schema":1,"event":"task.completed","action":"a","time":"2026-12-28T00:00:00Z"}'].join("\n"));
  const out = summarize(raw, { environment: "dev" });
  assert.deepEqual(out.lines, { read: 6, ignored: 5, used: 0 });
  assert.deepEqual(out.environments, ["prod"]);
  assert.deepEqual(out.sources, ["/apps/test/dev"]);
  assert.equal(out.totals.refused_share.value, null);
});

test("parse reads a JSON array and JSON lines alike", () => {
  const one = JSON.stringify(ce({ event: "task.completed", action: "a", environment: "dev", time: "2026-12-28T00:00:00Z" }));
  assert.equal(parse(`[${one},${one}]`).length, 2);
  assert.equal(parse(`${one}\n${one}\n`).length, 2);
  assert.deepEqual(parse("  "), []);
});

test("the generated example file is all valid events and carries no value-like field", () => {
  const raw = parse(readFileSync(new URL("./samples/events.json", import.meta.url), "utf8"));
  const out = summarize(raw);
  assert.ok(raw.length > 500 && out.lines.ignored === 0);
  assert.ok(out.experiences.length === 8 && out.terms.length >= 6 && out.actions.length === 2);
  for (const e of raw) {
    assert.equal(e.specversion, "1.0");
    for (const key of Object.keys(e)) assert.match(key, /^[a-z0-9]{1,20}$/);
    for (const key of Object.keys(e.data)) assert.ok(!["value", "message", "proposal", "preview"].includes(key), key);
  }
});

test("a share carries its counts, a 95% interval, and a low-data mark below the minimum", () => {
  const few = share(7, 11), many = share(140, 200);
  assert.deepEqual([few.n, few.of, few.low], [7, 11, true]);
  assert.ok(few.lo > 0.35 && few.lo < 0.36 && few.hi > 0.84 && few.hi < 0.86, JSON.stringify(few));
  assert.equal(many.low, false);
  assert.ok(many.hi - many.lo < few.hi - few.lo);
  assert.equal(share(MIN_N - 1, MIN_N - 1).low, true);
  assert.equal(share(MIN_N, MIN_N).low, false);
  assert.deepEqual(share(0, 0), { n: 0, of: 0, value: null, low: true, lo: null, hi: null });
});

test("decisions are counted by audience", () => {
  const d = (audience, i) => ({ ...base, time: at(i), event: "proposal.decided", outcome: "accepted", audience, duration_ms: { total: 1 } });
  assert.deepEqual(summarize(wrap([d("user", 0), d("user", 1), d("staff", 2)])).audiences, { user: 2, staff: 1 });
});

test("guide steps: reached counts once per run, Back does not count as moving on, and the step people leave at shows it", () => {
  const g = (session, sec, event, step, control) => ({ specversion: "1.0", id: `${session}-${sec}-${event}`, source: "/t", type: `io.github.wiredfront.mcpl.guide.${event}`, time: new Date(Date.UTC(2026, 0, 1, 0, 0, sec)).toISOString(), subject: "connect_store", environment: "dev", session, data: { schema: 2, guide: "guide.connect-store.v1", step, ...(control ? { control } : {}) } });
  const out = summarize([
    g("a", 0, "pointed", "one"), g("a", 2, "acted", "one", "next"), g("a", 2, "pointed", "two"), g("a", 3, "acted", "two", "back"),
    g("a", 3, "pointed", "one"), g("a", 4, "acted", "one", "next"), g("a", 4, "pointed", "two"), g("a", 9, "acted", "two", "pressed"),
    g("b", 0, "pointed", "one"), g("b", 4, "acted", "one", "next"), g("b", 4, "pointed", "two"), g("b", 6, "acted", "two", "stop"),
    g("c", 0, "pointed", "one"), g("c", 1, "acted", "one", "next"), g("c", 1, "pointed", "two"),
  ]);
  const [one, two] = out.guides;
  assert.deepEqual([one.step, one.reached, one.moved_on, one.back], ["one", 3, 3, 0]);
  assert.deepEqual([two.step, two.reached, two.moved_on, two.stopped, two.back], ["two", 3, 1, 1, 1]);
  assert.deepEqual([two.left_share.n, two.left_share.of, two.left_share.low], [2, 3, true]);
  assert.equal(two.median_ms_on_step, 5000);
});

test("the low-data threshold is a setting: the same counts are low under the default and not low when the application lowers it", () => {
  const g = (session, event, control) => ({ specversion: "1.0", id: `${session}${event}`, source: "/t", type: `${TYPE_PREFIX}guide.${event}`, time: "2026-01-01T00:00:00Z", subject: "a", environment: "dev", session, data: { schema: 2, step: "one", ...(control ? { control } : {}) } });
  const events = ["a", "b", "c", "d", "e"].flatMap((s) => [g(s, "pointed"), g(s, "acted", "next")]);
  assert.equal(summarize(events).guides[0].moved_on_share.low, true);
  assert.equal(summarize(events, { min_n: 5 }).guides[0].moved_on_share.low, false);
});

test("unplaced suggestions: counted per term and in total, grouped by action, field, kind of control and cause", () => {
  const u = (seconds, field, cause, ability) => ({ ...base, time: at(seconds), event: "field.unplaced", field, term: "choice", cause, ability });
  const out = summarize(wrap([u(0, "region", "not-an-option", "choose.select"), u(1, "region", "not-an-option", "choose.select"), u(2, "plan", "not-matched", "choose.radio-group")]));
  assert.equal(out.totals.unplaced, 3);
  assert.equal(out.terms.find((t) => t.term === "choice").unplaced, 3);
  assert.deepEqual(out.unplaced.map((r) => [r.action, r.field, r.ability, r.cause, r.n]), [[base.subject ?? base.action, "region", "choose.select", "not-an-option", 2], [base.subject ?? base.action, "plan", "choose.radio-group", "not-matched", 1]]);
});
