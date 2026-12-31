// MCPL fields: this area's adapter for the harness. Each case is run in a real page, through the kit's own element,
// against the case's own HTML (cases/<id>/page.html), with a scripted person doing what a person would do:
// typing, ticking, choosing, pressing. It proves the code against the browser's real controls, which a stand-in cannot.
import { existsSync, readFileSync } from "node:fs";
import { bundle, openBrowser } from "../../tools/harness/browser.mjs";
import { REPORT_FORMS } from "./lib/report-forms.js";

let browser = null;
const screens = new Map(); // what each case's screen looked like as HTML before the guide ran, for the "without MCPL" count
const WAIT = 5000;
const line = (e) => [e.type.split(".").slice(-2).join("."), e.data.step ?? e.data.field, e.data.control ?? e.data.status ?? e.data.cause, e.data.ability].filter(Boolean).join(" ");

export const area = {
  id: "fields",
  title: "Guided entry in a real page",
  what: "tokens of the report a model reads after guided entry",
  variants: REPORT_FORMS,
  async start() { browser = await openBrowser(); },
  async stop() { await browser?.close(); browser = null; },

  async run(c, setup, impl, home) {
    if ((setup.scale ?? 1) !== 1) return { skipped: "a real page is run as written; it is not repeated" };
    const problems = [], page = await browser.newPage(), started = performance.now();
    page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
    try {
      await page.goto(`${browser.origin}/tools/harness/host.html`);
      await page.waitForFunction("window.__ready === true", null, { timeout: WAIT });
      // The screen under test: plain HTML, or a component written with a real library and rendered into the page.
      if (existsSync(`${home}/page.jsx`)) {
        await page.evaluate(() => { document.getElementById("screen").innerHTML = '<div id="root"></div>'; });
        await page.addScriptTag({ content: await bundle(`${home}/page.jsx`) });
        await page.waitForSelector("#root > *", { timeout: WAIT });
      } else {
        await page.evaluate((html) => {
          document.getElementById("screen").innerHTML = html;
          // A case's page may carry behaviour (a tab that shows a panel). Scripts set through innerHTML do not run, so run them here.
          for (const old of document.querySelectorAll("#screen script")) { const s = document.createElement("script"); s.textContent = old.textContent; old.replaceWith(s); }
        }, readFileSync(`${home}/page.html`, "utf8"));
      }
      screens.set(home, await page.$eval("#screen", (el) => el.innerHTML));
      await page.evaluate(({ guide, proposal, vocabulary }) => {
        const el = document.getElementById("guide");
        el.doc = guide;
        if (vocabulary) el.vocabulary = vocabulary;
        window.__run = el.start({ proposal }).then((out) => { window.__out = out; }, (error) => { window.__out = { error: error.message }; });
      }, { guide: c.guide, proposal: c.proposal ?? {}, vocabulary: c.vocabulary ?? null });
      let seen = 0;
      for (const move of c.person) {
        // `same: true` means the person does something more on the step that is already lit.
        if (!move.same) {
          try { await page.waitForFunction(({ step, seen }) => window.__pointed.n > seen && window.__pointed.step === step, { step: move.step, seen }, { timeout: WAIT }); }
          catch { problems.push(`the guide never lit "${move.step}"; it is on "${await page.evaluate("window.__pointed.step")}"`); break; }
          seen = await page.evaluate("window.__pointed.n");
        }
        // What must be lit: the spotlight has to surround that element and be big enough to see. `lit` is checked when the
        // step is shown, `then_lit` after the person's presses (a drop-down's list, once it is open).
        const isLit = (selector) => page.waitForFunction((selector) => {
          const spot = document.querySelector(".mcpl-spot")?.getBoundingClientRect(), box = document.querySelector(selector)?.getBoundingClientRect();
          return spot && box && spot.width >= 16 && spot.height >= 16 && spot.left <= box.left + 1 && spot.top <= box.top + 1 && spot.right >= box.right - 1 && spot.bottom >= box.bottom - 1 && spot.width <= box.width + 40 && spot.height <= box.height + 40;
        }, selector, { timeout: 2000 }).then(() => true, () => false);
        if (move.lit && !(await isLit(move.lit))) problems.push(`"${move.step}": the spotlight is not on "${move.lit}"`);
        // What the person does to the control itself, with the browser's own input methods.
        if ("fill" in move) await page.fill(move.on, move.fill);
        if ("check" in move) await page.setChecked(move.on, move.check);
        if ("select" in move) await page.selectOption(move.on, move.select);
        if ("files" in move) await page.setInputFiles(move.on, move.files.map((name) => ({ name, mimeType: "text/plain", buffer: Buffer.from("example") })));
        for (const selector of move.clicks ?? []) await page.click(selector); // several real presses, such as opening a list and choosing from it
        if (move.then_lit && !(await isLit(move.then_lit))) problems.push(`"${move.step}": after the presses, the spotlight is not on "${move.then_lit}"`);
        if (move.do === "hold") continue; // nothing pressed on the card yet; the next move carries on with this step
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
        const got = await page.$eval(selector, (el, keys) => ({ ...(el.type === "checkbox" || el.type === "radio" ? { checked: el.checked } : {}), ...("value" in el && el.type !== "file" ? { value: el.value } : {}), ...(el.type === "file" ? { files: el.files.length } : {}), hidden: el.hidden, text: el.textContent.trim(),
          ...Object.fromEntries(keys.filter((k) => k.includes("-")).map((k) => [k, el.getAttribute(k)])) }), Object.keys(want)).catch(() => null);
        if (got === null) problems.push(`"${selector}" is not on the page`);
        else for (const [key, value] of Object.entries(want)) if (got[key] !== value) problems.push(`"${selector}" ${key}: got ${JSON.stringify(got[key])}, expected ${JSON.stringify(value)}`);
      }
      // What the form would submit. For a control a library draws, this is the proof that the application's own state changed,
      // not only how the control looks.
      for (const [selector, want] of Object.entries(c.expect.form ?? {})) same(`what ${selector} would submit`, await page.$eval(selector, (f) => Object.fromEntries(new FormData(f))), want);
      const text = JSON.stringify(events);
      for (const word of c.never ?? []) if (text.includes(word)) problems.push(`an event contains "${word}"`);
      if (await page.$(".mcpl-spot:not([hidden])")) problems.push("the spotlight is still on the page after the guide ended");
      return { problems, output: out.report ?? [], facts: { fields: (out.report ?? []).length, events: events.length, ms: performance.now() - started } };
    } finally { await page.close(); }
  },

  // "Without" here is the case's real HTML: what a model would have to read to fill this screen with no guide.
  context(c, setup, output, variantId, home) {
    return { with_mcpl: `${JSON.stringify({ id: c.guide.id, action: c.guide.action, title: c.guide.title })}\n${REPORT_FORMS[variantId].write(output)}`, without_mcpl: screens.get(home) ?? "" };
  },
};
