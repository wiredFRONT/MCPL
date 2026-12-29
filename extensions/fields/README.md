# MCPL fields and guided entry (draft)

**MCPL:** This folder is a first draft of how a person enters values with an AI's help. It is not accepted MCPL.

## The common layer is HTML, not the framework

UPSTREAM (research): the HTML Living Standard defines autofill field names for a control, among them `new-password`, `current-password`, `one-time-code` and the `cc-*` names (page dated 2026-12-21, read 2026-12-28 through a summarizing fetch).

UPSTREAM (research): the same standard defines the input type states, among them hidden, text, search, tel, url, email, password, date, month, week, time, datetime-local, number, range and color (read 2026-12-28 by R4 as search-result extracts).

**MCPL:** the lexicon has no term for `color`, so a colour input is classified `unknown` and treated as person-only. That is safe and wrong; it needs a term.

**MCPL:** Whatever framework renders a form, the browser receives `input`, `select` and `textarea` elements with a type, a name, a label and often an autofill name. MCPL classifies from those. Frameworks differ in how a form is submitted, which is the action entry's business (`core/`), not this folder's.

## Lexicon

**MCPL:** `lexicon.json` holds the terms MCPL uses for a thing a person enters and the rules that assign them. Each term has one `fill`:

| Fill | Meaning | Terms |
|---|---|---|
| `assisted` | An AI may suggest a value; the person confirms or changes it | `text`, `long-text`, `email`, `phone`, `url`, `number`, `date`, `choice`, `toggle` |
| `person-only` | Only the person enters it; no AI value is placed there and none is reported back | `secret`, `one-time-code`, `payment-card`, `file`, `unknown` |

- **MCPL:** A rule that makes a control `person-only` always wins over one that would make it `assisted`.
- **MCPL:** A control nothing can classify is `unknown`, and `unknown` is `person-only`. Classification never passes on missing information.
- **MCPL:** The name rule (`secret_words`) is a heuristic over the control's name, id and label. It can be wrong in both directions; a declared field entry overrides it.

## Pieces

| File | What it does |
|---|---|
| `field.schema.json` | One field entry: name, label, term, fill, where it is on the page |
| `lib/classify.js` | Term and fill from a plain description of a control. No DOM, so it runs anywhere |
| `lib/scan.js` | Reads a form on the page and returns its field entries: the work list for that screen |
| `lib/collect.js` | `plan()` pairs fields with an AI's suggestions and drops any suggestion for a `person-only` field. `run()` walks the person through. `report()` is what goes back to the AI |
| `parts/pointer.box.v1.js` | The spotlight: one box around the control, the rest dimmed, a short label |
| `index.html` | A demo on an example form |

**MCPL:** The pointer is one element moved with `transform`. It re-measures on scroll, resize and when the control changes size, and does nothing while the page is still. It never intercepts typing or clicks. It is a registered part (`registry.json`) under the same rule as view parts: never edited, only superseded.

**MCPL:** Events are CloudEvents (`../runtime/event.schema.json`): `field.pointed`, `field.filled` with a status, and `field.discarded` when an AI suggested a value for a `person-only` field. Events carry the field's name and term, never a value.

```
node --test extensions/fields/fields.test.js
python3 extensions/views/check_views.py --folder extensions/fields
```

## Open

- `lib/collect.js` and the pointer are exercised in a browser by hand and by one scripted run; they have no automated browser test in continuous integration.
- `setValue()` sets a control's value through the element prototype and fires `input` and `change`, so a framework that tracks input state sees it. UNVERIFIED against any specific framework version.
- Filling the page's controls is the "show" route. The "do" route sends the collected values to the application's own action handler through `../runtime/decide.py`. The two are not connected yet.
- A `person-only` value typed into the page is still in the page. This draft keeps it from the AI; it does not protect it from other scripts on the page.
- The scanner reads only native controls. Custom widgets built from `div`s are not seen and need a declared field entry.
- The pointer's label can cover the control's own label. A second version should place it clear of it.
