// enter.text: a one-line box of any text-like type, or a multi-line box. Which kind of text it is (email, secret, date)
// is the lexicon's question, not this handler's.
import { describeOne, setNative } from "../../../lib/native.js";

const TYPES = ["text", "email", "tel", "url", "password", "date", "time", "datetime-local", "month", "week", "color"];
export const control = {
  id: "enter.text",
  selector: "input, textarea",
  match: (el) => el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && TYPES.includes(el.type)),
  describe: describeOne,
  set: setNative,
  read: (el) => el.value,
};
