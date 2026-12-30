// MCPL token budget. Every text MCPL puts in front of a model is a "surface". Each is produced here from the
// repository's own files, never typed by hand, counted, and compared with a recorded ceiling.
//
//   node tools/tokens/count.mjs            print the table
//   node tools/tokens/count.mjs --check    fail if a surface is over its ceiling, or a surface has no ceiling
//   node tools/tokens/count.mjs --write    record today's counts as the new ceilings (a person decides to run this)
//
// The counter is o200k_base (the published encoding of OpenAI's GPT-4o family), run offline. It is exact for that
// family only. Other models tokenize differently, so read the numbers as a consistent ruler for comparing two
// forms of the same text, not as a bill. counters.mjs is where a second counter is added.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { encode } from "gpt-tokenizer/encoding/o200k_base";

const ROOT = new URL("../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");
const json = (p) => JSON.parse(read(p));
export const tokens = (text) => encode(text).length;
const min = (v) => JSON.stringify(v);

// --- alternative forms of the guided-entry report, to compare. "current" is what collect.js returns today. ---
export const REPORT_FORMS = {
  current: (lines) => min(lines),
  pretty: (lines) => JSON.stringify(lines, null, 2),
  // One key per outcome; a field name is written once and no word is repeated per field.
  grouped: (lines) => {
    const out = {};
    for (const l of lines) {
      if (l.status === "skipped") ((out.skipped ??= {})[l.skipped_by] ??= []).push(l.field);
      else if ("value" in l) (out[l.status] ??= {})[l.field] = l.value;
      else (out[l.status] ??= []).push(l.field);
    }
    return min(out);
  },
  // One line per field, no JSON punctuation.
  lines: (lines) => lines.map((l) => [l.field, l.status === "skipped" ? `skipped:${l.skipped_by}` : l.status, "value" in l ? JSON.stringify(l.value) : ""].join(" ").trim()).join("\n"),
};

export function surfaces() {
  const list = [];
  const add = (name, what, text) => list.push({ name, what, text });
  const action = json("examples/firewall/create_access_rule.action.json");
  add("tool.create_access_rule", "The tool definition a server lists for one action (the `tool` half of the action entry; the `mcpl` half stays on the server)", min(action.tool));
  add("tool.create_access_rule.description", "That tool's description alone", action.tool.description);
  const decisions = JSON.parse(execFileSync("python3", [fileURLToPath(new URL("./surfaces.py", import.meta.url))], { cwd: fileURLToPath(ROOT), encoding: "utf8" }));
  for (const [name, d] of Object.entries(decisions)) add(`decision.${name}`, "What the model reads back after proposing: the outcome and the message", min(d));
  const dir = "extensions/kit/conformance/cases/";
  for (const f of readdirSync(new URL(dir, ROOT)).filter((x) => x.endsWith(".json")).sort()) {
    const c = json(dir + f);
    add(`report.${f.slice(0, 2)}`, `Guided-entry report: ${c.name.slice(3)}`, REPORT_FORMS.current(c.expect.report));
  }
  for (const p of ["extensions/fields/samples/connect-store.guide.json", "extensions/kit/example.guide.json"]) {
    const g = json(p);
    add(`guide-offer.${g.id}`, "What a model needs to choose a guide: its id, action and title. The steps are never sent to a model", min({ id: g.id, action: g.action, title: g.title }));
    add(`guide-full.${g.id}`, "The whole guide file. Counted to show what is saved by not sending it", min(g));
  }
  const skill = read(".ai/fabric/skills/status/SKILL.md"), head = skill.split("---")[1];
  add("fabric.skill.header", "Fabric status skill: the name and description a host keeps in context for the whole session", head.trim());
  add("fabric.skill.body", "Fabric status skill: the body, loaded only when the skill is used", skill.split("---").slice(2).join("---").trim());
  return list;
}

const BUDGET = new URL("./budget.json", import.meta.url);
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2], rows = surfaces().map((s) => ({ ...s, tokens: tokens(s.text), chars: s.text.length }));
  if (mode === "--write") {
    writeFileSync(BUDGET, JSON.stringify({ counter: "o200k_base (gpt-tokenizer 4.1.2)", note: "Ceilings. A surface may shrink freely. To let one grow, a person runs --write and the change is reviewed.", ceilings: Object.fromEntries(rows.map((r) => [r.name, r.tokens])) }, null, 2) + "\n");
  }
  const { ceilings } = JSON.parse(readFileSync(BUDGET, "utf8"));
  let failed = 0;
  console.log("tokens  ceiling  chars  surface");
  for (const r of rows) {
    const cap = ceilings[r.name], bad = cap === undefined ? "NO CEILING" : r.tokens > cap ? `OVER by ${r.tokens - cap}` : "";
    if (bad) failed += 1;
    console.log(`${String(r.tokens).padStart(6)}  ${String(cap ?? "-").padStart(7)}  ${String(r.chars).padStart(5)}  ${r.name}${bad ? `   <-- ${bad}` : ""}`);
  }
  for (const name of Object.keys(ceilings)) if (!rows.some((r) => r.name === name)) { console.log(`     -        -      -  ${name}   <-- ceiling for a surface that no longer exists`); failed += 1; }
  if (mode === "--forms") {
    console.log("\nReport forms, same content, tokens:");
    const dir = "extensions/kit/conformance/cases/";
    const sets = readdirSync(new URL(dir, ROOT)).filter((x) => x.endsWith(".json")).sort().map((f) => [f.slice(0, 2), json(dir + f).expect.report]);
    sets.push(["7-field demo", [["store_name", "confirmed", "Harbor Lane Candles"], ["support_email", "confirmed", "help@harborlane.example"], ["plan", "changed", "growth"], ["weekly_summary", "confirmed", true], ["api_key", "entered"], ["account_password", "entered"], ["code", "skipped", null, "person"]].map(([field, status, value, by]) => ({ field, status, ...(by ? { skipped_by: by } : value !== undefined ? { value } : {}) }))]);
    console.log(`${"case".padEnd(14)}${Object.keys(REPORT_FORMS).map((k) => k.padStart(9)).join("")}`);
    for (const [name, lines] of sets) console.log(`${name.padEnd(14)}${Object.values(REPORT_FORMS).map((f) => String(tokens(f(lines))).padStart(9)).join("")}`);
  }
  if (mode === "--check" && failed) { console.error(`\n${failed} surface(s) over budget or unbudgeted.`); process.exit(1); }
}
