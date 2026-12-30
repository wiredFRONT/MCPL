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
export const nativeInput = (id, types) => ({ id, match: (el) => el.tagName === "INPUT" && types.includes(el.type), describe: describeOne, set: setNative, read: (el) => el.value });

// For a field that names no handler (a caller that built its own field list): the same behaviour, chosen by looking at the element.
export const fallback = {
  set(el, value) { if (el.type === "checkbox") { if (el.checked !== Boolean(value)) el.click(); } else setNative(el, value); },
  read: (el) => (el.type === "checkbox" ? el.checked : el.value),
};
