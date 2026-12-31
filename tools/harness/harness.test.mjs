// Run: node --test tools/harness/harness.test.mjs
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { card } from "./card.mjs";
import { runArea } from "./run.mjs";

const KIT = new URL("../../extensions/kit", import.meta.url).pathname;
// A throwaway copy of the repository's extensions, so a test can break something and see it caught.
function copy() {
  const dir = mkdtempSync(join(tmpdir(), "mcpl-harness-"));
  cpSync(new URL("../../extensions", import.meta.url).pathname, join(dir, "extensions"), { recursive: true });
  return { dir, kit: join(dir, "extensions", "kit"), done: () => rmSync(dir, { recursive: true, force: true }) };
}

test("the kit area passes: every case, every setup, every variant, every golden", async () => {
  const { results, summary, variantIds } = await runArea(KIT, { mode: "check" });
  assert.equal(summary.passed, summary.cases);
  assert.ok(variantIds.length >= 2);
  for (const r of results) for (const s of ["small", "large"]) for (const v of variantIds) assert.ok(r.setups[s].variants[v].tokens > 0);
  assert.match(summary.not_run[0], /needs a model/);
});

test("a golden that no longer matches, a case with no README and a missing golden are each reported", async () => {
  const c = copy();
  try {
    writeFileSync(join(c.kit, "cases/01-a-full-run/variants/report.list.v1.txt"), "[]\n");
    rmSync(join(c.kit, "cases/02-an-ai-proposes-a-value/README.md"));
    rmSync(join(c.kit, "cases/03-three-kinds-of-skipped/variants/report.grouped.v1.txt"));
    const { results } = await runArea(c.kit, { mode: "check" });
    assert.ok(results[0].problems.some((p) => p.includes("no longer matches its golden")));
    assert.ok(results[1].problems.some((p) => p.includes("no README.md")));
    assert.ok(results[2].problems.some((p) => p.includes("no golden for variant report.grouped.v1")));
    assert.equal(results[3].passed, true);
  } finally { c.done(); }
});

test("each case writes its own result and card inside its own folder, and the card states pass or fail in words", async () => {
  const c = copy();
  try {
    await runArea(c.kit);
    const result = JSON.parse(readFileSync(join(c.kit, "cases/01-a-full-run/out/result.json"), "utf8"));
    assert.equal(result.case, "01-a-full-run");
    const svg = readFileSync(join(c.kit, "cases/01-a-full-run/out/card.svg"), "utf8");
    assert.ok(svg.includes(">PASS<") && svg.includes(String(result.setups.small.variants["report.list.v1"].tokens)));
    assert.ok(readFileSync(join(c.kit, "out/summary.svg"), "utf8").includes("without: bare form HTML"));
  } finally { c.done(); }
});

test("a card escapes what it is given and marks a failure with its count", () => {
  const svg = card({ title: "a <b> & c", subtitle: "s", passed: false, problems: 2, headline: "h", series: ["x"], unit: "u", groups: [{ label: "g", bars: [{ value: 3 }] }], footer: "f" });
  assert.ok(svg.includes("A &lt;b&gt; &amp; c") && svg.includes("FAIL (2)") && !svg.includes("<b>"));
});

// --- an area whose cases run in a real page ---
const FIELDS = new URL("../../extensions/fields", import.meta.url).pathname;

test("the fields area passes in a real browser, and says the large setup does not apply to it", async () => {
  const { results, summary } = await runArea(FIELDS, { mode: "check" });
  assert.ok(summary.cases >= 10);
  assert.ok(results.every((r) => /^[a-z-]+\/[a-z-]+\/[a-z-]+$/.test(r.case))); // group/ability/case
  assert.equal(summary.passed, summary.cases);
  for (const r of results) { assert.ok(r.setups.small); assert.match(r.skipped.large, /run as written/); }
});

test("a real-page case fails when the page ends in the wrong state, even if the report is right", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mcpl-fields-"));
  try {
    cpSync(new URL("../../extensions", import.meta.url).pathname, join(dir, "extensions"), { recursive: true });
    cpSync(new URL("../../tools", import.meta.url).pathname, join(dir, "tools"), { recursive: true });
    const path = join(dir, "extensions/fields/abilities/choose/radio-group/cases/selects-the-matching-button/case.json"), c = JSON.parse(readFileSync(path, "utf8"));
    c.expect.dom["#plan-starter"].checked = true; // claim the wrong button ends up chosen
    writeFileSync(path, JSON.stringify(c));
    const { results } = await runArea(join(dir, "extensions/fields"), { mode: "check" });
    const radio = results.find((r) => r.case === "choose/radio-group/selects-the-matching-button");
    assert.ok(radio.problems.some((p) => p.includes('"#plan-starter" checked')));
    assert.equal(results.filter((r) => !r.passed).length, 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("no control is claimed by two handlers: every native and by-role control on one page matches exactly one", async () => {
  const { openBrowser } = await import("./browser.mjs"), b = await openBrowser(), page = await b.newPage();
  try {
    await page.goto(`${b.origin}/tools/harness/host.html`);
    const counts = await page.evaluate(async () => {
      const { CONTROLS } = await import("/extensions/fields/abilities/index.js");
      document.getElementById("screen").innerHTML = `<form>
        <input name="a"><input type="email" name="b"><input type="password" name="c"><input type="search" name="d"><input type="number" name="e"><input type="range" name="f">
        <input type="file" name="g"><input type="checkbox" name="h"><input type="checkbox" role="switch" name="i"><input type="radio" name="j" value="1"><textarea name="k"></textarea>
        <select name="l"><option>x</option></select><input role="combobox" name="m"><button role="switch" id="n"></button><button role="checkbox" id="o"></button>
        <div role="radiogroup" id="p"><button role="radio" value="1"></button></div><div role="radiogroup" id="q"><input type="radio" name="r" value="1"></div><button role="combobox" id="s"></button><button aria-haspopup="listbox" id="w"></button><button aria-haspopup="menu" id="x"></button><span hidden><input type="checkbox" name="y"></span>
        <input type="hidden" name="t"><input type="submit" name="u"><button id="v">Go</button></form>`;
      return [...document.querySelectorAll("#screen form *")].map((el) => [el.outerHTML.slice(0, 60), CONTROLS.filter((c) => c.match(el)).map((c) => c.id)]);
    });
    for (const [html, ids] of counts) assert.ok(ids.length <= 1, `${html} is claimed by ${ids.join(" and ")}`);
    const claimed = Object.fromEntries(counts.filter(([, ids]) => ids.length).map(([html, ids]) => [html, ids[0]]));
    assert.equal(Object.keys(claimed).length, 20); // everything but the option, the role=radio inside its group, the box around native radios, the hidden input, the submit, the menu button, the span and the plain button (a checkbox inside a hidden span still matches; the scanner is what skips it)
    assert.equal(claimed['<input type="checkbox" role="switch" name="i">'], "choose.checkbox"); // a native checkbox stays the checkbox handler's
    assert.equal(claimed['<input role="combobox" name="m">'], "enter.text"); // a combobox you type into is a text box
    assert.equal(claimed['<div role="radiogroup" id="q"><input type="radio" name="r" value="1"></div>'], undefined); // native radios inside: the radios are claimed, not the box
  } finally { await page.close(); await b.close(); }
});
