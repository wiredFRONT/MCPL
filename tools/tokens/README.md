# tokens: a budget for everything MCPL puts in front of a model

**MCPL:** This tool and its findings are ours. Status: draft.

A "surface" is one text a model reads because of MCPL: a tool definition, the answer to a proposal, the report after guided entry, the line that offers a guide, a skill's header. `count.mjs` produces each surface from the repository's own files, counts its tokens, and compares the count with a recorded ceiling in `budget.json`. Continuous integration fails when a surface grows past its ceiling or a new surface has none. A surface may shrink freely; to let one grow, a person runs `--write` and the change is reviewed.

```
cd tools/tokens && npm ci          once
node tools/tokens/count.mjs          the table
node tools/tokens/count.mjs --forms  the table, plus the report in four forms
node tools/tokens/count.mjs --check  what continuous integration runs
node --test tools/tokens/tokens.test.mjs
```

## What the first count shows (2026-12-30, o200k_base)

| Finding | Numbers | What follows |
|---|---|---|
| Not sending a guide's steps to the model is the largest saving measured | Offer (id, action, title): 22 tokens. Whole guide: 201 | Keep it a rule: a model chooses a guide, it never reads one |
| Pretty-printed JSON costs nearly double | 7-field report: 96 minified, 179 indented | Nothing MCPL returns to a model is indented |
| The report repeats `"field"`, `"status"` and `"skipped_by"` on every line | 7-field report: 96 as it is, 51 grouped by outcome, 43 as plain lines | A grouped form is 33% to 69% smaller on the four conformance cases and loses nothing but field order (tested). Changing the report is a decision; it is proposed, not made |
| One tool definition is the heaviest single surface | `create_access_rule`: 188 tokens, of which the description is 26 | The input schema is the cost, not the prose. An application with 50 such actions would list about 9,400 tokens of definitions before the person says anything. That figure is 188 multiplied by 50, not a measurement |
| A skill's header is paid for the whole session | Fabric status skill: 70 in the header, 147 in the body | The header is where to cut; the body costs nothing until used |

## Not established

- **These are not Claude's counts.** The counter is the published encoding of OpenAI's GPT-4o family, run offline. Other model families tokenize differently. The numbers compare two forms of one text reliably; they are not a bill for any model but that family. An exact count for another model needs that vendor's own counter, which was not called.
- **A host may re-word a tool definition before the model sees it.** What is counted is the JSON MCPL emits. How each host lays it out in the model's context is the host's and was not read.
- **Cached input is not modelled.** Vendors price repeated prefixes lower. Which surfaces sit in a stable prefix, and so cost less on later turns, is not measured.
- **Output tokens are not counted.** What the model writes to call an action or answer the person is not a surface here.
- **No real conversation was measured.** Every surface is one text in isolation. Tokens per completed task, the figure that matters, needs the evaluation harness, which does not exist.
- **Smaller is not proven better.** A model may misread a terse form. No form change should ship without a check that models still act correctly on it.

## Open

- Whether the report changes to the grouped form (the founder's decision).
- A way to list actions without sending every input schema up front. UPSTREAM mechanisms for this were named in research run R4 and were not re-read here.
- A second counter in this tool for at least one other model family.
