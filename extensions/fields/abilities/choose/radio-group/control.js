// choose.radio-group: one field made of several buttons, one of which is chosen. Two builds are read:
//   native   <input type="radio"> sharing a name. Lit as a whole when their fieldset or radiogroup has an id.
//   by role  an element with role="radiogroup" holding elements with role="radio"; the chosen one has aria-checked="true".
// A suggestion presses the button that carries it. No button's own value is touched.
import { describeRole, mirrorOf } from "../../../lib/native.js";

const pageOf = (el) => el.ownerDocument ?? el.getRootNode();
const natives = (root, name) => [...root.querySelectorAll(`input[type="radio"][name="${CSS.escape(name)}"]:not([aria-hidden="true"])`)];
const roles = (box) => [...box.querySelectorAll('[role="radio"]:not(input)')];
// A role button's value: its value attribute when it has one, otherwise the words on it.
const valueOf = (r) => r.getAttribute("value") ?? r.getAttribute("data-value") ?? r.textContent.trim();
const isRoleGroup = (el) => el.getAttribute("role") === "radiogroup" && roles(el).length > 0;
// The buttons of a field and how to tell which is chosen, whichever way it is built.
const parts = (el, field) => (isRoleGroup(el)
  ? { all: roles(el), value: valueOf, on: (r) => r.getAttribute("aria-checked") === "true" }
  : { all: natives(pageOf(el), field.group), value: (r) => r.value, on: (r) => r.checked });

export const control = {
  id: "choose.radio-group",
  selector: 'input, [role="radiogroup"]',
  match: (el) => (el.tagName === "INPUT" && el.type === "radio") || isRoleGroup(el),
  describe(el, form) {
    if (isRoleGroup(el)) {
      const d = describeRole(el, { tag: "INPUT", type: "radio" }), name = el.querySelector('input[type="radio"][aria-hidden="true"][name]')?.name ?? d?.name;
      return name ? { ...d, name, kind: { ...d.kind, name }, group: name, options: roles(el).map(valueOf) } : null;
    }
    if (!el.name) return null; // a radio with no name belongs to no group and cannot be chosen among
    const group = natives(form, el.name), box = el.closest("fieldset, [role=radiogroup]");
    const label = (box?.querySelector("legend")?.textContent ?? box?.getAttribute("aria-label") ?? "").trim() || el.name;
    return { name: el.name, label, kind: { tag: "INPUT", type: "radio", autocomplete: "", name: el.name, id: "", label }, required: group.some((r) => r.required),
             group: el.name, options: group.map((r) => r.value), target: { selector: box?.id ? `#${CSS.escape(box.id)}` : `input[type="radio"][name="${CSS.escape(el.name)}"]` } };
  },
  set(el, value, field) { const p = parts(el, field), match = p.all.find((r) => p.value(r) === String(value)); if (match && !p.on(match)) match.click(); },
  read(el, field) { const p = parts(el, field), chosen = p.all.find(p.on); return chosen ? p.value(chosen) : ""; },
  // Where typing focus goes when the group is lit: the chosen button, or the first.
  focus(el, field) { const p = parts(el, field); return p.all.find(p.on) ?? p.all[0] ?? el; },
};
