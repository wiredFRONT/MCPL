#!/usr/bin/env node
// MCPL Fabric ledger. Runs after a file tool succeeds and records which file, which operation. Never the contents.
import { classify } from "./lib/classify.mjs";
import { mode, projectDir, readStdin, record, shortPath } from "./lib/state.mjs";

const input = readStdin(), project = projectDir(input), ti = input.tool_input ?? {};
const path = ti.file_path ?? ti.notebook_path;
if (!path) process.exit(0);
const op = { Read: "read", Write: "write", Edit: "edit", NotebookEdit: "edit" }[input.tool_name] ?? "other";
const kind = classify(path);
record(project, "file.touched", shortPath(project, path), input, { op, tool: input.tool_name, ...(kind ? { kind } : {}), ...(mode(project).full_access ? { full_access: true } : {}) });
