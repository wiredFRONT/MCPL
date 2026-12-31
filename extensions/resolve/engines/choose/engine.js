// MCPL. A reasoning engine: a small instruction-following language model is shown the options and what was said, and
// may answer with one option's number or with 0, "none of these". It is the only engine that can decline on meaning:
// likeness engines score "money" close to "US dollar"; this one is asked whether it IS one of them.
//
// The answer is constrained, not parsed: at the one step the model writes, every token except the option numbers is
// ruled out, so it cannot answer with anything that is not an option. The score is the share of probability the chosen
// number got among the allowed ones. Limit of this version: at most 9 values, so that every answer is one token.
//
// Optional folder; the only place this model runtime is used. Needs `npm ci` here; downloads weights on first load.
// Runtime: @huggingface/transformers (Apache-2.0), ONNX on CPU. Weights: MODEL below, under its own licence.
export const MODEL = process.env.MCPL_CHOOSE_MODEL ?? "onnx-community/Qwen2.5-0.5B-Instruct";
const SYSTEM = "You match what a person said to one option from a list. Reply with the number of the option that means the same thing. If no option means the same thing, reply 0. Reply with the number only.";

export function make({ model = MODEL, dtype = "q4", settings } = {}) {
  return {
    id: `engine.choose.${model.split("/").pop().toLowerCase().replace(/[^a-z0-9]+/g, "-")}.v1`,
    claims: ["meaning", "typo", "none"],
    ...(settings ? { settings } : {}),
    async load() {
      const { AutoModelForCausalLM, AutoTokenizer } = await import("@huggingface/transformers");
      const tokenizer = await AutoTokenizer.from_pretrained(model), lm = await AutoModelForCausalLM.from_pretrained(model, { dtype });
      const digit = Array.from({ length: 10 }, (_, d) => tokenizer.encode(String(d), { add_special_tokens: false })).map((ids) => (ids.length === 1 ? ids[0] : null));
      return {
        // `values[i]` says which value candidate i is a label of, so each value is shown once with all its words.
        async score(said, candidates, values = candidates.map((_, i) => i)) {
          const order = [...new Set(values)];
          if (order.length > 9 || digit.some((d) => d === null)) return candidates.map(() => 0);
          const lines = order.map((v, k) => { const words = candidates.filter((_, i) => values[i] === v); return `${k + 1}. ${words[0]}${words.length > 1 ? ` (also: ${words.slice(1).join(", ")})` : ""}`; });
          const text = tokenizer.apply_chat_template([{ role: "system", content: SYSTEM }, { role: "user", content: `Options:\n0. none of these\n${lines.join("\n")}\n\nThe person said: "${said}"` }], { tokenize: false, add_generation_prompt: true });
          const allowed = digit.slice(0, order.length + 1); let share = null;
          const only = (_ids, logits) => { // rule out everything but the option numbers, and note how sure the model was
            const row = logits.data, kept = allowed.map((id) => row[id]), top = Math.max(...kept), exp = kept.map((x) => Math.exp(x - top)), sum = exp.reduce((a, b) => a + b, 0);
            share = exp.map((x) => x / sum); row.fill(-Infinity); allowed.forEach((id, k) => { row[id] = kept[k]; }); return logits;
          };
          await lm.generate({ ...(await tokenizer(text)), max_new_tokens: 1, do_sample: false, logits_processor: [only] });
          // No value scores higher than "none" unless the model preferred it to "none".
          return candidates.map((_, i) => { const p = share[order.indexOf(values[i]) + 1]; return p > share[0] ? p : 0; });
        },
        async unload() { await lm.dispose?.(); },
      };
    },
  };
}
// NOT MEASURED AS SAFE. On the dev sets (2026-12-31, 2 CPU cores, q4), on the 40 examples code could not settle:
//   Qwen2.5-0.5B-Instruct   5 right, 35 wrong, 0 missed    1.1 s each, 2.2 GB
//   Qwen2.5-1.5B-Instruct  23 right, 13 wrong, 4 missed    3.4 s each, 4.2 GB, 42 s to load
// No score threshold separates the right answers from the wrong ones for either. Do not put this in a chain that fills
// forms until a model measured with eval/run.mjs meets the floor with no wrong values. See ../../README.md.
export const engine = make();
