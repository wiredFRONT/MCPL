// MCPL. Lead a person through a screen: things to look at, buttons to press, fields to fill, in one line of steps.
// A step is one of:
//   { kind: "show",  target: { selector }, title, say }     light it; the person presses Next
//   { kind: "press", target: { selector }, title, say }     light it; the step ends when the person presses the control itself
//   a field step from plan() in collect.js                   handled by fillStep, with the same rules as guided entry
// ask(step, info) puts the words on screen and resolves to "next", "skip", "back" or "stop". info: { index, total, canBack }.
// Only field steps are measured in this version. show and press steps record nothing yet.
import { acted, emitter, fillStep, report } from "./collect.js";

export async function guide(steps, { root, pointer, ask, onEvent, meta = {}, parts }) {
  const emit = emitter(onEvent, meta), results = {};
  const shown = []; // the steps that were actually on screen, so Back never lands on one whose control is missing
  let i = 0, isStopped = false;
  while (i < steps.length) {
    const step = steps[i], el = root.querySelector(step.target.selector);
    if (!el) { if (step.field) results[step.field] = { status: "skipped" }; i += 1; continue; }
    const info = { index: i, total: steps.length, canBack: i > 0 };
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
    if (answer === "stop") { isStopped = true; break; }
    if (answer === "back") i = shown.length ? shown.pop() : i;
    else { shown.push(i); i += 1; }
  }
  pointer.clear();
  return { isStopped, report: report(steps.filter((s) => s.field), results) };
}
