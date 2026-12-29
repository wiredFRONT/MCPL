#!/usr/bin/env node
// MCPL Fabric rules record. Runs when the host loads an instruction file, so "rules in effect" is what was actually loaded.
import { projectDir, readStdin, record, shortPath } from "./lib/state.mjs";

const input = readStdin(), project = projectDir(input);
if (!input.file_path) process.exit(0);
record(project, "rule.loaded", shortPath(project, input.file_path), input, { memory_type: input.memory_type ?? "unknown", load_reason: input.load_reason ?? "unknown" });
