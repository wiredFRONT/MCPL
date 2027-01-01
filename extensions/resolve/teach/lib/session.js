// MCPL. STAFF. What a teaching session is made of. No page, no model: only the records and what is derived from them.
// A person is shown what someone said and the resolver's guess, and gives a verdict:
//   right      the guess is the value they meant
//   corrected  they meant another value, which the person picks
//   none       nothing in the list is what they meant (whether or not the resolver guessed)
// Every verdict is a labelled example. From the labels come three things, each of which a person must ask for:
//   aliases      words to add to the vocabulary, so code answers next time and no model is needed
//   training     one line per example in the form a model is fine-tuned on, with the exact question the engine asks
//   examples     rows for an evaluation set
import { SYSTEM, question } from "../../lib/choice-prompt.js";
import { fold } from "../../lib/fold.js";
import { index } from "../../lib/vocabulary.js";

export const VERDICTS = ["right", "corrected", "none"];
const CODE = ["exact", "spelling", "alias"];

// item: { action, field, said, guess: value|null, by, score? }   verdict + want -> a record. Refuses a verdict that contradicts itself.
export function judge(item, verdict, want = null) {
  if (!VERDICTS.includes(verdict)) throw new Error(`Unknown verdict "${verdict}".`);
  if (verdict === "right" && item.guess === null) throw new Error("There was no guess to call right. Pick the value, or none.");
  if (verdict === "corrected" && (want === null || want === item.guess)) throw new Error("A correction needs a value other than the guess.");
  return { action: item.action, field: item.field, said: item.said, guess: item.guess, by: item.by, ...(item.score === undefined ? {} : { score: item.score }),
           verdict, want: verdict === "right" ? item.guess : verdict === "none" ? null : want };
}

// How the guesses did, overall and for each thing that guessed. "Wrong" is a guess that was not what the person meant.
export function tally(records) {
  const count = (list) => ({ n: list.length, right: list.filter((r) => r.verdict === "right").length, wrong: list.filter((r) => r.guess !== null && r.verdict !== "right").length, no_guess: list.filter((r) => r.guess === null).length });
  return { ...count(records), by: Object.fromEntries([...new Set(records.map((r) => r.by))].sort().map((b) => [b, count(records.filter((r) => r.by === b))])) };
}

// Words worth adding to the vocabulary: the person said what value they meant, and code did not already know it.
// One proposal per (field, words); where people disagreed about the value, it is not proposed and the clash is reported.
export function proposals(records, vocabulary) {
  const seen = new Map(), clashes = [];
  for (const r of records) {
    if (r.want === null || CODE.includes(r.by)) continue;
    const key = `${r.field}|${fold(r.said)}`, was = seen.get(key);
    if (was && was.value !== r.want) { clashes.push({ field: r.field, words: was.words, values: [was.value, r.want] }); was.isClash = true; } else if (!was) seen.set(key, { field: r.field, words: r.said, value: r.want });
  }
  const out = [];
  for (const p of seen.values()) {
    if (p.isClash) continue;
    const field = vocabulary.fields[p.field]; if (!field) continue;
    try { index({ ...field, oneOf: field.oneOf.map((e) => (e.const === p.value ? { ...e, alt: [...(e.alt ?? []), p.words] } : e)) }); out.push({ field: p.field, words: p.words, value: p.value }); }
    catch (error) { clashes.push({ field: p.field, words: p.words, values: [p.value], why: error.message }); }
  }
  return { proposals: out, clashes };
}

// The vocabulary with approved words added as `alt`. The original is not changed.
export function withAliases(vocabulary, approved) {
  const fields = Object.fromEntries(Object.entries(vocabulary.fields).map(([name, field]) => [name, { ...field, oneOf: field.oneOf.map((e) => {
    const more = approved.filter((a) => a.field === name && a.value === e.const && !(e.alt ?? []).some((w) => fold(w) === fold(a.words))).map((a) => a.words);
    return more.length ? { ...e, alt: [...(e.alt ?? []), ...more] } : e; }) }]));
  for (const field of Object.values(fields)) index(field); // refuses words that now lead to two values
  return { ...vocabulary, fields };
}

// One line per labelled example, as chat messages: the system text and question the reasoning engine uses, and the
// number it should answer. Examples code already answers are left out: a model is never asked those.
export function trainingLines(records, vocabulary) {
  return records.filter((r) => !CODE.includes(r.by)).flatMap((r) => {
    const voc = vocabulary.fields[r.field] && index(vocabulary.fields[r.field]); if (!voc) return [];
    const { order, user } = question(fold(r.said), voc.labels.map((l) => l.words), voc.labels.map((l) => l.value));
    const answer = r.want === null ? 0 : order.indexOf(r.want) + 1;
    return answer < 0 || (r.want !== null && answer === 0) ? [] : [JSON.stringify({ messages: [{ role: "system", content: SYSTEM }, { role: "user", content: user }, { role: "assistant", content: String(answer) }] })];
  });
}

// Rows in the shape of an evaluation set (../eval/sets): what was said and the value a person chose.
export const examples = (records) => records.map((r) => ({ field: r.field, say: r.said, want: r.want }));
