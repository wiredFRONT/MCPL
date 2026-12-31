// MCPL. Turn what an AI (or a person) said into one of the values a field accepts, or say it cannot be done.
// Order, cheapest first. Each step is code until the last:
//   exact     the words are a value or its title, as written
//   spelling  the same once case, accents, punctuation and spacing are ignored
//   alias     a declared other word for a value
//   engine    something that scores likeness or picks an option: the native engines, or a model. Asked only when the
//             first three fail, and one after another, cheapest first.
//   none      nothing is close enough, or two values are too close to call. Abstaining is an answer; guessing is not.
// A wrong value is worse than no value: it puts something in a form the person did not ask for. So the engine's answer is
// taken only above a score and only when it beats the next value by a margin.
import { DEFAULTS } from "../../contract/contract.js";
import { fold } from "./fold.js";
import { index } from "./vocabulary.js";

const answer = (voc, value, by, score) => ({ value, words: value === null ? null : voc.title.get(value), by, ...(score === undefined ? {} : { score: Math.round(score * 1000) / 1000 }) });

// The three code steps. Returns null when none applies.
export function resolveByCode(said, voc) {
  const text = String(said ?? "");
  if (voc.exact.has(text)) return answer(voc, voc.exact.get(text), "exact");
  const hit = voc.byFolded.get(fold(text));
  return hit ? answer(voc, hit.value, hit.tier) : null;
}

// Pick from an engine's scores: the best value, if it is good enough and clearly ahead of the next value.
export function pick(voc, scores, { min_score: minScore, min_margin: minMargin }) {
  const best = new Map();
  voc.labels.forEach((label, i) => { if ((best.get(label.value) ?? -1) < scores[i]) best.set(label.value, scores[i]); });
  const ranked = [...best].sort((a, b) => b[1] - a[1]);
  if (!ranked.length || ranked[0][1] < minScore || ranked[0][1] - (ranked[1]?.[1] ?? 0) < minMargin) return answer(voc, null, "none", ranked[0]?.[1]);
  return answer(voc, ranked[0][0], "engine", ranked[0][1]);
}

// resolve("Canda", field, { engines }) -> { value: "ca", words: "Canada", by: "engine", engine: "engine.ngram.v1", score }
// `engines` are running engines from ./engine.js, tried in order, cheapest first; `engine` is the same for one.
// With none, only the code steps run. An engine is woken only when code, and every engine before it, had no answer.
// Each engine may carry its own min_score and min_margin (engine.settings): a likeness of 0.7 means different things
// to different engines.
export async function resolve(said, field, { engine, engines = engine ? [engine] : [], settings = DEFAULTS.resolve, voc = index(field) } = {}) {
  const byCode = resolveByCode(said, voc);
  if (byCode) return byCode;
  const text = fold(said);
  let last = answer(voc, null, "none");
  if (!text) return last;
  const labels = voc.labels.map((l) => l.words), values = voc.labels.map((l) => l.value);
  for (const e of engines) {
    const scores = await e.use((model) => model.score(text, labels, values));
    last = pick(voc, scores, { ...settings, ...e.settings });
    if (last.value !== null) return { ...last, engine: e.id };
  }
  return last;
}

// Resolve every suggested value of a proposal against an action's vocabulary. Fields with no vocabulary pass through untouched.
// Returns the proposal with canonical values, the words to look for on the page, and what could not be resolved:
//   rejected   the vocabulary is closed and the suggestion is not in it: it must not be placed
//   (an open vocabulary's unresolved suggestion passes through as said, to be tried against the page)
export async function resolveProposal(proposal, vocabulary, options = {}) {
  const out = { proposal: { ...proposal }, words: {}, by: {}, rejected: [] };
  for (const [name, field] of Object.entries(vocabulary?.fields ?? {})) {
    if (!Object.hasOwn(proposal, name)) continue;
    const got = await resolve(proposal[name], field, options);
    out.by[name] = got.by;
    if (got.value !== null) { out.proposal[name] = got.value; out.words[name] = got.words; }
    else if (field.closed === true) { delete out.proposal[name]; out.rejected.push(name); }
  }
  return out;
}
