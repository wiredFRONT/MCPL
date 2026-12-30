# harness: the golden layout for tests, and the runner for it

**MCPL:** Ours. Status: draft. The layout was chosen by the founder on 2026-12-30 (one folder per case), following the one-rule-one-folder convention in the library layout.

## The layout

```
<area>/
  harness.mjs                the area's adapter
  cases/
    <case-id>/
      case.json              inputs, and exactly what must come out
      README.md              what this case proves, in a sentence or two
      variants/
        <form-id>.txt        golden: the exact text of each variant for this case
      out/                   generated, git-ignored
        result.json          pass or fail, problems, tokens per setup and variant
        card.svg             a 1200x630 card drawn from result.json
  out/                       generated, git-ignored
    summary.json             totals across the area's cases
    summary.svg
```

Rules, each enforced by the runner or by git:

1. One case, one folder. The folder is the unit of change and review. A case reads nothing from another case.
2. A case folder without a `README.md` fails.
3. `variants/` holds goldens. They are committed. A variant whose text for a case changes fails until a person runs `--write` and the change is reviewed.
4. `out/` is generated and never committed or edited.
5. A variant has a canonical id (`report.grouped.v1`) and is never edited once published, only superseded.
6. A variant must give back what went in. The runner rebuilds the input from each variant's text and fails on a difference.
7. The runner knows folders, setups, variants, goldens, tokens and cards. It knows nothing about any area. An area's knowledge lives in its `harness.mjs`.

## Where cases live

The runner treats every folder under an area that holds a `case.json` as a case, at any depth. An area may keep them in `cases/` (`extensions/kit`) or nest them under what they prove (`extensions/fields/abilities/<group>/<ability>/cases/<case>/`). A case's id is its path with the folder names `cases` and `abilities` left out.

## Areas whose cases need a real page

An adapter may export `start()` and `stop()`; the runner calls them once around all the area's cases. `browser.mjs` gives such an adapter a static server over the repository and one headless Chromium with motion turned off. `host.html` is the page a case's `page.html` is placed in. An adapter may answer `{ skipped: "why" }` for a setup that does not apply to it; the reason is written to the case's result. `extensions/fields` is the first such area.

```
cd tools/harness && npm ci && npx playwright install chromium     once
node tools/harness/run.mjs extensions/fields --check
```

## What gets compared, on every case

| Comparison | Where it is defined | State |
|---|---|---|
| Variants of one thing | the adapter's `variants` | Two report forms: `report.list.v1`, `report.grouped.v1` |
| Small and large setups | `setups.json` | `small` is the case as written and is where correctness is judged. `large` repeats every form 8 times and only measures |
| With and without MCPL | the adapter's `context()` | Size of what a model must read, only. "Without" is a bare form's HTML, which is a lower bound. No model is run, so task success is not compared |
| pytest and unittest | continuous integration | The Python tests are run under both runners |

## Commands

```
node tools/harness/run.mjs extensions/kit            run, write out/, print the table
node tools/harness/run.mjs extensions/kit --check    also fail on any problem; what continuous integration runs
node tools/harness/run.mjs extensions/kit --write    record goldens
python3 tools/harness/png.py extensions/kit          optional: PNG copies of the cards, for posting (needs Playwright)
node --test tools/harness/harness.test.mjs
```

## An adapter

```js
export const area = {
  id, title, what,                       // names for tables and cards
  variants: { "<form-id>": { write(output) -> text, back(text) -> output, keepsOrder } },
  async run(caseDoc, setup, impl) -> { problems: [], output, facts: { fields, events, ms } },
  context(caseDoc, setup, output, variantId) -> { with_mcpl: text, without_mcpl: text },
};
```

`impl` is the implementation under test. Passing another one (a port in another language, wrapped to the same three functions) runs the same case folders against it.

## Not established

- Two areas follow the layout: `extensions/kit` (stand-in controls, fast) and `extensions/fields` (a real page). `examples/firewall/runtime-cases/` and the tests in `views` and `measure` are still flat files.
- Real-page cases run in Chromium only.
- The cards are drawn for a light background only, and their text is English.
- The "without MCPL" arm is a size of input, not a run. A model may need far more than the bare form, or may fail the task; neither is measured.
- The large setup repeats a form. A real large application differs in other ways (many actions, many screens) that this does not model.
- Token counts are for one tokenizer family (see `../tokens/README.md`).
