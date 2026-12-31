// MCPL. Lead a person through a screen: things to look at, buttons to press, fields to fill, in one line of steps.
// A step is one of:
//   { kind: "show",  target: { selector }, title, say }     light it; the person presses Next
//   { kind: "press", target: { selector }, title, say }     light it; the step ends when the person presses the control itself
//   a field step from plan() in collect.js                   handled by fillStep, with the same rules as guided entry
// ask(step, info) puts the words on screen and resolves to "next", "skip", "back" or "stop". info: { index, total, canBack }.
// Every step records guide.pointed when it is lit and guide.acted with how it ended (next, pressed, skip, back, stop),
// so a reader can see where people stop. Field steps record their field events as well. No event carries a value.
import { acted, emitter, fillStep, plan, report } from "./collect.js";

// Turn a declared guide (../guide.schema.json) into the line of steps guide() runs.
// A fields step is not expanded here: its form may not be on screen until an earlier step is done.
export function fromDoc(doc, { scan, lexicon, proposal = {}, hints }) {
  return { id: doc.id, action: doc.action, steps: doc.steps.map((s) => (s.kind === "fields"
    ? { id: s.id, kind: "fields", target: s.form, expand: (root) => plan(scan(root.querySelector(s.form.selector), lexicon), proposal, hints) }
    : { ...s })) };
}

export async function guide(given, { root, pointer, ask, onEvent, meta = {}, parts, guideId }) {
  const emit = emitter(onEvent, meta), results = {};
  const steps = [...given];
  const tag = { ...(parts ? { parts } : {}), ...(guideId ? { guide: guideId } : {}) };
  const shown = []; // the steps that were actually on screen, so Back never lands on one whose control is missing
  let i = 0, isStopped = false, stoppedAt = null;
  while (i < steps.length) {
    if (steps[i].expand) { steps.splice(i, 1, ...steps[i].expand(root)); continue; } // a form's fields take the step's place
    const step = steps[i], el = root.querySelector(step.target.selector);
    const stepId = step.field ? `field:${step.field}` : step.id;
    if (!el) { if (step.field) results[step.field] = { status: "skipped", skipped_by: "not-found" }; i += 1; continue; }
    const info = { index: i, total: steps.length, canBack: i > 0 };
    if (stepId) emit({ event: "guide.pointed", step: stepId, ...tag });
    let answer;
    if (step.field) answer = await fillStep(step, el, { pointer, ask, emit, results, info, parts });
    else {
      pointer.point(el, step.title);
      if (step.kind === "press") {
        const press = acted(el, "press");
        answer = await Promise.race([ask(step, info), press.done]);
        press.off();
      } else answer = await ask(step, info);
    }
    if (stepId) emit({ event: "guide.acted", step: stepId, control: answer, ...tag });
    if (answer === "stop") { isStopped = true; stoppedAt = stepId ?? null; break; }
    if (answer === "back") i = shown.length ? shown.pop() : i;
    else { shown.push(i); i += 1; }
  }
  pointer.clear();
  // A form that was never reached still has fields the AI asked about. Name them, so the report covers every field, each marked not shown.
  for (let k = steps.length - 1; k >= 0; k -= 1) if (steps[k].expand) steps.splice(k, 1, ...(root.querySelector(steps[k].target.selector) ? steps[k].expand(root) : []));
  return { isStopped, stoppedAt, report: report(steps.filter((s) => s.field), results) };
}
