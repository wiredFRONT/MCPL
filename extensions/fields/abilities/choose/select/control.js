// choose.select: a native <select>. Its options are listed so a suggestion that is not one of them is never placed.
import { describeOne, setNative } from "../../../lib/native.js";

export const control = {
  id: "choose.select",
  match: (el) => el.tagName === "SELECT",
  describe(el) { const d = describeOne(el); return d && { ...d, options: [...el.options].map((o) => o.value).filter(Boolean) }; },
  set: setNative,
  read: (el) => el.value,
};
