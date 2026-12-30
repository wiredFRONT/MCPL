# diagnostics: one page that says how the framework is doing

**MCPL:** Ours. Status: draft.

```
node tools/diagnostics/build.mjs      run every check, write tools/diagnostics/out/site/
node --test tools/diagnostics/diagnostics.test.mjs
```

`build.mjs` runs the checks this repository already has and writes what they say to `data.json`: every area that follows the golden layout (found by folder, not listed by hand), the ability folders, the token budget, and the contract check. `page.html` draws it with the primitives in `extensions/ui/`. The site folder is self-contained: the page, its data and the modules it imports. Nothing on the page is typed in, and it loads nothing from anywhere else (tested).

The page goes sentence, picture, table in each section:

| Section | The sentence | The picture | The table |
|---|---|---|---|
| Headline and tiles | What needs attention, or that nothing does | Four tiles | none |
| What a guide can do today | How many kinds of thing a guide may need | One bar by state | Every ability, filtered by state or searched |
| Guide runs | What a run is and when it passes | Pass or fail per run | Per run: setups, fields, events, tokens per form |
| What a model has to read | The saving, and that it is input size only | Bars: with MCPL in each form, and without | Every text against its limit |
| What this page does not tell you | Three things no check here measures | none | none |

## Not established

- The page shows the framework's own checks. It does not show an application's measurements; the staff view in `extensions/measure/` does that, from events, and is not yet built from these primitives.
- A person who is not a developer has not been asked whether the page is clear.
- The headline is computed from four checks. A check that is added later appears as a tile only if `build.mjs` is told about it.
