// MCPL. Read a form that is already on the page and return one field entry per control.
// This is the work list for a screen: every input, what it is, and who may fill it.
import { classifier } from "./classify.js";

const SKIP = new Set(["hidden", "submit", "button", "reset", "image"]);

// A radio group is one field: one name, several buttons, one of which is chosen. It is lit as a whole (its fieldset or
// radiogroup when it has one with an id) and its value is the chosen button's value. `group` tells collect.js how to set and read it.
function radioGroup(form, first, classify) {
  const radios = [...form.querySelectorAll(`input[type="radio"][name="${CSS.escape(first.name)}"]`)];
  const box = first.closest("fieldset, [role=radiogroup]");
  const label = (box?.querySelector("legend")?.textContent ?? box?.getAttribute("aria-label") ?? "").trim() || first.name;
  return { name: first.name, label, ...classify({ tag: "INPUT", type: "radio", autocomplete: "", name: first.name, id: "", label }),
           required: radios.some((r) => r.required), group: first.name, options: radios.map((r) => r.value),
           target: { selector: box?.id ? `#${CSS.escape(box.id)}` : `input[type="radio"][name="${CSS.escape(first.name)}"]` } };
}

export function scan(form, lexicon) {
  const classify = classifier(lexicon);
  const seen = new Set();
  const fields = [];
  for (const el of form.querySelectorAll("input, select, textarea")) {
    const type = (el.getAttribute("type") ?? "text").toLowerCase();
    const name = el.name || el.id;
    if (!name || SKIP.has(type) || seen.has(name)) continue;
    if (type === "radio" && !el.name) continue; // a radio with no name belongs to no group and cannot be chosen among
    seen.add(name);
    if (type === "radio") { fields.push(radioGroup(form, el, classify)); continue; }
    const label = (el.labels?.[0]?.textContent ?? el.getAttribute("aria-label") ?? "").trim();
    const entry = { name, label, ...classify({ tag: el.tagName, type, autocomplete: el.getAttribute("autocomplete") ?? "", name: el.name, id: el.id, label }),
                    required: el.required, target: { selector: el.id ? `#${CSS.escape(el.id)}` : `[name="${CSS.escape(el.name)}"]` } };
    if (el.tagName === "SELECT") entry.options = [...el.options].map((o) => o.value).filter(Boolean);
    fields.push(entry);
  }
  return fields;
}
