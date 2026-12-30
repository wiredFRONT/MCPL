// MCPL. A spotlight: the page dims, one control stays lit, and a card beside it says what to do.
// The light glides from one control to the next so the eye is led, not jumped. It pulses twice on arrival and then is still.
// It re-measures only when the page scrolls, resizes or the control changes size. It never blocks typing or clicking:
// the dimmed page stays usable, and only the card takes presses.
// On a narrow screen the card is a sheet docked to the bottom edge (or the top, when the control is low on the screen).
export const id = "pointer.spotlight.v1";

export const css = `
.mcpl-spot{position:fixed;top:0;left:0;z-index:2147483000;pointer-events:none;box-sizing:border-box;border-radius:12px;
  box-shadow:0 0 0 3px var(--mcpl-accent,#0b6e69),0 0 0 200vmax var(--mcpl-dim,rgb(6 14 20/.62));
  transition:transform .32s cubic-bezier(.2,.8,.2,1),width .32s cubic-bezier(.2,.8,.2,1),height .32s cubic-bezier(.2,.8,.2,1),opacity .2s;will-change:transform}
.mcpl-spot[hidden],.mcpl-spot-card[hidden]{display:none}
.mcpl-spot::after{content:"";position:absolute;inset:-3px;border-radius:14px;border:3px solid var(--mcpl-accent,#0b6e69);opacity:0}
.mcpl-spot[data-pulse]::after{animation:mcpl-spot-pulse .7s ease-out 2}
.mcpl-spot[data-lock]{box-shadow:0 0 0 3px var(--mcpl-lock,#b3261e),0 0 0 200vmax var(--mcpl-dim,rgb(6 14 20/.62))}
.mcpl-spot[data-lock]::after{border-color:var(--mcpl-lock,#b3261e)}
@keyframes mcpl-spot-pulse{from{opacity:.9;transform:scale(1)}to{opacity:0;transform:scale(1.12,1.35)}}
.mcpl-spot-card{position:fixed;top:0;left:0;z-index:2147483001;box-sizing:border-box;width:min(360px,calc(100vw - 16px));padding:14px 16px 12px;border-radius:14px;
  background:var(--mcpl-card,#fff);color:var(--mcpl-ink,#14202a);border:1px solid var(--mcpl-line,#c9d1d6);box-shadow:0 12px 32px rgb(0 0 0/.32);
  font:16px/1.45 var(--mcpl-font,system-ui,sans-serif);transition:transform .32s cubic-bezier(.2,.8,.2,1)}
.mcpl-spot-card::before{content:"";position:absolute;left:var(--mcpl-ax,32px);width:14px;height:14px;margin-left:-7px;background:inherit;border:inherit;border-right:0;border-bottom:0;transform:rotate(45deg);top:-8px}
.mcpl-spot-card[data-side="above"]::before{top:auto;bottom:-8px;transform:rotate(225deg)}
.mcpl-spot-card[data-side="sheet-bottom"],.mcpl-spot-card[data-side="sheet-top"]{width:100vw;border-radius:16px 16px 0 0;border-width:1px 0 0;padding-bottom:calc(12px + env(safe-area-inset-bottom,0px))}
.mcpl-spot-card[data-side="sheet-top"]{border-radius:0 0 16px 16px;border-width:0 0 1px;padding-top:calc(14px + env(safe-area-inset-top,0px))}
.mcpl-spot-card[data-side^="sheet"]::before,.mcpl-spot-card[data-side="free"]::before{display:none}
.mcpl-spot-top{display:flex;align-items:center;gap:8px;margin:0 0 4px}
.mcpl-spot-count{flex:1;font-size:13px;font-weight:600;color:var(--mcpl-muted,#5a6872);font-variant-numeric:tabular-nums}
.mcpl-spot-stop{min-width:44px;min-height:44px;margin:-10px -12px -10px 0;border:0;background:none;color:inherit;font:inherit;font-size:14px;text-decoration:underline;cursor:pointer;border-radius:8px}
.mcpl-spot-title{margin:0;font-size:17px;font-weight:700;line-height:1.25}
.mcpl-spot-text{margin:4px 0 0;color:var(--mcpl-muted,#5a6872);font-size:15px}
.mcpl-spot-lock{display:none;margin:8px 0 0;padding:6px 10px;border-radius:8px;border:1px solid var(--mcpl-lock,#b3261e);color:var(--mcpl-lock,#b3261e);font-size:14px;font-weight:600}
.mcpl-spot-card[data-lock] .mcpl-spot-lock{display:block}
.mcpl-spot-acts{display:flex;gap:8px;margin:12px 0 0}
.mcpl-spot-acts button{flex:1;min-height:48px;padding:0 12px;border-radius:12px;border:1px solid var(--mcpl-line,#c9d1d6);background:transparent;color:inherit;font:600 16px var(--mcpl-font,system-ui,sans-serif);cursor:pointer}
.mcpl-spot-acts button[data-act="next"]{flex:2;background:var(--mcpl-accent,#0b6e69);border-color:var(--mcpl-accent,#0b6e69);color:var(--mcpl-on-accent,#fff)}
.mcpl-spot-acts button[hidden]{display:none}
.mcpl-spot-card button:focus-visible{outline:3px solid var(--mcpl-accent,#0b6e69);outline-offset:2px}
@media (prefers-reduced-motion:reduce){.mcpl-spot,.mcpl-spot-card{transition:none}.mcpl-spot[data-pulse]::after{animation:none}}`;

const PAD = 6, GAP = 16, EDGE = 8, NARROW = 600;

// Where the card goes, from numbers alone, so it can be checked without a browser.
// target: {left, top, width, height} in the viewport. card: {width, height}. view: {width, height}.
export function placeCard(target, card, view) {
  const bottom = target.top + target.height, cx = target.left + target.width / 2;
  if (view.width < NARROW) {
    const low = target.top + target.height / 2 > view.height * 0.5;
    return low ? { side: "sheet-top", x: 0, y: 0, ax: 0 } : { side: "sheet-bottom", x: 0, y: view.height - card.height, ax: 0 };
  }
  const x = Math.round(Math.min(Math.max(target.left - PAD, EDGE), view.width - card.width - EDGE));
  const ax = Math.round(Math.min(Math.max(cx - x, 20), card.width - 20));
  const below = bottom + PAD + GAP, above = target.top - PAD - GAP - card.height;
  if (below + card.height <= view.height - EDGE) return { side: "below", x, y: Math.round(below), ax };
  if (above >= EDGE) return { side: "above", x, y: Math.round(above), ax };
  // No room over or under (a control taller than the screen): park the card in the bottom corner, clear of the control's left edge.
  return { side: "free", x: view.width - card.width - EDGE, y: view.height - card.height - EDGE, ax };
}

export function pointer(doc = document) {
  const view = doc.defaultView;
  const make = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const spot = make("div", "mcpl-spot");
  spot.hidden = true;
  spot.setAttribute("aria-hidden", "true");

  const card = make("div", "mcpl-spot-card");
  card.hidden = true;
  card.setAttribute("role", "region");
  card.setAttribute("aria-label", "Guide");
  card.setAttribute("aria-live", "polite");
  const top = make("div", "mcpl-spot-top"), count = make("span", "mcpl-spot-count"), stop = make("button", "mcpl-spot-stop", "Stop guide");
  const title = make("p", "mcpl-spot-title"), text = make("p", "mcpl-spot-text"), lock = make("p", "mcpl-spot-lock"), acts = make("div", "mcpl-spot-acts");
  const buttons = {};
  for (const [act, label] of [["back", "Back"], ["skip", "Skip"], ["next", "Next"]]) {
    const b = make("button", "", label);
    b.type = "button"; b.dataset.act = act;
    b.addEventListener("click", () => answer(act));
    buttons[act] = b; acts.append(b);
  }
  stop.type = "button";
  stop.addEventListener("click", () => answer("stop"));
  top.append(count, stop);
  card.append(top, title, text, lock, acts);
  doc.body.append(spot, card);

  let target = null, queued = 0, last = "", waiting = null;
  const sizes = new view.ResizeObserver(() => schedule());
  const reduced = () => view.matchMedia("(prefers-reduced-motion:reduce)").matches;

  function answer(value) { const done = waiting; waiting = null; done?.(value); }
  function onKey(e) { if (e.key === "Escape" && waiting) { e.preventDefault(); answer("stop"); } }

  function place() {
    queued = 0;
    if (!target) return;
    const r = target.getBoundingClientRect();
    const vw = view.innerWidth, vh = view.innerHeight, ch = card.hidden ? 0 : card.offsetHeight, cw = card.hidden ? 0 : card.offsetWidth;
    const next = [r.left, r.top, r.width, r.height, vw, vh, cw, ch].map(Math.round).join();
    if (next === last) return;
    last = next;
    spot.style.transform = `translate(${Math.round(r.left) - PAD}px,${Math.round(r.top) - PAD}px)`;
    spot.style.width = `${Math.round(r.width) + PAD * 2}px`;
    spot.style.height = `${Math.round(r.height) + PAD * 2}px`;
    if (card.hidden) return;
    const at = placeCard({ left: r.left, top: r.top, width: r.width, height: r.height }, { width: cw, height: ch }, { width: vw, height: vh });
    if (card.dataset.side !== at.side) { card.dataset.side = at.side; last = ""; schedule(); } // the sheet has another size: measure once more
    card.style.transform = `translate(${at.x}px,${at.y}px)`;
    card.style.setProperty("--mcpl-ax", `${at.ax}px`);
  }
  function schedule() { if (!queued) queued = view.requestAnimationFrame(place); }

  return {
    // Light one control. `text` is kept for parts that only take a label; the card is filled by say().
    point(el, _text = "", { lock: isLocked = false } = {}) {
      if (target) sizes.unobserve(target);
      else {
        view.addEventListener("scroll", schedule, { capture: true, passive: true });
        view.addEventListener("resize", schedule, { passive: true });
        doc.addEventListener("keydown", onKey, true);
      }
      target = el;
      sizes.observe(el);
      el.scrollIntoView({ block: "center", behavior: reduced() ? "auto" : "smooth" });
      spot.hidden = false;
      spot.toggleAttribute("data-lock", isLocked);
      spot.removeAttribute("data-pulse");
      void spot.offsetWidth; // restart the two pulses for the new control
      spot.setAttribute("data-pulse", "");
      last = "";
      place();
    },
    // Fill the card and wait for the person. Resolves to "next", "skip", "back" or "stop"; answer() resolves it from outside.
    say({ title: t = "", text: body = "", count: c = "", lock: lockText = "", next = "Next", canBack = false, canSkip = false, canNext = true } = {}) {
      answer("stop");
      title.textContent = t; text.textContent = body; text.hidden = !body; count.textContent = c;
      lock.textContent = lockText; card.toggleAttribute("data-lock", Boolean(lockText));
      buttons.next.textContent = next; buttons.next.hidden = !canNext; buttons.back.hidden = !canBack; buttons.skip.hidden = !canSkip;
      acts.hidden = !canNext && !canBack && !canSkip;
      card.hidden = false;
      last = "";
      place();
      return new Promise((resolve) => { waiting = resolve; });
    },
    answer,
    clear() {
      answer("stop");
      if (!target) return;
      sizes.unobserve(target);
      view.removeEventListener("scroll", schedule, { capture: true });
      view.removeEventListener("resize", schedule);
      doc.removeEventListener("keydown", onKey, true);
      target = null;
      spot.hidden = true;
      card.hidden = true;
    },
    remove() { this.clear(); sizes.disconnect(); spot.remove(); card.remove(); },
  };
}
