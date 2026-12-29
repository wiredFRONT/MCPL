// MCPL. Walk a person through a screen's fields, one at a time.
// assisted field:    the AI's proposed value is put in the control; the person confirms or changes it.
// person-only field: the person types it. No AI value is ever placed there, and none is ever reported back.

export const TYPE_PREFIX = "io.github.wiredfront.mcpl.";

export function plan(fields, proposal = {}) {
  return fields.map((field) => {
    const offered = Object.hasOwn(proposal, field.name);
    const assisted = field.fill === "assisted";
    return { field: field.name, label: field.label, term: field.term, fill: field.fill, target: field.target,
             mode: assisted && offered ? "confirm" : "enter",
             ...(assisted && offered ? { value: proposal[field.name] } : {}),
             // An AI that proposes a value for a person-only field made a mistake worth counting. The value is dropped here.
             discarded: !assisted && offered };
  });
}

// What goes back to the AI. A person-only field reports that it was entered, and nothing else.
export function report(steps, results) {
  return steps.map((step) => {
    const result = results[step.field] ?? { status: "skipped" };
    const line = { field: step.field, status: result.status };
    if (step.fill === "assisted" && result.status !== "skipped") line.value = result.value;
    return line;
  });
}

// Put a value in a control so that frameworks which track input state see it as typed.
export function setValue(el, value) {
  if (el.type === "checkbox") { if (el.checked !== Boolean(value)) el.click(); return; }
  const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

const read = (el) => (el.type === "checkbox" ? el.checked : el.value);

// ask(step) resolves to "next" or "skip" when the person presses a button.
// onEvent receives complete measurement events (../../runtime/event.schema.json). They never carry a value.
// meta: { action, environment, source } from the application. A fresh session id is made for each run.
export async function run(steps, { root, pointer, ask, onEvent: sink = () => {}, meta = {} }) {
  const session = globalThis.crypto.randomUUID();
  const environment = meta.environment ?? "dev";
  // One CloudEvent per step. Scalars that a router filters on are attributes; the rest is data.
  const onEvent = ({ event, ...data }) => sink({
    specversion: "1.0", id: globalThis.crypto.randomUUID(), source: meta.source ?? "/mcpl/unnamed", type: TYPE_PREFIX + event,
    time: new Date().toISOString(), subject: meta.action ?? "unnamed", datacontenttype: "application/json",
    environment, audience: "user", session, data: { schema: 2, ...data } });
  const results = {};
  for (const step of steps) {
    const el = root.querySelector(step.target.selector);
    if (!el) { results[step.field] = { status: "skipped" }; continue; }
    if (step.discarded) onEvent({ event: "field.discarded", field: step.field, term: step.term });
    if (step.mode === "confirm") setValue(el, step.value);
    pointer.point(el, step.label);
    el.focus({ preventScroll: true });
    onEvent({ event: "field.pointed", field: step.field, term: step.term });
    const answer = await ask(step);
    const value = read(el);
    const status = answer === "skip" ? "skipped" : step.fill === "person-only" ? "entered" : step.mode === "confirm" && value === step.value ? "confirmed" : step.mode === "confirm" ? "changed" : "entered";
    results[step.field] = step.fill === "assisted" ? { status, value } : { status };
    onEvent({ event: "field.filled", field: step.field, term: step.term, status });
  }
  pointer.clear();
  return report(steps, results);
}
