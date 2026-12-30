// MCPL. Walk a person through a screen's fields, one at a time.
// assisted field:    the AI's proposed value is put in the control; the person confirms or changes it.
// person-only field: the person types it. No AI value is ever placed there, and none is ever reported back.

import { EVENTS, SKIPPED_BY, TYPE_PREFIX } from "../../contract/contract.js";
export { SKIPPED_BY, TYPE_PREFIX };

export function plan(fields, proposal = {}) {
  return fields.map((field) => {
    // A suggestion that is not one of a choice's options cannot be placed. It is treated as no suggestion, never forced in.
    const fits = !field.options || field.options.includes(String(proposal[field.name]));
    const offered = Object.hasOwn(proposal, field.name) && fits;
    const assisted = field.fill === "assisted";
    return { field: field.name, label: field.label, term: field.term, fill: field.fill, target: field.target,
             ...(field.group ? { group: field.group } : {}),
             mode: assisted && offered ? "confirm" : "enter",
             ...(assisted && offered ? { value: proposal[field.name] } : {}),
             // An AI that proposes a value for a person-only field made a mistake worth counting. The value is dropped here.
             discarded: !assisted && Object.hasOwn(proposal, field.name) };
  });
}

// What goes back to the AI. A person-only field reports that it was entered, and nothing else.
// A field with no value carries two things: status "skipped", and skipped_by, which says why it has none:
//   person     the person was shown the field and pressed Skip
//   stopped    the guide ended before this field was shown; the person never saw it
//   not-found  the control was not on the screen, so there was nothing to show
// Only "person" is a choice the person made. The other two say nothing about what the person wants.
export function report(steps, results) {
  return steps.map((step) => {
    const result = results[step.field] ?? { status: "skipped", skipped_by: "stopped" };
    const line = { field: step.field, status: result.status };
    if (result.status === "skipped") line.skipped_by = result.skipped_by ?? "person";
    else if (step.fill === "assisted") line.value = result.value;
    return line;
  });
}

// Put a value in a control so that frameworks which track input state see it as typed.
// `group` is a radio group's name: the value is set by pressing the button that carries it, and read from the pressed one.
const radios = (el, group) => [...(el.ownerDocument ?? el.getRootNode()).querySelectorAll(`input[type="radio"][name="${CSS.escape(group)}"]`)];
export function setValue(el, value, group) {
  if (group) { const match = radios(el, group).find((r) => r.value === String(value)); if (match && !match.checked) match.click(); return; }
  if (el.type === "checkbox") { if (el.checked !== Boolean(value)) el.click(); return; }
  const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

// A control gives its value back as text ("7"); a suggestion may be a number (7). They are the same answer. A tick stays a boolean.
const same = (got, offered) => (typeof got === "boolean" ? got === Boolean(offered) : String(got) === String(offered));
const read = (el, group) => (group ? radios(el, group).find((r) => r.checked)?.value ?? "" : el.type === "checkbox" ? el.checked : el.value);

// One CloudEvent per step (../../runtime/event.schema.json). Scalars that a router filters on are attributes; the rest is data.
// meta: { action, environment, source } from the application. A fresh session id is made for each run. Events never carry a value.
export function emitter(sink = () => {}, meta = {}) {
  const session = globalThis.crypto.randomUUID();
  return ({ event, ...data }) => sink({
    specversion: EVENTS.specversion, id: globalThis.crypto.randomUUID(), source: meta.source ?? EVENTS.default_source, type: TYPE_PREFIX + event,
    time: new Date().toISOString(), subject: meta.action ?? "unnamed", datacontenttype: "application/json",
    environment: meta.environment ?? "dev", audience: "user", session, data: { schema: EVENTS.data_schema, ...data } });
}

// Resolves when the person does the thing itself: presses Enter in a one-line field, or clicks the control. off() stops listening.
export function acted(el, kind) {
  let off = () => {};
  const done = new Promise((resolve) => {
    const isLine = kind === "enter" && el.tagName === "INPUT" && el.type !== "checkbox";
    const on = kind === "press" ? ["click", () => resolve("pressed")] : ["keydown", (e) => { if (isLine && e.key === "Enter") { e.preventDefault(); resolve("next"); } }];
    el.addEventListener(...on);
    off = () => el.removeEventListener(...on);
  });
  return { done, off };
}

// One field: put the suggestion in (assisted only), light it, wait, record how it ended.
// ask(step, info) resolves to "next", "skip", "back" or "stop". Returns that answer. Nothing is recorded for "back" or "stop".
export async function fillStep(step, el, { pointer, ask, emit, results, info = {}, parts }) {
  const extra = parts ? { parts } : {};
  if (step.discarded) emit({ event: "field.discarded", field: step.field, term: step.term, ...extra });
  if (step.mode === "confirm") setValue(el, step.value, step.group);
  pointer.point(el, step.label, { lock: step.fill === "person-only" });
  const group = step.group ? radios(el, step.group) : [];
  (group.find((r) => r.checked) ?? group[0] ?? el).focus({ preventScroll: true });
  emit({ event: "field.pointed", field: step.field, term: step.term, ...extra });
  const enter = acted(el, "enter");
  const answer = await Promise.race([ask(step, info), enter.done]);
  enter.off();
  if (answer === "back" || answer === "stop") return answer;
  const value = read(el, step.group);
  const status = answer === "skip" ? "skipped" : step.fill === "person-only" ? "entered" : step.mode === "confirm" && same(value, step.value) ? "confirmed" : step.mode === "confirm" ? "changed" : "entered";
  results[step.field] = step.fill === "assisted" ? { status, value } : { status };
  emit({ event: "field.filled", field: step.field, term: step.term, status, ...extra });
  return answer;
}

// Fields only, in order, no going back. ask(step) resolves to "next" or "skip" when the person presses a button.
// onEvent receives complete measurement events.
export async function run(steps, { root, pointer, ask, onEvent, meta = {}, parts }) {
  const emit = emitter(onEvent, meta), results = {};
  for (const step of steps) {
    const el = root.querySelector(step.target.selector);
    if (!el) { results[step.field] = { status: "skipped", skipped_by: "not-found" }; continue; }
    if (await fillStep(step, el, { pointer, ask, emit, results, parts }) === "stop") break;
  }
  pointer.clear();
  return report(steps, results);
}
