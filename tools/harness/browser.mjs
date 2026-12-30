// A real page for areas whose cases need one: a static server over the repository and one headless Chromium.
// Motion is turned off (prefers-reduced-motion) so a run does not wait on transitions and is the same every time.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

// Other tools that need a browser take it from here, so the dependency lives in one place.
export { chromium };

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };

export async function openBrowser() {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    try { const body = await readFile(join(ROOT, path)); res.writeHead(200, { "Content-Type": TYPES[extname(path)] ?? "application/octet-stream" }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const browser = await chromium.launch();
  const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 900, height: 760 } });
  return { origin: `http://127.0.0.1:${server.address().port}`, newPage: () => context.newPage(), async close() { await browser.close(); await new Promise((done) => server.close(done)); } };
}
