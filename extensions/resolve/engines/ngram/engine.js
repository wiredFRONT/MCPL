// MCPL. The native engine: likeness by shared letter groups. No weights, no download, no network; it runs anywhere code runs.
// It claims what spelling can settle: a typo, a dropped or swapped letter, a missing word. It does not know meaning:
// "the States" is not like "United States" to it in any way that separates it from "United Kingdom". A model engine claims that.
// Score: the Dice coefficient over padded three-letter groups, 0 (nothing shared) to 1 (the same).
const groups = (text) => { const padded = `  ${text} `, out = new Map(); for (let i = 0; i < padded.length - 2; i += 1) { const g = padded.slice(i, i + 3); out.set(g, (out.get(g) ?? 0) + 1); } return out; };
function dice(a, b) {
  let shared = 0, total = 0;
  for (const [g, n] of a) { shared += Math.min(n, b.get(g) ?? 0); total += n; }
  for (const n of b.values()) total += n;
  return total ? (2 * shared) / total : 0;
}

export const engine = {
  id: "engine.ngram.v1",
  claims: ["exact", "spelling", "alias", "typo", "none"],
  // Nothing to load. The shape is the same as a model's so the lifecycle and the evaluation treat every engine alike.
  async load() { return { score: (said, candidates) => { const s = groups(said); return candidates.map((c) => dice(s, groups(c))); } }; },
};
