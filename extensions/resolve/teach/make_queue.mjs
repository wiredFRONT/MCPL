// MCPL. STAFF. Record what the resolver guesses for the held-out examples, so the teaching page has something to show
// with no model connected. Needs the reasoning engine: `npm ci` in ../engines/choose and MCPL_CHOOSE_MODEL.
//   node extensions/resolve/teach/make_queue.mjs
// The author's own answers (`want`) are NOT written: the person teaching decides.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { engine as choose } from "../engines/choose/engine.js";
import { NATIVE } from "../eval/run.mjs";
import { run } from "../lib/engine.js";
import { resolve } from "../lib/resolver.js";

const sets = new URL("../eval/sets/", import.meta.url), engines = [...NATIVE, choose].map((s) => run(s));
const fields = {}, items = [];
for (const set of readdirSync(sets).sort()) {
  const file = JSON.parse(readFileSync(new URL(`${set}/examples.json`, sets)));
  if (file.split !== "held-out") continue;
  const field = JSON.parse(readFileSync(new URL(`${set}/vocabulary.json`, sets))).fields.value;
  fields[set] = field;
  for (const ex of file.examples) {
    if (!ex.say.trim()) continue;
    const got = await resolve(ex.say, field, { engines });
    items.push({ action: "example", field: set, said: ex.say, guess: got.value, by: got.engine ?? got.by, ...(got.score === undefined ? {} : { score: got.score }) });
  }
}
for (const e of engines) await e.sleep();
// What a model answered comes first: that is where a person's judgement is needed. Then what nothing answered.
const rank = (i) => (i.by.startsWith("engine.choose") ? 0 : i.by === "none" ? 1 : 2);
items.sort((a, b) => rank(a) - rank(b));
const out = { schema: 1, about: "Recorded guesses for the held-out example sets. Hand-written examples, not real use.", recorded: new Date().toISOString().slice(0, 10), engines: engines.map((e) => e.id),
              vocabulary: { schema: 1, action: "example", fields }, items };
writeFileSync(new URL("./samples/queue.json", import.meta.url), `${JSON.stringify(out, null, 1)}\n`);
console.log(`${items.length} guesses recorded: ${items.filter((i) => rank(i) === 0).length} by the model, ${items.filter((i) => rank(i) === 1).length} with no guess, ${items.filter((i) => rank(i) === 2).length} by code or a native engine`);
process.exit(0);
