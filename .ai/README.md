# .ai: MCPL's own AI tooling for this repository

**MCPL:** Everything in this folder is ours. `.ai/` is not a folder any AI host reads by itself; no upstream defines it. Hosts find what is here because it is declared where they do look: the plugin through `.claude-plugin/marketplace.json` at the repository root, or `--plugin-dir`.

## Layout

| Path | What it holds | Committed |
|---|---|---|
| `.ai/<tool>/` | One tool per folder, laid out the way its host expects. A new tool is a new folder; an existing one is not repurposed | Yes |
| `.ai/fabric/` | The Fabric plugin (Claude Code plugin layout) | Yes |
| `.ai/state/<tool>/` | What a tool records while it runs on your machine | No (`.gitignore`) |

Inside a tool: `scripts/lib/` holds logic with no input or output of its own, `scripts/*.mjs` are thin entry points that call it, `test/` sits beside them. To extend Fabric, add a rule to `scripts/lib/classify.mjs` and a line to its test.

## Fabric

**MCPL:** A Claude Code plugin with three hooks, a status skill and a set of browser views. It needs Node 18 or later on the machine.

| You want | Fabric does | Host mechanism (UPSTREAM, research, read 2026-12-29) |
|---|---|---|
| No rule, memory or constraint written without your click | `gate.mjs` answers `ask` before the write | `PreToolUse`; `permissionDecision: "ask"` prompts the user to confirm |
| See which rules are in effect | `rules.mjs` records each instruction file the host loads | `InstructionsLoaded`, with `file_path`, `memory_type`, `load_reason` |
| See the files the AI last touched | `ledger.mjs` records path and operation after each file tool | `PostToolUse`, with `tool_name`, `tool_input` |
| Read all of it without the terminal | `fabric.mjs view` serves three cards on this machine, each with Copy and Copy as Markdown | none; an ordinary local page |

What counts as governed is in `scripts/lib/classify.mjs`: rule files (`CLAUDE.md`, `AGENTS.md`, `.claude/rules/`, skills, agents, commands, Cursor and Copilot rule files), memory files, and constraints (`.claude/settings*.json`, `.mcp.json`, `hooks.json`, `*.policy.json`, `*.guard.json`).

```
claude --plugin-dir .ai/fabric                                  try it in this repository
/plugin install mcpl-fabric --marketplace wiredfront/mcpl       install it from the marketplace entry
node .ai/fabric/scripts/fabric.mjs status                       what is in effect, as text
node .ai/fabric/scripts/fabric.mjs view                         the views, at http://127.0.0.1:8790/
node --test .ai/fabric/test/fabric.test.mjs
claude plugin validate ./.ai/fabric
```

### Full access (experimental)

**MCPL:** `fabric.mjs full-access on --minutes 60` stops the gate asking about rules, memory and constraints for a limited time (240 minutes at most).

- It only stops Fabric asking. Fabric never answers `allow`, so the host's own permission prompts are untouched.
- Only a person can turn it on: the command refuses without a terminal and requires the words `FULL ACCESS` to be typed. A write to the switch itself, or a command that runs the switch, is always asked about, full access or not.
- While it is on, the views show a red band and red card borders, the page title changes, `status` leads with it, and every write made under it is marked in the record.
- It ends by itself at the stated time.

### Not established

- Whether a host's own memory feature writes through a tool call. If it does not, no hook sees it and Fabric cannot gate it. UNVERIFIED.
- How `ask` behaves in `bypassPermissions` mode or with `-p`. Not stated in the section of the hooks reference that was read.
- `NotebookEdit`'s input field name. Fabric reads `file_path`, then `notebook_path`.
- The shell-command check is a heuristic on the command's text. It can ask needlessly, and a command written to hide a file name gets past it.
- If a hook script fails, the tool call proceeds. The gate fails open.
- The hooks have been run by tests that feed them the documented input. They have not been run inside a live session.

### Not built

- A panel inside the host (a "mod"). It can only be built and tried in Claude Code or the Desktop app's Code tab.
- Sub-sessions for tangents. The hooks reference lists a `fork` session start and subagent start and stop events; how a plugin starts one was not read.

## Design basis: what the sources say about saving tokens

UPSTREAM (research, read 2026-12-29 as search-result extracts of Anthropic's engineering pages):

- Context engineering is stated as finding the smallest set of high-signal tokens that makes the wanted outcome most likely.
- Skills load in levels: a short description always, the body when relevant, linked files only when needed.
- Having the agent write code that calls tools, so intermediate results stay out of the conversation, took one worked example from 150,000 tokens to 2,000.
- Tool results should return high-signal fields; agents handle natural-language names markedly better than cryptic identifiers.

**MCPL:** So Fabric saves tokens by keeping work out of the conversation, not by encoding it. The hooks are ordinary programs: classifying a path, recording a touch and building the summary cost the model nothing. The model sees one sentence when it is asked to wait, and a short status only when someone asks for it.
