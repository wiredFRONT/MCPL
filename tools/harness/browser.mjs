// A real page for areas whose cases need one: a static server over the repository and one headless Chromium.
// Motion is turned off (prefers-reduced-motion) so a run does not wait on transitions and is the same every time.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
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
  return { origin: `http://127.0.0.1:${server.address().port}`, // With options (a viewport, a colour scheme) the page gets its own context; without, the shared one.
           newPage: (options) => (options ? browser.newPage(options) : context.newPage()), async close() { await browser.close(); await new Promise((done) => server.close(done)); } };
}

// Turn a case's page.jsx into one script a page can run. The case imports a real component library, exactly as an
// application would; the libraries are test-only dependencies of this folder and are never shipped with MCPL.
export async function bundle(file) {
  const out = await build({ entryPoints: [file], bundle: true, write: false, format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' },
    nodePaths: [fileURLToPath(new URL("./node_modules", import.meta.url))], logLevel: "silent" });
  return out.outputFiles[0].text;
}
