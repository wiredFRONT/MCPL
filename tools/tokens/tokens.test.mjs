// Run: node --test tools/tokens/tokens.test.mjs
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { REPORT_FORMS, surfaces, tokens } from "./count.mjs";

const dir = new URL("../../extensions/kit/conformance/cases/", import.meta.url);
const reports = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")).expect.report);

// A shorter form is only worth having if nothing is lost. Rebuild the report from the grouped form and compare.
function ungroup(text) {
  const out = [];
  for (const [status, body] of Object.entries(JSON.parse(text))) {
    if (status === "skipped") for (const [by, fields] of Object.entries(body)) for (const field of fields) out.push({ field, status, skipped_by: by });
    else if (Array.isArray(body)) for (const field of body) out.push({ field, status });
    else for (const [field, value] of Object.entries(body)) out.push({ field, status, value });
  }
  return out;
}
const sorted = (lines) => [...lines].sort((a, b) => a.field.localeCompare(b.field));

test("the grouped report form loses nothing but field order, and is smaller on every conformance case", () => {
  for (const r of reports) {
    assert.deepEqual(sorted(ungroup(REPORT_FORMS.grouped(r))), sorted(r));
    assert.ok(tokens(REPORT_FORMS.grouped(r)) < tokens(REPORT_FORMS.current(r)));
  }
});

test("pretty-printing a report costs more tokens than the same report minified, every time", () => {
  for (const r of reports) assert.ok(tokens(REPORT_FORMS.pretty(r)) > tokens(REPORT_FORMS.current(r)) * 1.5);
});

test("a guide is offered to a model by id and title, at a fraction of the whole file, and the offer holds no step", () => {
  const all = Object.fromEntries(surfaces().map((s) => [s.name, s]));
  const offer = all["guide-offer.guide.connect-store.v1"], full = all["guide-full.guide.connect-store.v1"];
  assert.ok(tokens(offer.text) * 5 < tokens(full.text));
  assert.ok(!offer.text.includes("selector") && !offer.text.includes("steps"));
});

test("every surface is produced from repository files and has a recorded ceiling", () => {
  const { ceilings } = JSON.parse(readFileSync(new URL("./budget.json", import.meta.url), "utf8"));
  for (const s of surfaces()) { assert.ok(s.text.length > 0, s.name); assert.ok(s.name in ceilings, `${s.name} has no ceiling`); assert.ok(tokens(s.text) <= ceilings[s.name], `${s.name} is over its ceiling`); }
});
