// MCPL. Walk a person through a screen's fields, one at a time.
// assisted field:    the AI's proposed value is put in the control; the person confirms or changes it.
// person-only field: the person types it. No AI value is ever placed there, and none is ever reported back.

import { CONTROL } from "../abilities/index.js";
import { EVENTS, SKIPPED_BY, TYPE_PREFIX } from "../../contract/contract.js";
import { fallback, shownAs } from "./native.js";
export { SKIPPED_BY, TYPE_PREFIX };

// `hints` come from the resolver when the action has a vocabulary (../../resolve): for a field, the words the page shows
// for the suggested value, and the names of fields whose suggestion a closed vocabulary ruled out before the page was read.
export function plan(fields, proposal = {}, hints = {}) {
  return fields.map((field) => {
    const isRejected = hints.rejected?.includes(field.name) ?? false;
    // A suggestion that is not one of a choice's options cannot be placed. It is treated as no suggestion, never forced in.
    const fits = !field.options || field.options.includes(String(proposal[field.name]));
    const offered = Object.hasOwn(proposal, field.name) && fits;
    const assisted = field.fill === "assisted";
    return { field: field.name, label: field.label, term: field.term, fill: field.fill, target: field.target,
             ...(field.control ? { control: field.control } : {}), ...(field.group ? { group: field.group } : {}),
             mode: assisted && offered ? "confirm" : "enter",
             // A suggestion the control's own list of options rules out is dropped here, and counted when the field is shown.
             ...(assisted && ((Object.hasOwn(proposal, field.name) && !fits) || isRejected) ? { unplaced: "not-an-option" } : {}),
             ...(assisted && offered && hints.words?.[field.name] ? { words: hints.words[field.name] } : {}),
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

// Setting and reading a control is its ability's handler's job (../abilities/<group>/<ability>/control.js).
// A step that names no handler, because the caller built its own field list, gets the same behaviour chosen from the element.
const handlerOf = (step) => CONTROL[step?.control] ?? fallback;
export const setValue = (el, value, step) => handlerOf(step).set(el, value, step);
const read = (el, step) => handlerOf(step).read(el, step);
// A control gives its value back as text ("7"); a suggestion may be a number (7). They are the same answer. A tick stays a boolean.
const same = (got, offered) => (typeof got === "boolean" ? got === Boolean(offered) : String(got) === String(offered));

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
  // Put the suggestion in, then look. A suggestion counts as placed only if the handler says it pressed the choice that
  // carries it, or the control now reads back as the suggestion. If it could not be placed, the person is asked to enter
  // the field themselves, and whatever they leave there is never reported as a suggestion they kept or changed.
  const answerOfSet = step.mode === "confirm" ? await setValue(el, step.value, step) : undefined;
  const isPlaced = step.mode === "confirm" && (answerOfSet === true || same(read(el, step), step.value));
  // Counted, never with the value: which field, which kind of control, and why. This is the AI suggesting something the
  // page could not take, which is a fault in what the AI was told about the action, not in what the person did.
  const cause = step.unplaced ?? (step.mode === "confirm" && !isPlaced ? (answerOfSet === false ? "not-matched" : "not-kept") : null);
  if (cause) emit({ event: "field.unplaced", field: step.field, term: step.term, cause, ...(step.control ? { ability: step.control } : {}), ...extra });
  const offered = isPlaced ? read(el, step) : undefined; // what the control held once the suggestion was in
  const { value: _dropped, ...bare } = step;
  const shown = isPlaced || step.mode !== "confirm" ? step : { ...bare, mode: "enter" };
  const light = (target) => pointer.point(target, step.label, { lock: step.fill === "person-only" });
  light(shownAs(el));
  // A control that opens something over the page (a drop-down's list): while it is open, light what opened.
  const handler = handlerOf(step), Watcher = el.ownerDocument?.defaultView?.MutationObserver;
  const follow = handler.popup && Watcher ? new Watcher(async () => light((await handler.popup(el)) ?? shownAs(el))) : null;
  follow?.observe(el, { attributes: true, attributeFilter: ["aria-expanded"] });
  (handler.focus?.(el, step) ?? el).focus({ preventScroll: true });
  emit({ event: "field.pointed", field: step.field, term: step.term, ...extra });
  const enter = acted(el, "enter");
  const answer = await Promise.race([ask(shown, info), enter.done]);
  enter.off();
  follow?.disconnect();
  if (answer === "back" || answer === "stop") return answer;
  const value = read(el, step);
  const status = answer === "skip" ? "skipped" : step.fill === "person-only" ? "entered" : isPlaced && same(value, offered) ? "confirmed" : isPlaced ? "changed" : "entered";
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
