# abilities: one folder for each thing a guide can lead a person to do

**MCPL:** Ours. Status: draft. Groups and names were chosen on 2026-12-30 and are the founder's to change.

An ability is one thing a person does with a guide's help: choose one of a radio group, press a button, pick a file. Every ability is a folder, whether it is built or not, so the tree is the list.

```
abilities/
  groups.json                  the groups and what each means
  index.js                     GENERATED: every handler, in path order
  <group>/
    <ability>/
      ability.json             what it is and where it stands
      control.js               only if the ability reads and sets a control
      cases/
        <case>/                proof, in the golden layout
          case.json            the guide, the suggestion, what the person does, what must come out
          page.html            the real HTML the case runs against, or
          page.jsx             a component written with a real library, rendered into the page (exactly one of the two)
          README.md            what this case proves
          variants/            golden text of each report form
```

Nothing else may be in an ability folder or a case folder. `node tools/abilities.mjs --check` fails on anything that does not fit, and says what to fix.

## Groups

| Group | The person | Abilities |
|---|---|---|
| `enter` | puts a value into a control | text, search, number, slider, file |
| `choose` | picks one or more of several offered answers | checkbox, switch, radio-group, select, menu-checkbox, menu-radio |
| `press` | operates a control that does something when pressed | button, link, tabs, menu, menubar, tree |
| `look` | is shown something, with nothing to enter | explain, grid, progress, splitter, scrollbar |
| `flow` | gets from one step to the next across time, pages and outcomes | wait, next-page, route-change, leave-and-return, validation-error, branch, repeat, confirm, undo, stop-part-way |
| `reach` | gets to a control at all, whoever they are and however the page is built | hover, keyboard-shortcut, drag-and-drop, frames, custom-components, screen-reader, language |
| `protect` | keeps what is theirs away from the AI | secrets |

## ability.json

| Key | Rule |
|---|---|
| `schema` | `1` |
| `id` | `<group>.<ability>`, the folder's own path. Checked |
| `title` | Finishes the sentence "A guide can lead a person to ...". Lower-case start, no full stop |
| `aria` | The WAI-ARIA 1.2 widget roles this ability accounts for; `[]` when none applies. Every one of the 29 roles must appear in exactly one ability |
| `step` | The guide step kind that carries it: `show`, `press`, `fields`, or `null` when not built |
| `state` | `proven`, `partial`, `built-unproven`, `broken`, `none`, `not-needed` |
| `note` | What works and what does not, in plain words |
| `evidence` | Optional. Case folders elsewhere in the repository that also prove it |

`proven` requires a case of its own or evidence that exists. A state of `none` or `not-needed` may have no handler and no case.

## control.js

```js
export const control = {
  id,                          // the ability's id
  selector,                    // which elements the scanner should offer this handler
  match(el),                   // is this element mine? No element may match two handlers
  describe(el, form),          // { name, label, kind, required, target, options?, group? } or null to pass
  set(el, value, field),       // place a suggestion, the way a person's own action would; may be async (a list has to open)
  read(el, field),             // the value now
  focus(el, field),            // optional: where typing focus goes when the control is lit
  popup(el),                   // optional, async: what the control has opened over the page, to light while it is open
};
```

`kind` is what the lexicon classifies (tag, type, autocomplete, name, label). A handler never decides who may fill a field; the lexicon does. What handlers share is in `../lib/native.js`: the native helpers, and the ones for a control that has a role instead of a native tag (`describeRole`, `pressToggle`, `nameOf`, `mirrorOf`, `formValue`, `alike`, `shownAs`, `until`).

Two rules the scanner applies to every handler:

- A control hidden from people (`aria-hidden="true"` on it or above it, or the `hidden` attribute) is never a field. Component libraries keep a hidden native control beside the one they draw so the form still submits; that one carries the field's name and is read through `mirrorOf`, never lit.
- A handler that reads a control by role must leave native controls of the same role to the native path (`<input type="checkbox" role="switch">` is the checkbox handler's).

- `set` returns `true` when it pressed the choice that carries the suggestion. A suggestion counts as placed only then, or when the control reads back as the suggestion. One that could not be placed is shown to the person as theirs to enter, and is never reported as `confirmed` or `changed`.
- A real control that cannot be seen (clipped to nothing, or transparent) is still the one that is set; its label is what gets lit.

`page.jsx` cases import React, Radix, Headless UI and React Aria from `tools/harness`. Those are test-only dependencies (MIT; React Aria is Apache 2.0). Nothing in `extensions/` imports them and MCPL ships none of them.

## Adding an ability, every time the same way

1. Make `abilities/<group>/<ability>/ability.json` with state `none`. Run `node tools/abilities.mjs --check`.
2. Write the case first: `cases/<case>/page.html` (or `page.jsx`), `case.json`, `README.md`. Run `node tools/harness/run.mjs extensions/fields`; it must fail.
3. If the ability reads a control, write `control.js`, then `node tools/abilities.mjs --write`.
4. Run the harness until the case passes, then `--write` once to record the goldens and review them.
5. Set `state` and `note` in `ability.json`. Run both checks.

## Not established

- The grouping is one person's judgement and has not been reviewed.
- An ability that is a step kind or a rule of the guide loop (press, show, stop part-way, secrets) has no file of its own for its code; it lives in `../lib/guide.js` and `../lib/collect.js`. Only control handlers are per folder.
- Controls read by role are proven on three React libraries (Radix, Headless UI, React Aria) for switch, checkbox, radio group and select. No Svelte or Vue library has been tried, and a library slider, number box, date picker, menu or tabs has no case.
- A suggestion that could not be placed is not measured: no event says so. Adding one is a change to the event contract and is proposed, not made.
- The case pages are unstyled. A design system's CSS (shadcn/ui's, for one) has not been run over them.
- While a library's list or dialog is open it may mark the rest of the page `aria-hidden`; a scan made at that moment would find nothing. Scans happen before a field is lit, so no case hits this, and nothing tests it.
- No handler order is needed because no element matches two. `tools/harness/harness.test.mjs` checks that on one page of 24 elements; it is not a proof for every possible element.
