# Resolve: from what was said to a value an action accepts

**MCPL.** An AI suggests "Canada", "canada", "USA" or "Canda". The action accepts `ca` and `us`. This module turns one into the other, or says it cannot. It is its own boundary: nothing here knows about pages, guides or pointers, and it can be used without them.

## Layout

```
resolve/
  vocabulary.schema.json     the values a field accepts and the words for them
  lib/
    fold.js                  words compared the way a person reads them
    vocabulary.js            check a vocabulary and index it
    resolver.js              the steps, in order; resolve() and resolveProposal()
    engine.js                run something expensive only while it is used
  engines/
    <name>/engine.js         one folder per engine. `ngram` is the native one
  eval/
    sets/<set>/              vocabulary.json and examples.json, one folder per set
    run.mjs                  measure an engine; fail below the floor
  resolve.test.js
```

## A vocabulary

**UPSTREAM shape.** A field's values are a `oneOf` list of `{ const, title }`, the titled choice of JSON Schema 2020-12 that MCP elicitation uses (SEP-1330; read 2026-12-31 through search extracts, status `research`).

**MCPL adds** `alt` and `hidden` on an entry (other words for the value; `hidden` is matched and never shown), named after SKOS `altLabel` and `hiddenLabel`, and `closed` on the field: the list is every value there is.

```json
{ "schema": 1, "action": "set_region", "fields": {
  "country": { "closed": true, "oneOf": [
    { "const": "ca", "title": "Canada" },
    { "const": "us", "title": "United States", "alt": ["USA", "America"] } ] } } }
```

Words that lead to two values are refused when the vocabulary is read, with both named.

## The steps

| Step | What it is | Cost |
|---|---|---|
| `exact` | the words are a value or its title, as written | code |
| `spelling` | the same once case, accents, punctuation and spacing are ignored | code |
| `alias` | a declared other word | code |
| `engine` | something that scores likeness; asked only when the three above fail | the engine's |
| `none` | nothing is close enough, or two values are too close to call | none |

A wrong value is worse than no value: it puts something in a form nobody asked for. So an engine's answer is taken only at or above `min_score` and only when it leads the next value by `min_margin`. Both are settings (`defaults.resolve` in the contract).

## Engines and the lifecycle

An engine is `{ id, claims, settings?, load() }`; `load()` returns `{ score(said, candidates, values?), unload?() }`. `claims` lists the kinds of example it says it can settle. `settings` are its own `min_score` and `min_margin`: a likeness of 0.7 means different things to different engines. `values[i]` says which value candidate `i` is a label of.

Engines are asked in order, cheapest first. The first that gives a value answers, and the answer names it.

`lib/engine.js` runs any engine through four states:

| State | Meaning |
|---|---|
| `cold` | never loaded. Nothing is loaded until the first request that everything before it could not answer |
| `warming` | loading. Everyone waiting shares the one load |
| `warm` | loaded and answering |
| `dormant` | unloaded after `idle_ms` with nothing in flight. The next request loads it again |

It never unloads under a request in flight. A failed load leaves it usable. `stats` counts loads, unloads, uses and load times.

| Engine | Folder | What it is | Claims | State |
|---|---|---|---|---|
| `engine.ngram.v1` | `engines/ngram` | shared three-letter groups. Native: no weights | exact, spelling, alias, typo, none | measured, in the default chain |
| `engine.edits.v1` | `engines/edits` | how few slips of the hand separate two spellings, swaps included. Native | typo | measured, in the default chain |
| `engine.remote.v1` | `engines/remote` | asks a resolver server to score | whatever the server's engine claims | tested over HTTP |
| `engine.choose.*` | `engines/choose` | a small language model shown the options, which may answer "none". One constrained token; llama.cpp on CPU | meaning, none | **does not meet the floor; not in any chain** |

`engines/choose` is the only folder with a model runtime (`node-llama-cpp`, MIT, carrying llama.cpp, MIT). It is optional, needs `npm ci` in that folder and `MCPL_CHOOSE_MODEL` pointing at a GGUF file, and nothing else in MCPL imports it. No weights are in this repository.

## The server

`server/serve.mjs` runs one engine as a service with the same lifecycle: `POST /score`, `GET /state`. It is where a model engine belongs when it is too large for a page: beside the GPU, once, for every application. The page keeps the code steps and the native engines; only what they cannot settle crosses the network.

It never logs what was said, requires a bearer token unless bound to the local machine, and caps request size and candidate count.

```
MCPL_RESOLVE_TOKEN=... node extensions/resolve/server/serve.mjs --engine <path> --host 0.0.0.0 --port 8787 --idle-ms 300000
```

## Measuring

```
node extensions/resolve/eval/run.mjs                      the native engines, every set
node extensions/resolve/eval/run.mjs --split held-out     only the held-out sets
node extensions/resolve/eval/run.mjs --check              exit 1 below the floor
node extensions/resolve/eval/run.mjs --engine a.js,b.js   other engines, in that order
```

Three numbers: **right**, **wrong** (a value, and not the right one: the costly kind) and **missed** (none, when a value was wanted: the person is asked instead). The floor, `defaults.resolve.min_accuracy`, is 92% and applies to the kinds the engines claim. Every kind is measured and shown either way.

Eight sets, 228 examples, in two splits:

- **dev** (countries, plans, currencies, statuses): thresholds may be chosen on these.
- **held-out** (priorities, payments, frequencies, roles): written before any model was run and before any threshold was chosen. No threshold may be chosen by looking at them.

### Native engines (2026-12-31)

| | dev: claimed | dev: all | held-out: claimed | held-out: all | Wrong |
|---|---|---|---|---|---|
| `ngram` alone | 93 of 100 | 93 of 114 | 75 of 86 (87%, below the floor) | 75 of 114 | 0 |
| `ngram` then `edits` | 100 of 100 | 100 of 114 | **86 of 86** | 86 of 114 | 0 |

`ngram` alone looked like 93% on dev and was 87% on held-out: typos with swapped letters. `edits` was added for that, its thresholds (0.75, 0.2) chosen on dev as the strictest pair with no wrong value, then run on held-out once.

Meaning ("once a year", "Visa", "can only look"): 0 of 14 on dev and 0 of 28 on held-out. No native engine claims it.

### A reasoning model on CPU, on the same machine (2026-12-31)

The question: does a model of about 2B parameters get there, and can it run on CPU beside the application it serves?

`engines/choose` runs a 4-bit GGUF file through llama.cpp. Machine: 2 cores of a 2.1 GHz Xeon, 7 GB, no GPU.

**Cost, measured through `server/serve.mjs` with gemma-2-2b-it (1.7 GB file):**

| | 2 threads | 1 thread |
|---|---|---|
| First request, including the load | 4.2 s | 5.4 s |
| Warm, another question about the same field | 0.24 to 0.34 s | 0.44 to 0.50 s |
| Warm, switching to a different field | 0.75 s | 1.3 to 1.4 s |
| Four requests at once (answered one after another) | 1.5 s | 2.7 s |
| Memory while warm | 3.9 GB | 3.8 GB |
| Memory once dormant | 0.34 GB | 0.33 GB |
| First request after waking | 3.9 s | 5.1 s |

So on cost it can share a machine with the application: a third of a second per answer on two cores, and the memory comes back when it sleeps. Two things made that possible. The answer is one constrained token, so nothing is generated. And the options are kept between requests, so a question costs about 13 to 18 new tokens, not the whole prompt. The earlier ONNX build of the same idea took 3.4 s per answer and 42 s to load.

**Quality, whole chain (code, `ngram`, `edits`, then the model), held-out sets, 114 examples:**

| Last engine in the chain | Params | Right | Wrong | Missed | Accuracy | Licence of the weights |
|---|---|---|---|---|---|---|
| none (native only) | | 86 | 0 | 28 | 75.4% | |
| Qwen2.5-1.5B-Instruct | 1.5B | 90 | 3 | 21 | 78.9% | Apache-2.0 |
| granite-3.3-2b-instruct | 2.5B | 98 | 5 | 11 | 86.0% | Apache-2.0 |
| **gemma-2-2b-it** | 2.6B | **99** | **10** | 5 | **86.8%** | Gemma Terms of Use (not an open-source licence) |
| Qwen3-4B-Instruct-2507 | 4B | 106 | 5 | 3 | 93.0% | Apache-2.0 |

What the model itself did on the 48 held-out examples that reached it (28 meaning, 20 that should be none): gemma-2-2b 33 right, 10 wrong, 5 missed; Qwen3-4B 40 right, 5 wrong, 3 missed.

The configuration (model, prompt, confidence floor of 0.9, fragment guard) was frozen on the dev sets, where gemma-2-2b had 30 right and **0 wrong** of 33. On held-out it had 10 wrong. The dev result did not carry over.

What that shows:

- **About 2B, off the shelf, does not reach 92%.** It reaches 87% with 10 wrong values in 114. The wrong ones are confident: "cheque" to card, "manager" to admin, "quarterly" to monthly, all at 0.99 or above. No confidence floor removes them.
- **4B reaches 93% overall and is still wrong 5 times.** Size helps, steadily: 1.5B, 2.5B, 2.6B, 4B give 79%, 86%, 87%, 93%.
- **The failure is declining, not understanding.** gemma-2-2b got 19 of 28 meanings right. It lost most on words that are near the list but not in it. That is the behaviour training on real refusals would target.
- Also tried on dev and dropped: SmolLM2-1.7B and Qwen3-1.7B (6 of 33 each), Llama-3.2-3B (23 of 33, 10 wrong); embedding likeness with three models, which cannot decline at all ("money" scores 0.75 against "US dollar").

`engines/choose` is **not in the default chain**. It is there to be measured and improved.

## What this does not show

- Every example was written by hand, by the same author as the resolver. They are not real use.
- The held-out sets are held out from threshold choice, not from the author: the same person wrote both splits on the same day, with the same idea of what a typo looks like.
- Nothing was run on a GPU, and nothing above 4B. The timings are for this machine only: 2 cores, and nothing else competing for them. An application under load on the same cores was not simulated.
- No model was fine-tuned. Every model result is an off-the-shelf model, 4-bit, with one prompt. Other quantizations were not compared.
- The held-out sets have now been run several times. No setting was changed after seeing them, but they are no longer unseen by the author.
- `engines/choose` handles at most 9 values per field.
- The server is tested in CI with a native engine only. It served the model above on this machine, once, by hand. It has not been deployed.
- Resolution is not measured in use: no event says which step or engine answered. Adding one is a change to the event contract.
