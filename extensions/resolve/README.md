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
| `engine.choose.*` | `engines/choose` | a small language model shown the options, which may answer "none". Constrained to option numbers | meaning, typo, none | **does not meet the floor; not in any chain** |

`engines/choose` is the only folder with a model runtime (`@huggingface/transformers`, Apache-2.0, ONNX on CPU). It is optional, needs `npm ci` in that folder, and nothing else in MCPL imports it.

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

### Model engines tried for meaning (2026-12-31, dev only, 2 CPU cores)

On the 40 dev examples that code and `ngram` could not settle:

| Engine | Size | Right | Wrong | Missed | Per answer | Memory | Load |
|---|---|---|---|---|---|---|---|
| Embedding likeness, all-MiniLM-L6-v2 | 22M | no threshold separates right from wrong | | | 3 ms | 0.2 GB | 1 s |
| Embedding likeness, bge-base-en-v1.5 | 109M | the same | | | 10 ms | 0.4 GB | 2 s |
| Embedding likeness, multilingual-e5-small | 118M | the same | | | 5 ms | 0.5 GB | 2 s |
| Constrained choice, Qwen2.5-0.5B-Instruct q4 | 0.5B | 5 | 35 | 0 | 1.1 s | 2.2 GB | 10 s |
| Constrained choice, Qwen2.5-1.5B-Instruct q4 | 1.5B | 23 | 13 | 4 | 3.4 s | 4.2 GB | 42 s |

What that shows:

- **Likeness cannot decline.** An embedding model scores "money" 0.75 against "US dollar" and "Spain" 0.69 against "France". For all three models the highest-scoring wrong or should-be-none example scored above every correct one. The embedding engine was removed; it is not safe to fill a form from.
- **A model that is asked can decline, and size matters.** The same prompt and constraint went from 5 right at 0.5B to 23 at 1.5B, and the 1.5B model answered "none" correctly 14 times. It was still wrong 13 times, some at 0.92 confidence, so no threshold makes it safe either.
- None of the model engines was run on the held-out sets. They failed on dev.

## What this does not show

- Every example was written by hand, by the same author as the resolver. They are not real use.
- The held-out sets are held out from threshold choice, not from the author: the same person wrote both splits on the same day, with the same idea of what a typo looks like.
- No model at 3B or above was run: this machine has 2 cores and 7 GB. Nothing was run on a GPU. The timings above are for this machine only.
- No model was fine-tuned. Every model result is an off-the-shelf model with one prompt.
- `engines/choose` handles at most 9 values per field.
- The server is tested with a native engine. It has not served a model, and has not been deployed.
- Resolution is not measured in use: no event says which step or engine answered. Adding one is a change to the event contract.
