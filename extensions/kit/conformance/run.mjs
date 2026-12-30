// MCPL conformance for guided entry. One case is one JSON file: a declared guide, the controls on the screen,
// what an AI proposed, what the person does, and exactly what must come out.
// An implementation in any language passes when, for every case, it produces the same report, the same stop point
// and the same sequence of events, and no event contains any string listed under "never".
//
//   node extensions/kit/conformance/run.mjs            run the cases against this repository's implementation
//
// To test another implementation, call runCase(impl, case) with impl = { guide, fromDoc, classifier }.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// A stand-in control: what the guide loop needs from an element, and nothing else.
function control(spec = {}) {
  const on = {};
  return { tagName: (spec.tag ?? "input").toUpperCase(), type: spec.type ?? "text", checked: false, _v: "", get value() { return this._v; }, set value(v) { this._v = v; },
    focus() {}, dispatchEvent() {}, addEventListener: (k, f) => { on[k] = f; }, removeEventListener: (k) => { delete on[k]; }, click() { if (this.type === "checkbox") this.checked = !this.checked; on.click?.({}); } };
}
// The value setter collect.js reaches for through the element prototypes.
for (const name of ["HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement"]) {
  globalThis[name] ??= class {};
  Object.defineProperty(globalThis[name].prototype, "value", { set(v) { this._v = v; }, configurable: true });
}
globalThis.Event ??= class { constructor(type) { this.type = type; } };

export async function runCase(impl, c, lexicon) {
  const classify = impl.classifier(lexicon), els = {};
  for (const [selector, spec] of Object.entries(c.screen.controls ?? {})) els[selector] = control(spec);
  const forms = {};
  for (const [selector, fields] of Object.entries(c.screen.forms ?? {})) {
    els[selector] = control({ tag: "form" });
    forms[selector] = fields.map((f) => {
      if (!f.missing) els[`#${f.name}`] = control(f);
      return { name: f.name, label: f.label ?? f.name, ...classify({ tag: f.tag ?? "input", type: f.type ?? "text", autocomplete: f.autocomplete ?? "", name: f.name, id: f.name, label: f.label ?? "" }), target: { selector: `#${f.name}` } };
    });
  }
  const root = { querySelector: (s) => els[s] ?? null, _forms: forms };
  const scan = (form) => forms[Object.keys(els).find((s) => els[s] === form)];
  const made = impl.fromDoc(c.guide, { scan, lexicon, proposal: c.proposal ?? {} });
  const events = [], script = [...c.person];
  const ask = (step) => {
    const id = step.field ? `field:${step.field}` : step.id, move = script.shift();
    if (!move || move.step !== id) return Promise.reject(new Error(`case "${c.name}": the person's next move is for "${move?.step}", but the guide showed "${id}"`));
    const el = els[step.target.selector];
    if ("type" in move) el.value = move.type;
    if (move.do === "press") { queueMicrotask(() => el.click()); return new Promise(() => {}); }
    return Promise.resolve(move.do);
  };
  const pointer = { point() {}, clear() {} };
  const out = await impl.guide(made.steps, { root, pointer, ask, onEvent: (e) => events.push(e), parts: ["pointer.spotlight.v1"], guideId: made.id, meta: { action: made.action, environment: "dev", source: "/conformance" } });
  const line = (e) => [e.type.split(".").slice(-2).join("."), e.data.step ?? e.data.field, e.data.control ?? e.data.status].filter(Boolean).join(" ");
  const text = JSON.stringify(events), problems = [];
  const same = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) problems.push(`${what}: got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };
  same("report", out.report, c.expect.report);
  same("stoppedAt", out.stoppedAt ?? null, c.expect.stoppedAt ?? null);
  same("events", events.map(line), c.expect.events);
  for (const word of c.never ?? []) if (text.includes(word)) problems.push(`an event contains "${word}"`);
  for (const e of events) if (e.specversion !== "1.0" || e.subject !== c.guide.action || e.data.schema !== 2) problems.push(`event ${e.id} is not a well-formed MCPL CloudEvent`);
  if (script.length) problems.push(`the guide ended with ${script.length} of the person's moves unused`);
  return problems;
}

export function loadCases() {
  const dir = new URL("./cases/", import.meta.url);
  return readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const impl = await import("../mcpl.js"), lexicon = JSON.parse(readFileSync(new URL("../../fields/lexicon.json", import.meta.url), "utf8"));
  let failed = 0;
  for (const c of loadCases()) { const problems = await runCase(impl, c, lexicon); console.log(`${problems.length ? "FAIL" : "ok  "} ${c.name}`); for (const p of problems) console.log(`     ${p}`); failed += problems.length ? 1 : 0; }
  process.exit(failed ? 1 : 0);
}
