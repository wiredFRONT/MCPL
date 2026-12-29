# MCPL runtime (draft)

**MCPL:** This folder is the first draft of the path a proposal takes at run time. It is not accepted MCPL, it is not a server, and it applies nothing: it decides and it measures. Everything here is ours; no upstream defines it.

## The one path

**MCPL:** Every proposal, from any AI or any interface, goes through `decide()` in `decide.py`. An application calls it inside its own action handler, the same handler its buttons call, so nothing reaches an action around it.

| Order | Stage | Refusal | Needs |
|---|---|---|---|
| 1 | Flag | `unavailable` | the action's name, the environment |
| 2 | Access | `denied` | the action's name, the caller's roles |
| 3 | Schema | `rejected` | the proposal |
| 4 | Guards | `rejected`, `ask` or `confirm` | the proposal, the application's context |
| 5 | | `accepted` | |

**MCPL:** Flag and access come before schema because they need nothing from the proposal. A caller who may not use an action learns nothing about what it accepts. This extends the order in `core/README.md` (schema, then guards); it does not change it.

**MCPL:** The application supplies the caller (`actor`), the `context` and the `environment`. The AI supplies only the proposal. A role named in a proposal is never read.

## Deployment policy

**MCPL:** `policy.schema.json` describes one file per deployment, kept beside the action entries. It does not change `core/action.schema.json`. Example: `examples/firewall/deployment.policy.json`.

### Feature flags

- A flag not listed in the policy does not exist and is off.
- `stage: dev` means the flag can be on only when the application says the environment is `dev`. No override turns it on in `prod`.
- Overrides are read only in `dev`.
- Every flag has an owner and an expiry date. After that date the flag is off and `check_policy()` fails.
- A flagged-off action answers with its own `outside_boundary` text: to the AI it is an action the application does not declare.
- `environment` (`dev` or `prod`) is a fact about the deployment. It is not posture. Posture (`foundational` or `prototype`) is what the person stated about their project.

### Access control

- With a `roles` block present, access control is on: every action names one `permission` or states `public: true`. Anything else is denied.
- With no `roles` block, access control does not apply to that deployment.
- The denial message says nothing about the action.

### User or staff

- Every action states its `audience`: `user` (a person using the application) or `staff` (the people who build and run it). With a `roles` block present it must be stated; it is never assumed.
- `staff_roles` names the roles that are staff. Every other role is a user role.
- A staff action needs a staff role as well as its permission. A user role that is wrongly granted the permission is still refused (`not-staff`), and `check_policy()` fails on the grant.
- A staff action cannot be `public`.
- Every decision event carries `audience`, so staff activity and user activity are never mixed in a measure.
- `check_policy()` fails on a permission no role holds and on a grant no action needs.

## Measurement

**MCPL:** `event.schema.json` defines the record. `decide()` returns one `proposal.decided` event per call and passes it to a sink the application gives it. `measure.py` has a sink that appends to a local file and a `record()` for the events that follow a decision.

- An event carries the action name, audience, outcome, stage, reason code, roles, flag states and time per stage.
- It carries no proposal values, no message text and no person identifier. A test checks this.
- Nothing is sent anywhere.
- Summaries are made in one place: `../measure/lib/summarize.js`. There is no second summarizer.

```
python3 -m unittest extensions.runtime.test_decide
node extensions/measure/cli.js path/to/events.jsonl
```

## Precedent

UPSTREAM (research, read 2026-12-28 by R4 as search-result extracts; pinned in `upstream/sources.yaml`):

| Part | Source | What it says | Where MCPL stands |
|---|---|---|---|
| Access check | NIST SP 800-53 Rev. 5, AC-3 | Enforce approved authorizations for logical access in accordance with access control policies | **MCPL:** stage 2 of `decide()` |
| User or staff | NIST SP 800-53 Rev. 5, AC-6 | Allow only the accesses necessary to accomplish assigned tasks | **MCPL:** `audience`, `staff_roles`, deny by default |
| Flags | OpenFeature, evaluation details | An evaluation returns flag key, value and optionally reason, variant and error code; on error the default value is returned | **MCPL:** `flags` and `flag_reasons` on every event. MCPL's reason names are its own |
| Event envelope | CloudEvents | Required attributes are `id`, `source`, `specversion` and `type` | **MCPL:** events have `id`, `time` and `event`; no `source` or `specversion`. Not aligned; a decision for the founder |

UNVERIFIED, still not read from a primary source: INCITS 359 (RBAC), OpenTelemetry semantic conventions, MCP authorization scopes.

## Open

- Whether `permission` belongs in the action entry's `mcpl` block instead of the policy file. That changes `core/` and is the founder's decision.
- `tools/validate.py` keeps its own copy of the schema-then-guards order. It should call this once the draft is accepted.
- Guard code runs in-process, unsandboxed, as in `core/README.md`.
- No delivery step exists yet: preview, approval, apply, undo.
