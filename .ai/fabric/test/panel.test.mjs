// Run: node --test .ai/fabric/test/panel.test.mjs
// The panel module run against a stand-in for the host, so its own logic is checked wherever Node runs.
// This does not prove the host draws it: tests/panel.test.ts (claude plugin test) is the host's own check.
import assert from "node:assert/strict";
import { test } from "node:test";

const ev = (name, subject, data) => JSON.stringify({ specversion: "1.0", id: name + subject, source: "/mcpl/fabric", type: "io.github.wiredfront.mcpl.fabric." + name, time: "2026-12-29T10:15:00.000Z", subject, session: "s1", data: { schema: 1, ...data } });
const LEDGER = [ev("rule.loaded", "CLAUDE.md", { memory_type: "Project", load_reason: "session_start" }), ev("gate.asked", "AGENTS.md", { kind: "rule", tool: "Write" }), ev("file.touched", "src/app.ts", { op: "write" }), "not json"].join("\n");
const el = (type) => (props = {}) => { const { children = [], ...rest } = props; return { type, props: rest, children }; };

// A fresh copy of the module per test, because it keeps its state in module variables.
let n = 0;
async function boot({ mode = null, spawn = { model: "m", agentId: "a1" }, files = true } = {}) {
  const { register } = await import(`../hooks/register.js?${++n}`);
  const hooks = [], seen = { copied: [], opened: [], spawned: [], toasts: [], timers: [], commands: [] };
  register((event, a, b) => hooks.push({ event, match: b ? a : {}, fn: b ?? a }));
  const $ = {
    session: { cwd: async () => "/work" },
    fs: { exists: async (p) => files && (p.endsWith("ledger.jsonl") || (mode !== null && p.endsWith("mode.json"))), read: async (p) => (p.endsWith("mode.json") ? JSON.stringify(mode) : LEDGER) },
    agent: { list: async () => [], spawn: async (a) => { seen.spawned.push(a); return spawn; } },
    clock: { every: (ms, fn) => seen.timers.push({ ms, fn }) },
    command: { register: async (c) => seen.commands.push(c.name) },
    ui: { resolve: () => ({ Box: el("Box"), Text: el("Text"), Button: el("Button"), Input: el("Input") }), invalidate: () => {}, open: async (a) => { seen.opened.push(a); return { isPlaced: true }; }, copy: async (a) => { seen.copied.push(a.text); return { isCopied: true }; }, toast: (t) => seen.toasts.push(t) },
  };
  const fire = (event, e, core) => {
    const h = hooks.find((x) => x.event === event && Object.entries(x.match).every(([k, v]) => (Array.isArray(v) ? v.includes(e[k]) : v === e[k])));
    assert.ok(h, `no hook for ${event}`);
    return h.fn($, e, async (x) => core(x));
  };
  await fire("session.start", {}, () => ({}));
  const flat = (node, out = []) => { if (node && typeof node === "object") { out.push(node); (node.children ?? []).forEach((c) => flat(c, out)); } return out; };
  const draw = async (component) => flat(await fire("ui.render", component === "Pane" ? { component, requestId: "mcpl-fabric" } : { component }, () => null));
  const texts = async (component) => (await draw(component)).filter((x) => x.type === "Text").map((x) => x.children.join(""));
  const press = async (key) => (await draw("Pane")).find((x) => x.type === "Button" && x.props.key === key).props.onPress({});
  return { seen, fire, draw, texts, press };
}
const far = "2999-01-01T00:00:00.000Z";

test("panel: gate line, counts, and each card come from the record; an unreadable line is counted", async () => {
  const h = await boot();
  assert.deepEqual(h.seen.commands, ["fabric", "tangent"]);
  let t = await h.texts("Pane");
  assert.ok(t.some((x) => /Approval gate ON/.test(x)));
  assert.ok(t.includes("Rules in effect: 1"));
  assert.ok(t.some((x) => /1 line\(s\) in the record could not be read/.test(x)));
  await h.press("tab-rules"); assert.ok((await h.texts("Pane")).some((x) => /CLAUDE\.md.*Project, session_start/.test(x)));
  await h.press("tab-asked"); assert.ok((await h.texts("Pane")).some((x) => /You were asked: standing rule\s+AGENTS\.md/.test(x)));
  await h.press("tab-touched"); assert.ok((await h.texts("Pane")).some((x) => /write\s+src\/app\.ts/.test(x)));
});

test("panel: Copy as Markdown gives a table; Copy gives the same rows without table marks", async () => {
  const h = await boot();
  await h.fire("command.run", { command: "fabric", args: "asked" }, () => ({}));
  await h.press("copy-md-asked"); await h.press("copy-asked");
  assert.match(h.seen.copied[0], /\| Time \| Outcome \| Kind \| Target \|/);
  assert.match(h.seen.copied[0], /AGENTS\.md/);
  assert.doesNotMatch(h.seen.copied[1], /[|#]/);
  assert.match(h.seen.copied[1], /AGENTS\.md/);
  assert.deepEqual(h.seen.toasts, ["Copied", "Copied"]);
  assert.equal(h.seen.opened[0].focus, true);
});

test("panel: full access is stated in words in the band and the panel; run-out full access is shown as off", async () => {
  let h = await boot({ mode: { full_access: true, until: far } });
  const band = await h.texts("AbovePrompt");
  assert.ok(band.some((x) => /FULL ACCESS ON until/.test(x)) && band.some((x) => /NOT asking/.test(x)));
  const pane = await h.texts("Pane");
  assert.ok(pane.some((x) => /FULL ACCESS ON/.test(x)) && !pane.some((x) => /Approval gate ON/.test(x)));
  h = await boot({ mode: { full_access: true, until: "2000-01-01T00:00:00.000Z" } });
  assert.equal(await h.fire("ui.render", { component: "AbovePrompt" }, () => "untouched"), "untouched");
});

test("panel: a rule write shows the wait, opens the asked card without taking the keyboard, and returns the tool's result unchanged", async () => {
  const h = await boot();
  let during;
  const out = await h.fire("tool.call", { tool: "Write", file_path: "/work/CLAUDE.md", content: "SECRET" }, async () => { during = await h.texts("AbovePrompt"); return { result: "ok" }; });
  assert.deepEqual(out, { result: "ok" });
  assert.ok(during.some((x) => /Waiting for you: .*standing rule.*\(CLAUDE\.md\)/.test(x)));
  assert.ok(!during.join(" ").includes("SECRET"));
  assert.deepEqual(h.seen.opened, [{ id: "mcpl-fabric", title: "MCPL Fabric" }]);
  assert.equal(await h.fire("ui.render", { component: "AbovePrompt" }, () => "untouched"), "untouched");
  assert.ok((await h.texts("Pane")).some((x) => /Writes to rules, memory and constraints/.test(x)));
});

test("panel: a failed tool call still clears the wait and the error is passed up", async () => {
  const h = await boot();
  await assert.rejects(h.fire("tool.call", { tool: "Edit", file_path: "/work/AGENTS.md" }, async () => { throw new Error("boom"); }), /boom/);
  assert.equal(await h.fire("ui.render", { component: "AbovePrompt" }, () => "untouched"), "untouched");
});

test("panel: ordinary writes and reads never open it; /fabric quiet keeps it closed for a rule write", async () => {
  const h = await boot();
  await h.fire("tool.call", { tool: "Write", file_path: "/work/src/app.ts" }, () => ({ result: "ok" }));
  await h.fire("tool.call", { tool: "Read", file_path: "/work/CLAUDE.md" }, () => ({ result: "ok" }));
  await h.fire("command.run", { command: "fabric", args: "quiet" }, () => ({}));
  await h.fire("tool.call", { tool: "Bash", command: "echo x >> CLAUDE.md" }, () => ({ result: "ok" }));
  assert.deepEqual(h.seen.opened, []);
});

test("panel: /tangent forks this chat; a refusal gives the reason and the built-in command; empty asks for text", async () => {
  let h = await boot();
  let a = await h.fire("command.run", { command: "tangent", args: "compare the two export formats" }, () => ({}));
  assert.equal(h.seen.spawned[0].subagentType, "fork");
  assert.equal(h.seen.spawned[0].prompt, "compare the two export formats");
  assert.match(a.text, /^Side session started/);
  h = await boot({ spawn: { deny: "forks are turned off" } });
  a = await h.fire("command.run", { command: "tangent", args: "try the other fix" }, () => ({}));
  assert.match(a.text, /forks are turned off.*\/subtask try the other fix/);
  a = await h.fire("command.run", { command: "tangent", args: "  " }, () => ({}));
  assert.match(a.text, /^Type the side question/);
  assert.equal(h.seen.spawned.length, 1); // only the refused one above; the empty one started nothing
});

test("panel: with no record yet it draws empty cards, and it looks again twice a minute", async () => {
  const h = await boot({ files: false });
  assert.ok((await h.texts("Pane")).includes("Rules in effect: 0"));
  assert.equal(h.seen.timers[0].ms, 30000);
});
