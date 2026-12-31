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
| `lib/scan.js` | Walks a form and asks the handlers under `abilities/` which controls are fields |
| `lib/native.js` | What handlers for the browser's own controls share: naming, finding, setting, reading |
| `lib/collect.js` | `plan()` pairs fields with an AI's suggestions and drops any suggestion for a `person-only` field. `fillStep()` handles one field. `run()` walks the fields in order. `report()` is what goes back to the AI |
| `guide.schema.json` | How an application declares a guide as data: an id (`guide.name.vN`, never edited, only superseded), the action it serves, and steps of kind `show`, `press` or `fields`. The words are the application's; an AI does not write steps. `samples/connect-store.guide.json` is the demo's |
| `lib/guide.js` | `fromDoc()` turns a declared guide into steps; a `fields` step reads its form only when it is reached. `guide()` leads a person across a whole screen in one line of steps: `show` (look here, press Next), `press` (the step ends when the person presses the lit control itself), and field steps, which go through the same `fillStep()`. Back, Skip and Stop are answers |
| `parts/pointer.box.v1.js` | One box around the control, the rest dimmed, a short label above it |
| `parts/pointer.spotlight.v1.js` | The spotlight: the page dims, one control stays lit, the light glides to the next and pulses twice. A card beside it carries the step count, the words, Back, Skip, Next and Stop; on a screen under 600px wide the card is a sheet on the bottom edge, or the top when the control is low. A `person-only` field is lit in the stop colour with a line saying the AI never sees it. Esc stops the guide |
| `index.html` | A demo on an example app screen. It plays by itself when opened (not when the device asks for less motion, or with `?still`), and `Guide me` hands it to the person. The pointer part is chosen from a list, so the two can be compared on the same steps |

**MCPL:** A pointer part exports `pointer(doc)` with `point(el, label, { lock })`, `clear()` and `remove()`. A part that carries its own words also exports `say()` and `answer()`; the demo falls back to a bar on the bottom edge for a part that does not. Each pointer is moved with `transform`. It re-measures on scroll, resize and when the control changes size, and does nothing while the page is still. It never intercepts typing or clicks. It is a registered part (`registry.json`) under the same rule as view parts: never edited, only superseded.

**MCPL:** In the report back to the AI, a field with no value has `status: "skipped"` and a second identifier, `skipped_by`: `person` (shown the field, pressed Skip), `stopped` (the guide ended before the field was shown) or `not-found` (the control was not on the screen). Only `person` is a choice the person made. `guide()` also returns `stoppedAt`, the id of the step it ended on, and its report names the fields of a form it never reached.

**MCPL:** Every step of a guide records `guide.pointed` when it is lit and `guide.acted` with `control` set to how it ended: `next`, `pressed`, `skip`, `back` or `stop`. Both carry the guide's id and the step's id (`field:<name>` for a field). The staff view turns these into one row per step: reached, moved on, left here, went back, median time.

**MCPL:** Events are CloudEvents (`../runtime/event.schema.json`): `field.pointed`, `field.filled` with a status, `field.discarded` when an AI suggested a value for a `person-only` field, and `field.unplaced` when an AI suggested a value for an assisted field that the control could not hold (with `cause` and the control's `ability`). Events carry the field's name and term, never a value, and now `parts` with the pointer part's id, so two pointers can be compared on the same form.

```
node --test extensions/fields/fields.test.js
python3 extensions/views/check_views.py --folder extensions/fields
```

## What a guide can and cannot lead a person through

`abilities/` answers this with one folder per ability, grouped by what the person does, each with its state, its handler when it has one, and the cases that prove it. `abilities/README.md` is the layout and the steps for adding one. `node tools/abilities.mjs --check` enforces the layout, that every one of the 29 widget roles in WAI-ARIA 1.2 (UPSTREAM, `upstream/aria-widget-roles.json`) is accounted for by exactly one ability, and that nothing is called proven without a case.

On 2026-12-30: 40 abilities in 7 groups. 11 proven, 8 partial (the native control is proven; one built by a component library is not seen), 1 built with no case, 19 not built, 1 that needs nothing.

Cases run in headless Chromium through the kit's own element against each case's own `page.html`, with a scripted person typing, ticking, choosing and pressing (`harness.mjs`). A case also states how the page must end (`expect.dom`).

## Open

- The guide loop and the card's placement have tests that run without a browser. The pointers themselves are exercised in a browser by scripted runs outside continuous integration.
- `setValue()` sets a control's value through the element prototype and fires `input` and `change`, so a framework that tracks input state sees it. UNVERIFIED against any specific framework version.
- Filling the page's controls is the "show" route. The "do" route sends the collected values to the application's own action handler through `../runtime/decide.py`. The two are not connected yet.
- A `person-only` value typed into the page is still in the page. This draft keeps it from the AI; it does not protect it from other scripts on the page.
- The scanner reads only native controls. Custom widgets built from `div`s are not seen and need a declared field entry.
- `pointer.box.v1`'s label can cover the control's own label. `pointer.spotlight.v1` puts its words in a card clear of the control.
- A guide's `target` is a CSS selector, so a guide breaks when the application renames an id. Nothing checks a guide against the screen it is for.
- How an AI is offered the declared guides, and how it picks one, is not specified. The demo runs the one guide it has.
- `guide.schema.json` is a draft and is not referenced from `core/`. Whether a guide belongs beside the action entry it serves is the founder's decision.
- The dimmed page stays clickable by design. A step that must hold the person to one control is not offered.
- The spotlight was run in headless Chromium at 1180 and 390 pixels wide. It has not been tried in Safari or Firefox, with a screen reader, or on a real phone.
