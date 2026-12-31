// MCPL. An engine that lives somewhere else: it asks a resolver server (../../server/serve.mjs) to score.
// Nothing is loaded here, so "loading" is one request for the server's state, which says what the engine there is,
// what it claims and which thresholds it was measured with. The server keeps its own lifecycle; this side's only
// records that the connection has been used lately.
// What was said is sent to that server. Use a server you run, over a connection you trust.
export function make({ url, token = "", fetch: send = globalThis.fetch, timeout_ms: timeoutMs = 8000, claims = ["meaning"], settings } = {}) {
  const call = async (path, body) => {
    const res = await send(new URL(path, url), { method: body ? "POST" : "GET", signal: AbortSignal.timeout(timeoutMs),
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    if (!res.ok) throw new Error(`The resolver server answered ${res.status}.`);
    return res.json();
  };
  return {
    id: "engine.remote.v1", claims, ...(settings ? { settings } : {}),
    async load() {
      const state = await call("/state");
      return { serves: state.engine, score: async (said, candidates, values) => (await call("/score", { said, candidates, ...(values ? { values } : {}) })).scores };
    },
  };
}
