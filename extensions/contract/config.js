// MCPL. Settings come in layers: the contract's defaults, then the application's settings, then one element's or one call's.
// A later layer wins. A key the contract does not define is refused, so a misspelt setting fails loudly instead of doing nothing,
// and so is a value of the wrong type. Nothing here knows what any setting means; it only merges and checks.
import { DEFAULTS } from "./contract.js";

export function resolve(...layers) {
  const out = structuredClone(DEFAULTS);
  for (const layer of layers) {
    if (layer == null) continue;
    for (const [group, values] of Object.entries(layer)) {
      if (!(group in DEFAULTS)) throw new Error(`Unknown settings group "${group}". Known: ${Object.keys(DEFAULTS).join(", ")}.`);
      for (const [key, value] of Object.entries(values ?? {})) {
        if (!(key in DEFAULTS[group])) throw new Error(`Unknown setting "${group}.${key}". Known: ${Object.keys(DEFAULTS[group]).join(", ")}.`);
        if (typeof value !== typeof DEFAULTS[group][key]) throw new Error(`Setting "${group}.${key}" must be a ${typeof DEFAULTS[group][key]}.`);
        if (typeof value === "number" && !(value > 0)) throw new Error(`Setting "${group}.${key}" must be above zero.`);
        out[group][key] = value;
      }
    }
  }
  return out;
}
