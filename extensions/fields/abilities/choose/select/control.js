// choose.select: choosing one answer from a list that drops down. Two builds are read:
//   native   a <select>. Set and read directly.
//   by role  a select-only combobox: an element with role="combobox" that is not a text box. Pressing it opens a list
//            (role="listbox", named by aria-controls) of role="option" elements; pressing one chooses it.
// Options are listed so a suggestion that is not one of them is never placed. For a by-role build the list is not on the
// page until it is open, so the options are known only when the library keeps a hidden native <select> beside it.
// Without that mirror, an option is matched by the words on it, and the value reported is the words the control then shows.
import { describeOne, describeRole, mirrorOf, setNative, until } from "../../../lib/native.js";

const isNative = (el) => el.tagName === "SELECT";
const isRole = (el) => el.getAttribute("role") === "combobox" && !["INPUT", "TEXTAREA"].includes(el.tagName);
const listOf = (el) => el.ownerDocument.getElementById(el.getAttribute("aria-controls") ?? "");
const isOpen = (el) => el.getAttribute("aria-expanded") === "true";
const key = (el, k) => el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));

// Open the list the way a person can: a press, and if the control wants the keyboard or a pointer instead, those.
async function open(el) {
  if (isOpen(el)) return true;
  el.click();
  if (await until(() => isOpen(el), 150)) return true;
  el.focus(); key(el, "Enter");
  if (await until(() => isOpen(el), 150)) return true;
  el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, pointerType: "mouse" }));
  return until(() => isOpen(el), 400);
}

export const control = {
  id: "choose.select",
  selector: 'select, [role="combobox"]',
  match: (el) => isNative(el) || isRole(el),
  describe(el) {
    if (isNative(el)) { const d = describeOne(el); return d && { ...d, options: [...el.options].map((o) => o.value).filter(Boolean) }; }
    const d = describeRole(el, { tag: "SELECT", type: "select-one" }), mirror = mirrorOf(el);
    return d && (mirror ? { ...d, options: [...mirror.options].map((o) => o.value).filter(Boolean) } : d);
  },
  async set(el, value) {
    if (isNative(el)) return setNative(el, value);
    const mirror = mirrorOf(el), words = mirror ? [...mirror.options].find((o) => o.value === String(value))?.textContent.trim() : String(value);
    if (words == null || !(await open(el))) return;
    await until(() => listOf(el)?.querySelector('[role="option"]'));
    const option = [...(listOf(el)?.querySelectorAll('[role="option"]') ?? [])].find((o) => o.textContent.trim() === words);
    if (option) { option.click(); await until(() => !isOpen(el)); } else { key(el, "Escape"); await until(() => !isOpen(el), 300); }
  },
  read(el) { if (isNative(el)) return el.value; const mirror = mirrorOf(el); return mirror ? mirror.value : el.textContent.trim(); },
};
