// choose.radio-group: native radio buttons that share a name are one field. It is lit as a whole (its fieldset or
// radiogroup, when that has an id). A suggestion presses the button that carries it; no button's own value is touched.
const buttons = (root, name) => [...root.querySelectorAll(`input[type="radio"][name="${CSS.escape(name)}"]`)];
const pageOf = (el) => el.ownerDocument ?? el.getRootNode();

export const control = {
  id: "choose.radio-group",
  match: (el) => el.tagName === "INPUT" && el.type === "radio",
  describe(el, form) {
    if (!el.name) return null; // a radio with no name belongs to no group and cannot be chosen among
    const group = buttons(form, el.name), box = el.closest("fieldset, [role=radiogroup]");
    const label = (box?.querySelector("legend")?.textContent ?? box?.getAttribute("aria-label") ?? "").trim() || el.name;
    return { name: el.name, label, kind: { tag: "INPUT", type: "radio", autocomplete: "", name: el.name, id: "", label }, required: group.some((r) => r.required),
             group: el.name, options: group.map((r) => r.value), target: { selector: box?.id ? `#${CSS.escape(box.id)}` : `input[type="radio"][name="${CSS.escape(el.name)}"]` } };
  },
  set(el, value, field) { const match = buttons(pageOf(el), field.group).find((r) => r.value === String(value)); if (match && !match.checked) match.click(); },
  read: (el, field) => buttons(pageOf(el), field.group).find((r) => r.checked)?.value ?? "",
  // Where typing focus goes when the group is lit: the chosen button, or the first.
  focus: (el, field) => { const group = buttons(pageOf(el), field.group); return group.find((r) => r.checked) ?? group[0] ?? el; },
};
