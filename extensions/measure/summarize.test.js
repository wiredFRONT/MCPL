// Run: node --test extensions/measure/summarize.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parse, summarize } from "./lib/summarize.js";

const base = { schema: 1, environment: "dev", action: "a", session: "s1" };
const at = (seconds) => new Date(Date.UTC(2026, 11, 28, 12, 0, seconds)).toISOString();
const parts = ["layout.sheet.v1", "wording.plain.v1", "actions.buttons.v1"];

test("decisions: refused share, reasons and backed-out share", () => {
  const out = summarize([
    { ...base, time: at(0), event: "proposal.decided", outcome: "accepted", duration_ms: { total: 2 } },
    { ...base, time: at(1), event: "proposal.decided", outcome: "accepted", duration_ms: { total: 4 } },
    { ...base, time: at(2), event: "proposal.decided", outcome: "denied", by: "access", reason: "no-permission", duration_ms: { total: 1 } },
    { ...base, time: at(3), event: "proposal.decided", outcome: "rejected", by: "guard", reason: "guard-fail", duration_ms: { total: 9 } },
    { ...base, time: at(4), event: "delivery.undone" },
  ]);
  assert.equal(out.totals.refused_share, 0.5);
  assert.equal(out.totals.backed_out_share, 0.5);
  assert.deepEqual(out.actions[0].reasons, { "no-permission": 1, "guard-fail": 1 });
  assert.equal(out.actions[0].median_decide_ms, 3);
});

test("experiences: time from shown to action is paired inside a session", () => {
  const out = summarize([
    { ...base, time: at(0), event: "view.shown", parts },
    { ...base, time: at(6), event: "view.action", parts, control: "approve" },
    { ...base, session: "s2", time: at(10), event: "view.shown", parts },
    { ...base, session: "s2", time: at(12), event: "view.action", parts, control: "cancel" },
    { ...base, session: "s3", time: at(20), event: "view.shown", parts },
  ]);
  const row = out.experiences[0];
  assert.equal(row.parts, parts.join(" + "));
  assert.deepEqual([row.shown, row.acted, row.went_ahead_share, row.cancel_share, row.median_ms_to_action], [3, 2, 0.5, 0.5, 4000]);
  assert.equal(row.no_action_share, 1 / 3);
  assert.equal(out.sessions, 3);
});

test("experiences: dismissing a refusal does not count against going ahead", () => {
  const out = summarize([
    { ...base, time: at(0), event: "view.shown", parts, outcome: "denied" },
    { ...base, time: at(1), event: "view.action", parts, control: "dismiss", outcome: "denied" },
    { ...base, session: "s2", time: at(2), event: "view.shown", parts, outcome: "accepted" },
    { ...base, session: "s2", time: at(3), event: "view.action", parts, control: "approve", outcome: "accepted" },
  ]);
  assert.deepEqual([out.experiences[0].acted, out.experiences[0].choices, out.experiences[0].went_ahead_share], [2, 1, 1]);
});

test("fields: statuses, discards and dwell by lexicon term; a skipped field adds no dwell", () => {
  const f = (seconds, event, field, term, status) => ({ ...base, time: at(seconds), event, field, term, ...(status ? { status } : {}) });
  const out = summarize([
    f(0, "field.pointed", "email", "email"), f(3, "field.filled", "email", "email", "confirmed"),
    f(4, "field.discarded", "key", "secret"), f(4, "field.pointed", "key", "secret"), f(14, "field.filled", "key", "secret", "entered"),
    f(15, "field.pointed", "pw", "secret"), f(16, "field.filled", "pw", "secret", "skipped"),
  ]);
  const secret = out.terms.find((t) => t.term === "secret");
  assert.deepEqual([secret.pointed, secret.entered, secret.skipped, secret.discarded, secret.skip_share, secret.median_dwell_ms], [2, 1, 1, 1, 0.5, 10000]);
  assert.equal(out.totals.discarded, 1);
});

test("lines that are not events are counted and ignored; the environment filter applies", () => {
  const raw = parse(['{"schema":1,"event":"task.completed","action":"a","environment":"prod","time":"2026-12-28T00:00:00Z"}', "not json", '{"schema":2}', '{"schema":1,"event":"made.up","action":"a","time":"2026-12-28T00:00:00Z"}'].join("\n"));
  const out = summarize(raw, { environment: "dev" });
  assert.deepEqual(out.lines, { read: 4, ignored: 3, used: 0 });
  assert.deepEqual(out.environments, ["prod"]);
  assert.equal(out.totals.refused_share, null);
});

test("parse reads a JSON array and JSON lines alike", () => {
  const one = '{"schema":1,"event":"task.completed","action":"a","environment":"dev","time":"2026-12-28T00:00:00Z"}';
  assert.equal(parse(`[${one},${one}]`).length, 2);
  assert.equal(parse(`${one}\n${one}\n`).length, 2);
  assert.deepEqual(parse("  "), []);
});

test("the generated example file is all valid events and carries no value-like field", () => {
  const raw = parse(readFileSync(new URL("./samples/events.json", import.meta.url), "utf8"));
  const out = summarize(raw);
  assert.ok(raw.length > 500 && out.lines.ignored === 0);
  assert.ok(out.experiences.length === 8 && out.terms.length >= 6 && out.actions.length === 2);
  for (const e of raw) for (const key of Object.keys(e)) assert.ok(!["value", "message", "proposal", "preview"].includes(key), key);
});
