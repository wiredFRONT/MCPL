// MCPL. Read a form that is already on the page and return one field entry per control.
// This is the work list for a screen: every control, what it is, and who may fill it.
// Which controls can be read is decided by the handlers under ../abilities/ (one folder per ability); this file only walks
// the form and asks them. A control no handler takes (a hidden input, a submit button) is not a field.
import { CONTROLS } from "../abilities/index.js";
import { classifier } from "./classify.js";

export function scan(form, lexicon) {
  const classify = classifier(lexicon), seen = new Set(), fields = [];
  for (const el of form.querySelectorAll("input, select, textarea")) {
    const handler = CONTROLS.find((c) => c.match(el));
    const found = handler?.describe(el, form);
    if (!found || seen.has(found.name)) continue;
    seen.add(found.name);
    const { kind, ...rest } = found;
    fields.push({ ...rest, ...classify(kind), control: handler.id });
  }
  return fields;
}
