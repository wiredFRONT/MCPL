// choose.checkbox: a native checkbox. It is set by a click, so the page's own handlers run as they would for a person.
import { describeOne } from "../../../lib/native.js";

export const control = {
  id: "choose.checkbox",
  match: (el) => el.tagName === "INPUT" && el.type === "checkbox",
  describe: describeOne,
  set(el, value) { if (el.checked !== Boolean(value)) el.click(); },
  read: (el) => el.checked,
};
