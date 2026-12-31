// Run: node --test extensions/fields/fields.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { classifier } from "./lib/classify.js";
import { plan, report } from "./lib/collect.js";

const read = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
const lexicon = read("./lexicon.json");
const schema = read("./field.schema.json");
const classify = classifier(lexicon);
const term = (d) => classify(d).term;

test("the lexicon, the schema and the rules name the same terms", () => {
  const terms = Object.keys(lexicon.terms);
  assert.deepEqual([...schema.properties.term.enum].sort(), [...terms].sort());
  const used = [...Object.keys(lexicon.rules.by_autocomplete), ...Object.values(lexicon.rules.by_input_type), ...Object.values(lexicon.rules.by_tag)];
  for (const name of used) assert.ok(terms.includes(name), name);
  for (const entry of Object.values(lexicon.terms)) assert.ok(["assisted", "person-only"].includes(entry.fill));
});

test("ordinary controls are assisted", () => {
  assert.equal(term({ type: "email" }), "email");
  assert.equal(term({ type: "text", autocomplete: "email" }), "email");
  assert.equal(term({ tag: "TEXTAREA" }), "long-text");
  assert.equal(term({ tag: "SELECT" }), "choice");
  assert.equal(term({ type: "checkbox" }), "toggle");
  assert.equal(term({ type: "date" }), "date");
  assert.equal(classify({ type: "text", name: "store_name" }).fill, "assisted");
});

test("secrets, codes, cards and files are person-only, whichever attribute reveals them", () => {
  for (const d of [
    { type: "password" }, { type: "text", autocomplete: "current-password" }, { type: "text", autocomplete: "section-a new-password" },
    { type: "text", name: "api_key" }, { type: "text", id: "apiKey" }, { type: "text", label: "Secret token" }, { tag: "TEXTAREA", name: "private_key" },
    { type: "text", autocomplete: "one-time-code" }, { type: "tel", autocomplete: "cc-number" }, { type: "text", autocomplete: "cc-csc" }, { type: "file" },
  ]) assert.equal(classify(d).fill, "person-only", JSON.stringify(d));
});

test("a person-only rule wins over an assisted one on the same control", () => {
  assert.equal(term({ type: "email", name: "password_hint_token" }), "secret");
  assert.equal(term({ type: "tel", autocomplete: "cc-number" }), "payment-card");
});

test("words that only contain a secret word are not secrets", () => {
  for (const name of ["compass", "pinned_note", "shipping", "tokenizer_choice_label"]) assert.equal(classify({ type: "text", name }).fill, "assisted", name);
});

test("a control nothing can classify is person-only", () => {
  assert.deepEqual(classify({ tag: "input", type: "color" }), { term: "unknown", fill: "person-only", why: "none" });
});

const fields = [
  { name: "store", label: "Store name", term: "text", fill: "assisted", target: { selector: "#store" } },
  { name: "key", label: "API key", term: "secret", fill: "person-only", target: { selector: "#key" } },
  { name: "plan", label: "Plan", term: "choice", fill: "assisted", target: { selector: "#plan" } },
];

test("an AI value proposed for a person-only field is dropped and flagged", () => {
  const steps = plan(fields, { store: "Harbor Lane", key: "sk_live_should_never_be_used" });
  assert.deepEqual(steps.map((s) => s.mode), ["confirm", "enter", "enter"]);
  assert.equal(steps[1].discarded, true);
  assert.ok(!JSON.stringify(steps).includes("sk_live"));
});

test("a suggestion that is not one of a control's options is dropped, marked for counting, and its value goes no further", () => {
  const steps = plan([{ ...fields[2], options: ["starter", "growth"] }], { plan: "enterprise-secret-tier" });
  assert.deepEqual([steps[0].mode, steps[0].unplaced, "value" in steps[0]], ["enter", "not-an-option", false]);
  assert.ok(!JSON.stringify(steps).includes("enterprise"));
  assert.equal("unplaced" in plan([{ ...fields[2], options: ["starter", "growth"] }], { plan: "growth" })[0], false);
  assert.equal("unplaced" in plan([{ ...fields[2], options: ["starter", "growth"] }], {})[0], false); // nothing suggested is not a miss
});

test("the report back to the AI never carries a person-only value", () => {
  const steps = plan(fields, { store: "Harbor Lane" });
  const out = report(steps, { store: { status: "confirmed", value: "Harbor Lane" }, key: { status: "entered", value: "typed-by-person" } });
  assert.deepEqual(out, [{ field: "store", status: "confirmed", value: "Harbor Lane" }, { field: "key", status: "entered" }, { field: "plan", status: "skipped", skipped_by: "stopped" }]);
});

// --- the spotlight card's position, and the guide loop ---
import { placeCard } from "./parts/pointer.spotlight.v1.js";
import { guide } from "./lib/guide.js";

test("spotlight card: below when there is room, above when there is not, a sheet on a narrow screen, never off the screen", () => {
  const card = { width: 360, height: 180 }, desk = { width: 1200, height: 800 };
  assert.equal(placeCard({ left: 100, top: 100, width: 200, height: 48 }, card, desk).side, "below");
  const above = placeCard({ left: 100, top: 700, width: 200, height: 48 }, card, desk);
  assert.equal(above.side, "above");
  assert.ok(above.y >= 8 && above.y + card.height <= 700);
  const right = placeCard({ left: 1150, top: 100, width: 40, height: 40 }, card, desk);
  assert.ok(right.x + card.width <= desk.width - 8 && right.ax <= card.width - 20);
  assert.equal(placeCard({ left: 0, top: 0, width: 1200, height: 800 }, card, desk).side, "free");
  const phone = { width: 390, height: 760 };
  assert.equal(placeCard({ left: 20, top: 100, width: 350, height: 48 }, card, phone).side, "sheet-bottom");
  assert.equal(placeCard({ left: 20, top: 600, width: 350, height: 48 }, card, phone).side, "sheet-top");
});

// A stand-in control: enough of an element for the guide loop, with no browser.
function control(extra = {}) {
  const on = {};
  return { tagName: "INPUT", type: "text", _v: "", get value() { return this._v; }, set value(v) { this._v = v; }, dispatchEvent() {}, focus() {}, addEventListener: (k, f) => { on[k] = f; }, removeEventListener: (k) => { delete on[k]; }, click() { on.click?.({}); }, on, ...extra };
}
function screen(els) { return { querySelector: (s) => els[s] ?? null }; }
const quiet = () => ({ pointed: [], point(el, t, o) { this.pointed.push([t, o?.lock ?? false]); }, clear() {} });

test("guide: a press step ends only when the control itself is pressed; fields keep their rules; secrets report no value", async () => {
  const els = { "#go": control({ tagName: "BUTTON" }), "#name": control(), "#pw": control({ type: "password" }) };
  const steps = [{ id: "look", kind: "show", target: { selector: "#go" }, title: "Look" }, { id: "go", kind: "press", target: { selector: "#go" }, title: "Press" },
    ...plan([{ name: "name", label: "Name", term: "text", fill: "assisted", target: { selector: "#name" } }, { name: "pw", label: "Password", term: "secret", fill: "person-only", target: { selector: "#pw" } }], { name: "Ada", pw: "leak" })];
  const events = [], p = quiet(), asked = [];
  const ask = (step) => { asked.push(step.kind ?? step.field);
    if (step.kind === "press") { queueMicrotask(() => els["#go"].click()); return new Promise(() => {}); } // Next is never pressed
    if (step.field === "pw") els["#pw"].value = "typed-secret";
    return Promise.resolve("next"); };
  Object.defineProperty(globalThis, "HTMLInputElement", { value: class { set value(v) { this._v = v; } }, configurable: true });
  els["#name"].dispatchEvent = () => {}; Object.defineProperty(els["#name"], "value", { get() { return this._v ?? ""; }, set(v) { this._v = v; }, configurable: true });
  Object.defineProperty(HTMLInputElement.prototype, "value", { set(v) { this._v = v; }, configurable: true });
  globalThis.Event ??= class { constructor(t) { this.type = t; } };
  const out = await guide(steps, { root: screen(els), pointer: p, ask, onEvent: (e) => events.push(e), parts: ["pointer.spotlight.v1"], guideId: "guide.t.v1", meta: { action: "t" } });
  assert.deepEqual(asked, ["show", "press", "name", "pw"]);
  assert.equal(out.isStopped, false);
  assert.deepEqual(out.report, [{ field: "name", status: "confirmed", value: "Ada" }, { field: "pw", status: "entered" }]);
  assert.deepEqual(p.pointed.map((x) => x[1]), [false, false, false, true]); // only the secret is lit as locked
  const text = JSON.stringify(events);
  assert.ok(!text.includes("typed-secret") && !text.includes("leak") && !text.includes("Ada"));
  assert.ok(events.every((e) => e.data.parts[0] === "pointer.spotlight.v1" && e.specversion === "1.0"));
  const names = events.map((e) => e.type.split(".").slice(-2).join("."));
  assert.deepEqual(names.filter((n) => n.startsWith("field.")), ["field.pointed", "field.filled", "field.discarded", "field.pointed", "field.filled"]);
  // Every step, field or not, is recorded as reached and as how it ended, under the guide's id.
  const g = events.filter((e) => e.type.includes(".guide."));
  assert.deepEqual(g.map((e) => `${e.type.split(".").pop()} ${e.data.step} ${e.data.control ?? ""}`.trim()),
    ["pointed look", "acted look next", "pointed go", "acted go pressed", "pointed field:name", "acted field:name next", "pointed field:pw", "acted field:pw next"]);
  assert.ok(g.every((e) => e.data.guide === "guide.t.v1"));
});

test("guide: Back returns to the step before, Stop ends it and says so, a missing control is skipped", async () => {
  const els = { "#a": control(), "#b": control() };
  const steps = [{ kind: "show", target: { selector: "#a" }, title: "A" }, { kind: "show", target: { selector: "#gone" }, title: "Gone" }, { kind: "show", target: { selector: "#b" }, title: "B" }];
  const answers = ["next", "back", "next", "stop"], seen = [];
  const out = await guide(steps, { root: screen(els), pointer: quiet(), ask: (s) => { seen.push(s.title); return Promise.resolve(answers.shift()); } });
  assert.deepEqual(seen, ["A", "B", "A", "B"]); // Back from B goes to A, not to the missing step between them
  assert.equal(out.isStopped, true);
  assert.ok(!seen.includes("Gone"));
});

import { fromDoc } from "./lib/guide.js";

test("a declared guide: the sample matches its schema's shape, and a fields step is read only when it is reached", async () => {
  const doc = read("./samples/connect-store.guide.json"), gs = read("./guide.schema.json");
  assert.match(doc.id, new RegExp(gs.properties.id.pattern));
  assert.equal(new Set(doc.steps.map((s) => s.id)).size, doc.steps.length);
  let scans = 0;
  const made = fromDoc(doc, { lexicon, proposal: { store_name: "X" }, scan: () => { scans += 1; return [{ name: "store_name", label: "Store name", term: "text", fill: "assisted", target: { selector: "#n" } }]; } });
  assert.equal(scans, 0);
  assert.deepEqual(made.steps.map((s) => s.kind), ["show", "show", "press", "fields", "press"]);
  const els = { "#tab-settings": control(), "#pay-card": control(), "#connect": control({ tagName: "BUTTON" }), "#form": control(), "#n": control({ dispatchEvent() {} }), "#save": control({ tagName: "BUTTON" }) };
  const seen = [];
  const out = await guide(made.steps, { root: screen(els), pointer: quiet(), guideId: made.id, meta: { action: made.action },
    ask: (step) => { seen.push(step.id ?? step.field); if (step.kind === "press") queueMicrotask(() => els[step.target.selector].click()); return step.kind === "press" ? new Promise(() => {}) : Promise.resolve("next"); } });
  assert.equal(scans, 1);
  assert.deepEqual(seen, ["settings-tab", "payments-card", "open-form", "store_name", "save"]);
  assert.deepEqual(out.report, [{ field: "store_name", status: "confirmed", value: "X" }]);
});

test("skipped carries a second identifier: the person's choice, a guide that stopped first, and a control that was not there are told apart", async () => {
  const f = (name) => ({ name, label: name, term: "text", fill: "assisted", target: { selector: `#${name}` } });
  const els = { "#a": control(), "#b": control(), "#d": control() }; // #c is not on the screen
  const answers = { a: "skip", b: "next", d: "stop" };
  const out = await guide(plan([f("a"), f("b"), f("c"), f("d"), f("e")], { a: "kept-out", b: "B" }), { root: screen(els), pointer: quiet(), ask: (s) => Promise.resolve(answers[s.field]) });
  assert.deepEqual(out.report, [
    { field: "a", status: "skipped", skipped_by: "person" },
    { field: "b", status: "confirmed", value: "B" },
    { field: "c", status: "skipped", skipped_by: "not-found" },
    { field: "d", status: "skipped", skipped_by: "stopped" },
    { field: "e", status: "skipped", skipped_by: "stopped" },
  ]);
  assert.equal(out.stoppedAt, "field:d");
  assert.ok(!JSON.stringify(out.report).includes("kept-out")); // a skipped field reports no value, whoever skipped it
});

test("a form the guide never reached is still in the report, every field marked as not shown", async () => {
  const doc = read("./samples/connect-store.guide.json");
  const made = fromDoc(doc, { lexicon, scan: () => [{ name: "store_name", label: "Store name", term: "text", fill: "assisted", target: { selector: "#n" } }] });
  const els = { "#tab-settings": control(), "#form": control() };
  const out = await guide(made.steps, { root: screen(els), pointer: quiet(), ask: () => Promise.resolve("stop") });
  assert.deepEqual(out.report, [{ field: "store_name", status: "skipped", skipped_by: "stopped" }]);
  assert.equal(out.stoppedAt, "settings-tab");
});
