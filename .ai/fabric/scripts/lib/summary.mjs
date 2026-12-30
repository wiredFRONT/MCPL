// MCPL Fabric. The one summarizer. Pure: no file, clock or process access, so the terminal tool,
// the browser view and the in-app panel all read the record through this file and cannot disagree.
export const TYPE_PREFIX = "io.github.wiredfront.mcpl.fabric.";

// One CloudEvent per line. A line that is not valid JSON is skipped and counted, never guessed at.
export function parseLedger(text) {
  const events = []; let skipped = 0;
  for (const line of String(text ?? "").split("\n")) {
    if (!line.trim()) continue;
    try { const e = JSON.parse(line); if (e && typeof e.type === "string" && e.type.startsWith(TYPE_PREFIX)) events.push(e); else skipped++; } catch { skipped++; }
  }
  return { events, skipped };
}

// Full access is on only while the stored mode says so and its end time has not passed.
export function modeFrom(stored, now = new Date()) {
  const m = stored ?? {};
  const on = m.full_access === true && typeof m.until === "string" && new Date(m.until) > now;
  return { full_access: on, until: on ? m.until : null };
}

// What a person wants to see: the mode, the rules loaded in the latest session, what was asked, what was touched.
export function summarize(events, mode, skipped = 0) {
  const name = (e) => e.type.slice(TYPE_PREFIX.length);
  const last = [...events].reverse().find((e) => e.session)?.session;
  const rules = new Map();
  for (const e of events) if (name(e) === "rule.loaded" && (!last || e.session === last)) rules.set(e.subject, { path: e.subject, scope: e.data?.memory_type, why: e.data?.load_reason, time: e.time });
  const touched = events.filter((e) => name(e) === "file.touched").slice(-40).reverse().map((e) => ({ path: e.subject, op: e.data?.op ?? "?", kind: e.data?.kind ?? null, full_access: !!e.data?.full_access, time: e.time }));
  const asked = events.filter((e) => name(e).startsWith("gate.")).slice(-20).reverse().map((e) => ({ target: e.subject, kind: e.data?.kind, result: name(e).slice(5), tool: e.data?.tool, time: e.time }));
  return { mode, session: last ?? null, rules: [...rules.values()], asked, touched, counts: { events: events.length, skipped } };
}

export const EMPTY = summarize([], modeFrom(null));

// Plain words for each recorded outcome and operation.
export const RESULT_WORDS = { asked: "You were asked", "passed-full-access": "Not asked (full access was on)" };
export const KIND_WORDS = { rule: "standing rule", memory: "memory", constraint: "permission or constraint", fabric: "this tool's own switches" };
export const clock = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(11, 16) + " UTC"; };

export function statusText(s) {
  const out = [s.mode.full_access ? `!! FULL ACCESS IS ON until ${s.mode.until}. Rule, memory and constraint writes are NOT being asked about.` : "Approval gate: ON. Rule, memory and constraint writes ask you first.", ""];
  out.push(`Rules in effect (${s.rules.length}):`, ...(s.rules.length ? s.rules.map((r) => `  ${r.path}  [${r.scope}, ${r.why}]`) : ["  none recorded yet"]), "");
  out.push(`Asked about (${s.asked.length} most recent):`, ...(s.asked.length ? s.asked.map((a) => `  ${a.time}  ${a.result}  ${a.kind}  ${a.target}`) : ["  nothing yet"]), "");
  out.push(`Files touched (${s.touched.length} most recent):`, ...(s.touched.length ? s.touched.map((t) => `  ${t.time}  ${t.op.padEnd(5)} ${t.path}${t.kind ? `  <${t.kind}>` : ""}${t.full_access ? "  (full access)" : ""}`) : ["  nothing yet"]));
  return out.join("\n");
}

// One card as text a person can paste anywhere. `card` is rules | asked | touched | all.
const cell = (v) => String(v ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
const table = (head, rows) => rows.length ? [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`)].join("\n") : "_Nothing recorded yet._";
export function toMarkdown(s, card = "all") {
  const parts = [];
  if (card === "all") parts.push(s.mode.full_access ? `**FULL ACCESS IS ON until ${s.mode.until}.** Rule, memory and constraint writes are not being asked about.` : "**Approval gate: on.** Rule, memory and constraint writes ask first.");
  if (card === "all" || card === "rules") parts.push(`### Rules in effect (${s.rules.length})`, table(["File", "Scope", "Why it loaded"], s.rules.map((r) => [r.path, r.scope, r.why])));
  if (card === "all" || card === "asked") parts.push(`### Asked about (${s.asked.length})`, table(["Time", "Outcome", "Kind", "Target"], s.asked.map((a) => [a.time, RESULT_WORDS[a.result] ?? a.result, KIND_WORDS[a.kind] ?? a.kind, a.target])));
  if (card === "all" || card === "touched") parts.push(`### Files the AI last touched (${s.touched.length})`, table(["Time", "Did", "File", "Note"], s.touched.map((t) => [t.time, t.op, t.path, [t.kind ? KIND_WORDS[t.kind] ?? t.kind : "", t.full_access ? "full access" : ""].filter(Boolean).join(", ")])));
  return parts.join("\n\n") + "\n";
}
