// Run: node --test extensions/kit/kit.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as kit from "./mcpl.js";
import { readdirSync } from "node:fs";
import { area } from "./harness.mjs";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const lexicon = read("../fields/lexicon.json");
const cases = readdirSync(new URL("./cases/", import.meta.url)).sort().map((id) => read(`./cases/${id}/case.json`));
const small = { scale: 1 };

test("conformance: this implementation passes every case folder", async () => {
  assert.ok(cases.length >= 4);
  for (const c of cases) assert.deepEqual((await area.run(c, small, kit)).problems, [], c.name);
});

test("conformance: the adapter catches a wrong report, a wrong event order and a leaked value", async () => {
  const [c] = cases;
  const wrongReport = structuredClone(c); wrongReport.expect.report[2].value = "x";
  const wrongOrder = structuredClone(c); wrongOrder.expect.events.reverse();
  const leak = structuredClone(c); leak.never = ["connect_store"]; // the action name is in every event, so this must be caught
  for (const bad of [wrongReport, wrongOrder, leak]) assert.notDeepEqual((await area.run(bad, small, kit)).problems, []);
});

test("a larger setup repeats the form: eight times the fields, and still no leaked value", async () => {
  const out = await area.run(cases[0], { scale: 8 }, kit);
  assert.equal(out.facts.fields, cases[0].expect.report.length * 8);
  assert.deepEqual(out.problems, []);
});

test("checkGuide: the example guides pass; a guide with no id, a repeated step, an unknown kind or a value is refused in plain words", () => {
  assert.equal(kit.checkGuide(read("./example.guide.json")), null);
  assert.equal(kit.checkGuide(read("../fields/samples/connect-store.guide.json")), null);
  const g = () => read("./example.guide.json");
  assert.match(kit.checkGuide({ ...g(), id: "invite" }), /guide\.name\.v1/);
  assert.match(kit.checkGuide({ ...g(), steps: [g().steps[0], g().steps[0]] }), /own id/);
  assert.match(kit.checkGuide({ ...g(), steps: [{ id: "x", kind: "type", target: { selector: "#a" }, title: "t" }] }), /not a show, press or fields/);
  assert.match(kit.checkGuide({ ...g(), steps: [{ ...g().steps[0], value: "typed by an AI" }] }), /never carries values/);
  assert.match(kit.checkGuide(null), /not an MCPL guide/);
});

test("eventSink: sends one CloudEvents batch when full, flushes the rest on demand, and a failed send never throws", async () => {
  const sent = [];
  const sink = kit.eventSink("/mcpl/events", { settings: { sink: { max_batch: 2, flush_ms: 60000 } }, send: async (url, init) => { sent.push({ url, init }); } });
  sink.push({ id: "1" }); assert.equal(sent.length, 0);
  sink.push({ id: "2" }); await Promise.resolve(); await Promise.resolve();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].init.headers["Content-Type"], "application/cloudevents-batch+json");
  assert.deepEqual(JSON.parse(sent[0].init.body).map((e) => e.id), ["1", "2"]);
  sink.push({ id: "3" }); assert.equal(await sink.flush(), 1); assert.equal(sink.waiting, 0);
  const broken = kit.eventSink("/x", { send: () => { throw new Error("offline"); } });
  broken.push({ id: "4" }); assert.equal(await broken.flush(), 0);
});

test("runGuide refuses an unknown pointer part and a malformed guide before touching the page", async () => {
  await assert.rejects(kit.runGuide({ doc: read("./example.guide.json"), lexicon, part: "pointer.nope.v1" }), /Unknown pointer part/);
  await assert.rejects(kit.runGuide({ doc: { schema: 2 }, lexicon }), /not an MCPL guide/);
});

test("settings: layers merge over the contract's defaults, and an unknown key, a wrong type or a zero is refused in plain words", () => {
  const base = kit.resolve();
  assert.equal(base.sink.max_batch, 40);
  const out = kit.resolve({ sink: { max_batch: 500 } }, { sink: { flush_ms: 100 } }, null);
  assert.deepEqual([out.sink.max_batch, out.sink.flush_ms, out.sink.enabled, out.measure.min_n], [500, 100, true, 30]);
  assert.equal(kit.resolve().sink.max_batch, 40); // a merge never changes the defaults themselves
  assert.throws(() => kit.resolve({ sink: { max_bach: 5 } }), /Unknown setting "sink.max_bach"/);
  assert.throws(() => kit.resolve({ sync: {} }), /Unknown settings group "sync"/);
  assert.throws(() => kit.resolve({ sink: { max_batch: "5" } }), /must be a number/);
  assert.throws(() => kit.resolve({ measure: { min_n: 0 } }), /above zero/);
});
