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
// Libraries often list the control itself, or the value shown inside it, in aria-labelledby; that part is its value, not
// its label, so anything inside the control is left out.
const words = (node) => node?.textContent.replace(/\s+/g, " ").trim() ?? "";
export function nameOf(el) {
  const page = el.ownerDocument;
  const by = (el.getAttribute("aria-labelledby") ?? "").split(/\s+/).filter(Boolean).map((id) => page.getElementById(id)).filter((n) => n && !el.contains(n)).map(words).filter(Boolean).join(" ");
  return by || el.getAttribute("aria-label")?.trim() || (el.id && words(page.querySelector(`label[for="${CSS.escape(el.id)}"]`))) || words(el.closest("label")) || words(el);
}

// Hidden from people: the hidden attribute, aria-hidden, or an <input type="hidden">.
const isHidden = (el) => el.hidden || el.getAttribute("aria-hidden") === "true" || (el.tagName === "INPUT" && el.type === "hidden");
const NAMED = "input[name], select[name]";
const namedIn = (el) => (el.matches(NAMED) ? el : el.querySelector(NAMED));

// A library that draws its own control keeps a hidden native one so the form still submits a value. That hidden control
// holds the field's name, and the value the application will receive. It is never a field itself: scan.js skips it.
// Where libraries put it (read from what they render): inside the control (Radix radio group), right after it (Radix,
// Headless UI, React Aria), or right before it (Headless UI radio group). Only hidden neighbours are looked at, so another
// field's control is never taken.
export function mirrorOf(el) {
  const inside = el.querySelector(NAMED);
  if (inside) return inside;
  for (const step of ["nextElementSibling", "previousElementSibling"])
    for (let n = el[step]; n && isHidden(n); n = n[step]) { const found = namedIn(n); if (found) return found; }
  return null;
}

// What the form would submit for a name right now, or undefined when there is no form to ask.
export function formValue(el, name) {
  const form = el.closest("form");
  if (!form || !name) return undefined;
  const all = new FormData(form).getAll(name);
  return all.length ? String(all[all.length - 1]) : "";
}

// Words compared the way a person reads them: case and spacing do not matter.
export const alike = (a, b) => String(a).replace(/\s+/g, " ").trim().toLowerCase() === String(b).replace(/\s+/g, " ").trim().toLowerCase();

// Can a person see this control? Its own box says little: React Aria keeps a real 13-pixel checkbox inside a one-pixel
// clipped span, and other libraries lay a transparent input over what they draw. So: what is left of the box after every
// clipping ancestor has cut it, and whether anything on the way up is fully transparent.
function isSeen(el) {
  const view = el.ownerDocument?.defaultView;
  if (!view || !el.getBoundingClientRect) return true; // nothing to measure with: assume it is what it says
  let { left, top, right, bottom } = el.getBoundingClientRect();
  for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
    const style = view.getComputedStyle(n);
    if (Number(style.opacity) === 0 || style.visibility === "hidden") return false;
    if (n !== el && style.overflow !== "visible") { const r = n.getBoundingClientRect(); left = Math.max(left, r.left); top = Math.max(top, r.top); right = Math.min(right, r.right); bottom = Math.min(bottom, r.bottom); }
  }
  return right - left > 4 && bottom - top > 4;
}

// What to light for a control. When the real control is on the page but cannot be seen, the library has drawn its own
// beside it inside the label. Lighting an invisible box shows a person nothing, so light the label.
export const shownAs = (el) => (isSeen(el) ? el : el.closest("label") ?? el.parentElement ?? el);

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
