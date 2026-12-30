# contract: one place for every shared word and default (draft)

**MCPL:** Ours. Status: draft, not accepted.

`contract.json` holds what more than one file needs to agree on: the event type prefix and names, outcomes, reasons, field statuses, the three kinds of skipped, guide controls, and default settings. `contract.js` is generated from it. Python reads the JSON directly.

```
python3 tools/contract.py --write    after editing contract.json
python3 tools/contract.py --check    what continuous integration runs
```

`--check` fails when: the generated file is stale; a schema's list differs from the contract's; a source file types the event prefix by hand; a source file holds its own list of event names. The four tests in `tools/test_contract.py` prove it catches each of these.

## Settings

`config.js` exports `resolve(...layers)`. Layers are merged in order over the contract's defaults: the application's settings, then one element's or one call's. A key the contract does not define is refused with a sentence naming the known keys, as is a value of the wrong type. A misspelt setting therefore stops the guide instead of being silently ignored.

| Setting | Default | What it changes |
|---|---|---|
| `measure.min_n` | 30 | The sample size below which a share is marked low |
| `sink.enabled` | true | Whether the kit sends events at all |
| `sink.flush_ms` | 3000 | How long events wait before a batch is sent |
| `sink.max_batch` | 40 | The batch size that triggers a send at once |
| `guide.pointer` | `pointer.spotlight.v1` | Which pointer part draws the guide |

There are no named profiles ("small", "large"). A profile is a named set of overrides, and nothing measured yet says what a small or a large application should set differently. The layering is what a profile will be built from when a measurement gives it values.

## The rules this folder exists to enforce

1. **A shared word is written once.** If two files need the same name, number or list, it goes in the contract and both read it.
2. **A list in a schema and a list in code are the same list.** The check compares them.
3. **A threshold is a setting, not a number in a function.** `summarize()` takes `min_n`; the kit's sender takes its sizes from settings.
4. **Behaviour that varies by application is data the application supplies.** The lexicon, a guide, a deployment policy and settings are files. Code does not branch on an application's name.
5. **Code does everything that can be computed. A model chooses and phrases.** Classifying a field, dropping a suggestion for a secret, deciding a proposal, building the report and counting events are all code and cost no tokens. A model picks which declared action or guide to use.
6. **A published part is never edited.** A different size or wording is a new version. This is why `pointer.spotlight.v1` still holds its own pixel sizes: they are part of what v1 is.

## What the audit found and did not fix (2026-12-30)

| Where | The habit | Why it was left |
|---|---|---|
| `extensions/fields/index.html` | The demo has its own asking code and its own wording for fields, a second copy of what `kit/mcpl.js` does. Its watch-mode timings are numbers in the page | The demo offers two pointer parts and a watch mode the kit does not have. Moving it onto the kit needs the kit to accept an asking function; not done |
| `.ai/fabric/` | Keeps its own copy of the type prefix, and fixed numbers for rows shown and refresh time | It is installed on its own, without `extensions/`. The check confirms its prefix extends the contract's. Its numbers are not settings |
| `tools/tokens/count.mjs` | The list of surfaces is written in the tool | A surface needs code to produce its text. A new one that is forgotten is not caught |
| `.github/workflows/checks.yml` | Every test command is listed by hand | A new test file that nobody adds to the list never runs |
| The guided-entry report | Its shape is defined by code, by the conformance cases and by two published forms (`fields/lib/report-forms.js`), with no schema | A report schema is a new definition; proposed, not written |
| `extensions/runtime/decide.py` | The decision path exists in Python only, with its reason words typed in the function | The check confirms its outcomes are in the contract. Reasons are checked through the event schema by the existing tests |
| The two demo artifacts | Library files now import from `../../contract/`, outside each page's own folder | The artifacts were not updated. They still run their earlier files. Updating them needs a step that packs a page with what it imports |
