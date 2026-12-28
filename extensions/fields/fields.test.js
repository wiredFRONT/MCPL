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

test("the report back to the AI never carries a person-only value", () => {
  const steps = plan(fields, { store: "Harbor Lane" });
  const out = report(steps, { store: { status: "confirmed", value: "Harbor Lane" }, key: { status: "entered", value: "typed-by-person" } });
  assert.deepEqual(out, [{ field: "store", status: "confirmed", value: "Harbor Lane" }, { field: "key", status: "entered" }, { field: "plan", status: "skipped" }]);
});
