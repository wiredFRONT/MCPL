// MCPL. Where the fabric keeps its record: <project>/.ai/state/fabric/. Paths and outcomes only, never file contents.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join, relative, isAbsolute } from "node:path";

export const TYPE_PREFIX = "io.github.wiredfront.mcpl.fabric.";
export const projectDir = (input = {}) => process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
export const stateDir = (project) => join(project, ".ai", "state", "fabric");

export function readStdin() {
  try { return JSON.parse(readFileSync(0, "utf8") || "{}"); } catch { return {}; }
}

// Full access is on only while mode.json says so and its end time has not passed.
export function mode(project, now = new Date()) {
  try {
    const m = JSON.parse(readFileSync(join(stateDir(project), "mode.json"), "utf8"));
    const on = m.full_access === true && typeof m.until === "string" && new Date(m.until) > now;
    return { full_access: on, until: on ? m.until : null };
  } catch { return { full_access: false, until: null }; }
}

export const shortPath = (project, p) => { const s = String(p ?? ""); const r = isAbsolute(s) ? relative(project, s) : s; return (r.startsWith("..") ? s : r).replace(/\\/g, "/"); };

// One CloudEvent per line (specversion 1.0), the same envelope the rest of MCPL uses.
export function record(project, event, subject, input, data) {
  const dir = stateDir(project);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const line = { specversion: "1.0", id: randomUUID(), source: "/mcpl/fabric", type: TYPE_PREFIX + event, time: new Date().toISOString(),
                 subject: subject || "unknown", datacontenttype: "application/json", environment: "dev", audience: "staff",
                 ...(input.session_id ? { session: String(input.session_id).slice(0, 64) } : {}), data: { schema: 1, ...data } };
  appendFileSync(join(dir, "ledger.jsonl"), JSON.stringify(line) + "\n");
  return line;
}

export function readLedger(project) {
  try { return readFileSync(join(stateDir(project), "ledger.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); }
  catch { return []; }
}

// What a person wants to see: the mode, the rules loaded in the latest session, what was asked, what was touched.
export function summary(project, now = new Date()) {
  const events = readLedger(project), name = (e) => e.type.slice(TYPE_PREFIX.length);
  const last = [...events].reverse().find((e) => e.session)?.session;
  const rules = new Map();
  for (const e of events) if (name(e) === "rule.loaded" && (!last || e.session === last)) rules.set(e.subject, { path: e.subject, scope: e.data.memory_type, why: e.data.load_reason, time: e.time });
  const touched = events.filter((e) => name(e) === "file.touched").slice(-40).reverse().map((e) => ({ path: e.subject, op: e.data.op, kind: e.data.kind ?? null, full_access: !!e.data.full_access, time: e.time }));
  const asked = events.filter((e) => name(e).startsWith("gate.")).slice(-20).reverse().map((e) => ({ target: e.subject, kind: e.data.kind, result: name(e).slice(5), tool: e.data.tool, time: e.time }));
  return { mode: mode(project, now), session: last ?? null, rules: [...rules.values()], asked, touched, counts: { events: events.length } };
}
