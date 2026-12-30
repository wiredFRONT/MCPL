// MCPL. Where the fabric keeps its record: <project>/.ai/state/fabric/. Paths and outcomes only, never file contents.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join, relative, isAbsolute } from "node:path";

import { TYPE_PREFIX, modeFrom, parseLedger, summarize } from "./summary.mjs";
export { TYPE_PREFIX };
export const projectDir = (input = {}) => process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
export const stateDir = (project) => join(project, ".ai", "state", "fabric");

export function readStdin() {
  try { return JSON.parse(readFileSync(0, "utf8") || "{}"); } catch { return {}; }
}

// Full access is on only while mode.json says so and its end time has not passed.
export function mode(project, now = new Date()) {
  try { return modeFrom(JSON.parse(readFileSync(join(stateDir(project), "mode.json"), "utf8")), now); } catch { return modeFrom(null, now); }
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

const ledgerText = (project) => { try { return readFileSync(join(stateDir(project), "ledger.jsonl"), "utf8"); } catch { return ""; } };
export const readLedger = (project) => parseLedger(ledgerText(project)).events;

// The reading is done here; the summarizing is done in summary.mjs, the same code the in-app panel uses.
export function summary(project, now = new Date()) {
  const { events, skipped } = parseLedger(ledgerText(project));
  return summarize(events, mode(project, now), skipped);
}
