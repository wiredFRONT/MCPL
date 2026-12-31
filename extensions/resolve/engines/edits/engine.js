// MCPL. A second native engine: likeness by how few slips of the hand separate two spellings.
// One slip is a letter added, dropped, changed, or two neighbours swapped ("Frnace", "grwoth"); the swap is what the
// n-gram engine handles badly, because one swap breaks three of its letter groups at once.
// Score: 1 - slips / length of the longer text, compared with each label as a whole. No weights, no download.
// It claims typos only, and is asked after the n-gram engine.
function slips(a, b) {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j += 1) rows[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) for (let j = 1; j <= b.length; j += 1) {
    const cost = a[i - 1] === b[j - 1] ? 0 : 1;
    rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
  }
  return rows[a.length][b.length];
}

export const engine = {
  id: "engine.edits.v1",
  claims: ["typo"],
  // Chosen on the dev sets only (see ../../README.md): the strictest pair at which no dev example resolved to a wrong value.
  settings: { min_score: 0.75, min_margin: 0.2 },
  // A text of one or two letters is not a misspelling of anything: there is too little of it to judge.
  async load() { return { score: (said, candidates) => candidates.map((c) => (said.length < 3 ? 0 : 1 - slips(said, c) / Math.max(said.length, c.length))) }; },
};
