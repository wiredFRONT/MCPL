// MCPL. Read a form that is already on the page and return one field entry per control.
// This is the work list for a screen: every input, what it is, and who may fill it.
import { classifier } from "./classify.js";

const SKIP = new Set(["hidden", "submit", "button", "reset", "image"]);

export function scan(form, lexicon) {
  const classify = classifier(lexicon);
  const seen = new Set();
  const fields = [];
  for (const el of form.querySelectorAll("input, select, textarea")) {
    const type = el.getAttribute("type") ?? "text";
    const name = el.name || el.id;
    if (!name || SKIP.has(type.toLowerCase()) || seen.has(name)) continue;
    seen.add(name);
    const label = (el.labels?.[0]?.textContent ?? el.getAttribute("aria-label") ?? "").trim();
    const entry = { name, label, ...classify({ tag: el.tagName, type, autocomplete: el.getAttribute("autocomplete") ?? "", name: el.name, id: el.id, label }),
                    required: el.required, target: { selector: el.id ? `#${CSS.escape(el.id)}` : `[name="${CSS.escape(el.name)}"]` } };
    if (el.tagName === "SELECT") entry.options = [...el.options].map((o) => o.value).filter(Boolean);
    fields.push(entry);
  }
  return fields;
}
