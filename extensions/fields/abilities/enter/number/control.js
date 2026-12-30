// enter.number: <input type="number">. Its value is text, set and read like any native input.
import { nativeInput } from "../../../lib/native.js";

export const control = nativeInput("enter.number", ["number"]);
