# MCPL views (draft)

**MCPL:** This folder is a first draft of how a decision is shown to a person. It is not accepted MCPL. Everything here is ours; no upstream defines it.

## A view is three parts

**MCPL:** A view is never one file. It is one part of each kind, chosen independently, so experiences can be mixed and tested against each other.

| Kind | Decides | Parts so far |
|---|---|---|
| `layout` | Where it sits and how it scrolls | `layout.card.v1`, `layout.sheet.v1` |
| `wording` | What it says and how much it explains | `wording.plain.v1`, `wording.detail.v1` |
| `actions` | Which controls are offered | `actions.buttons.v1`, `actions.review-window.v1` |

**MCPL:** `lib/compose.js` is the only way a part reaches a screen. It takes exactly one part of each kind and one display record, and returns the HTML, the CSS and the three part ids.

## Canonical names; nothing is overwritten

- **MCPL:** A part's id is `kind.name.vN`, and its file is `parts/<id>.js`.
- **MCPL:** `registry.json` lists every part with the SHA-256 of its file. `check_views.py` fails if a registered file changes, is deleted, or is not registered.
- **MCPL:** A change of any size is a new version with a new file and a new entry. The old version stays and stays selectable. A part that should no longer be offered gets `status: retired`; it is not removed.
- **MCPL:** A part may import an earlier registered part. It cannot change under it.

Not yet enforced: removing an entry from `registry.json` together with its file passes the check. Catching that needs a comparison against the main branch.

```
python3 extensions/views/check_views.py
python3 extensions/views/check_views.py --add wording.plain.v2 "what this version is for"
```

## The display record

**MCPL:** `display.schema.json` is what a view is given. `display.py` builds it from the action entry and the decision. It differs from a measurement event on purpose: it carries message text and a filled-in preview, so it goes to the person's screen and is never logged.

- A caller who was denied, or for whom the action is unavailable, gets no preview and no link into the application.
- A schema error is `technical` text. `wording.plain.v1` does not show it; `wording.detail.v1` does.
- Every string a view shows is escaped. Text from an AI, a person or an upstream source is shown as text and never run. `samples/samples.json` includes a hostile record that the tests render through every combination.

## User or staff

**MCPL:** A display record may carry `audience: staff`. `lib/compose.js` then wraps the view in a dashed border with a "Staff only" mark, whatever layout was chosen, and returns the audience with the three part ids. A user view carries no mark. The mark is for the eye; who may see a staff view is decided in `../runtime/`.

## Measuring an experience

**MCPL:** The measurement event schema in `../runtime/event.schema.json` has two view events. `view.shown` and `view.action` carry `parts` (the three ids) and, for an action, `control`. `measure.py` groups by the three ids, so any result can be split by experience.

## Try it

`index.html` is a playground: pick one part of each kind and an example decision, and see it in a phone-sized frame with the events it would record. It loads the registered part files themselves, not copies. Serve the folder (`python3 -m http.server` from `extensions/views/`) and open it.

```
python3 -m unittest extensions.views.test_views
node --test extensions/views/views.test.js
python3 extensions/views/display.py --check
```

## Precedent

UPSTREAM (research, read 2026-12-28 by R4; see `upstream/sources.yaml` and `upstream/hosts.md`):

| Part | Source | What it says | Where MCPL stands |
|---|---|---|---|
| Tap targets | W3C WCAG 2.2, SC 2.5.8 and 2.5.5 | At least 24 by 24 CSS pixels at AA; 44 by 44 at AAA | **MCPL:** buttons in both layouts are set to at least 48 CSS pixels high. Set in CSS, not measured inside any host |
| Rendering inside a host | MCP Apps, stable 2026-01-26 | A `ui://` resource of type `text/html;profile=mcp-app`, linked to a tool | **MCPL:** not built. The parts return HTML and CSS strings, which is what such a resource holds |
| Phones | Claude design guidelines for MCP Apps | An inline card renders full width in a native WebView; side panel and full screen are not on mobile | **MCPL:** inside a host use `layout.card.v1`. `layout.sheet.v1` is for an application's own pages |

UNVERIFIED, still not read from a primary source: A2UI.

## Open

- Whether ChatGPT's mobile apps render an inline view reliably is unverified; see `upstream/hosts.md`. On a host that renders none, the floor is text.
- `actions.review-window.v1` applies a reversible change after a countdown. That is a host-attested approval at most, never proof of a human act.
- The `ask` outcome has no choices to offer: a guard carries one question and no options. Multiple choice needs a field in `core/guard.schema.json`, which is the founder's decision.
- The firewall example's preview template prints a JSON value to the person. Preview templates need a plain-language rule.
- No view exists yet for anything except a decision.
