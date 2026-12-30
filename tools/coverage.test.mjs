// Run: node --test tools/coverage.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { check } from "./coverage.mjs";

const json = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), "utf8"));
const coverage = () => json("extensions/fields/coverage.json"), aria = json("upstream/aria-widget-roles.json");

test("the committed coverage list is complete: all 29 WAI-ARIA 1.2 widget roles once each, every proven row with evidence", () => {
  const out = check();
  assert.deepEqual(out.problems, []);
  assert.equal(out.total.widgets, 29);
});

test("a forgotten role, a role listed twice, and a proven row with no evidence are each caught", () => {
  const missing = coverage(); missing.widgets = missing.widgets.filter((w) => w.need !== "slider");
  assert.ok(check(missing, aria).problems.some((p) => p.includes('"slider" is listed 0 times')));
  const twice = coverage(); twice.widgets.push(twice.widgets[0]);
  assert.ok(check(twice, aria).problems.some((p) => p.includes("listed 2 times")));
  const claim = coverage(); claim.widgets.find((w) => w.need === "switch").state = "proven";
  assert.ok(check(claim, aria).problems.some((p) => p.includes('"switch" says proven but names no evidence')));
  const gone = coverage();
  assert.ok(check(gone, aria, () => false).problems.some((p) => p.includes("says proven but names no evidence that exists")));
});
