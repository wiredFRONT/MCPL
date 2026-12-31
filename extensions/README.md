# extensions: extend

What no upstream specification defines. Everything in this folder is labeled MCPL: it is ours, not a standard. Research run R2 found no existing specification for any of these four. The second-model cross-check of 2026-11-13 challenges that for two of them: SCXML (W3C) for workflows, and PROV-O (W3C) plus the CloudEvents signed-event design for provenance. Compare against those before writing ours.

| Extension | What it defines | Nearest precedent to borrow from |
|---|---|---|
| Workflows and navigation | A declared graph of an application's interactions: what follows what, which events chain, which screen each step lives on | Task and run states in other protocols describe execution, not an application's own flow |
| Signal provenance | Where a signal came from and how far to trust it, in a form that can be signed | The identity-card signing method in the agent-to-agent protocol |
| Restraint policy | When MCPL may ask the person something, and when it must not: once per item, never blocking, only on a call already in flight | None. The current MCP revision carries no rate-limit guidance |
| Approval evidence | A record a server can verify that a specific person approved a specific change | A page the application serves observes the request itself, but an authenticated request does not show whether a person or automation made it. WebAuthn user presence and user verification are the primitives to evaluate (R2 cross-check, 2026-11-13) |

`runtime/` contains a **draft** decision path (flag, access, schema, guards) with a deployment policy schema and local measurement events. It applies nothing and is not accepted MCPL; see `runtime/README.md`.

`views/` contains a **draft** of how a decision is shown to a person: versioned parts (layout, wording, actions) that are combined, a registry that refuses any edit to a registered part, and a playground. Not accepted MCPL; see `views/README.md`.

`fields/` contains a **draft** lexicon of what a person enters and who may enter it, a form scanner, a guided entry loop that keeps person-only values from the AI, and a spotlight pointer part. Not accepted MCPL; see `fields/README.md`.

`measure/` contains a **draft** internal staff view of measurement events: decisions by reason, view experiences by part ids, fields by lexicon term. It opens on generated example data. Not accepted MCPL; see `measure/README.md`.

`workflows/` contains the first **draft** linear test-scenario subset, a sample workflow and schema/compiler tests. It is not the full workflow/navigation extension and is not accepted MCPL. The draft's precedent review is incomplete; see `workflows/README.md`. Other extensions remain unwritten. Each extension gets its own folder with a specification, examples and tests.

`kit/` contains a **draft** of what an existing application adds to its pages: one custom element (`<mcpl-guide>`), an event sender, and conformance cases that define guided entry as data so that an implementation in another language can be checked against them. See `kit/README.md`.

`contract/` holds every word and default that more than one file must agree on, a generated JavaScript copy, and layered settings. `tools/contract.py --check` fails the build on drift. See `contract/README.md`.

`ui/` is the start of the component library: dependency-free primitives (tile, badge, state bar, bars, meter, table, copy) with canonical ids. `tools/diagnostics/` is the first page built from them. See `ui/README.md`.

`resolve/` turns what an AI said into a value an action accepts: a vocabulary (the MCP titled-choice shape plus aliases), code steps first, an engine only when code cannot answer, and a lifecycle that loads an engine on first use and unloads it when idle. `resolve/eval/` measures an engine against labelled examples and fails the build below the floor. See `resolve/README.md`.
