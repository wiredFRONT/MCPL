// Run: node --test tools/abilities.test.mjs
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { lint, rows } from "./abilities.mjs";

const REPO = new URL("../", import.meta.url).pathname, HOME = "extensions/fields/abilities";
// A throwaway copy of what the lint reads, so a test can break the layout and see it caught.
function copy() {
  const dir = mkdtempSync(join(tmpdir(), "mcpl-abilities-"));
  for (const part of ["extensions/fields", "extensions/contract", "extensions/kit/cases", "upstream"]) cpSync(join(REPO, part), join(dir, part), { recursive: true });
  return { dir, at: (p) => join(dir, HOME, p), done: () => rmSync(dir, { recursive: true, force: true }) };
}
const edit = (file, change) => { const d = JSON.parse(readFileSync(file, "utf8")); change(d); writeFileSync(file, JSON.stringify(d)); };

test("the committed tree follows the layout: every folder, every widget role once, every proven ability with a case", async () => {
  const out = await lint();
  assert.deepEqual(out.problems, []);
  assert.equal(out.roles, 29);
  assert.ok(rows(out.abilities).filter((r) => r.state === "proven").every((r) => r.proof.length > 0));
});

test("each way of breaking the layout is caught, in words that say what to fix", async () => {
  const c = copy();
  try {
    writeFileSync(c.at("enter/text/notes.md"), "stray");
    edit(c.at("enter/slider/ability.json"), (d) => { d.id = "enter.range"; });
    edit(c.at("choose/menu-checkbox/ability.json"), (d) => { d.state = "proven"; });
    edit(c.at("press/button/ability.json"), (d) => { d.aria = []; });
    edit(c.at("press/link/ability.json"), (d) => { d.aria.push("tab"); d.title = "Follow a link."; });
    edit(c.at("protect/secrets/ability.json"), (d) => { d.evidence = ["extensions/kit/cases/gone"]; });
    mkdirSync(c.at("misc/thing"), { recursive: true });
    mkdirSync(c.at("enter/number/cases/Bad_Name"), { recursive: true });
    writeFileSync(c.at("flow/wait/control.js"), "export const control = { id: 'flow.wait', selector: 'x', match() {}, describe() {}, set() {}, read() {} };");
    const { problems } = await lint(c.dir), has = (text) => assert.ok(problems.some((p) => p.includes(text)), `expected a problem containing: ${text}\n${problems.join("\n")}`);
    has('enter/text: "notes.md" does not belong here');
    has('enter/slider: id must be "enter.slider"');
    has("choose/menu-checkbox: says proven but has no case of its own and names no evidence");
    has('WAI-ARIA widget role "button" is accounted for 0 times');
    has('WAI-ARIA widget role "tab" is accounted for 2 times');
    has("press/link: title must finish the sentence");
    has('protect/secrets: evidence "extensions/kit/cases/gone" is not a case folder that exists');
    has("abilities/misc: not a group listed in groups.json");
    has('case folder "Bad_Name" must be lower-case words joined by hyphens');
    has('case "Bad_Name" has no case.json');
    has('case "Bad_Name" must have page.html or page.jsx, and not both');
    has('flow/wait: has control.js but its state is "none"');
    has("index.js is stale");
  } finally { c.done(); }
});

test("a handler whose id is not its folder's is caught", async () => {
  const c = copy();
  try {
    writeFileSync(c.at("choose/checkbox/control.js"), "export const control = { id: 'choose.tick', match() {}, describe() {}, set() {} };");
    const { problems } = await lint(c.dir);
    assert.ok(problems.some((p) => p.includes('exports id "choose.tick"; it must be "choose.checkbox"')));
    assert.ok(problems.some((p) => p.includes("control.read must be a function")));
    assert.ok(problems.some((p) => p.includes("control.selector must say which elements to look at")));
  } finally { c.done(); }
});
