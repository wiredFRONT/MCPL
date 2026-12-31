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

An engine is `{ id, claims, load() }`; `load()` returns `{ score(said, candidates), unload?() }`. `claims` lists the kinds of example it says it can settle.

`lib/engine.js` runs any engine through four states:

| State | Meaning |
|---|---|
| `cold` | never loaded. Nothing is loaded until the first request that code could not answer |
| `warming` | loading. Everyone waiting shares the one load |
| `warm` | loaded and answering |
| `dormant` | unloaded after `idle_ms` with nothing in flight. The next request loads it again |

It never unloads under a request in flight. A failed load leaves it usable. `stats` counts loads, unloads, uses and load times.

`engines/ngram` is the native engine: likeness by shared three-letter groups. No weights, no download, no network. It claims spelling and typos. It does not know meaning, and says so in its `claims`.

A model is added as another folder under `engines/` with the same three members. None exists yet.

## Measuring

```
node extensions/resolve/eval/run.mjs            the table
node extensions/resolve/eval/run.mjs --check    exit 1 below the floor
node extensions/resolve/eval/run.mjs --engine path/to/engine.js
```

Three numbers: **right**, **wrong** (a value, and not the right one: the costly kind) and **missed** (none, when a value was wanted: the person is asked instead). The floor, `defaults.resolve.min_accuracy`, is 92% and applies to the kinds an engine claims. Every kind is measured and shown either way.

First run of the native engine, 2026-12-31, on 114 examples in four sets:

| Kind | n | Right | Wrong | Missed |
|---|---|---|---|---|
| exact | 15 | 15 | 0 | 0 |
| spelling | 17 | 17 | 0 | 0 |
| alias | 21 | 21 | 0 | 0 |
| typo | 27 | 20 | 0 | 7 |
| meaning (not claimed) | 14 | 0 | 0 | 14 |
| none | 20 | 20 | 0 | 0 |
| **claimed** | 100 | 93 | 0 | 7 |
| **everything** | 114 | 93 | 0 | 21 |

## What this does not show

- The examples were written by hand, by the same author as the resolver, on the same day. They were written before the first run and the thresholds have not been changed since, but they are not real use. 93% here predicts nothing about a real application.
- 93 of 100 is one example above the floor of 92. It is not a margin.
- Letter swaps are the native engine's weak point ("Frnace", "grwoth"): 7 of 27 typos are missed.
- Nothing resolves meaning ("the States", "quid"). That is the job a model engine would be measured on, with the same command.
- No model engine has been written, loaded or hosted. The lifecycle is tested with a stand-in that loads slowly and with the native engine, which has nothing to load.
- Resolution is not measured in use: no event says which step answered. Adding one is a change to the event contract.
