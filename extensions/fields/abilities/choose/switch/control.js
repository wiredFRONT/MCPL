// choose.switch: an element with role="switch" that is not a native checkbox. Its state is aria-checked and it changes
// when pressed, as the switch pattern describes. A native <input type="checkbox" role="switch"> is the checkbox handler's.
import { pressToggle } from "../../../lib/native.js";

export const control = pressToggle("choose.switch", "switch");
