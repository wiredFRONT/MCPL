// MCPL kit. One file an existing application imports to get guided entry, whatever it is built with.
// It uses only what browsers define: ES modules, custom elements, DOM events, fetch. A React, Svelte or
// server-rendered page (Rust, Go, anything that emits HTML) uses the same element in the same way.
//
//   <mcpl-guide src="/guides/connect-store.guide.json" events="/mcpl/events"></mcpl-guide>
//   document.querySelector("mcpl-guide").start({ proposal })   -> { report, isStopped, stoppedAt }
//
// The element draws nothing until start() is called. It reads the page's own form; it does not replace it.
import { classifier } from "../fields/lib/classify.js";
import { fromDoc, guide } from "../fields/lib/guide.js";
import { scan } from "../fields/lib/scan.js";
import * as spotlight from "../fields/parts/pointer.spotlight.v1.js";
import { resolve } from "../contract/config.js";
import { EVENTS } from "../contract/contract.js";
import { engine as edits } from "../resolve/engines/edits/engine.js";
import { engine as ngram } from "../resolve/engines/ngram/engine.js";
import { run as runEngine } from "../resolve/lib/engine.js";
import { resolveProposal } from "../resolve/lib/resolver.js";

export { classifier, fromDoc, guide, resolve, scan };
export const VERSION = "0.1.0";
// Only parts that carry their own words are offered here, so a guide never runs without its text on screen.
export const PARTS = { [spotlight.id]: spotlight };
const GUIDE_ID = /^guide\.[a-z0-9]+(-[a-z0-9]+)*\.v[1-9][0-9]*$/;

// The words the kit says for a field. An application passes its own to change the language or the tone.
export const STRINGS = {
  count: (i, n) => `Step ${i} of ${n}`,
  typeIt: "Type this yourself.",
  suggested: "The AI suggests this. Change it if it is wrong.",
  enter: "Enter this. The AI will be told what you entered.",
  lock: "Yours only. The AI never sees what you type here.",
  use: "Use this", next: "Next",
};

// Refuse a guide that is not shaped like guide.schema.json, with a sentence a person can act on.
export function checkGuide(doc) {
  if (!doc || doc.schema !== 1) return "This is not an MCPL guide (schema must be 1).";
  if (!GUIDE_ID.test(doc.id ?? "")) return "The guide's id must look like guide.name.v1.";
  if (typeof doc.action !== "string" || !doc.action) return "The guide does not name the action it serves.";
  if (!Array.isArray(doc.steps) || !doc.steps.length) return "The guide has no steps.";
  const ids = new Set();
  for (const s of doc.steps) {
    if (!s.id || ids.has(s.id)) return `Every step needs its own id (problem at "${s.id ?? "a step with no id"}").`;
    ids.add(s.id);
    if (s.kind === "fields" ? !s.form?.selector : !(["show", "press"].includes(s.kind) && s.target?.selector && s.title)) return `Step "${s.id}" is not a show, press or fields step.`;
    if ("value" in s) return `Step "${s.id}" carries a value. A guide never carries values.`;
  }
  return null;
}

// Send measurement events to the application's own endpoint as a CloudEvents batch.
// Measuring must never break the page: a failed send is dropped, not retried, and nothing is thrown.
// flush_ms and max_batch come from the settings (contract defaults.sink) unless the caller passes its own.
export function eventSink(url, { settings, send = (u, init) => globalThis.fetch(u, init) } = {}) {
  const { flush_ms: flushMs, max_batch: max } = resolve(settings).sink;
  let queue = [], timer = 0;
  const flush = () => {
    clearTimeout(timer); timer = 0;
    if (!queue.length) return Promise.resolve(0);
    const batch = queue; queue = [];
    return Promise.resolve().then(() => send(url, { method: "POST", headers: { "Content-Type": EVENTS.batch_media_type }, body: JSON.stringify(batch), keepalive: true, credentials: "same-origin" })).then(() => batch.length, () => 0);
  };
  return { push(event) { queue.push(event); if (queue.length >= max) flush(); else if (!timer) timer = setTimeout(flush, flushMs); }, flush, get waiting() { return queue.length; } };
}

// Run one declared guide on the page. Returns what goes back to the AI.
export async function runGuide({ doc, lexicon, proposal = {}, vocabulary, engines, settings, root = globalThis.document, part = spotlight.id, onEvent, environment = "dev", source, strings = STRINGS, onPointer }) {
  const problem = checkGuide(doc);
  if (problem) throw new Error(problem);
  const chosen = PARTS[part];
  if (!chosen) throw new Error(`Unknown pointer part "${part}". Known: ${Object.keys(PARTS).join(", ")}.`);
  const style = root.ownerDocument ?? root;
  if (!style.getElementById(`mcpl-css-${chosen.id}`)) style.head.append(Object.assign(style.createElement("style"), { id: `mcpl-css-${chosen.id}`, textContent: chosen.css }));
  // An action's vocabulary turns what was suggested into a value the action accepts, before the page is read.
  // With no vocabulary nothing changes. With one and no engine, only the code steps run (exact, spelling, alias).
  const resolved = vocabulary ? await resolveProposal(proposal, vocabulary, { engines: engines ?? [], settings: resolve(settings).resolve }) : { proposal };
  const made = fromDoc(doc, { scan, lexicon, proposal: resolved.proposal, hints: resolved });
  const pointer = chosen.pointer(style);
  onPointer?.(pointer);
  // The total is not known until a form is read, so the count shows the step's place and the steps known so far.
  const ask = (step, info) => pointer.say(step.field
    ? { count: strings.count(info.index + 1, info.total), title: step.label || step.field, canBack: info.canBack, canSkip: true,
        text: step.fill === "person-only" ? strings.typeIt : step.mode === "confirm" ? strings.suggested : strings.enter,
        lock: step.fill === "person-only" ? strings.lock : "", next: step.mode === "confirm" ? strings.use : strings.next }
    : { count: strings.count(info.index + 1, info.total), title: step.title, text: step.say ?? "", canBack: info.canBack, canNext: step.kind !== "press", next: strings.next });
  try {
    return await guide(made.steps, { root, pointer, ask, onEvent, parts: [chosen.id], guideId: made.id, meta: { action: made.action, environment, source } });
  } finally { pointer.remove(); }
}

const json = async (url) => { const r = await fetch(url, { credentials: "same-origin" }); if (!r.ok) throw new Error(`Could not load ${url} (${r.status}).`); return r.json(); };
let lexiconCache = null;
// The native engines for the page, each started on first use and asleep again after idle_ms.
let native = null;
const nativeEngines = (settings) => (native ??= [ngram, edits].map((spec) => runEngine(spec, { idle_ms: settings.idle_ms })));

// Outside a browser (a server render, a test) there is no HTMLElement; the class still loads and is simply never defined.
export class McplGuide extends (globalThis.HTMLElement ?? class {}) {
  #pointer = null; #sink = null; #running = null;
  doc = null;       // set this instead of src to pass the guide as an object
  settings = null;  // the application's settings, layered over the contract's defaults; an unknown key is refused
  lexicon = null;   // set this to use the application's own lexicon
  vocabulary = null; // the action's vocabulary: the values its fields accept and the words for them (../resolve)
  engines = undefined; // running engines from ../resolve/lib/engine.js, asked in order; undefined uses the native ones, [] uses code steps only
  strings = STRINGS;
  get running() { return this.#running !== null; }

  // start() resolves to { report, isStopped, stoppedAt }. A second call while one is running returns the first.
  start({ proposal = {} } = {}) {
    this.#running ??= this.#run(proposal).finally(() => { this.#running = null; this.#pointer = null; });
    return this.#running;
  }
  stop() { this.#pointer?.answer("stop"); }

  async #run(proposal) {
    try {
      const doc = this.doc ?? await json(this.getAttribute("src"));
      const lexicon = this.lexicon ?? (this.hasAttribute("lexicon") ? await json(this.getAttribute("lexicon")) : (lexiconCache ??= await json(new URL("../fields/lexicon.json", import.meta.url))));
      const settings = resolve(this.settings), url = this.getAttribute("events");
      if (url && settings.sink.enabled && !this.#sink) { this.#sink = eventSink(url, { settings: this.settings }); addEventListener("pagehide", () => this.#sink.flush()); }
      const out = await runGuide({ doc, lexicon, proposal, vocabulary: this.vocabulary, settings: this.settings, engines: this.engines ?? nativeEngines(settings.resolve), strings: this.strings, part: this.getAttribute("pointer") ?? settings.guide.pointer,
        environment: this.getAttribute("environment") ?? "dev", source: this.getAttribute("source") ?? `/apps/${location.host}`,
        onPointer: (p) => { this.#pointer = p; },
        onEvent: (e) => { this.#sink?.push(e); this.dispatchEvent(new CustomEvent("mcpl-event", { detail: e, bubbles: true })); } });
      await this.#sink?.flush();
      this.dispatchEvent(new CustomEvent("mcpl-done", { detail: out, bubbles: true }));
      return out;
    } catch (error) {
      this.dispatchEvent(new CustomEvent("mcpl-error", { detail: { message: error.message }, bubbles: true }));
      throw error;
    }
  }
}

export function defineElements(registry = globalThis.customElements) {
  if (registry && !registry.get("mcpl-guide")) registry.define("mcpl-guide", McplGuide);
}
if (globalThis.customElements && globalThis.HTMLElement) defineElements();
