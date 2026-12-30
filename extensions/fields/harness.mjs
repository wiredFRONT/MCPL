// MCPL fields: this area's adapter for the harness. Each case is run in a real page, through the kit's own element,
// against the case's own HTML (cases/<id>/page.html), with a scripted person doing what a person would do:
// typing, ticking, choosing, pressing. It proves the code against the browser's real controls, which a stand-in cannot.
import { readFileSync } from "node:fs";
import { openBrowser } from "../../tools/harness/browser.mjs";
import { REPORT_FORMS } from "./lib/report-forms.js";

let browser = null;
const WAIT = 5000;
const line = (e) => [e.type.split(".").slice(-2).join("."), e.data.step ?? e.data.field, e.data.control ?? e.data.status].filter(Boolean).join(" ");

export const area = {
  id: "fields",
  title: "Guided entry in a real page",
  what: "tokens of the report a model reads after guided entry",
  variants: REPORT_FORMS,
  async start() { browser = await openBrowser(); },
  async stop() { await browser?.close(); browser = null; },

  async run(c, setup, impl, home) {
    if ((setup.scale ?? 1) !== 1) return { skipped: "a real page is run as written; it is not repeated" };
    const html = readFileSync(`${home}/page.html`, "utf8"), problems = [], page = await browser.newPage(), started = performance.now();
    page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
    try {
      await page.goto(`${browser.origin}/tools/harness/host.html`);
      await page.waitForFunction("window.__ready === true", null, { timeout: WAIT });
      await page.evaluate(({ html, guide, proposal }) => {
        document.getElementById("screen").innerHTML = html;
        // A case's page may carry behaviour (a tab that shows a panel). Scripts set through innerHTML do not run, so run them here.
        for (const old of document.querySelectorAll("#screen script")) { const s = document.createElement("script"); s.textContent = old.textContent; old.replaceWith(s); }
        const el = document.getElementById("guide");
        el.doc = guide;
        window.__run = el.start({ proposal }).then((out) => { window.__out = out; }, (error) => { window.__out = { error: error.message }; });
      }, { html, guide: c.guide, proposal: c.proposal ?? {} });
      let seen = 0;
      for (const move of c.person) {
        try { await page.waitForFunction(({ step, seen }) => window.__pointed.n > seen && window.__pointed.step === step, { step: move.step, seen }, { timeout: WAIT }); }
        catch { problems.push(`the guide never lit "${move.step}"; it is on "${await page.evaluate("window.__pointed.step")}"`); break; }
        seen = await page.evaluate("window.__pointed.n");
        // What the person does to the control itself, with the browser's own input methods.
        if ("fill" in move) await page.fill(move.on, move.fill);
        if ("check" in move) await page.setChecked(move.on, move.check);
        if ("select" in move) await page.selectOption(move.on, move.select);
        if ("files" in move) await page.setInputFiles(move.on, move.files.map((name) => ({ name, mimeType: "text/plain", buffer: Buffer.from("example") })));
        if (move.do === "press") await page.click(move.on);
        else if (move.do === "stop") await page.click(".mcpl-spot-stop");
        else if (move.do === "enter") await page.press(move.on, "Enter");
        else await page.click(`.mcpl-spot-acts [data-act="${move.do}"]`);
      }
      await page.waitForFunction("window.__out !== undefined", null, { timeout: WAIT }).catch(() => problems.push("the guide did not finish"));
      const out = (await page.evaluate("window.__out")) ?? { report: [] }, events = await page.evaluate("window.__events");
      if (out.error) problems.push(`the guide could not run: ${out.error}`);
      const same = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) problems.push(`${what}: got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };
      same("report", out.report, c.expect.report);
      same("stoppedAt", out.stoppedAt ?? null, c.expect.stoppedAt ?? null);
      if (c.expect.events) same("events", events.map(line), c.expect.events);
      // The page itself must end in the right state: this is what catches a value put in the wrong place.
      for (const [selector, want] of Object.entries(c.expect.dom ?? {})) {
        const got = await page.$eval(selector, (el) => ({ ...(el.type === "checkbox" || el.type === "radio" ? { checked: el.checked } : {}), ...("value" in el && el.type !== "file" ? { value: el.value } : {}), ...(el.type === "file" ? { files: el.files.length } : {}), hidden: el.hidden, text: el.textContent.trim() })).catch(() => null);
        if (got === null) problems.push(`"${selector}" is not on the page`);
        else for (const [key, value] of Object.entries(want)) if (got[key] !== value) problems.push(`"${selector}" ${key}: got ${JSON.stringify(got[key])}, expected ${JSON.stringify(value)}`);
      }
      const text = JSON.stringify(events);
      for (const word of c.never ?? []) if (text.includes(word)) problems.push(`an event contains "${word}"`);
      if (await page.$(".mcpl-spot:not([hidden])")) problems.push("the spotlight is still on the page after the guide ended");
      return { problems, output: out.report ?? [], facts: { fields: (out.report ?? []).length, events: events.length, ms: performance.now() - started } };
    } finally { await page.close(); }
  },

  // "Without" here is the case's real HTML: what a model would have to read to fill this screen with no guide.
  context(c, setup, output, variantId, home) {
    return { with_mcpl: `${JSON.stringify({ id: c.guide.id, action: c.guide.action, title: c.guide.title })}\n${REPORT_FORMS[variantId].write(output)}`, without_mcpl: readFileSync(`${home}/page.html`, "utf8") };
  },
};
