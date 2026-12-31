// MCPL diagnostics. Gathers what every check in this repository says into one data file, and packs a page that shows it.
//   node tools/diagnostics/build.mjs           run the checks, write tools/diagnostics/out/site/
// Everything on the page comes from the checks themselves: nothing is typed in. The site folder is self-contained
// (the page, its data, the ui modules it imports), so it can be opened from any static server or published as is.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { STATES, lint, rows as abilityRows } from "../abilities.mjs";
import { runArea } from "../harness/run.mjs";
import { COUNTER, tokens } from "../tokens/counter.mjs";
import { surfaces } from "../tokens/count.mjs";
import { NATIVE, measure } from "../../extensions/resolve/eval/run.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const json = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const sh = (cmd, args) => { try { return { ok: true, out: execFileSync(cmd, args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim() }; } catch (e) { return { ok: false, out: `${e.stdout ?? ""}${e.stderr ?? ""}`.trim() }; } };

// An area is any folder under extensions/ that has a harness adapter. Its cases are found by the runner, at any depth.
export const areaFolders = () => readdirSync(join(ROOT, "extensions")).filter((d) => existsSync(join(ROOT, "extensions", d, "harness.mjs"))).sort();

export async function gather() {
  const areas = [];
  for (const folder of areaFolders()) {
    const dir = join(ROOT, "extensions", folder), { results, summary, variantIds } = await runArea(dir, { mode: "check" });
    const { area } = await import(join(dir, "harness.mjs"));
    areas.push({ id: area.id, title: area.title, folder: `extensions/${folder}`, variants: variantIds, total: summary.total, passed: summary.passed, count: summary.cases,
      cases: results.map((r) => ({ id: r.case, name: r.name.replace(/^\d+\s+/, ""), folder: `extensions/${folder}/${r.path}`, about: readFileSync(join(dir, r.path, "README.md"), "utf8").split("\n").slice(2).join(" ").trim(),
        passed: r.passed, problems: r.problems, skipped: r.skipped ?? {}, setups: r.setups })) });
  }
  const layout = await lint(), rows = abilityRows(layout.abilities);
  const { ceilings } = json("tools/tokens/budget.json");
  const budget = surfaces().map((s) => ({ name: s.name, what: s.what, tokens: tokens(s.text), ceiling: ceilings[s.name] ?? null }));
  const contract = sh("python3", ["tools/contract.py", "--check"]);
  const git = sh("git", ["log", "-1", "--format=%h|%cI|%s"]).out.split("|");
  const cases = areas.reduce((n, a) => n + a.count, 0), passing = areas.reduce((n, a) => n + a.passed, 0);
  const proven = rows.filter((r) => r.state === "proven").length, broken = rows.filter((r) => r.state === "broken").length, none = rows.filter((r) => r.state === "none").length;
  const over = budget.filter((b) => b.ceiling === null || b.tokens > b.ceiling).length;
  const words = await measure(NATIVE, { split: "held-out" }), pct = (x) => `${Math.round(x * 100)}%`;
  return {
    schema: 1, generated: new Date().toISOString(), counter: COUNTER, commit: { sha: git[0] ?? "", date: git[1] ?? "", subject: git.slice(2).join("|") },
    // The five things a person looks at first. `tone` is a meaning (good, warn, bad, info); the page maps it to a mark and a colour.
    checks: [
      { id: "cases", label: "Guide runs", value: `${passing} of ${cases}`, tone: passing === cases ? "good" : "bad", plain: passing === cases ? "Every scripted run of a guide did exactly what it must." : `${cases - passing} scripted run(s) did not do what they must.` },
      { id: "coverage", label: "Abilities proven", value: `${proven} of ${rows.length}`, tone: broken || layout.problems.length ? "bad" : "info", plain: layout.problems.length ? `${layout.problems.length} ability folder(s) break the layout.` : broken ? `${broken} abilit${broken > 1 ? "ies are" : "y is"} handled wrongly.` : `${none} abilities a guide may need are not built yet.` },
      { id: "tokens", label: "Token budget", value: `${budget.length - over} of ${budget.length}`, tone: over ? "bad" : "good", plain: over ? `${over} text(s) a model reads grew past their limit.` : "Every text a model reads is within its limit." },
      { id: "contract", label: "Shared words", value: contract.ok ? "In sync" : "Drifted", tone: contract.ok ? "good" : "bad", plain: contract.ok ? "Every copy of every shared word and default agrees." : contract.out.split("\n")[0] },
      { id: "resolve", label: "Words resolved", value: `${words.claimed.right} of ${words.claimed.n}`, tone: !words.is_passing || words.all.wrong ? "bad" : "good",
        plain: words.all.wrong ? `${words.all.wrong} hand-written example(s) resolved to the wrong value.` : `${pct(words.claimed.accuracy)} of held-out, hand-written examples that spelling can settle; floor ${pct(words.floor)}. ${words.kinds.meaning.n} more need meaning, and ${words.kinds.meaning.right} of those resolve: no model engine meets the floor yet.` },
    ],
    resolve: words, areas, abilities: { states: STATES, groups: layout.groups, roles: layout.roles, rows, problems: layout.problems }, budget,
    not_measured: ["Whether a model finishes a task more often with MCPL than without. No model is run by these checks.", "Any real person using a guide. Every run here is scripted.", "Token counts for any model family other than the one counter named on this page."],
  };
}

export function pack(data, out = join(ROOT, "tools/diagnostics/out/site")) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, "ui"), { recursive: true });
  cpSync(join(ROOT, "tools/diagnostics/page.html"), join(out, "index.html"));
  for (const f of ["ui.js", "export.js"]) cpSync(join(ROOT, "extensions/ui", f), join(out, "ui", f));
  writeFileSync(join(out, "data.json"), `${JSON.stringify(data)}\n`);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = await gather(), out = pack(data);
  for (const c of data.checks) console.log(`${c.tone.padEnd(5)} ${c.label}: ${c.value}. ${c.plain}`);
  console.log(`\nSite: ${out} (index.html, data.json, ui/)`);
}
