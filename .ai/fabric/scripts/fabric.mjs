#!/usr/bin/env node
// MCPL Fabric command line, for the person.
//   node .ai/fabric/scripts/fabric.mjs status                 what is in effect, as text
//   node .ai/fabric/scripts/fabric.mjs view [--port 8790]     open the views in a browser (this machine only)
//   node .ai/fabric/scripts/fabric.mjs full-access on [--minutes 60]
//   node .ai/fabric/scripts/fabric.mjs full-access off
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { mode, record, stateDir, summary } from "./lib/state.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const [cmd, sub, ...rest] = process.argv.slice(2);
const flag = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : fallback; };
const project = flag("project", process.env.CLAUDE_PROJECT_DIR || process.cwd());
const MAX_MINUTES = 240;

export function statusText(s) {
  const out = [s.mode.full_access ? `!! FULL ACCESS IS ON until ${s.mode.until}. Rule, memory and constraint writes are NOT being asked about.` : "Approval gate: ON. Rule, memory and constraint writes ask you first.", ""];
  out.push(`Rules in effect (${s.rules.length}):`, ...(s.rules.length ? s.rules.map((r) => `  ${r.path}  [${r.scope}, ${r.why}]`) : ["  none recorded yet"]), "");
  out.push(`Asked about (${s.asked.length} most recent):`, ...(s.asked.length ? s.asked.map((a) => `  ${a.time}  ${a.result}  ${a.kind}  ${a.target}`) : ["  nothing yet"]), "");
  out.push(`Files touched (${s.touched.length} most recent):`, ...(s.touched.length ? s.touched.map((t) => `  ${t.time}  ${t.op.padEnd(5)} ${t.path}${t.kind ? `  <${t.kind}>` : ""}${t.full_access ? "  (full access)" : ""}`) : ["  nothing yet"]));
  return out.join("\n");
}

async function fullAccess() {
  const dir = stateDir(project), file = join(dir, "mode.json");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  if (sub === "off") { writeFileSync(file, JSON.stringify({ full_access: false }, null, 2) + "\n"); record(project, "mode.full-access-off", "mode", {}, {}); return console.log("Full access is OFF. The approval gate is asking again."); }
  if (sub !== "on") return console.error("usage: fabric.mjs full-access on [--minutes 60] | off"), process.exit(2);
  // Only a person at a keyboard can turn this on. An AI's shell has no terminal to type into.
  if (!process.stdin.isTTY) return console.error("Refused: full access can only be turned on by a person typing in a terminal."), process.exit(1);
  const minutes = Math.min(MAX_MINUTES, Math.max(1, Number(flag("minutes", 60)) || 60));
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const typed = await rl.question(`EXPERIMENTAL. For ${minutes} minutes the AI can write rules, memory and constraints without asking you.\nEvery such write is still recorded. Type FULL ACCESS to turn it on: `);
  rl.close();
  if (typed.trim() !== "FULL ACCESS") return console.log("Not turned on.");
  const until = new Date(Date.now() + minutes * 60000).toISOString();
  writeFileSync(file, JSON.stringify({ full_access: true, until, enabled_at: new Date().toISOString() }, null, 2) + "\n");
  record(project, "mode.full-access-on", "mode", {}, { minutes });
  console.log(`!! FULL ACCESS IS ON until ${until}. Turn it off with: fabric.mjs full-access off`);
}

function view() {
  const port = Number(flag("port", 8790));
  createServer((req, res) => {
    const path = req.url.split("?")[0];
    if (path === "/state.json") { res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); return res.end(JSON.stringify(summary(project))); }
    if (path === "/" || path === "/index.html") { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }); return res.end(readFileSync(join(HERE, "..", "viewer", "index.html"))); }
    res.writeHead(404); res.end("not found");
  }).listen(port, "127.0.0.1", () => console.log(`MCPL Fabric views: http://127.0.0.1:${port}/  (project: ${project})`));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (cmd === "status") console.log(statusText(summary(project)));
  else if (cmd === "view") view();
  else if (cmd === "full-access") await fullAccess();
  else { console.error("usage: fabric.mjs status | view [--port N] | full-access on [--minutes N] | full-access off   [--project DIR]"); process.exit(2); }
}
