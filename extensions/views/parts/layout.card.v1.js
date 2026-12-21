// MCPL. A card that sits in the flow of a page or a chat. Everything is visible at once.
export const id = "layout.card.v1";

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
  const p = inner("mcpl-card", input);
  return `<section class="mcpl-card" style="--stripe:${p.stripe}" aria-label="${input.esc(input.wording.title)}">${p.head}<div class="mcpl-card-body">${p.body}</div><div class="mcpl-card-actions">${p.buttons}</div></section>`;
}

export const css = `
.mcpl-card-btn{min-height:48px;padding:0 18px;border-radius:12px;border:1px solid var(--mcpl-line,#c9d1d6);background:var(--mcpl-surface,#fff);color:var(--mcpl-ink,#14202a);font-weight:600;font-size:16px;line-height:1.2;font-family:inherit;cursor:pointer;flex:1 1 140px}
.mcpl-card-btn:focus-visible{outline:3px solid var(--mcpl-accent,#0b6e69);outline-offset:2px}
.mcpl-card-btn[data-kind=primary]{background:var(--mcpl-accent,#0b6e69);border-color:var(--mcpl-accent,#0b6e69);color:var(--mcpl-on-accent,#fff)}
.mcpl-card-btn[data-kind=danger]{color:var(--mcpl-stop,#b3261e);border-color:var(--mcpl-stop,#b3261e)}
.mcpl-card-title{margin:0;font-weight:700;font-size:18px;line-height:1.3;font-family:inherit;text-wrap:balance}
.mcpl-card-line{margin:0;font-size:16px;line-height:1.5;overflow-wrap:anywhere}
.mcpl-card-detail summary{cursor:pointer;font-weight:600;min-height:44px;display:flex;align-items:center}
.mcpl-card-detail dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:6px 14px;font-size:14px}
.mcpl-card-detail dt{color:var(--mcpl-muted,#5a6872)}.mcpl-card-detail dd{margin:0;overflow-wrap:anywhere;font-family:var(--mcpl-mono,ui-monospace,monospace)}
.mcpl-card{display:flex;flex-direction:column;gap:12px;padding:16px 16px 16px 20px;border:1px solid var(--mcpl-line,#c9d1d6);border-left:6px solid var(--stripe);border-radius:14px;background:var(--mcpl-surface,#fff);color:var(--mcpl-ink,#14202a)}
.mcpl-card-body{display:flex;flex-direction:column;gap:8px}
.mcpl-card-actions{display:flex;flex-wrap:wrap;gap:10px}`;
