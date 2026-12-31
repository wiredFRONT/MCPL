// MCPL. Measure a resolver engine against labelled examples, and fail the build when it falls below the contract's floor.
//   node extensions/resolve/eval/run.mjs                 measure the native engines, print the table
//   node extensions/resolve/eval/run.mjs --check         also exit 1 below defaults.resolve.min_accuracy
//   node extensions/resolve/eval/run.mjs --engine <path> measure another engine (a module exporting `engine`)
//   node extensions/resolve/eval/run.mjs --split dev|held-out   only those sets
//   node extensions/resolve/eval/run.mjs --json          print the result as JSON
// Three numbers, because one hides too much:
//   right    the value a careful person would pick, or correctly none
//   wrong    a value, and not the right one. This is the costly kind: something lands in a form that nobody asked for.
//   missed   none, when a value was wanted. The person is asked instead. Cheap.
// The floor applies to the kinds of example the engine claims. Every kind is still measured and shown.
import { readdirSync, readFileSync } from "node:fs";
import { DEFAULTS, EXAMPLE_KINDS } from "../../contract/contract.js";
import { engine as edits } from "../engines/edits/engine.js";
import { engine as ngram } from "../engines/ngram/engine.js";
import { run } from "../lib/engine.js";
import { resolve } from "../lib/resolver.js";
import { index } from "../lib/vocabulary.js";

// The engines that need no weights, in the order they are asked. What every installation has.
export const NATIVE = [ngram, edits];
const here = new URL("./sets/", import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, here), "utf8"));

// `specs` is one engine or several, tried in order: the first that gives a value answers. `split` picks the sets: "dev"
// (thresholds may be chosen on these), "held-out" (they may not), or absent for both.
export async function measure(specs, { settings = DEFAULTS.resolve, split } = {}) {
  const list = [specs].flat(), engines = list.map((spec) => ({ spec, running: run(spec, { idle_ms: settings.idle_ms }) })), rows = [];
  const spec = { id: list.map((s) => s.id).join(" + "), claims: [...new Set(list.flatMap((s) => s.claims))] };
  for (const set of readdirSync(here).sort()) {
    const field = read(`${set}/vocabulary.json`).fields.value, voc = index(field), file = read(`${set}/examples.json`);
    if (split && file.split !== split) continue;
    for (const ex of file.examples) {
      if (!EXAMPLE_KINDS.includes(ex.kind)) throw new Error(`${set}: unknown kind "${ex.kind}"`);
      const got = await resolve(ex.say, field, { engines: engines.map((e) => e.running), settings, voc });
      if (got.engine) got.by = got.engine;
      rows.push({ set, ...ex, got: got.value, by: got.by, outcome: got.value === ex.want ? "right" : got.value === null ? "missed" : "wrong" });
    }
  }
  for (const e of engines) await e.running.sleep();
  const tally = (list) => ({ n: list.length, right: list.filter((r) => r.outcome === "right").length, wrong: list.filter((r) => r.outcome === "wrong").length, missed: list.filter((r) => r.outcome === "missed").length });
  const share = (t) => ({ ...t, accuracy: t.n ? t.right / t.n : 0 });
  const claimed = rows.filter((r) => spec.claims.includes(r.kind));
  return { engine: spec.id, split: split ?? "all", claims: spec.claims, floor: settings.min_accuracy, claimed: share(tally(claimed)), all: share(tally(rows)),
           kinds: Object.fromEntries(EXAMPLE_KINDS.map((k) => [k, share(tally(rows.filter((r) => r.kind === k)))])),
           by: Object.fromEntries([...new Set(rows.map((r) => r.by))].map((b) => [b, rows.filter((r) => r.by === b).length])),
           not_right: rows.filter((r) => r.outcome !== "right").map(({ set, say, want, got, kind, outcome }) => ({ set, say, want, got, kind, outcome })),
           is_passing: share(tally(claimed)).accuracy >= settings.min_accuracy };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
  // --engine takes one path or several separated by commas, tried in that order.
  const paths = arg("--engine")?.split(",") ?? [];
  const specs = paths.length ? await Promise.all(paths.map(async (p) => (await import(new URL(p, `file://${process.cwd()}/`))).engine)) : NATIVE;
  const out = await measure(specs, { split: arg("--split") ?? undefined });
  if (process.argv.includes("--json")) console.log(JSON.stringify(out, null, 2));
  else {
    const pct = (x) => `${(x * 100).toFixed(1)}%`, line = (name, t, mark = "") => console.log(`${name.padEnd(12)}${String(t.n).padStart(4)}  right ${String(t.right).padStart(3)}  wrong ${String(t.wrong).padStart(2)}  missed ${String(t.missed).padStart(2)}  ${pct(t.accuracy).padStart(6)} ${mark}`);
    console.log(`${out.engine}   split: ${out.split}   examples written by hand, not from real use\n`);
    for (const [kind, t] of Object.entries(out.kinds)) line(kind, t, out.claims.includes(kind) ? "" : "(not claimed by this engine)");
    console.log(""); line("claimed", out.claimed, `floor ${pct(out.floor)}: ${out.is_passing ? "met" : "NOT MET"}`); line("everything", out.all);
    console.log(`\nanswered by: ${Object.entries(out.by).map(([k, n]) => `${k} ${n}`).join(", ")}`);
    for (const r of out.not_right) console.log(`  ${r.outcome.padEnd(6)} ${r.set}: "${r.say}" wanted ${r.want ?? "none"}, got ${r.got ?? "none"}  [${r.kind}]`);
  }
  if (process.argv.includes("--check") && !out.is_passing) process.exit(1);
}
