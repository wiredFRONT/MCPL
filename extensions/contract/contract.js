// GENERATED from contract.json by tools/contract.py. Do not edit: change contract.json and run --write.
export const CONTRACT = {
  "schema": 1,
  "about": "MCPL. The one place every shared word and every default number is written. Code in any language reads this file or a file generated from it; tools/contract.py fails the build when a copy drifts. Change a word here, run `python3 tools/contract.py --write`, and every implementation follows.",
  "events": {
    "specversion": "1.0",
    "type_prefix": "io.github.wiredfront.mcpl.",
    "data_schema": 2,
    "default_source": "/mcpl/unnamed",
    "batch_media_type": "application/cloudevents-batch+json",
    "names": [
      "proposal.decided",
      "delivery.cancelled",
      "delivery.undone",
      "task.completed",
      "view.shown",
      "view.action",
      "field.pointed",
      "field.filled",
      "field.discarded",
      "field.unplaced",
      "guide.pointed",
      "guide.acted"
    ]
  },
  "environments": [
    "dev",
    "prod"
  ],
  "audiences": [
    "user",
    "staff"
  ],
  "decision": {
    "outcomes": [
      "accepted",
      "rejected",
      "ask",
      "confirm",
      "denied",
      "unavailable"
    ],
    "by": [
      "flag",
      "access",
      "schema",
      "guard"
    ],
    "reasons": [
      "flag-off",
      "no-actor",
      "no-permission",
      "not-declared",
      "schema",
      "guard-fail",
      "guard-unknown",
      "not-staff"
    ]
  },
  "fields": {
    "statuses": [
      "confirmed",
      "changed",
      "entered",
      "skipped"
    ],
    "skipped_by": [
      "person",
      "stopped",
      "not-found"
    ],
    "unplaced_causes": [
      "not-an-option",
      "not-matched",
      "not-kept"
    ]
  },
  "guide": {
    "kinds": [
      "show",
      "press",
      "fields"
    ],
    "controls": [
      "next",
      "pressed",
      "skip",
      "back",
      "stop"
    ],
    "moved_on": [
      "next",
      "pressed",
      "skip"
    ]
  },
  "views": {
    "went_ahead": [
      "approve",
      "apply",
      "continue",
      "answer"
    ],
    "choice_outcomes": [
      "accepted",
      "ask",
      "confirm"
    ]
  },
  "defaults": {
    "measure": {
      "min_n": 30
    },
    "sink": {
      "enabled": true,
      "flush_ms": 3000,
      "max_batch": 40
    },
    "guide": {
      "pointer": "pointer.spotlight.v1"
    },
    "resolve": {
      "idle_ms": 300000,
      "min_accuracy": 0.92,
      "min_score": 0.55,
      "min_margin": 0.12
    }
  },
  "resolve": {
    "by": [
      "exact",
      "spelling",
      "alias",
      "engine",
      "none"
    ],
    "states": [
      "cold",
      "warming",
      "warm",
      "dormant"
    ],
    "kinds": [
      "exact",
      "spelling",
      "alias",
      "typo",
      "meaning",
      "none"
    ]
  }
};
export const EVENTS = CONTRACT.events;
export const TYPE_PREFIX = EVENTS.type_prefix;
export const EVENT_NAMES = new Set(EVENTS.names);
export const DEFAULTS = CONTRACT.defaults;
export const FIELD_STATUSES = CONTRACT.fields.statuses;
export const SKIPPED_BY = CONTRACT.fields.skipped_by;
export const UNPLACED_CAUSES = CONTRACT.fields.unplaced_causes;
export const RESOLVED_BY = CONTRACT.resolve.by;
export const ENGINE_STATES = CONTRACT.resolve.states;
export const EXAMPLE_KINDS = CONTRACT.resolve.kinds;
export const GUIDE_CONTROLS = CONTRACT.guide.controls;
export const MOVED_ON = new Set(CONTRACT.guide.moved_on);
export const WENT_AHEAD = new Set(CONTRACT.views.went_ahead);
export const CHOICE = new Set(CONTRACT.views.choice_outcomes);
