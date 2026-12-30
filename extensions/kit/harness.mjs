// MCPL kit: this area's adapter for the harness (tools/harness/run.mjs). The harness knows folders, setups, variants,
// goldens and cards. This file knows guided entry. Another implementation of guided entry (another language, another
// framework) is tested by passing it as `impl`.
import { readFileSync } from "node:fs";
import { REPORT_FORMS } from "../fields/lib/report-forms.js";
import * as reference from "./mcpl.js";

const lexicon = JSON.parse(readFileSync(new URL("../fields/lexicon.json", import.meta.url), "utf8"));

// A stand-in control: what the guide loop needs from an element, and nothing else.
function control(spec = {}) {
  const on = {};
  return { tagName: (spec.tag ?? "input").toUpperCase(), type: spec.type ?? "text", checked: false, _v: "", get value() { return this._v; }, set value(v) { this._v = v; },
    focus() {}, dispatchEvent() {}, addEventListener: (k, f) => { on[k] = f; }, removeEventListener: (k) => { delete on[k]; }, click() { if (this.type === "checkbox") this.checked = !this.checked; on.click?.({}); } };
}
for (const name of ["HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement"]) {
  globalThis[name] ??= class {};
  Object.defineProperty(globalThis[name].prototype, "value", { set(v) { this._v = v; }, configurable: true });
}
globalThis.Event ??= class { constructor(type) { this.type = type; } };

// A larger setup repeats every form's fields. Field "x" becomes x, x_2, x_3 ... Copies answer as their original did.
const COPY = /_(\d+)$/;
const original = (stepId) => stepId.replace(COPY, "");
function scaled(c, scale) {
  if (scale === 1) return c.screen.forms ?? {};
  return Object.fromEntries(Object.entries(c.screen.forms ?? {}).map(([selector, fields]) =>
    [selector, Array.from({ length: scale }, (_, k) => fields.map((f) => (k ? { ...f, name: `${f.name}_${k + 1}` } : f))).flat()]));
}

export const area = {
  id: "kit",
  title: "Guided entry",
  what: "tokens of the report a model reads after guided entry",
  variants: REPORT_FORMS,

  // Run one case under one setup. Correctness is judged only where the case's own expectations apply (scale 1).
  async run(c, setup, impl = reference) {
    const classify = impl.classifier(lexicon), els = {}, forms = {}, scale = setup.scale ?? 1;
    for (const [selector, spec] of Object.entries(c.screen.controls ?? {})) els[selector] = control(spec);
    for (const [selector, fields] of Object.entries(scaled(c, scale))) {
      els[selector] = control({ tag: "form" });
      forms[selector] = fields.map((f) => {
        if (!f.missing) els[`#${f.name}`] = control(f);
        return { name: f.name, label: f.label ?? f.name, ...classify({ tag: f.tag ?? "input", type: f.type ?? "text", autocomplete: f.autocomplete ?? "", name: f.name, id: f.name, label: f.label ?? "" }), target: { selector: `#${f.name}` } };
      });
    }
    const root = { querySelector: (s) => els[s] ?? null };
    const scan = (form) => forms[Object.keys(els).find((s) => els[s] === form)];
    const proposal = Object.fromEntries(Object.values(forms).flat().filter((f) => original(f.name) in (c.proposal ?? {})).map((f) => [f.name, c.proposal[original(f.name)]]));
    const made = impl.fromDoc(c.guide, { scan, lexicon, proposal });
    const events = [], script = [...c.person], problems = [];
    const ask = (step) => {
      const id = step.field ? `field:${step.field}` : step.id;
      let move;
      if (scale === 1) {
        move = script.shift();
        if (!move || move.step !== id) return Promise.reject(new Error(`the person's next move is for "${move?.step}", but the guide showed "${id}"`));
      } else {
        const at = script.findIndex((m) => m.step === id);
        move = at >= 0 ? script.splice(at, 1)[0] : c.person.findLast((m) => m.step === original(id));
        if (!move) return Promise.reject(new Error(`no move for "${id}"`));
        if (at < 0 && move.do === "back") move = { ...move, do: "next" };
      }
      const el = els[step.target.selector];
      if ("type" in move) el.value = move.type;
      if (move.do === "press") { queueMicrotask(() => el.click()); return new Promise(() => {}); }
      return Promise.resolve(move.do);
    };
    const started = performance.now();
    const out = await impl.guide(made.steps, { root, pointer: { point() {}, clear() {} }, ask, onEvent: (e) => events.push(e), parts: ["pointer.spotlight.v1"], guideId: made.id, meta: { action: made.action, environment: "dev", source: "/harness" } });
    const ms = performance.now() - started;
    const text = JSON.stringify(events);
    for (const word of c.never ?? []) if (text.includes(word)) problems.push(`an event contains "${word}"`);
    for (const e of events) if (e.specversion !== "1.0" || e.subject !== c.guide.action || e.data.schema !== 2) problems.push(`event ${e.id} is not a well-formed MCPL CloudEvent`);
    if (scale === 1) {
      const line = (e) => [e.type.split(".").slice(-2).join("."), e.data.step ?? e.data.field, e.data.control ?? e.data.status].filter(Boolean).join(" ");
      const same = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) problems.push(`${what}: got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };
      same("report", out.report, c.expect.report);
      same("stoppedAt", out.stoppedAt ?? null, c.expect.stoppedAt ?? null);
      same("events", events.map(line), c.expect.events);
      if (script.length) problems.push(`the guide ended with ${script.length} of the person's moves unused`);
    }
    return { problems, output: out.report, facts: { fields: out.report.length, events: events.length, ms } };
  },

  // What a model has to read to get the same job done, in each arm. Context size only: neither arm is a run of a model.
  context(c, setup, output, variantId) {
    const offer = JSON.stringify({ id: c.guide.id, action: c.guide.action, title: c.guide.title });
    // Without MCPL the model must at least read the form to know what to fill. This is the smallest honest version of that:
    // one label and one input per field, nothing else on the page. A real page is larger, so this favours the "without" arm.
    const html = Object.entries(scaled(c, setup.scale ?? 1)).map(([selector, fields]) => `<form id="${selector.slice(1)}">\n${fields.filter((f) => !f.missing).map((f) =>
      `<label for="${f.name}">${f.label ?? f.name}</label><input id="${f.name}" name="${f.name}" type="${f.type ?? "text"}"${f.autocomplete ? ` autocomplete="${f.autocomplete}"` : ""}>`).join("\n")}\n</form>`).join("\n");
    return { with_mcpl: `${offer}\n${REPORT_FORMS[variantId].write(output)}`, without_mcpl: html };
  },
};
