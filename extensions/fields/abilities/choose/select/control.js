// choose.select: choosing one answer from a list that drops down. Two builds are read:
//   native   a <select>. Set and read directly.
//   by role  a button that opens a list: role="combobox" that is not a text box (the select-only combobox pattern), or a
//            button with aria-haspopup="listbox" (Headless UI, React Aria). Pressing it shows role="option" elements;
//            pressing one chooses it.
// For a by-role build the options are not on the page until the list is open. They are known beforehand only when the
// library keeps a hidden native <select> beside the button; then a suggestion that is not an option is never placed.
// Without one, an option is matched by the words on it. The value reported is the one the form would submit.
import { alike, describeOne, describeRole, mirrorOf, setNative, until } from "../../../lib/native.js";

const isNative = (el) => el.tagName === "SELECT";
const isRole = (el) => !["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) && (el.getAttribute("role") === "combobox" || el.getAttribute("aria-haspopup") === "listbox");
const isOpen = (el) => el.getAttribute("aria-expanded") === "true";
// The open list: the one the button names, or the one that names the button.
const listOf = (el) => el.ownerDocument.getElementById(el.getAttribute("aria-controls") ?? "") ?? (el.id ? el.ownerDocument.querySelector(`[role="listbox"][aria-labelledby~="${CSS.escape(el.id)}"]`) : null);
const optionsOf = (el) => [...(listOf(el)?.querySelectorAll('[role="option"]') ?? [])];
const key = (el, k) => el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
const mouse = (el, type) => el.dispatchEvent(new (el.ownerDocument.defaultView.PointerEvent ?? MouseEvent)(type, { bubbles: true, cancelable: true, button: 0, pointerType: "mouse" }));
const choicesIn = (mirror) => (mirror?.tagName === "SELECT" ? [...mirror.options].filter((o) => o.value) : null);

// Open the list the way a person can: a press, and if the control wants the keyboard or a pointer instead, those.
async function open(el) {
  for (const attempt of [() => el.click(), () => { el.focus(); key(el, "Enter"); }, () => mouse(el, "pointerdown"), () => mouse(el, "mousedown")]) {
    if (isOpen(el)) return true;
    attempt();
    if (await until(() => isOpen(el), 200)) return true;
  }
  return false;
}
async function close(el) { if (isOpen(el)) { key(listOf(el) ?? el, "Escape"); if (!(await until(() => !isOpen(el), 300))) el.click(); await until(() => !isOpen(el), 300); } }

export const control = {
  id: "choose.select",
  selector: 'select, [role="combobox"], [aria-haspopup="listbox"]',
  match: (el) => isNative(el) || isRole(el),
  describe(el) {
    if (isNative(el)) { const d = describeOne(el); return d && { ...d, options: [...el.options].map((o) => o.value).filter(Boolean) }; }
    const d = describeRole(el, { tag: "SELECT", type: "select-one" }), choices = choicesIn(mirrorOf(el));
    return d && (choices ? { ...d, options: choices.map((o) => o.value) } : d);
  },
  async set(el, value, field) {
    if (isNative(el)) return setNative(el, value);
    const choices = choicesIn(mirrorOf(el)), known = choices?.find((o) => o.value === String(value));
    if (choices && !known) return false;
    // The words to look for: the hidden select's, else the action's vocabulary (field.words), else the suggestion as said.
    const wanted = known ? known.textContent || known.label : field?.words ?? value;
    if (!(await open(el))) return false;
    await until(() => optionsOf(el).length > 0);
    const option = optionsOf(el).find((o) => alike(o.textContent, wanted));
    if (!option) { await close(el); return false; }
    option.click();
    await until(() => !isOpen(el));
    return true; // the option carrying the suggestion was pressed, whatever value the form gives it
  },
  // The open list, once it is on the page. While it is open it is what the person has to look at and press, so the guide
  // lights it instead of the button, and its card moves out of the way.
  async popup(el) { if (isNative(el) || !isOpen(el)) return null; await until(() => listOf(el) || !isOpen(el)); return isOpen(el) ? listOf(el) : null; },
  read(el) { if (isNative(el)) return el.value; const mirror = mirrorOf(el); return mirror ? mirror.value : el.textContent.trim(); },
};
