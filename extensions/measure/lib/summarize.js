// MCPL. Turn measurement events (CloudEvents, ../../runtime/event.schema.json) into the numbers a builder needs.
// Pure: no DOM, no network. Lines that are not valid events are counted and ignored, never guessed at.

// Every shared word and default comes from the contract. Nothing below types an event name list or a threshold.
import { CHOICE, DEFAULTS, EVENTS as WIRE, EVENT_NAMES as EVENTS, MOVED_ON, TYPE_PREFIX, WENT_AHEAD } from "../../contract/contract.js";
export { CHOICE, MOVED_ON, TYPE_PREFIX, WENT_AHEAD };

export function parse(text) {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) { try { return JSON.parse(trimmed); } catch { /* fall through to lines */ } }
  return trimmed.split(/\r?\n/).map((line) => { try { return JSON.parse(line); } catch { return null; } });
}


// A line counts only if it is a CloudEvent of a type this view knows.
const valid = (e) => e && typeof e === "object" && e.specversion === WIRE.specversion && typeof e.id === "string" && e.id && typeof e.source === "string" && e.source
  && typeof e.type === "string" && e.type.startsWith(TYPE_PREFIX) && EVENTS.has(e.type.slice(TYPE_PREFIX.length))
  && typeof e.subject === "string" && e.subject && !Number.isNaN(Date.parse(e.time)) && e.data && typeof e.data === "object";
// One flat record per event: the envelope's attributes under MCPL's names, then the payload.
const flatten = (e) => ({ ...e.data, event: e.type.slice(TYPE_PREFIX.length), action: e.subject, time: e.time, source: e.source,
                          environment: e.environment, audience: e.audience, session: e.session });
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
// A share never travels without what it was counted from. `low` marks a share from fewer than MIN_N cases.
// The interval is the Wilson score interval at 95%.
export const MIN_N = DEFAULTS.measure.min_n;
export function share(n, d, minN = MIN_N) { return shareOf(n, d, minN); }
function shareOf(n, d, minN) {
  if (!d) return { n, of: d, value: null, low: true, lo: null, hi: null };
  const z = 1.96, p = n / d, denom = 1 + (z * z) / d, mid = p + (z * z) / (2 * d), half = z * Math.sqrt((p * (1 - p)) / d + (z * z) / (4 * d * d));
  return { n, of: d, value: p, low: d < minN, lo: Math.max(0, (mid - half) / denom), hi: Math.min(1, (mid + half) / denom) };
}
const bump = (obj, key) => { obj[key] = (obj[key] ?? 0) + 1; };

// min_n is the sample size below which a share is marked low. It is a setting (contract defaults.measure), not a fixed number.
export function summarize(raw, { environment = "all", min_n: minN = MIN_N } = {}) {
  const share = (n, d) => shareOf(n, d, minN);
  const good = raw.filter(valid).map(flatten);
  const events = good.filter((e) => environment === "all" || e.environment === environment).sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const actions = {}, experiences = {}, terms = {}, guides = {}, audiences = {}, sessions = new Set(), open = {};
  const totals = { decided: 0, accepted: 0, cancelled: 0, undone: 0, completed: 0, discarded: 0, unplaced: 0 };
  const unplaced = {};

  for (const e of events) {
    if (e.session) sessions.add(e.session);
    const at = Date.parse(e.time);
    if (e.event === "proposal.decided") {
      const row = (actions[e.action] ??= { action: e.action, decided: 0, outcomes: {}, reasons: {}, ms: [] });
      row.decided += 1; totals.decided += 1;
      bump(row.outcomes, e.outcome);
      if (e.outcome === "accepted") totals.accepted += 1;
      if (e.reason) bump(row.reasons, e.reason);
      if (typeof e.duration_ms?.total === "number") row.ms.push(e.duration_ms.total);
      if (e.audience) bump(audiences, e.audience);
    } else if (e.event.startsWith("view.") && Array.isArray(e.parts)) {
      const key = e.parts.join(" + ");
      const row = (experiences[key] ??= { parts: key, shown: 0, acted: 0, choices: 0, ahead: 0, cancels: 0, controls: {}, ms: [] });
      const slot = `v|${e.session}|${key}`;
      if (e.event === "view.shown") { row.shown += 1; open[slot] = at; }
      else {
        row.acted += 1; bump(row.controls, e.control ?? "unknown");
        // Only a view that offered a real choice counts toward went-ahead and cancelled. A refusal has nothing to go ahead with.
        if (!e.outcome || CHOICE.has(e.outcome)) { row.choices += 1; if (WENT_AHEAD.has(e.control)) row.ahead += 1; if (e.control === "cancel") row.cancels += 1; }
        if (e.session && open[slot] !== undefined) { row.ms.push(at - open[slot]); delete open[slot]; }
      }
    } else if (e.event.startsWith("field.")) {
      const row = (terms[e.term ?? "unknown"] ??= { term: e.term ?? "unknown", pointed: 0, confirmed: 0, changed: 0, entered: 0, skipped: 0, discarded: 0, unplaced: 0, ms: [] });
      const slot = `f|${e.session}|${e.field}`;
      if (e.event === "field.pointed") { row.pointed += 1; open[slot] = at; }
      else if (e.event === "field.discarded") { row.discarded += 1; totals.discarded += 1; }
      else if (e.event === "field.unplaced") {
        // Grouped by the action being guided, the kind of control and the cause: where the AI's idea of an action's inputs is wrong.
        row.unplaced += 1; totals.unplaced += 1;
        const key = [e.action, e.field, e.ability ?? "unknown", e.cause ?? "unknown"].join("|");
        (unplaced[key] ??= { action: e.action, field: e.field, term: e.term ?? "unknown", ability: e.ability ?? "unknown", cause: e.cause ?? "unknown", n: 0 }).n += 1;
      }
      else {
        if (e.status in row) row[e.status] += 1;
        if (e.session && open[slot] !== undefined) { if (e.status !== "skipped") row.ms.push(at - open[slot]); delete open[slot]; }
      }
    } else if (e.event.startsWith("guide.") && e.step) {
      // One row per step of a guide, in the order steps were first reached. A step counts once per run, however often Back returned to it.
      const g = e.guide ?? e.action, key = `${g}|${e.step}`, slot = `g|${e.session}|${key}`, once = `r|${e.session}|${key}`;
      const row = (guides[key] ??= { guide: g, step: e.step, reached: 0, moved_on: 0, stopped: 0, back: 0, ms: [] });
      if (e.event === "guide.pointed") { if (!open[once]) { open[once] = true; row.reached += 1; } open[slot] = at; }
      else {
        if (e.control === "back") row.back += 1;
        else if (e.control === "stop") row.stopped += 1;
        else if (MOVED_ON.has(e.control) && open[once] !== "done") { open[once] = "done"; row.moved_on += 1; }
        if (e.session && typeof open[slot] === "number") { if (MOVED_ON.has(e.control)) row.ms.push(at - open[slot]); delete open[slot]; }
      }
    } else if (e.event === "delivery.cancelled") totals.cancelled += 1;
    else if (e.event === "delivery.undone") totals.undone += 1;
    else if (e.event === "task.completed") totals.completed += 1;
  }

  return {
    lines: { read: raw.length, ignored: raw.length - good.length, used: events.length },
    environments: [...new Set(good.map((e) => e.environment))].sort(),
    sources: [...new Set(good.map((e) => e.source))].sort(),
    sessions: sessions.size,
    audiences,
    totals: { ...totals, refused_share: share(totals.decided - totals.accepted, totals.decided), backed_out_share: share(totals.cancelled + totals.undone, totals.accepted) },
    actions: Object.values(actions).sort((a, b) => b.decided - a.decided).map(({ ms, ...row }) =>
      ({ ...row, refused_share: share(row.decided - (row.outcomes.accepted ?? 0), row.decided), median_decide_ms: median(ms) })),
    experiences: Object.values(experiences).sort((a, b) => b.shown - a.shown).map(({ ms, ahead, cancels, ...row }) =>
      ({ ...row, went_ahead_share: share(ahead, row.choices), cancel_share: share(cancels, row.choices), no_action_share: share(row.shown - row.acted, row.shown), median_ms_to_action: median(ms) })),
    // left = reached and never moved on: pressed Stop, or closed the page without an answer.
    guides: Object.values(guides).map(({ ms, ...row }) =>
      ({ ...row, moved_on_share: share(row.moved_on, row.reached), left_share: share(row.reached - row.moved_on, row.reached), median_ms_on_step: median(ms) })),
    unplaced: Object.values(unplaced).sort((a, b) => b.n - a.n),
    terms: Object.values(terms).sort((a, b) => b.pointed - a.pointed).map(({ ms, ...row }) =>
      ({ ...row, skip_share: share(row.skipped, row.pointed), changed_share: share(row.changed, row.confirmed + row.changed), median_dwell_ms: median(ms) })),
  };
}
