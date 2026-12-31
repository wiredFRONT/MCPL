// MCPL. Run something expensive only while it is being used.
// An engine is anything with load() -> model, and optionally model.unload(). A model's weights take memory and, on rented
// machines, money. So: nothing is loaded until the first request (cold), a load is shared by everyone waiting for it
// (warming), it stays loaded while requests keep coming (warm), and after idle_ms with nothing in flight it is unloaded
// (dormant). The next request loads it again. Cold and dormant differ only in history: dormant has been warm before.
// Nothing here knows what the engine does. Clock and timers are passed in so the lifecycle can be tested without waiting.
import { DEFAULTS, ENGINE_STATES } from "../../contract/contract.js";

const [COLD, WARMING, WARM, DORMANT] = ENGINE_STATES;

export function run(spec, { idle_ms: idleMs = DEFAULTS.resolve.idle_ms, now = () => Date.now(), setTimer = setTimeout, clearTimer = clearTimeout, onState } = {}) {
  let state = COLD, model = null, loading = null, inFlight = 0, timer = null;
  const stats = { loads: 0, unloads: 0, uses: 0, failed_loads: 0, load_ms: [] };
  const move = (next) => { if (next !== state) { state = next; onState?.(state, { ...stats }); } };

  function sleepLater() {
    clearTimer(timer);
    timer = setTimer(async () => {
      if (inFlight || state !== WARM) return; // something arrived while the timer ran
      const going = model; model = null; move(DORMANT); stats.unloads += 1;
      await going?.unload?.();
    }, idleMs);
    timer?.unref?.(); // an idle engine must not keep a process alive
  }

  async function wake() {
    if (model) return model;
    loading ??= (async () => {
      move(WARMING);
      const started = now();
      try { model = await spec.load(); stats.loads += 1; stats.load_ms.push(now() - started); move(WARM); return model; }
      catch (error) { stats.failed_loads += 1; move(stats.loads ? DORMANT : COLD); throw error; }
      finally { loading = null; }
    })();
    return loading;
  }

  return {
    id: spec.id, claims: spec.claims ?? [], settings: spec.settings,
    get state() { return state; },
    get stats() { return { ...stats, load_ms: [...stats.load_ms] }; },
    // Use the model. Loads it if needed; many callers share one load. The idle clock starts when the last caller finishes.
    async use(work) {
      inFlight += 1; clearTimer(timer);
      try { const m = await wake(); stats.uses += 1; return await work(m); }
      finally { inFlight -= 1; if (!inFlight && state === WARM) sleepLater(); }
    },
    // Load ahead of the first request, for a host that knows one is coming.
    warm: () => wake().then(() => { if (!inFlight) sleepLater(); }),
    // Unload now. Refused while something is in flight.
    async sleep() { if (inFlight || state !== WARM) return false; clearTimer(timer); const going = model; model = null; move(DORMANT); stats.unloads += 1; await going?.unload?.(); return true; },
  };
}
