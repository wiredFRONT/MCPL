// MCPL. A reasoning engine: a small language model is shown a field's options and what was said, and answers with one
// option's number or with 0, "none of these". It is the only kind of engine that can decline on meaning: likeness engines
// score "money" close to "US dollar"; this one is asked whether it IS one of them.
//
// How it is kept cheap enough to run on the same machine as the application, on CPU:
//   - The answer is one token. Every token except the option numbers is ruled out, so nothing is generated and parsed.
//   - The options come first and what was said comes last. The model's work on the options is kept between requests, so
//     a second question about the same field costs only the few tokens of what was said.
//   - The weights are a 4-bit file, mapped from disk. lib/engine.js unloads them when idle.
// Limits of this version: at most 9 values per field (one token per answer), one request at a time.
//
// Optional folder; the only place in MCPL with a model runtime. `npm ci` here, then point MCPL_CHOOSE_MODEL at a GGUF file.
// Runtime: node-llama-cpp (MIT), which carries llama.cpp (MIT). Weights are not in this repository and have their own licence.
import { fold } from "../../lib/fold.js";

export const SYSTEM = "You match what a person said to one option from a list. Reply with the number of the option that means the same thing. If no option means the same thing, reply 0. Reply with the number only.";
const ask = (lines, said) => `Options:\n0. none of these\n${lines.join("\n")}\n\nThe person said: "${said}"`;

// A fragment is not a meaning: under three letters, or the start of two different values' words ("Austr").
// Small models answer these confidently and wrongly, so they never reach the model.
export const isFragment = (said, candidates, values) => said.length < 3 || new Set(candidates.flatMap((c, i) => (c.startsWith(said) ? [values[i]] : []))).size > 1;

export function make({ model = process.env.MCPL_CHOOSE_MODEL, threads = Number(process.env.MCPL_CHOOSE_THREADS ?? 2), settings = { min_score: 0.9, min_margin: 0 } } = {}) {
  const name = String(model ?? "unset").split("/").pop().replace(/\.gguf$/i, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return {
    id: `engine.choose.${name}.v1`,
    claims: ["meaning", "none"],
    settings,
    async load() {
      if (!model) throw new Error("Set MCPL_CHOOSE_MODEL to the path of a GGUF model file.");
      const { getLlama, resolveChatWrapper } = await import("node-llama-cpp");
      const llama = await getLlama({ gpu: false, logLevel: "error" }), lm = await llama.loadModel({ modelPath: model });
      const context = await lm.createContext({ contextSize: 1024, threads }), sequence = context.getSequence(), wrapper = resolveChatWrapper(lm);
      const digit = Array.from({ length: 10 }, (_, d) => lm.tokenize(String(d))).map((t) => (t.length === 1 ? t[0] : null));
      let busy = Promise.resolve(); // one question at a time: they share the kept work on the options
      const stats = { asked: 0, fragments: 0, fresh_tokens: 0 };
      async function choose(said, candidates, values) {
        const order = [...new Set(values)];
        if (order.length > 9 || digit.some((d) => d === null)) return candidates.map(() => 0);
        if (isFragment(said, candidates, values)) { stats.fragments += 1; return candidates.map(() => 0); }
        const lines = order.map((v, k) => { const words = candidates.filter((_, i) => values[i] === v); return `${k + 1}. ${words[0]}${words.length > 1 ? ` (also: ${words.slice(1).join(", ")})` : ""}`; });
        const { contextText } = wrapper.generateContextState({ chatHistory: [{ type: "system", text: SYSTEM }, { type: "user", text: ask(lines, said) }, { type: "model", response: [] }] });
        const tokens = contextText.tokenize(lm.tokenizer), allowed = digit.slice(0, order.length + 1);
        await sequence.adaptStateToTokens(tokens, false);         // keep what is the same as last time
        const rest = tokens.slice(sequence.nextTokenIndex);
        if (!rest.length) { await sequence.eraseContextTokenRanges([{ start: tokens.length - 1, end: tokens.length }]); rest.push(tokens.at(-1)); }
        const out = await sequence.controlledEvaluate(rest.map((t, i) => (i === rest.length - 1 ? [t, { generateNext: { logits: { filter: { tokens: allowed } } } }] : t)));
        const logits = out[rest.length - 1].next.logits, raw = allowed.map((id) => logits.get(id)), top = Math.max(...raw), exp = raw.map((x) => Math.exp(x - top)), sum = exp.reduce((a, b) => a + b, 0), share = exp.map((x) => x / sum);
        stats.asked += 1; stats.fresh_tokens += rest.length;
        // A value scores above zero only if the model preferred it to "none of these".
        return candidates.map((_, i) => { const p = share[order.indexOf(values[i]) + 1]; return p > share[0] ? p : 0; });
      }
      return {
        stats,
        score(said, candidates, values = candidates.map((_, i) => i)) { const next = busy.then(() => choose(fold(said), candidates, values)); busy = next.catch(() => {}); return next; },
        async unload() { await busy; await context.dispose(); await lm.dispose(); },
      };
    },
  };
}
export const engine = make();
