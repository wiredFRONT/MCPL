// choose.checkbox: a native checkbox, or an element with role="checkbox". Either is set by pressing it, so the page's own
// handlers run as they would for a person. A native one reports `checked`; a role one reports aria-checked.
import { describeOne, pressToggle } from "../../../lib/native.js";

const byRole = pressToggle("choose.checkbox", "checkbox");
const isNative = (el) => el.tagName === "INPUT" && el.type === "checkbox";
export const control = {
  id: "choose.checkbox",
  selector: 'input, [role="checkbox"]',
  match: (el) => isNative(el) || byRole.match(el),
  describe: (el) => (isNative(el) ? describeOne(el) : byRole.describe(el)),
  set(el, value) { if (isNative(el)) { if (el.checked !== Boolean(value)) el.click(); } else byRole.set(el, value); },
  read: (el) => (isNative(el) ? el.checked : byRole.read(el)),
};
