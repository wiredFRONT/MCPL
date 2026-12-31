// MCPL. Write samples/events.json: GENERATED example events as a CloudEvents JSON batch, so the staff view opens with something to read.
// These are made-up numbers from a fixed seed. They measure nothing and no person. Run: node extensions/measure/make_samples.js [--check]
import { readFileSync, writeFileSync } from "node:fs";
import { EVENTS, TYPE_PREFIX } from "../contract/contract.js";

let seed = 20261228;
const rand = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (pairs) => { let r = rand(); for (const [value, p] of pairs) { if ((r -= p) < 0) return value; } return pairs.at(-1)[0]; };
const between = (lo, hi) => Math.round(lo + rand() * (hi - lo));

const LAYOUTS = ["layout.card.v1", "layout.sheet.v1"], WORDINGS = ["wording.plain.v1", "wording.detail.v1"], ACTIONS = ["actions.buttons.v1", "actions.review-window.v1"];
const FIELDS = [["store_name", "text"], ["support_email", "email"], ["plan", "choice"], ["weekly_summary", "toggle"], ["api_key", "secret"], ["account_password", "secret"], ["code", "one-time-code"]];
const DWELL = { text: [2500, 7000], email: [2000, 6000], choice: [1500, 5000], toggle: [800, 2500], secret: [6000, 22000], "one-time-code": [8000, 30000] };

const events = [];
let n = 0, clock = Date.parse("2026-12-01T14:00:00Z");
const emit = (session, environment, action, at, { event, audience, ...data }) => events.push({
  specversion: EVENTS.specversion, id: `example-${++n}`, source: `/apps/example-store/${environment}`, type: TYPE_PREFIX + event,
  time: new Date(at).toISOString(), subject: action, datacontenttype: "application/json", environment,
  ...(audience ? { audience } : {}), session, data: { schema: 2, ...data } });

for (let s = 0; s < 240; s += 1) {
  const session = `example-session-${s + 1}`, environment = rand() < 0.8 ? "dev" : "prod";
  let at = (clock += between(60_000, 900_000));
  if (rand() < 0.55) {
    const action = rand() < 0.5 ? "create_access_rule" : "set_config_value";
    const outcome = pick([["accepted", 0.58], ["rejected", 0.2], ["ask", 0.1], ["denied", 0.08], ["unavailable", 0.04]]);
    const reason = { rejected: rand() < 0.6 ? "guard-fail" : "schema", ask: "guard-unknown", denied: "no-permission", unavailable: "flag-off" }[outcome];
    const by = { rejected: reason === "schema" ? "schema" : "guard", denied: "access", unavailable: "flag" }[outcome];
    emit(session, environment, action, at, { event: "proposal.decided", audience: "user", outcome, ...(by ? { by } : {}), ...(reason ? { reason } : {}), duration_ms: { total: between(2, 40) / 10 } });
    const parts = [LAYOUTS[between(0, 1)], WORDINGS[between(0, 1)], ACTIONS[between(0, 1)]];
    emit(session, environment, action, (at += 200), { event: "view.shown", parts, outcome });
    if (rand() < 0.9) {
      const sheet = parts[0] === "layout.sheet.v1", detail = parts[1] === "wording.detail.v1";
      const control = outcome === "accepted" ? pick([["approve", sheet ? 0.8 : 0.7], ["cancel", sheet ? 0.2 : 0.3]]) : outcome === "ask" ? pick([["answer", 0.7], ["cancel", 0.3]]) : "dismiss";
      emit(session, environment, action, (at += between(detail ? 4000 : 2500, detail ? 16000 : 9000)), { event: "view.action", parts, control, outcome });
      if (control === "approve") {
        emit(session, environment, action, (at += 500), { event: "task.completed" });
        if (rand() < 0.07) emit(session, environment, action, (at += between(3000, 20000)), { event: "delivery.undone" });
      } else if (control === "cancel" && outcome === "accepted") emit(session, environment, action, at, { event: "delivery.cancelled" });
    }
  } else {
    // A run of guide.connect-store.v1 on one of two pointer parts. People leave at different steps; the generated numbers favour none.
    const parts = [rand() < 0.5 ? "pointer.spotlight.v1" : "pointer.box.v1"], tag = { parts, guide: "guide.connect-store.v1" };
    const step = (id, lo, hi, control) => { emit(session, environment, "connect_store", (at += 300), { event: "guide.pointed", step: id, ...tag }); if (control) emit(session, environment, "connect_store", (at += between(lo, hi)), { event: "guide.acted", step: id, control, ...tag }); return control; };
    const leave = (p) => (rand() < p ? pick([["stop", 0.5], [null, 1]]) : undefined);
    let gone = false;
    for (const [id, control, p] of [["settings-tab", "next", 0.04], ["payments-card", "next", 0.03], ["open-form", "pressed", 0.1]]) {
      const left = leave(p);
      if (left !== undefined) { step(id, 1500, 6000, left); gone = true; break; }
      step(id, 1200, 5000, control);
    }
    for (const [field, term] of gone ? [] : FIELDS) {
      const personOnly = term === "secret" || term === "one-time-code";
      const left = leave(personOnly ? 0.08 : 0.02);
      emit(session, environment, "connect_store", (at += 300), { event: "guide.pointed", step: `field:${field}`, ...tag });
      if (field === "api_key" && rand() < 0.15) emit(session, environment, "connect_store", at, { event: "field.discarded", field, term, parts });
      // Sometimes the AI suggests a plan the drop-down does not offer, or a name the control will not hold.
      const missed = !personOnly && rand() < (field === "plan" ? 0.12 : 0.02);
      if (missed) emit(session, environment, "connect_store", at, { event: "field.unplaced", field, term, cause: field === "plan" ? "not-an-option" : "not-kept", ability: field === "plan" ? "choose.select" : term === "toggle" ? "choose.checkbox" : "enter.text", parts });
      emit(session, environment, "connect_store", at, { event: "field.pointed", field, term, parts });
      if (left !== undefined) { if (left) emit(session, environment, "connect_store", (at += between(2000, 9000)), { event: "guide.acted", step: `field:${field}`, control: left, ...tag }); gone = true; break; }
      const status = personOnly ? pick([["entered", term === "one-time-code" ? 0.72 : 0.9], ["skipped", 1]]) : missed ? pick([["entered", 0.85], ["skipped", 1]]) : pick([["confirmed", 0.74], ["changed", 0.2], ["skipped", 0.06]]);
      emit(session, environment, "connect_store", (at += between(...DWELL[term])), { event: "field.filled", field, term, status, parts });
      emit(session, environment, "connect_store", at, { event: "guide.acted", step: `field:${field}`, control: status === "skipped" ? "skip" : "next", ...tag });
    }
    if (!gone) step("save", 1000, 5000, rand() < 0.93 ? "pressed" : null);
  }
}

const text = `[\n${events.map((e) => JSON.stringify(e)).join(",\n")}\n]\n`;
const target = new URL("./samples/events.json", import.meta.url);
if (process.argv.includes("--check")) {
  if (readFileSync(target, "utf8") !== text) { console.error("samples/events.json is out of date: run make_samples.js"); process.exit(1); }
} else { writeFileSync(target, text); console.log(`wrote ${events.length} generated example events`); }
