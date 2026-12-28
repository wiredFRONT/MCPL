# MCPL staff measurements (draft)

**MCPL:** This folder is a first draft of the internal view a builder uses to see how an MCPL experience is doing. It is not accepted MCPL.

## What it reads

**MCPL:** Measurement events as defined in `../runtime/event.schema.json`: decisions, view events and field events. They carry names, outcomes, reason codes, part ids, lexicon terms and times. They carry no proposal value, no message text, nothing a person typed and no person identifier. `session` is a random id made fresh for each run so that steps can be paired and timed.

## What it shows

| Table | Question it answers | Split by |
|---|---|---|
| How decisions ended | Where do proposals get refused, and why? | action, reason code |
| How each experience performed | Which combination of parts do people go ahead with, cancel, or ignore? | the three part ids |
| How each kind of field went | Which kinds of field get skipped, corrected, or take long? | lexicon term |

- "AI overreach" counts `field.discarded`: an AI suggested a value for a field only the person may fill.
- Went-ahead and cancelled shares count only views that offered a choice (outcome accepted, ask or confirm). Dismissing a refusal is neither.

## Pieces

| File | What it does |
|---|---|
| `lib/summarize.js` | Events in, numbers out. Pure; invalid lines are counted and ignored |
| `index.html` | The view. Opens on the example file; reads a file you open or text you paste. Nothing is sent anywhere |
| `make_samples.js` | Writes `samples/events.json` from a fixed seed |
| `samples/events.json` | **Generated example events. They measure nothing and no person.** The view says so while they are loaded |

```
node --test extensions/measure/summarize.test.js
node extensions/measure/make_samples.js --check
python3 -m unittest extensions.measure.test_samples
```

## Open

- This page is a static file and enforces no access control. In an application it belongs behind a declared action with its own permission in the deployment policy, and behind a `dev` flag until it is meant for wider staff. That wiring is not built.
- `../runtime/measure.py` also summarizes events, in Python. Two summarizers will drift; one should go.
- Small counts are shown as bare percentages with no indication of how little data is behind them.
- No time range filter, and no comparison of one experience against another with a stated confidence.
- No real events exist yet. The only real source so far is the guided entry demo's "Copy events" button.
