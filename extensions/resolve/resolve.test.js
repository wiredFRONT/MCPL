import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { DEFAULTS, ENGINE_STATES, EXAMPLE_KINDS, RESOLVED_BY } from "../contract/contract.js";
import { isFragment } from "./engines/choose/engine.js";
import { engine as edits } from "./engines/edits/engine.js";
import { engine as ngram } from "./engines/ngram/engine.js";
import { make as remote } from "./engines/remote/engine.js";
import { NATIVE, measure } from "./eval/run.mjs";
import { serve } from "./server/serve.mjs";
import { run } from "./lib/engine.js";
import { fold } from "./lib/fold.js";
import { pick, resolve, resolveProposal } from "./lib/resolver.js";
import { index } from "./lib/vocabulary.js";

const country = { closed: true, oneOf: [{ const: "ca", title: "Canada" }, { const: "us", title: "United States", alt: ["USA", "America"], hidden: ["Untied States"] }, { const: "at", title: "Austria" }, { const: "au", title: "Australia" }] };

// A clock and timers the test moves by hand, so idle time is not waited for.
function clock() {
  let t = 0, id = 0; const due = new Map();
  return { now: () => t, setTimer: (fn, ms) => { due.set(++id, { at: t + ms, fn }); return id; }, clearTimer: (i) => due.delete(i),
    async advance(ms) { t += ms; for (const [i, d] of [...due]) if (d.at <= t) { due.delete(i); await d.fn(); } }, get waiting() { return due.size; } };
}

test("folding: case, accents, punctuation and spacing do not matter; nothing else is changed", () => {
  assert.deepEqual(["  México. ", "IN-PROGRESS", "in_progress", "U.S.", "€"].map(fold), ["mexico", "in progress", "in progress", "u s", ""]);
});

test("code steps, in order: exact, spelling, alias; and each says which it was", async () => {
  const by = async (said) => { const r = await resolve(said, country); return [r.value, r.by, r.words]; };
  assert.deepEqual(await by("ca"), ["ca", "exact", "Canada"]);
  assert.deepEqual(await by("Canada"), ["ca", "exact", "Canada"]);
  assert.deepEqual(await by("  canada "), ["ca", "spelling", "Canada"]);
  assert.deepEqual(await by("usa"), ["us", "alias", "United States"]);
  assert.deepEqual(await by("untied states"), ["us", "alias", "United States"]);
  assert.deepEqual(await by("Canda"), [null, "none", null]); // no engine given: code only, and code does not guess
  assert.ok(["exact", "spelling", "alias", "engine", "none"].every((b) => RESOLVED_BY.includes(b)));
});

test("a vocabulary where the same words lead to two values is refused, with both named", () => {
  assert.throws(() => index({ oneOf: [{ const: "a", title: "Open" }, { const: "b", title: "Closed", alt: ["open"] }] }), /"open" names both "a" and "b"/);
});

test("the engine is asked only when code cannot answer, and its answer needs a score and a margin", async () => {
  const engine = run(ngram);
  assert.equal(engine.state, "cold");
  assert.equal((await resolve("USA", country, { engine })).by, "alias");
  assert.equal(engine.state, "cold"); // code answered: the engine was never woken
  assert.deepEqual([(await resolve("Canda", country, { engine })).value, engine.state], ["ca", "warm"]);
  assert.equal((await resolve("Japan", country, { engine })).value, null);
  // "Austr" is as close to Austria as to Australia: too close to call, so no answer.
  assert.equal((await resolve("Austr", country, { engine })).value, null);
  const voc = index(country);
  assert.equal(pick(voc, voc.labels.map((l) => (l.value === "at" ? 0.8 : l.value === "au" ? 0.75 : 0)), DEFAULTS.resolve).value, null);
  assert.equal(pick(voc, voc.labels.map((l) => (l.value === "at" ? 0.8 : 0.1)), DEFAULTS.resolve).value, "at");
  await engine.sleep();
});

test("a proposal: resolved values replace what was said; a closed list rejects, an open one passes the words through", async () => {
  const vocabulary = { fields: { country, plan: { oneOf: [{ const: "pro", title: "Pro" }] } } };
  const out = await resolveProposal({ country: "america", plan: "Enterprise", note: "hello" }, vocabulary);
  assert.deepEqual(out.proposal, { country: "us", plan: "Enterprise", note: "hello" });
  assert.deepEqual([out.words, out.rejected, out.by], [{ country: "United States" }, [], { country: "alias", plan: "none" }]);
  const closed = await resolveProposal({ country: "Japan" }, vocabulary);
  assert.deepEqual([closed.proposal, closed.rejected], [{}, ["country"]]);
});

test("lifecycle: cold until used, one load shared by everyone waiting, warm while used, dormant after idle, and awake again on the next use", async () => {
  const c = clock(), seen = []; let loads = 0, unloads = 0, release;
  const slow = { id: "engine.test.v1", claims: [], load: () => new Promise((done) => { loads += 1; release = () => done({ score: () => [1], unload: () => { unloads += 1; } }); }) };
  const engine = run(slow, { idle_ms: 1000, ...c, onState: (s) => seen.push(s) });
  assert.deepEqual([engine.state, loads], ["cold", 0]);
  const a = engine.use((m) => m.score()), b = engine.use((m) => m.score());
  await Promise.resolve();
  assert.deepEqual([engine.state, loads], ["warming", 1]); // two callers, one load
  release(); await Promise.all([a, b]);
  assert.deepEqual([engine.state, engine.stats.uses], ["warm", 2]);
  await c.advance(999); assert.equal(engine.state, "warm");
  await engine.use((m) => m.score());            // used again: the idle clock starts over
  await c.advance(999); assert.equal(engine.state, "warm");
  await c.advance(1);   assert.deepEqual([engine.state, unloads], ["dormant", 1]);
  const again = engine.use((m) => m.score()); await Promise.resolve(); release(); await again;
  assert.deepEqual([engine.state, loads, engine.stats.loads], ["warm", 2, 2]);
  assert.deepEqual(seen, ["warming", "warm", "dormant", "warming", "warm"]);
  assert.ok(seen.every((s) => ENGINE_STATES.includes(s)));
});

test("lifecycle: it never sleeps under a request in flight, and a failed load leaves it usable", async () => {
  const c = clock(); let finish, fail = true;
  const engine = run({ id: "e", load: async () => { if (fail) throw new Error("no weights"); return { score: () => [1] }; } }, { idle_ms: 10, ...c });
  await assert.rejects(engine.use((m) => m.score()), /no weights/);
  assert.deepEqual([engine.state, engine.stats.failed_loads], ["cold", 1]);
  fail = false;
  const long = engine.use(() => new Promise((done) => { finish = done; }));
  await Promise.resolve(); await Promise.resolve();
  await c.advance(1000);
  assert.equal(engine.state, "warm");            // idle time passed, but a request is still running
  assert.equal(await engine.sleep(), false);
  finish(); await long;
  await c.advance(10);
  assert.equal(engine.state, "dormant");
});

test("engines are asked in order, each with its own thresholds, and the answer names the one that gave it", async () => {
  const engines = [run(ngram), run(edits)];
  const by = async (said) => { const r = await resolve(said, country, { engines }); return [r.value, r.engine ?? r.by]; };
  assert.deepEqual(await by("Canda"), ["ca", "engine.ngram.v1"]);
  assert.equal(engines[1].state, "cold");                         // the first engine answered: the second was never woken
  assert.deepEqual(await by("Austira"), ["at", "engine.edits.v1"]); // two letters swapped: the n-gram engine cannot call it
  assert.deepEqual(await by("Austr"), [null, "none"]);
  assert.deepEqual(await by("AMERICA"), ["us", "alias"]);              // code answered: no engine asked
  assert.deepEqual(await by("xy"), [null, "none"]);               // too short to be a misspelling of anything
  for (const e of engines) await e.sleep();
});

test("the reasoning engine never sees a fragment: under three letters, or the start of two values' words", () => {
  const candidates = ["austria", "australia", "in progress", "on hold"], values = ["at", "au", "in_progress", "on_hold"];
  assert.deepEqual(["in", "on", "austr", "aus", "austri", "down under", "eu"].map((said) => isFragment(said, candidates, values)), [true, true, true, true, false, false, true]);
});

test("the server: scores over HTTP, keeps the lifecycle, needs the token, refuses bad requests, and never echoes what was said", async () => {
  const seen = [], up = await serve(ngram, { token: "t0ken", idle_ms: 50, onState: (s) => seen.push(s) }), url = `http://127.0.0.1:${up.port}`;
  try {
    const post = (body, token = "t0ken", raw) => fetch(`${url}/score`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: raw ?? JSON.stringify(body) });
    assert.equal((await fetch(`${url}/state`)).status, 401);
    assert.equal((await post({ said: "x", candidates: ["y"] }, "wrong")).status, 401);
    const state = await (await fetch(`${url}/state`, { headers: { Authorization: "Bearer t0ken" } })).json();
    assert.deepEqual([state.engine, state.state, state.stats.loads], ["engine.ngram.v1", "cold", 0]);
    for (const bad of [{}, { said: 1, candidates: ["a"] }, { said: "a", candidates: [] }, { said: "a", candidates: ["b"], values: [0, 1] }, { said: "a", candidates: new Array(201).fill("b") }]) assert.equal((await post(bad)).status, 400);
    assert.equal((await post(null, "t0ken", "{not json")).status, 400);
    assert.equal((await post(null, "t0ken", JSON.stringify({ said: "a", candidates: ["b".repeat(70000)] }))).status, 413);
    const res = await post({ said: "canda", candidates: ["canada", "austria"] }), text = await res.text(), out = JSON.parse(text);
    assert.ok(out.scores[0] > out.scores[1] && out.state === "warm" && !text.includes("canda"));
    // the same engine, reached through the remote client and the usual resolver
    const far = run(remote({ url, token: "t0ken", claims: ["typo"] }));
    assert.deepEqual([(await resolve("Canda", country, { engine: far })).value, far.state], ["ca", "warm"]);
    await new Promise((done) => setTimeout(done, 120));
    assert.deepEqual([up.engine.state, seen], ["dormant", ["warming", "warm", "dormant"]]);
    assert.equal((await resolve("Germny", { oneOf: [{ const: "de", title: "Germany" }, { const: "fr", title: "France" }] }, { engine: far })).value, "de"); // asleep, then awake again on the next request
    assert.equal(up.engine.stats.loads, 2);
    await far.sleep();
  } finally { await up.close(); }
  await assert.rejects(async () => serve(ngram, { host: "0.0.0.0", token: "" }), /without MCPL_RESOLVE_TOKEN/);
});

test("the example sets are well formed; on held-out examples the native engines meet the floor on what they claim, with no wrong value", async () => {
  const sets = new URL("./eval/sets/", import.meta.url); const splits = {};
  for (const set of readdirSync(sets)) {
    const voc = JSON.parse(readFileSync(new URL(`${set}/vocabulary.json`, sets))), values = voc.fields.value.oneOf.map((e) => e.const), file = JSON.parse(readFileSync(new URL(`${set}/examples.json`, sets)));
    assert.ok(["dev", "held-out"].includes(file.split), `${set}: split`); splits[file.split] = (splits[file.split] ?? 0) + 1;
    for (const ex of file.examples) {
      assert.ok(EXAMPLE_KINDS.includes(ex.kind), `${set}: kind ${ex.kind}`);
      assert.ok(ex.want === null ? ex.kind === "none" : values.includes(ex.want), `${set}: "${ex.say}" wants ${ex.want}`);
    }
  }
  assert.deepEqual(splits, { dev: 4, "held-out": 4 });
  for (const split of ["dev", "held-out"]) {
    const out = await measure(NATIVE, { split });
    assert.ok(out.claimed.accuracy >= DEFAULTS.resolve.min_accuracy, `${split}: claimed accuracy ${out.claimed.accuracy}`);
    assert.equal(out.all.wrong, 0, `${split}: a wrong value`); // a missed answer asks the person; a wrong one fills a form with something nobody asked for
    assert.equal(out.kinds.meaning.right, 0); // stated plainly: no native engine knows meaning. A test that starts failing here is good news.
  }
});
