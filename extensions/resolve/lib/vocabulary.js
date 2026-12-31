// MCPL. A field's vocabulary: the values an action accepts for it and the words for each.
// UPSTREAM shape: the titled choice of MCP elicitation and JSON Schema, a `oneOf` list of { const, title }.
// MCPL adds two lists to an entry: `alt` (other words people use, may be shown) and `hidden` (matched, never shown: misspellings),
// named after SKOS altLabel and hiddenLabel, and `closed` on the field: true means the list is every value there is.
import { fold } from "./fold.js";

// Check a vocabulary and index it. Throws on a fault a person must fix: two values that cannot be told apart by their words.
export function index(field) {
  const entries = field?.oneOf ?? [];
  const byFolded = new Map(), labels = [];
  const add = (words, value, tier) => {
    const key = fold(words);
    if (!key) return;
    const seen = byFolded.get(key);
    if (seen && seen.value !== value) throw new Error(`"${words}" names both "${seen.value}" and "${value}". Words must lead to one value.`);
    if (!seen) { byFolded.set(key, { value, tier }); labels.push({ value, words: key }); }
  };
  for (const e of entries) { add(e.const, e.const, "spelling"); add(e.title ?? e.const, e.const, "spelling"); }
  for (const e of entries) for (const w of e.alt ?? []) add(w, e.const, "alias");
  for (const e of entries) for (const w of e.hidden ?? []) add(w, e.const, "alias");
  return { isClosed: field?.closed === true, exact: new Map(entries.flatMap((e) => [[String(e.const), e.const], [String(e.title ?? e.const), e.const]])), byFolded, labels,
           title: new Map(entries.map((e) => [e.const, e.title ?? String(e.const)])) };
}
