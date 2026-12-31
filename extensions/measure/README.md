# MCPL staff measurements (draft)

**MCPL:** This folder is a first draft of the internal view a builder uses to see how an MCPL experience is doing. It is not accepted MCPL.

## What it reads

**MCPL:** Measurement events as defined in `../runtime/event.schema.json`: CloudEvents (specversion 1.0) for decisions, view steps, guide steps and field steps. A line that is not a CloudEvent of a known MCPL type is counted and ignored. They carry names, outcomes, reason codes, part ids, lexicon terms and times. They carry no proposal value, no message text, nothing a person typed and no person identifier. `session` is a random id made fresh for each run so that steps can be paired and timed.

## What it shows

| Table | Question it answers | Split by |
|---|---|---|
| How decisions ended | Where do proposals get refused, and why? | action, reason code |
| How each experience performed | Which combination of parts do people go ahead with, cancel, or ignore? | the three part ids |
| Where people stop in a guide | At which step of a declared guide do people leave, go back, or take long? | guide id, then step |
| How each kind of field went | Which kinds of field get skipped, corrected, or take long? | lexicon term |

- "AI overreach" counts `field.discarded`: an AI suggested a value for a field only the person may fill.
- "Could not be placed" counts `field.unplaced`: an AI suggested a value for an assisted field and the control could not hold it. The table groups these by action, field, kind of control (`ability`) and `cause`. The event never carries the value.
- Went-ahead and cancelled shares count only views that offered a choice (outcome accepted, ask or confirm). Dismissing a refusal is neither.

## Staff only, enforced

**MCPL:** Measurement events leave the application through one declared action, `read_measurements` (`examples/measurements/`), with audience `staff`, its own permission and a `dev` flag. `gate.py` runs every read through the decision path, so:

| Caller | Result | Reason code |
|---|---|---|
| Staff role, dev environment | events returned | |
| User role | refused, no events sent | `not-staff` |
| Not signed in | refused | `no-actor` |
| User role wrongly granted the permission | refused; the policy check also fails | `not-staff` |
| Staff role, prod | refused while the flag is a `dev` flag | `flag-off` |

- Every read, allowed or refused, is itself recorded as a decision event with audience `staff`.
- The page shows who the application says you are. That label is information, not the control: a user is never sent the events.
- `serve.py` is a reference server for a developer's own machine. It has no sign-in; `--role` stands in for one. It binds to this machine only and refuses to start as prod. A real application calls `gate.read_events()` from its own route with the caller it authenticated.

```
python3 extensions/measure/serve.py --events path/to/events.jsonl --role staff
python3 extensions/measure/serve.py --events path/to/events.jsonl --role member
```

## Small numbers

**MCPL:** A share never appears without the counts it came from. A share from fewer than 30 cases is hatched and tagged "few". Hovering shows the 95% range (Wilson score interval). The threshold of 30 is `MIN_N` in `lib/summarize.js` and is MCPL's choice, not a standard.

## Pieces

| File | What it does |
|---|---|
| `lib/summarize.js` | Events in, numbers out. Pure; invalid lines are counted and ignored. The only summarizer |
| `cli.js` | The same summary from the command line |
| `gate.py` | The only way events leave the application: through the decision path |
| `serve.py` | Reference dev server for the staff view |
| `index.html` | The view. Opens on the example file; reads a file you open or text you paste. Nothing is sent anywhere |
| `make_samples.js` | Writes `samples/events.json` from a fixed seed |
| `samples/events.json` | **Generated example events. They measure nothing and no person.** The view says so while they are loaded |

```
node --test extensions/measure/summarize.test.js
node extensions/measure/make_samples.js --check
python3 -m unittest extensions.measure.test_samples extensions.measure.test_gate
```

## Open

- `serve.py` is not a production server and identifies nobody. Sign-in belongs to the application.
- Opened as a plain file or a preview, the page has no application behind it, shows example data and says it is not access controlled.
- No time range filter, and no test of whether one experience differs from another beyond showing both ranges.
- No real events exist yet. The only real source so far is the guided entry demo's "Copy events" button.
