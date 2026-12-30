// enter.search: <input type="search">. Its value is text, set and read like any native input.
import { nativeInput } from "../../../lib/native.js";

export const control = nativeInput("enter.search", ["search"]);
