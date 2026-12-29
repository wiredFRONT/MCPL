#!/usr/bin/env node
// MCPL Fabric gate. Runs before a write. A governed file is never written without the person being asked.
// It only ever answers "ask" or stays silent. It never answers "allow", so it cannot skip a prompt the host would show.
import { classify, classifyCommand, WORDS } from "./lib/classify.mjs";
import { mode, projectDir, readStdin, record, shortPath } from "./lib/state.mjs";

const input = readStdin(), project = projectDir(input), tool = input.tool_name ?? "", ti = input.tool_input ?? {};
const path = ti.file_path ?? ti.notebook_path ?? null;
const kind = tool === "Bash" ? classifyCommand(ti.command) : classify(path);
if (!kind) process.exit(0);

const target = tool === "Bash" ? "shell command" : shortPath(project, path);
const full = mode(project).full_access;
// Full access silences the gate for rules, memory and constraints. It never silences it for the fabric's own switches.
if (full && kind !== "fabric") { record(project, "gate.passed-full-access", target, input, { kind, tool }); process.exit(0); }

record(project, "gate.asked", target, input, { kind, tool });
const reason = tool === "Bash"
  ? `MCPL Fabric: this command looks like it changes ${WORDS[kind]}. Approve only if you asked for that.`
  : `MCPL Fabric: this writes ${WORDS[kind]} (${target}). Approve only if you asked for that.`;
process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: reason } }));
