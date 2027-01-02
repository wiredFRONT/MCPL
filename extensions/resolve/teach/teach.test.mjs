import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { SYSTEM } from "../lib/choice-prompt.js";
import { examples, judge, proposals, tally, trainingLines, withAliases } from "./lib/session.js";

const vocabulary = { schema: 1, action: "pay", fields: { method: { closed: true, oneOf: [{ const: "card", title: "Card", alt: ["credit card"] }, { const: "cash", title: "Cash" }, { const: "invoice", title: "Invoice" }] } } };
const item = (said, guess, by, score) => ({ action: "pay", field: "method", said, guess, by, ...(score === undefined ? {} : { score }) });
const MODEL = "engine.choose.test.v1";

test("a verdict becomes a record, and a verdict that contradicts itself is refused", () => {
  assert.deepEqual(judge(item("Visa", "card", MODEL, 0.99), "right"), { action: "pay", field: "method", said: "Visa", guess: "card", by: MODEL, score: 0.99, verdict: "right", want: "card" });
  assert.equal(judge(item("cheque", "card", MODEL, 1), "none").want, null);
  assert.equal(judge(item("notes", null, "none"), "corrected", "cash").want, "cash");
  assert.throws(() => judge(item("x", null, "none"), "right"), /no guess to call right/);
  assert.throws(() => judge(item("x", "card", MODEL), "corrected", "card"), /other than the guess/);
  assert.throws(() => judge(item("x", "card", MODEL), "maybe"), /Unknown verdict/);
});

const records = [judge(item("Visa", "card", MODEL, 0.99), "right"), judge(item("cheque", "card", MODEL, 1), "none"), judge(item("notes and coins", null, "none"), "corrected", "cash"),
  judge(item("send me a bill", "cash", MODEL, 0.95), "corrected", "invoice"), judge(item("Credit Card", "card", "alias"), "right")];

test("the tally counts a wrong guess apart from no guess, overall and for each thing that guessed", () => {
  const t = tally(records);
  assert.deepEqual([t.n, t.right, t.wrong, t.no_guess], [5, 2, 2, 1]);
  assert.deepEqual(t.by[MODEL], { n: 3, right: 1, wrong: 2, no_guess: 0 });
});

test("words are proposed only where a person named a value and the list did not already know it; two meanings for the same words are not proposed", () => {
  const { proposals: p, clashes } = proposals(records, vocabulary);
  assert.deepEqual(p.map((x) => [x.words, x.value]), [["Visa", "card"], ["notes and coins", "cash"], ["send me a bill", "invoice"]]); // not "cheque" (none), not "Credit Card" (the list knew)
  assert.deepEqual(clashes, []);
  const two = proposals([...records, judge(item("visa", "card", MODEL), "corrected", "cash")], vocabulary);
  assert.ok(!two.proposals.some((x) => x.words.toLowerCase() === "visa"));
  assert.deepEqual(two.clashes.map((c) => [c.words, c.values]), [["Visa", ["card", "cash"]]]);
  // words that already lead to another value in the list are refused, with the reason
  const taken = proposals([judge(item("Cash", null, "none"), "corrected", "card")], vocabulary);
  assert.deepEqual([taken.proposals, taken.clashes.length], [[], 1]);
});

test("approved words go into a copy of the vocabulary as alt, once, and the original is untouched", () => {
  const approved = [{ field: "method", words: "Visa", value: "card" }, { field: "method", words: "credit  CARD", value: "card" }];
  const out = withAliases(vocabulary, approved);
  assert.deepEqual(out.fields.method.oneOf[0].alt, ["credit card", "Visa"]);
  assert.deepEqual(vocabulary.fields.method.oneOf[0].alt, ["credit card"]);
  assert.throws(() => withAliases(vocabulary, [{ field: "method", words: "cash", value: "card" }]), /names both/);
});

test("training lines: the engine's own question, the number to answer, 0 for none, and nothing the list already answers", () => {
  const lines = trainingLines(records, vocabulary).map((l) => JSON.parse(l).messages);
  assert.equal(lines.length, 4); // "Credit Card" was answered by the list
  assert.ok(lines.every((m) => m[0].content === SYSTEM && m[1].content.startsWith("Options:\n0. none of these\n1. card (also: credit card)\n2. cash\n3. invoice\n\nThe person said: ")));
  assert.deepEqual(lines.map((m) => [m[1].content.split("said: ")[1], m[2].content]), [['"visa"', "1"], ['"cheque"', "0"], ['"notes and coins"', "2"], ['"send me a bill"', "3"]]);
  assert.deepEqual(examples(records)[2], { field: "method", say: "notes and coins", want: "cash" });
});

test("the recorded queue carries guesses and never the author's answers", () => {
  const q = JSON.parse(readFileSync(new URL("./samples/queue.json", import.meta.url)));
  assert.ok(Object.values(q.vocabulary.fields).every((f) => f.title && q.tries.filter((t) => q.vocabulary.fields[t.field] === f).length >= 3)); // every list has its question and something to tap
  assert.ok(q.items.length > 100 && q.items.every((i) => !("want" in i) && !("kind" in i) && i.field in q.vocabulary.fields && typeof i.said === "string"));
});

test("the page, in a browser: answer, correct, remember, undo, type your own, and take the result", async () => {
  const { openBrowser } = await import("../../../tools/harness/browser.mjs");
  const b = await openBrowser(), page = await b.newPage({ viewport: { width: 390, height: 900 }, acceptDownloads: true }), errors = [];
  page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const outside = []; page.on("request", (r) => { if (!r.url().startsWith(b.origin) && !r.url().startsWith("blob:")) outside.push(r.url()); });
  try {
    await page.goto(`${b.origin}/extensions/resolve/teach/index.html`);
    await page.waitForSelector("#said");
    assert.equal(await page.isVisible("#error"), false);
    assert.match(await page.textContent(".staff"), /STAFF/);
    const first = await page.evaluate(() => window.__teach.state.queue[0]);
    // Nobody is asked to judge an answer without seeing the question, and no list is called by its internal name.
    assert.match(await page.textContent("#card"), /The app asks[\s\S]*How often should we email you\?[\s\S]*Choices: Daily, Weekly[\s\S]*Someone answered/);
    assert.match(await page.textContent("#practice"), /not from your app/);
    assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /\b(frequencies|priorities|payments|roles)\b/);
    assert.ok(await page.evaluate(() => window.__teach.state.queue.every((i) => i.by === "none" || i.by.startsWith("engine.choose"))));
    await page.click("#yes");                                   // the guess was right
    assert.equal(await page.locator("#remember").count(), first.by.startsWith("engine.choose") ? 1 : 0);
    if (await page.locator("#remember-yes").count()) await page.click("#remember-yes");
    assert.equal(await page.evaluate(() => window.__teach.state.approved.length), 1);
    await page.click("#chips button >> nth=0");                 // the guess was wrong: they meant another
    await page.click("#remember-no");
    await page.click("#none");                                  // none of these: nothing to remember, straight on
    assert.equal(await page.locator("#remember").count(), 0);
    assert.deepEqual(await page.evaluate(() => window.__teach.state.records.map((r) => r.verdict)), ["right", "corrected", "none"]);
    assert.match(await page.textContent("#tiles"), /3\s*Checked|Checked/);
    await page.click("#undo");
    assert.equal(await page.evaluate(() => window.__teach.state.records.length), 2);
    // type words the list does not have: no guess without a model; say what they mean; remember; then the list knows
    await page.selectOption("#try-field", "payments");
    assert.match(await page.textContent("#try-app"), /How would you like to pay\?/);
    await page.click("#try-chips button >> nth=0");             // tapping an answer needs no typing
    assert.equal(await page.textContent("#said"), await page.textContent("#try-chips button >> nth=0"));
    await page.evaluate(() => window.__teach.state.queue.shift());
    await page.click("main details:has(#try) summary");
    await page.fill("#try-said", "paper money"); await page.click("#try button");
    await page.waitForFunction(() => document.getElementById("said").textContent === "paper money");
    assert.match(await page.textContent(".guess"), /No guess/);
    await page.click('#chips button[data-value="cash"]'); await page.click("#remember-yes");
    await page.fill("#try-said", "Paper  Money"); await page.click("#try button");
    await page.waitForFunction(() => document.getElementById("said").textContent === "Paper  Money");
    assert.match(await page.textContent(".guess"), /The computer thinks: Cash[\s\S]*It is in your list/);
    await page.click("#yes");
    assert.equal(await page.locator("#remember").count(), 0);  // the list already knows: nothing to remember
    const [training] = await Promise.all([page.waitForEvent("download"), page.click("#save-training")]);
    const lines = readFileSync(await training.path(), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(lines.length, 3); // three answers the list did not cover; "Paper  Money" was covered and is left out
    assert.ok(lines.some((l) => l.messages[1].content.endsWith('said: "paper money"') && l.messages[2].content !== "0"));
    assert.match(await page.textContent("#export-status"), /3 training line/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true); // nothing spills sideways on a phone
    assert.deepEqual([errors, outside], [[], []]);
  } finally { await page.close(); await b.close(); }
});
