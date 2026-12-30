// MCPL harness. One runner for every area that follows the golden layout:
//
//   <area>/
//     harness.mjs               the area's adapter: export const area = { id, title, variants, run(), context() }
//     cases/<case-id>/
//       case.json               inputs, and what must come out
//       README.md               what this case proves
//       variants/<form-id>.txt  golden: the exact text of each variant for this case (committed)
//       out/                    generated, git-ignored: result.json, card.svg
//     out/                      generated, git-ignored: summary.json, summary.svg
//
//   node tools/harness/run.mjs extensions/kit            run, write out/, print a table
//   node tools/harness/run.mjs extensions/kit --check    also fail on a problem or a golden that differs
//   node tools/harness/run.mjs extensions/kit --write    record the goldens (a person decides to run this)
//
// Every case runs under every setup in setups.json, and every variant is measured in each. Nothing here knows what
// an area does: it only walks folders, calls the adapter, compares goldens, counts tokens and draws cards.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { COUNTER, tokens } from "../tokens/counter.mjs";
import { card } from "./card.mjs";

const { setups } = JSON.parse(readFileSync(new URL("./setups.json", import.meta.url), "utf8"));
// Every folder under an area that holds a case.json is a case, at any depth. Its id is its path with the "cases" and
// "abilities" folder names left out: abilities/choose/select/cases/confirmed -> choose/select/confirmed.
export function findCases(dir, at = "") {
  const out = [];
  for (const name of readdirSync(join(dir, at)).sort()) {
    if (["out", "variants", "node_modules", "lib", "parts", "samples"].includes(name) || !statSync(join(dir, at, name)).isDirectory()) continue;
    const here = at ? `${at}/${name}` : name;
    if (existsSync(join(dir, here, "case.json"))) out.push({ id: here.split("/").filter((p) => p !== "cases" && p !== "abilities").join("/"), home: join(dir, here) });
    else out.push(...findCases(dir, here));
  }
  return out;
}
const shown = (path) => relative(process.cwd(), path) || ".";
const short = (id) => id.split(".").slice(1, -1).join(".") || id;

export async function runArea(dir, { mode = "run", impl } = {}) {
  const { area } = await import(pathToFileURL(join(dir, "harness.mjs")));
  const variantIds = Object.keys(area.variants), results = [];
  await area.start?.(); // an area that needs a browser opens it once for all its cases
  try {
  for (const { id, home } of findCases(dir)) {
    const c = JSON.parse(readFileSync(join(home, "case.json"), "utf8"));
    const result = { area: area.id, case: id, path: relative(dir, home), name: c.name, counter: COUNTER, problems: [], setups: {} };
    if (!existsSync(join(home, "README.md"))) result.problems.push("the case folder has no README.md saying what it proves");
    for (const [setupId, setup] of Object.entries(setups)) {
      let ran;
      try { ran = await area.run(c, setup, impl, home); } catch (error) { result.problems.push(`${setupId}: ${error.message}`); continue; }
      if (ran.skipped) { (result.skipped ??= {})[setupId] = ran.skipped; continue; } // the adapter says this setup does not apply to it
      if (setup.check) result.problems.push(...ran.problems); else result.problems.push(...ran.problems.map((p) => `${setupId}: ${p}`));
      const row = { what: setup.what, facts: ran.facts, variants: {}, arms: {} };
      for (const v of variantIds) {
        const text = area.variants[v].write(ran.output);
        row.variants[v] = { tokens: tokens(text), chars: text.length };
        // A variant must give back what went in. Order may differ only where the variant says it does not keep it.
        const norm = (lines) => JSON.stringify(area.variants[v].keepsOrder ? lines : [...lines].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))));
        if (norm(area.variants[v].back(text)) !== norm(ran.output)) result.problems.push(`${setupId}: variant ${v} loses information`);
        if (setup.check) {
          const golden = join(home, "variants", `${v}.txt`);
          if (mode === "write") { mkdirSync(join(home, "variants"), { recursive: true }); writeFileSync(golden, `${text}\n`); }
          else if (!existsSync(golden)) result.problems.push(`no golden for variant ${v}: run with --write and review it`);
          else if (readFileSync(golden, "utf8") !== `${text}\n`) result.problems.push(`variant ${v} no longer matches its golden (${shown(golden)})`);
        }
        const ctx = area.context(c, setup, ran.output, v, home);
        row.arms[v] = { with_mcpl: tokens(ctx.with_mcpl), without_mcpl: tokens(ctx.without_mcpl) };
      }
      result.setups[setupId] = row;
    }
    result.passed = result.problems.length === 0;
    mkdirSync(join(home, "out"), { recursive: true });
    writeFileSync(join(home, "out", "result.json"), `${JSON.stringify(result, null, 2)}\n`);
    const done = Object.keys(result.setups);
    if (done.length) {
      const first = result.setups[done[0]].variants, [a, b] = variantIds, saved = b ? Math.round((1 - first[b].tokens / first[a].tokens) * 100) : 0;
      writeFileSync(join(home, "out", "card.svg"), card({
        title: c.name.replace(/^\d+\s+/, ""), subtitle: `MCPL · ${area.title} · ${id}`, passed: result.passed, problems: result.problems.length,
        headline: b ? `${short(b)} form: ${saved}% fewer tokens than ${short(a)}, nothing lost` : `${first[a].tokens} tokens`,
        series: variantIds.map(short), unit: `${area.what} (${COUNTER.split(" ")[0]})`,
        groups: done.map((s) => ({ label: `${s}: ${result.setups[s].facts.fields} fields`, bars: variantIds.map((v) => ({ name: short(v), value: result.setups[s].variants[v].tokens })) })),
        footer: `Generated from ${shown(home)}/case.json by tools/harness. Counts use one tokenizer family: they compare forms, they are not a bill.` }));
    }
    results.push(result);
  }
  } finally { await area.stop?.(); }
  // The area's summary: totals across cases, per setup and variant, and the two arms.
  const total = {};
  for (const r of results) for (const [s, row] of Object.entries(r.setups)) for (const v of variantIds) {
    const t = ((total[s] ??= {})[v] ??= { tokens: 0, with_mcpl: 0, without_mcpl: 0 });
    t.tokens += row.variants[v].tokens; t.with_mcpl += row.arms[v].with_mcpl; t.without_mcpl += row.arms[v].without_mcpl;
  }
  const summary = { area: area.id, counter: COUNTER, cases: results.length, passed: results.filter((r) => r.passed).length, total,
    not_run: ["Task success with and without MCPL: needs a model and a key. Only the size of what a model must read is compared."] };
  mkdirSync(join(dir, "out"), { recursive: true });
  writeFileSync(join(dir, "out", "summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
  const [v0] = variantIds, sets = Object.keys(total);
  if (sets.length) writeFileSync(join(dir, "out", "summary.svg"), card({
    title: `What a model reads: with MCPL and without`, subtitle: `MCPL · ${area.title} · ${results.length} cases`, passed: summary.passed === summary.cases, problems: summary.cases - summary.passed,
    headline: `Context size only. "Without" is a lower bound: a bare form, no page around it.`,
    series: [`with MCPL (${short(v0)})`, ...(variantIds[1] ? [`with MCPL (${short(variantIds[1])})`] : []), "without: bare form HTML"], unit: `tokens a model must read (${COUNTER.split(" ")[0]})`,
    groups: sets.map((s) => ({ label: `${s} setup`, bars: [...variantIds.map((v) => ({ value: total[s][v].with_mcpl })), { value: total[s][v0].without_mcpl }] })),
    footer: `Not a run of any model. Whether a model finishes the task either way is not measured here. Generated by tools/harness from ${shown(dir)}/cases.` }));
  return { results, summary, variantIds };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const dir = process.argv[2], mode = process.argv.includes("--write") ? "write" : process.argv.includes("--check") ? "check" : "run";
  if (!dir) { console.error("usage: node tools/harness/run.mjs <area folder> [--check|--write]"); process.exit(2); }
  const { results, summary, variantIds } = await runArea(dir, { mode });
  for (const r of results) {
    console.log(`${r.passed ? "ok  " : "FAIL"} ${r.case}`);
    for (const p of r.problems) console.log(`       ${p}`);
    for (const [s, row] of Object.entries(r.setups)) console.log(`       ${s.padEnd(6)} ${String(row.facts.fields).padStart(3)} fields  ${variantIds.map((v) => `${v} ${String(row.variants[v].tokens).padStart(4)}`).join("   ")}   without MCPL ${String(row.arms[variantIds[0]].without_mcpl).padStart(4)}`);
  }
  console.log(`\n${summary.passed} of ${summary.cases} cases pass. Cards: out/card.svg in each case folder under ${dir}, and ${dir}/out/summary.svg`);
  if (mode === "check" && summary.passed !== summary.cases) process.exit(1);
}
