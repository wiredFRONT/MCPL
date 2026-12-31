// MCPL. What every handler for a browser's own control shares: how to name it, find it again, set it so that
// frameworks which track input state see the change as typed, and read it back. One implementation; handlers stay small.
export const typeOf = (el) => (el.getAttribute?.("type") ?? "text").toLowerCase();
export const labelOf = (el) => (el.labels?.[0]?.textContent ?? el.getAttribute?.("aria-label") ?? "").trim();
export const selectorOf = (el) => (el.id ? `#${CSS.escape(el.id)}` : `[name="${CSS.escape(el.name)}"]`);

export function setNative(el, value) {
  const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

// What a handler's describe() returns for one single control. `kind` is what the lexicon classifies; it is not the answer.
export const describeOne = (el) => {
  const name = el.name || el.id;
  if (!name) return null; // a control with no name cannot be reported on
  const label = labelOf(el);
  return { name, label, kind: { tag: el.tagName, type: typeOf(el), autocomplete: el.getAttribute("autocomplete") ?? "", name: el.name, id: el.id, label }, required: el.required, target: { selector: selectorOf(el) } };
};

// A handler for an <input> of the given types whose value is text. Most native controls are exactly this.
export const nativeInput = (id, types) => ({ id, selector: "input", match: (el) => el.tagName === "INPUT" && types.includes(el.type), describe: describeOne, set: setNative, read: (el) => el.value });

// For a field that names no handler (a caller that built its own field list): the same behaviour, chosen by looking at the element.
export const fallback = {
  set(el, value) { if (el.type === "checkbox") { if (el.checked !== Boolean(value)) el.click(); } else setNative(el, value); },
  read: (el) => (el.type === "checkbox" ? el.checked : el.value),
};

// --- controls built from other elements and given a role (a component library's switch, checkbox, drop-down) ---
// UPSTREAM basis: the WAI-ARIA Authoring Practices patterns for switch, radio group and select-only combobox say where
// the state lives (aria-checked, aria-expanded, aria-controls) and where the label comes from (aria-labelledby, aria-label,
// or the element's own content). The mirror rule below is MCPL's, from what Radix renders: a hidden native input beside
// the visible control, carrying the form's field name.

// The control's label, in the order the patterns give: aria-labelledby, aria-label, a <label> for it, its own text.
export function nameOf(el) {
  const page = el.ownerDocument;
  const by = (el.getAttribute("aria-labelledby") ?? "").split(/\s+/).filter(Boolean).map((id) => page.getElementById(id)?.textContent.trim()).filter(Boolean).join(" ");
  return by || el.getAttribute("aria-label")?.trim() || (el.id && page.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent.trim()) || el.closest("label")?.textContent.trim() || el.textContent.trim();
}

// A library that draws its own control often keeps a hidden native one beside it so the form still submits a value.
// That hidden control holds the field's name. It is never a field itself: scan.js skips anything aria-hidden.
export const mirrorOf = (el, within = el.parentElement) => {
  const next = el.nextElementSibling;
  if (next?.matches?.('input[aria-hidden="true"][name], select[aria-hidden="true"][name]')) return next;
  return within?.querySelector?.(':scope > input[aria-hidden="true"][name], :scope > select[aria-hidden="true"][name]') ?? null;
};

// What describe() returns for a control that has a role instead of a native tag. `as` is the native type the lexicon
// should classify it as (a switch is a toggle, exactly like a checkbox).
export function describeRole(el, as) {
  const name = el.getAttribute("name") || mirrorOf(el)?.name || el.id;
  if (!name) return null;
  const label = nameOf(el);
  return { name, label, kind: { tag: as.tag, type: as.type, autocomplete: "", name, id: el.id, label }, required: el.getAttribute("aria-required") === "true",
           target: { selector: el.id ? `#${CSS.escape(el.id)}` : `[name="${CSS.escape(name)}"]` } };
}

// A control whose state is aria-checked and which changes when pressed: a switch, or a checkbox that is not an <input>.
export const pressToggle = (id, role) => ({
  id, selector: `[role="${role}"]`,
  match: (el) => el.getAttribute("role") === role && el.tagName !== "INPUT",
  describe: (el) => describeRole(el, { tag: "INPUT", type: "checkbox" }),
  set(el, value) { if ((el.getAttribute("aria-checked") === "true") !== Boolean(value)) el.click(); },
  read: (el) => el.getAttribute("aria-checked") === "true",
});

// Wait until a check is true, looking again on each frame. Gives up after `ms` and says so by returning false.
export function until(check, ms = 1500) {
  return new Promise((resolve) => {
    const end = performance.now() + ms;
    const look = () => (check() ? resolve(true) : performance.now() > end ? resolve(false) : requestAnimationFrame(look));
    look();
  });
}
