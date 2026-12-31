// Run: node --test tools/diagnostics/diagnostics.test.mjs
// Builds the data from the live checks, packs the site into a temporary folder, and opens it in a real browser.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "../harness/browser.mjs";
import { gather, pack } from "./build.mjs";

let data, dir, server, browser, url;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json" };
before(async () => {
  data = await gather();
  dir = pack(data, mkdtempSync(join(tmpdir(), "mcpl-diag-")));
  server = createServer((req, res) => { try { const p = req.url === "/" ? "/index.html" : req.url; res.writeHead(200, { "Content-Type": TYPES[extname(p)] }); res.end(readFileSync(join(dir, p))); } catch { res.writeHead(404); res.end(); } });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  url = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); rmSync(dir, { recursive: true, force: true }); });

test("the data comes from the checks: every area that follows the layout, every coverage row, every budgeted text", () => {
  assert.deepEqual(data.checks.map((c) => c.id), ["cases", "coverage", "tokens", "contract", "resolve"]);
  assert.ok(data.areas.length >= 2 && data.areas.every((a) => a.cases.length === a.count && a.cases.every((c) => c.about.length > 0)));
  assert.equal(data.abilities.roles, 29);
  assert.ok(data.abilities.rows.length >= 40 && data.abilities.rows.every((r) => r.id === `${r.group}.${r.path.split("/").pop()}`));
  assert.ok(data.budget.every((b) => typeof b.tokens === "number"));
  assert.ok(data.not_measured.length >= 3);
});

test("the packed site is self-contained and the page draws it with no errors, at desktop and phone width", async () => {
  for (const [width, colorScheme] of [[1180, "light"], [390, "dark"]]) {
    const context = await browser.newContext({ viewport: { width, height: 800 }, colorScheme }), page = await context.newPage(), errors = [], outside = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => { if (!r.url().startsWith(url)) outside.push(r.url()); });
    await page.goto(url);
    await page.waitForSelector(".ui-tile");
    assert.equal(await page.locator(".ui-tile").count(), 5);
    assert.equal(await page.locator("#cov-table tbody tr").count(), data.abilities.rows.length);
    assert.equal(await page.locator("#runs details").count(), data.areas.reduce((n, a) => n + a.count, 0));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `sideways scroll at ${width}`);
    assert.deepEqual(errors, []);
    assert.deepEqual(outside, []); // the page loads nothing from anywhere else
    await context.close();
  }
});

test("filter, search and copy work; a failing check changes the headline and its tile", async () => {
  const context = await browser.newContext({ viewport: { width: 1180, height: 800 } }), page = await context.newPage();
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(url);
  await page.waitForSelector(".ui-tile");
  await page.getByRole("button", { name: /^Not built/ }).click();
  assert.equal(await page.textContent("#cov-table caption"), `${data.abilities.rows.filter((r) => r.state === "none").length} of ${data.abilities.rows.length} shown`);
  await page.getByRole("button", { name: /^All/ }).click();
  await page.fill("#cov-search", "radiogroup"); // found by the standard's name for the control, which is not in the title
  assert.match(await page.textContent("#cov-table caption"), /^1 of /);
  await page.locator("#tok-table").getByRole("button", { name: "Copy as CSV" }).click();
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^Text,What it is,Tokens,Limit,Used\r\n/);
  // The same page with one check failing: nothing else about the page is told that it failed.
  await page.route("**/data.json", (route) => route.fulfill({ json: { ...data, checks: data.checks.map((c) => (c.id === "tokens" ? { ...c, tone: "bad", value: "20 of 21", plain: "1 text(s) a model reads grew past their limit." } : c)) } }));
  await page.reload();
  await page.waitForSelector(".ui-tile");
  assert.match(await page.textContent("#finding"), /^1 check needs attention: token budget/);
  assert.equal(await page.locator(".ui-tile.ui-bad").count(), 1);
  await context.close();
});
