// choose.radio-group: one field made of several buttons, one of which is chosen. Two builds are read:
//   native   <input type="radio"> sharing a name. Lit as a whole when their fieldset or radiogroup has an id.
//   by role  an element with role="radiogroup" holding elements with role="radio"; the chosen one has aria-checked="true".
// A suggestion presses the button that carries it. No button's own value is touched.
// A by-role button need not say its value (Headless UI's do not). Then it is matched by the words on it, and the value
// reported is the one the form would submit, read from the hidden control the library keeps.
import { alike, describeRole, formValue, mirrorOf } from "../../../lib/native.js";

const pageOf = (el) => el.ownerDocument ?? el.getRootNode();
const natives = (root, name) => [...root.querySelectorAll(`input[type="radio"][name="${CSS.escape(name)}"]`)].filter((r) => !r.hidden && !r.closest('[aria-hidden="true"]'));
const roles = (box) => [...box.querySelectorAll('[role="radio"]:not(input)')];
const stated = (r) => r.getAttribute("value") ?? r.getAttribute("data-value");
const wordsOn = (r) => r.textContent.trim();
const isRoleGroup = (el) => el.getAttribute("role") === "radiogroup" && roles(el).length > 0;
const isOn = (r) => r.getAttribute("aria-checked") === "true";

export const control = {
  id: "choose.radio-group",
  selector: 'input, [role="radiogroup"]',
  match: (el) => (el.tagName === "INPUT" && el.type === "radio") || isRoleGroup(el),
  describe(el, form) {
    if (isRoleGroup(el)) {
      const d = describeRole(el, { tag: "INPUT", type: "radio" }), all = roles(el);
      // Options are listed only when every button says its value; otherwise they are not known until one is pressed.
      return d && { ...d, group: d.name, ...(all.every((r) => stated(r) !== null) ? { options: all.map(stated) } : {}) };
    }
    if (!el.name) return null; // a radio with no name belongs to no group and cannot be chosen among
    const group = natives(form, el.name), box = el.closest("fieldset, [role=radiogroup]");
    const label = (box?.querySelector("legend")?.textContent ?? box?.getAttribute("aria-label") ?? pageOf(el).getElementById(box?.getAttribute("aria-labelledby") ?? "")?.textContent ?? "").trim() || el.name;
    return { name: el.name, label, kind: { tag: "INPUT", type: "radio", autocomplete: "", name: el.name, id: "", label }, required: group.some((r) => r.required),
             group: el.name, options: group.map((r) => r.value), target: { selector: box?.id ? `#${CSS.escape(box.id)}` : `input[type="radio"][name="${CSS.escape(el.name)}"]` } };
  },
  set(el, value, field) {
    if (!isRoleGroup(el)) { const match = natives(pageOf(el), field.group).find((r) => r.value === String(value)); if (match && !match.checked) match.click(); return; }
    const all = roles(el), match = all.find((r) => stated(r) === String(value)) ?? all.find((r) => stated(r) === null && alike(wordsOn(r), field?.words ?? value));
    if (match && !isOn(match)) match.click();
    return Boolean(match); // true: the button carrying the suggestion was pressed, whatever value the form gives it
  },
  read(el, field) {
    if (!isRoleGroup(el)) return natives(pageOf(el), field.group).find((r) => r.checked)?.value ?? "";
    const chosen = roles(el).find(isOn), sent = formValue(el, mirrorOf(el)?.name);
    return chosen ? stated(chosen) ?? sent ?? wordsOn(chosen) : "";
  },
  // Where typing focus goes when the group is lit: the chosen button, or the first.
  focus(el, field) { const all = isRoleGroup(el) ? roles(el) : natives(pageOf(el), field.group); return all.find((r) => (isRoleGroup(el) ? isOn(r) : r.checked)) ?? all[0] ?? el; },
};
