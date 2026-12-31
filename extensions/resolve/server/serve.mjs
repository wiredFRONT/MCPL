// MCPL. The resolver as a service: one process owns the engines and their lifecycle, and anything may ask it to score.
// This is where a model engine runs when it is too large for a page or a small host: beside the GPU, once, for every
// application. The page keeps the code steps and the native engines; only what they cannot settle crosses the network.
//
//   node extensions/resolve/server/serve.mjs --engine extensions/resolve/engines/choose/engine.js --port 8787
//
//   POST /score   { "said": "...", "candidates": ["..."], "values": [0, 0, 1] }  ->  { "scores": [..], "engine": id, "state": "warm" }
//   GET  /state   ->  { "engine": id, "claims": [..], "state": "dormant", "stats": { loads, unloads, uses, load_ms } }
//
// What it will not do:
//   - log what was said. `said` may be a person's own words. Only counts and timings are kept.
//   - answer without the token, unless it is bound to this machine only. Set MCPL_RESOLVE_TOKEN; callers send it as a Bearer token.
//   - take a body over 64 KB, more than 200 candidates, or anything that is not the shape above.
import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { DEFAULTS } from "../../contract/contract.js";
import { run } from "../lib/engine.js";

const LIMIT = 64 * 1024, MAX_CANDIDATES = 200;
const isLocal = (host) => ["127.0.0.1", "::1", "localhost"].includes(host);
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function serve(spec, { port = 0, host = "127.0.0.1", token = process.env.MCPL_RESOLVE_TOKEN ?? "", idle_ms: idleMs = DEFAULTS.resolve.idle_ms, onState } = {}) {
  if (!token && !isLocal(host)) throw new Error("Refusing to listen beyond this machine without MCPL_RESOLVE_TOKEN.");
  const engine = run(spec, { idle_ms: idleMs, onState });
  const reply = (res, status, body) => { res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(body)); };
  const server = createServer(async (req, res) => {
    try {
      if (token && !same(req.headers.authorization ?? "", `Bearer ${token}`)) return reply(res, 401, { error: "A valid token is required." });
      if (req.method === "GET" && req.url === "/state") return reply(res, 200, { engine: engine.id, claims: engine.claims, settings: engine.settings ?? null, state: engine.state, stats: engine.stats });
      if (req.method !== "POST" || req.url !== "/score") return reply(res, 404, { error: "Unknown route." });
      let size = 0; const chunks = [];
      for await (const chunk of req) { size += chunk.length; if (size > LIMIT) return reply(res, 413, { error: "The request is too large." }); chunks.push(chunk); }
      let body; try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return reply(res, 400, { error: "The request is not JSON." }); }
      const { said, candidates, values } = body ?? {};
      const isText = (x) => typeof x === "string" && x.length <= 500;
      if (!isText(said) || !Array.isArray(candidates) || !candidates.length || candidates.length > MAX_CANDIDATES || !candidates.every(isText)
          || (values !== undefined && (!Array.isArray(values) || values.length !== candidates.length))) return reply(res, 400, { error: "Expected { said, candidates, values? }." });
      const scores = await engine.use((model) => model.score(said, candidates, values));
      return reply(res, 200, { scores, engine: engine.id, state: engine.state });
    } catch { return reply(res, 500, { error: "The engine could not answer." }); } // the cause is not sent to the caller
  });
  return new Promise((ready) => server.listen(port, host, () => ready({ engine, port: server.address().port, close: () => new Promise((done) => server.close(done)) })));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (name, otherwise) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : otherwise; };
  const { engine: spec } = await import(new URL(arg("--engine", "extensions/resolve/engines/ngram/engine.js"), `file://${process.cwd()}/`));
  const up = await serve(spec, { port: Number(arg("--port", "8787")), host: arg("--host", "127.0.0.1"), idle_ms: Number(arg("--idle-ms", String(DEFAULTS.resolve.idle_ms))), onState: (state) => console.log(new Date().toISOString(), spec.id, state) });
  console.log(`${spec.id} on port ${up.port}; cold until the first request`);
}
