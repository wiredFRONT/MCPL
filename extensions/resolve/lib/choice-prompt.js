// MCPL. The one way a field's options and what was said are put to a language model. The reasoning engine asks with it,
// and the teaching page writes training lines with it, so a model is trained on exactly the question it will be asked.
export const SYSTEM = "You match what a person said to one option from a list. Reply with the number of the option that means the same thing. If no option means the same thing, reply 0. Reply with the number only.";

// `candidates` are label words and `values[i]` says which value candidate i is a label of. Each value is one numbered
// line with all its words; 0 is always "none of these". Returns the values in line order and the question.
export function question(said, candidates, values) {
  const order = [...new Set(values)];
  const lines = order.map((v, k) => { const words = candidates.filter((_, i) => values[i] === v); return `${k + 1}. ${words[0]}${words.length > 1 ? ` (also: ${words.slice(1).join(", ")})` : ""}`; });
  return { order, user: `Options:\n0. none of these\n${lines.join("\n")}\n\nThe person said: "${said}"` };
}
