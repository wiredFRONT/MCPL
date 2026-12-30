// MCPL ui. The first primitives of the component library: small functions that take data and return DOM.
// They know nothing about what the numbers mean. Each has a canonical id; a published one is not edited, only superseded.
// Rules they follow: a state is never colour alone (every state has a mark and a word); every chart has its table;
// values are set as text, never as markup; nothing moves unless the person acts.
import { copyTable, toCsv, toMarkdown } from "./export.js";

export const IDS = ["ui.tile.v1", "ui.badge.v1", "ui.statebar.v1", "ui.bars.v1", "ui.meter.v1", "ui.table.v1", "ui.copy.v1"];

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === "class") el.className = v; else if (k in el && k !== "list") el[k] = v; else el.setAttribute(k, v); }
  el.append(...kids.flat().filter((k) => k != null && k !== false));
  return el;
}

// The four tones and their marks. A tone is a meaning, not a colour: the stylesheet maps it to one.
export const TONES = { good: "✓", warn: "!", bad: "✕", none: "–", info: "i" };
export const badge = (tone, label) => h("span", { class: `ui-badge ui-${tone}` }, h("span", { class: "ui-mark", ariaHidden: "true" }, TONES[tone]), label);

// ui.tile.v1: one number a person should see first, what it counts, and one plain sentence.
export const tile = ({ value, label, tone = "info", plain }) => h("div", { class: `ui-tile ui-${tone}` }, h("div", { class: "ui-tile-top" }, badge(tone, label)), h("div", { class: "ui-tile-value" }, value), plain ? h("p", { class: "ui-tile-plain" }, plain) : null);

// ui.statebar.v1: parts of a whole as one bar, with a legend that carries the counts. parts: [{ label, value, tone }]
export function stateBar(parts, { label }) {
  const total = parts.reduce((n, p) => n + p.value, 0) || 1;
  return h("div", { class: "ui-statebar" },
    h("div", { class: "ui-statebar-track", role: "img", ariaLabel: `${label}: ${parts.map((p) => `${p.value} ${p.label}`).join(", ")}` }, parts.filter((p) => p.value).map((p) => h("span", { class: `ui-seg ui-${p.tone}`, style: `flex:${p.value / total}` }))),
    h("ul", { class: "ui-legend" }, parts.map((p) => h("li", {}, badge(p.tone, `${p.value} ${p.label}`)))));
}

// ui.bars.v1: a few values on one scale starting at zero, each labelled with its number. groups: [{ label, bars: [{ name, value }] }]
export function bars(groups, { unit, series }) {
  const max = Math.max(1, ...groups.flatMap((g) => g.bars.map((b) => b.value)));
  return h("figure", { class: "ui-bars" },
    h("ul", { class: "ui-legend" }, series.map((name, i) => h("li", {}, h("span", { class: `ui-swatch ui-s${i + 1}`, ariaHidden: "true" }), name))),
    groups.map((g) => h("div", { class: "ui-bargroup" }, h("div", { class: "ui-bargroup-label" }, g.label),
      g.bars.map((b, i) => h("div", { class: "ui-barrow" }, h("span", { class: "ui-barname" }, series[i]), h("span", { class: "ui-bartrack" }, h("span", { class: `ui-bar ui-s${i + 1}`, style: `width:${(b.value / max) * 100}%` })), h("span", { class: "ui-barvalue" }, String(b.value)))))),
    h("figcaption", {}, unit));
}

// ui.meter.v1: a value against its limit.
export const meter = (value, limit) => h("span", { class: "ui-meter", role: "img", ariaLabel: `${value} of ${limit}` }, h("span", { class: `ui-meter-fill ${value > limit ? "ui-bad" : "ui-good"}`, style: `width:${Math.min(100, (value / (limit || 1)) * 100)}%` }));

// ui.table.v1: a table that stays readable on a phone (each cell carries its column's name) and can be copied.
// columns: [{ head, cell(row) -> node or text, text(row) -> plain value for copying, num }]
export function table(columns, rows, { caption, copy: canCopy = true } = {}) {
  const data = { head: columns.map((c) => c.head), rows: rows.map((r) => columns.map((c) => (c.text ?? c.cell)(r))) };
  const el = h("table", { class: "ui-table" }, caption ? h("caption", {}, caption) : null,
    h("thead", {}, h("tr", {}, columns.map((c) => h("th", { scope: "col", class: c.num ? "ui-num" : "" }, c.head)))),
    h("tbody", {}, rows.map((r) => h("tr", {}, columns.map((c) => h("td", { class: c.num ? "ui-num" : "", "data-l": c.head }, c.cell(r)))))));
  return h("div", { class: "ui-tablewrap" }, canCopy ? copyBar(data) : null, h("div", { class: "ui-scroll" }, el));
}

// ui.copy.v1: Copy (a table for spreadsheets and text for chats, in one), Copy as Markdown, Copy as CSV.
// Where the page may not write the clipboard, the text appears in a box to copy by hand.
export function copyBar(data) {
  const box = h("textarea", { class: "ui-copybox", hidden: true, readOnly: true, ariaLabel: "Text to copy" });
  const said = h("span", { class: "ui-said", role: "status" });
  const act = (label, plain, rich) => h("button", { type: "button", class: "ui-btn", onclick: async () => {
    const out = await copyTable(data, { plain: plain(data), rich });
    if (out === "copied") { said.textContent = "Copied"; box.hidden = true; } else { said.textContent = "Select the text and copy it"; box.hidden = false; box.value = out; box.select(); }
  } }, label);
  return h("div", { class: "ui-copybar" }, act("Copy", toMarkdown, true), act("Copy as Markdown", toMarkdown, false), act("Copy as CSV", toCsv, false), said, box);
}

// One stylesheet for every primitive. Colours are tokens with a light and a dark value; the status and series values are the
// validated default palette's. Orange and aqua sit under 3:1 on the surface, so every bar also carries its number and a table exists.
export const css = `
:root{color-scheme:light dark;--ui-bg:light-dark(#f6f6f4,#111);--ui-surface:light-dark(#fff,#191919);--ui-ink:light-dark(#191919,#efefef);--ui-soft:light-dark(#666,#9c9c9c);--ui-line:light-dark(#dedede,#333);
  --ui-good:#0aac23;--ui-warn:#fbb315;--ui-bad:#dc3c3d;--ui-none:light-dark(#b9b9b9,#5a5a5a);--ui-info:light-dark(#257de0,#338ced);
  --ui-s1:light-dark(#257de0,#338ced);--ui-s2:light-dark(#f47230,#e76624);--ui-s3:light-dark(#00b894,#00a888)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
.ui-badge{display:inline-flex;align-items:center;gap:6px;font-weight:600;font-size:14px;color:var(--ui-ink)}
.ui-mark{display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;font-size:12px;font-weight:800;color:#fff;background:var(--ui-info);flex:none}
.ui-good>.ui-mark{background:var(--ui-good)}.ui-warn>.ui-mark{background:var(--ui-warn);color:#0b0b0b}.ui-bad>.ui-mark{background:var(--ui-bad)}.ui-none>.ui-mark{background:var(--ui-none);color:var(--ui-ink)}
.ui-tile{background:var(--ui-surface);border:1px solid var(--ui-line);border-radius:14px;padding:14px 16px}
.ui-tile-value{font-size:34px;font-weight:800;line-height:1.1;margin-top:6px;font-variant-numeric:tabular-nums}
.ui-tile-plain{margin:6px 0 0;color:var(--ui-soft);font-size:14px}
.ui-statebar-track{display:flex;gap:2px;height:22px;border-radius:6px;overflow:hidden}
.ui-seg{min-width:4px;background:var(--ui-info)}.ui-seg.ui-good{background:var(--ui-good)}.ui-seg.ui-warn{background:var(--ui-warn)}.ui-seg.ui-bad{background:var(--ui-bad)}.ui-seg.ui-none{background:var(--ui-none)}
.ui-legend{display:flex;flex-wrap:wrap;gap:6px 16px;list-style:none;padding:0;margin:10px 0 0;font-size:14px}
.ui-legend li{display:inline-flex;align-items:center;gap:6px}
.ui-swatch{width:14px;height:14px;border-radius:4px;background:var(--ui-s1)}.ui-swatch.ui-s2,.ui-bar.ui-s2{background:var(--ui-s2)}.ui-swatch.ui-s3,.ui-bar.ui-s3{background:var(--ui-s3)}
.ui-bars{margin:0}.ui-bars figcaption{color:var(--ui-soft);font-size:13px;margin-top:8px}
.ui-bargroup{margin-top:12px}.ui-bargroup-label{font-weight:600;font-size:14px;margin-bottom:4px}
.ui-barrow{display:grid;grid-template-columns:minmax(0,12.5em) minmax(0,1fr) 3.5em;gap:8px;align-items:center;font-size:13px;margin:3px 0}
.ui-barname{color:var(--ui-soft);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ui-bartrack{display:block}.ui-bar{display:block;height:16px;min-width:2px;border-radius:0 4px 4px 0;background:var(--ui-s1)}
.ui-barvalue{font-weight:700;font-variant-numeric:tabular-nums;text-align:right}
.ui-meter{display:inline-block;width:100%;min-width:60px;height:8px;border-radius:4px;background:var(--ui-line);overflow:hidden;vertical-align:middle}
.ui-meter-fill{display:block;height:100%}.ui-meter-fill.ui-good{background:var(--ui-good)}.ui-meter-fill.ui-bad{background:var(--ui-bad)}
.ui-scroll{overflow-x:auto}
.ui-table{width:100%;border-collapse:collapse;font-size:14px}.ui-table caption{text-align:left;color:var(--ui-soft);font-size:13px;padding-bottom:6px}
.ui-table th{text-align:left;font-size:13px;color:var(--ui-soft);font-weight:600;padding:6px 10px 6px 0;border-bottom:1px solid var(--ui-line);white-space:nowrap}
.ui-table td{padding:8px 10px 8px 0;border-bottom:1px solid var(--ui-line);vertical-align:top}.ui-num{text-align:right;font-variant-numeric:tabular-nums}
.ui-copybar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 8px}
.ui-btn{min-height:44px;padding:0 14px;border-radius:10px;border:1px solid var(--ui-line);background:var(--ui-surface);color:var(--ui-ink);font:600 14px inherit;font-family:inherit;cursor:pointer}
.ui-btn:focus-visible{outline:3px solid var(--ui-info);outline-offset:2px}
.ui-said{font-size:14px;color:var(--ui-soft)}.ui-copybox{flex-basis:100%;min-height:120px;font:13px ui-monospace,monospace;border:1px solid var(--ui-line);border-radius:10px;padding:8px;background:var(--ui-surface);color:var(--ui-ink)}
@media(max-width:600px){.ui-table thead{display:none}.ui-table tr{display:grid;padding:8px 0;border-bottom:1px solid var(--ui-line)}.ui-table td{border:0;padding:2px 0 2px 8.5em;text-align:left;position:relative;min-height:1.5em}.ui-table td::before{content:attr(data-l);position:absolute;left:0;width:8em;color:var(--ui-soft);font-size:13px}}`;
