# kit: MCPL in an application that already exists (draft)

**MCPL:** Everything here is ours. No upstream defines it. Status: draft, not accepted.

The kit is the part an application adds to its pages. It is written against what browsers define (ES modules, custom elements, DOM events, `fetch`) and against nothing a framework defines, so one file serves a React page, a Svelte page and a page a Rust server rendered.

**UPSTREAM (research, not re-read this pass):** Custom elements are part of the HTML Standard (WHATWG, "Custom elements"). A batch of CloudEvents in JSON has the media type `application/cloudevents-batch+json` (CloudEvents JSON Event Format 1.0, "JSON Batch Format"). Both are stated from the earlier read of those specifications recorded in `upstream/sources.yaml`; the media type string was not re-checked against the specification text in this pass. UNVERIFIED until it is.

## What an application adds

```html
<mcpl-guide id="guide" src="/guides/invite-teammate.guide.json" events="/mcpl/events" source="/apps/my-app/prod" environment="prod"></mcpl-guide>
<script type="module" src="/mcpl/kit/mcpl.js"></script>
```

```js
const out = await document.getElementById("guide").start({ proposal });   // { report, isStopped, stoppedAt }
```

| The application provides | Where | What it is |
|---|---|---|
| Its own page and form | unchanged | The kit reads the form that is there. It does not render or replace it |
| A guide | a JSON file it serves, or the element's `doc` property | `../fields/guide.schema.json`. The application writes the steps and the words |
| An endpoint for events (optional) | the `events` attribute | Receives `POST` with a JSON array of CloudEvents. Same origin, with the page's cookies |
| The AI's suggestions | `start({ proposal })` | Field name to value. A suggestion for a person-only field is dropped before it reaches the page |

| The element gives back | How |
|---|---|
| The report for the AI | the promise from `start()`, and a `mcpl-done` event |
| Each measurement event as it happens | a `mcpl-event` event (bubbles), and the batch sent to `events` |
| A problem it could not start with | a `mcpl-error` event with a sentence, and the promise rejects |

Attributes: `src`, `events`, `source`, `environment` (`dev` by default), `lexicon` (a URL; the kit's own lexicon by default), `pointer` (`pointer.spotlight.v1`). Properties: `doc`, `lexicon`, `strings` (the kit's words for fields, replaceable for another language). Methods: `start()`, `stop()`.

`example.html` is a plain page that does exactly this. It is the form a server-rendered application takes, whatever language rendered it.

## Conformance

`cases/<case-id>/case.json` say what guided entry must do, as data: a guide, the controls on a screen, what an AI proposed, what the person does, and the exact report, stop point and event sequence that must result, plus strings that must never appear in an event. Each case is a folder in the golden layout (`../../tools/harness/README.md`). `harness.mjs` is this area's adapter. A second implementation is correct when it passes the same folders. The cases are the definition; the JavaScript is one implementation of it.

```
node tools/harness/run.mjs extensions/kit --check
node --test extensions/kit/kit.test.js
```

## Per stack: what is built and what is not

| Stack | Browser side | Server side | State |
|---|---|---|---|
| Any server-rendered page (Rust with Axum or Actix, Go, PHP) | the element and one script tag, as in `example.html` | serve the kit's files and the guide; accept the events `POST` | Browser side run in headless Chromium against a stand-in server. No Rust server was written or run |
| Svelte, SvelteKit | the same element inside a component | a `+server` endpoint for events | Not built. Not run |
| TanStack Start | the same element inside a route component | a server route for events | Not built. Not run |
| Any, the "do" route | none | the decision path (`../runtime/decide.py`) in the server's language | Python only. `examples/firewall/runtime-cases/` are the cases a port must pass |

## Open

- The step count can change mid-guide ("Step 1 of 3", then "Step 2 of 5"), because a form's fields are counted only when the form is reached.
- A failed send of events is dropped. Nothing is retried and nothing is stored for later.
- The kit is imported by path. It has no package name and no published build; how an application installs it is not decided.
- The element is not tested inside any framework. Framework-specific problems (hydration, a framework re-rendering the form mid-guide) are unknown.
- The endpoint has no stated contract beyond the media type: no size limit, no authentication requirement, no response the kit reads.
- `strings` covers the kit's own sentences. A guide's words are in one language per guide file.
