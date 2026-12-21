// MCPL. A sheet that rises from the bottom edge of a phone. The text scrolls inside it;
// the buttons stay fixed at the bottom, inside thumb reach. The host positions the sheet.
export const id = "layout.sheet.v1";

const tone = { ok: "--mcpl-ok,#1b7f4b", stop: "--mcpl-stop,#b3261e", ask: "--mcpl-ask,#a15c00", info: "--mcpl-muted,#5a6872" };

function inner(ns, { wording, actions, esc }) {
  const lines = wording.lines.map((line) => `<p class="${ns}-line">${esc(line)}</p>`).join("");
  const detail = wording.detail.length
    ? `<details class="${ns}-detail"><summary>Show the details</summary><dl>${wording.detail.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl></details>`
    : "";
  const buttons = actions.map((a) => `<button type="button" class="${ns}-btn" data-kind="${esc(a.kind)}" data-mcpl-action="${esc(a.id)}"${a.countdown ? ` data-mcpl-countdown="${Number(a.countdown)}"` : ""}>${esc(a.label)}</button>`).join("");
  return { head: `<h2 class="${ns}-title">${esc(wording.title)}</h2>`, body: lines + detail, buttons, stripe: `var(${tone[wording.tone] ?? tone.info})` };
}

export function render(input) {
  const p = inner("mcpl-sheet", input);
  return `<section class="mcpl-sheet" style="--stripe:${p.stripe}" role="dialog" aria-label="${input.esc(input.wording.title)}"><div class="mcpl-sheet-grip" aria-hidden="true"></div><div class="mcpl-sheet-head">${p.head}</div><div class="mcpl-sheet-scroll" tabindex="0">${p.body}</div><div class="mcpl-sheet-actions">${p.buttons}</div></section>`;
}

export const css = `
.mcpl-sheet-btn{min-height:48px;padding:0 18px;border-radius:12px;border:1px solid var(--mcpl-line,#c9d1d6);background:var(--mcpl-surface,#fff);color:var(--mcpl-ink,#14202a);font-weight:600;font-size:16px;line-height:1.2;font-family:inherit;cursor:pointer;flex:1 1 140px}
.mcpl-sheet-btn:focus-visible{outline:3px solid var(--mcpl-accent,#0b6e69);outline-offset:2px}
.mcpl-sheet-btn[data-kind=primary]{background:var(--mcpl-accent,#0b6e69);border-color:var(--mcpl-accent,#0b6e69);color:var(--mcpl-on-accent,#fff)}
.mcpl-sheet-btn[data-kind=danger]{color:var(--mcpl-stop,#b3261e);border-color:var(--mcpl-stop,#b3261e)}
.mcpl-sheet-title{margin:0;font-weight:700;font-size:18px;line-height:1.3;font-family:inherit;text-wrap:balance}
.mcpl-sheet-line{margin:0;font-size:16px;line-height:1.5;overflow-wrap:anywhere}
.mcpl-sheet-detail summary{cursor:pointer;font-weight:600;min-height:44px;display:flex;align-items:center}
.mcpl-sheet-detail dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:6px 14px;font-size:14px}
.mcpl-sheet-detail dt{color:var(--mcpl-muted,#5a6872)}.mcpl-sheet-detail dd{margin:0;overflow-wrap:anywhere;font-family:var(--mcpl-mono,ui-monospace,monospace)}
.mcpl-sheet{display:flex;flex-direction:column;max-height:min(72%,560px);border-radius:22px 22px 0 0;border:1px solid var(--mcpl-line,#c9d1d6);border-bottom:0;background:var(--mcpl-surface,#fff);color:var(--mcpl-ink,#14202a);box-shadow:0 -10px 30px rgb(0 0 0/.18)}
.mcpl-sheet-grip{width:44px;height:5px;border-radius:3px;background:var(--mcpl-line,#c9d1d6);margin:10px auto 2px;flex:none}
.mcpl-sheet-head{padding:8px 20px 12px;border-bottom:3px solid var(--stripe);flex:none}
.mcpl-sheet-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:14px 20px;display:flex;flex-direction:column;gap:10px}
.mcpl-sheet-actions{flex:none;display:flex;flex-direction:column;gap:10px;padding:12px 20px calc(16px + env(safe-area-inset-bottom,0px));border-top:1px solid var(--mcpl-line,#c9d1d6)}
.mcpl-sheet-actions .mcpl-sheet-btn{flex:none;width:100%;min-height:52px}`;
