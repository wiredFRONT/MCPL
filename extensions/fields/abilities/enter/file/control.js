// enter.file: <input type="file">. A page cannot choose a file for a person, and MCPL does not try: set does nothing.
// The lexicon makes the field person-only, so what was picked is never read back into a report either.
import { describeOne } from "../../../lib/native.js";

export const control = {
  id: "enter.file",
  selector: "input",
  match: (el) => el.tagName === "INPUT" && el.type === "file",
  describe: describeOne,
  set() {},
  read: (el) => (el.files?.length ? "picked" : ""),
};
