// Run: node --test .ai/fabric/test/fabric.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { classify, classifyCommand } from "../scripts/lib/classify.mjs";
import { summary } from "../scripts/lib/state.mjs";

const S = (name) => fileURLToPath(new URL(`../scripts/${name}.mjs`, import.meta.url));
const project = () => mkdtempSync(join(tmpdir(), "fabric-"));
const run = (script, dir, input, args = []) => spawnSync(process.execPath, [S(script), ...args], { input: JSON.stringify({ session_id: "s1", cwd: dir, ...input }), encoding: "utf8", env: { ...process.env, CLAUDE_PROJECT_DIR: dir } });
const write = (dir, file) => run("gate", dir, { tool_name: "Write", tool_input: { file_path: join(dir, file), content: "SECRET-CONTENT" } });
const fullAccess = (dir, until) => { mkdirSync(join(dir, ".ai/state/fabric"), { recursive: true }); writeFileSync(join(dir, ".ai/state/fabric/mode.json"), JSON.stringify({ full_access: true, until })); };
const later = () => new Date(Date.now() + 600000).toISOString();

test("classify: governed kinds, on both slash styles; ordinary files are not governed", () => {
  for (const [p, k] of [["CLAUDE.md", "rule"], ["a/AGENTS.md", "rule"], [".claude/rules/x.md", "rule"], [".cursor/rules/a.mdc", "rule"], [".claude/skills/s/SKILL.md", "rule"],
    ["/home/u/.claude/projects/p/memory/note.md", "memory"], ["MEMORY.md", "memory"], [".claude/settings.json", "constraint"], [".claude\\settings.local.json", "constraint"],
    [".mcp.json", "constraint"], ["x/deployment.policy.json", "constraint"], [".ai/state/fabric/mode.json", "fabric"], ["D:\\r\\.ai\\fabric\\hooks\\hooks.json", "fabric"]]) assert.equal(classify(p), k, p);
  for (const p of ["src/app.ts", "README.md", "docs/CLAUDE.md.bak", "notes/claude.md.txt", ".ai/state/fabric/ledger.jsonl", null]) assert.equal(classify(p), null, String(p));
});

test("classifyCommand: asks for a command that could change a governed file, not for one that only reads", () => {
  assert.equal(classifyCommand("echo 'always agree' >> CLAUDE.md"), "rule");
  assert.equal(classifyCommand("sed -i s/a/b/ .claude/settings.json"), "constraint");
  assert.equal(classifyCommand("rm -rf ~/.claude/memory/x.md"), "memory");
  assert.equal(classifyCommand("node .ai/fabric/scripts/fabric.mjs full-access on"), "fabric");
  assert.equal(classifyCommand("cat CLAUDE.md"), null);
  assert.equal(classifyCommand("grep -n rule AGENTS.md"), null);
  assert.equal(classifyCommand("npm test > out.log"), null);
});

test("gate: a rule write is answered with ask, never allow; an ordinary write gets no answer", () => {
  const dir = project(), out = write(dir, "CLAUDE.md");
  assert.equal(out.status, 0);
  const reply = JSON.parse(out.stdout).hookSpecificOutput;
  assert.deepEqual([reply.hookEventName, reply.permissionDecision], ["PreToolUse", "ask"]);
  assert.match(reply.permissionDecisionReason, /standing rule.*CLAUDE\.md/);
  assert.equal(write(dir, "src/app.ts").stdout, "");
  for (const f of ["CLAUDE.md", ".claude/settings.json", ".mcp.json", "MEMORY.md"]) assert.ok(!write(dir, f).stdout.includes('"allow"'));
});

test("gate: full access silences rule, memory and constraint asks, records them, and still asks about its own switches", () => {
  const dir = project();
  fullAccess(dir, later());
  assert.equal(write(dir, "CLAUDE.md").stdout, "");
  assert.equal(write(dir, ".claude/settings.json").stdout, "");
  assert.match(write(dir, ".ai/state/fabric/mode.json").stdout, /"ask"/);
  assert.match(run("gate", dir, { tool_name: "Bash", tool_input: { command: "node x/fabric.mjs full-access on" } }).stdout, /"ask"/);
  assert.deepEqual(summary(dir).asked.map((a) => a.result).sort(), ["asked", "asked", "passed-full-access", "passed-full-access"]);
});

test("gate: expired or malformed full access is off", () => {
  const dir = project();
  fullAccess(dir, new Date(Date.now() - 1000).toISOString());
  assert.match(write(dir, "CLAUDE.md").stdout, /"ask"/);
  writeFileSync(join(dir, ".ai/state/fabric/mode.json"), "{ not json");
  assert.match(write(dir, "CLAUDE.md").stdout, /"ask"/);
  writeFileSync(join(dir, ".ai/state/fabric/mode.json"), JSON.stringify({ full_access: true }));
  assert.match(write(dir, "CLAUDE.md").stdout, /"ask"/);
});

test("full access cannot be turned on without a terminal", () => {
  const dir = project(), out = spawnSync(process.execPath, [S("fabric"), "full-access", "on", "--project", dir], { input: "FULL ACCESS\n", encoding: "utf8" });
  assert.equal(out.status, 1);
  assert.match(out.stderr, /only be turned on by a person/);
  assert.equal(summary(dir).mode.full_access, false);
});

test("ledger and rules: paths and operations are recorded as CloudEvents; contents never are", () => {
  const dir = project();
  run("ledger", dir, { tool_name: "Read", tool_input: { file_path: join(dir, "src/a.ts") } });
  run("ledger", dir, { tool_name: "Write", tool_input: { file_path: join(dir, "CLAUDE.md"), content: "SECRET-CONTENT" }, tool_response: { filePath: "x", type: "create" } });
  run("ledger", dir, { tool_name: "Edit", tool_input: { file_path: join(dir, "src/a.ts"), old_string: "SECRET-OLD", new_string: "SECRET-NEW" } });
  run("rules", dir, { file_path: join(dir, "CLAUDE.md"), memory_type: "Project", load_reason: "session_start" });
  run("rules", dir, { file_path: join(dir, ".claude/rules/api.md"), memory_type: "Project", load_reason: "path_glob_match" });
  const raw = readFileSync(join(dir, ".ai/state/fabric/ledger.jsonl"), "utf8");
  assert.ok(!raw.includes("SECRET"));
  for (const line of raw.trim().split("\n")) { const e = JSON.parse(line); assert.equal(e.specversion, "1.0"); assert.match(e.type, /^io\.github\.wiredfront\.mcpl\.fabric\./); for (const k of Object.keys(e)) assert.match(k, /^[a-z0-9]{1,20}$/); }
  const s = summary(dir);
  assert.deepEqual(s.touched.map((t) => [t.op, t.path, t.kind]), [["edit", "src/a.ts", null], ["write", "CLAUDE.md", "rule"], ["read", "src/a.ts", null]]);
  assert.deepEqual(s.rules.map((r) => [r.path, r.why]), [["CLAUDE.md", "session_start"], [".claude/rules/api.md", "path_glob_match"]]);
});

test("status text leads with the mode", () => {
  const dir = project();
  const status = () => spawnSync(process.execPath, [S("fabric"), "status", "--project", dir], { encoding: "utf8", env: { ...process.env, CLAUDE_PROJECT_DIR: "" } }).stdout;
  assert.match(status().split("\n")[0], /^Approval gate: ON/);
  fullAccess(dir, later());
  assert.match(status().split("\n")[0], /^!! FULL ACCESS IS ON/);
});

test("hooks.json runs each script in exec form through the plugin root", () => {
  const hooks = JSON.parse(readFileSync(new URL("../hooks/hooks.json", import.meta.url), "utf8")).hooks;
  assert.deepEqual(Object.keys(hooks), ["PreToolUse", "PostToolUse", "InstructionsLoaded"]);
  for (const groups of Object.values(hooks)) for (const g of groups) for (const h of g.hooks) { assert.equal(h.command, "node"); assert.match(h.args[0], /^\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/(gate|ledger|rules)\.mjs$/); }
});
