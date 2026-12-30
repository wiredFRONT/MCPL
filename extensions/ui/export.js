// MCPL ui. Turn one table into the forms a person pastes somewhere else. Pure: rows in, text out.
// A table is { head: [text], rows: [[value]] }. Values come from applications and tests, so they are treated as text, never markup.
const text = (v) => (v == null ? "" : String(v));
const escapeHtml = (v) => text(v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function toMarkdown({ head, rows }) {
  const cell = (v) => text(v).replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ");
  return [`| ${head.map(cell).join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`)].join("\n") + "\n";
}

// CSV as RFC 4180 describes it: CRLF line ends; a field with a comma, a quote or a line break is quoted and its quotes doubled.
// A cell that starts with = + - or @ is read as a formula by spreadsheets. It gets a leading apostrophe so it stays text.
export function toCsv({ head, rows }) {
  const cell = (v) => { let s = text(v); if (/^[=+\-@]/.test(s)) s = `'${s}`; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

export function toHtml({ head, rows }) {
  return `<table><thead><tr>${head.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

// Put a table on the clipboard. With `rich`, one clipboard item carries an HTML table and plain text together, so a paste
// lands as a table in a spreadsheet and as text in a chat. Without it, only the plain text is written, which is what a person
// who asked for Markdown or CSV wants to paste. Returns "copied", or the plain text when the page is not allowed to write the
// clipboard, so the caller can show it in a box to copy by hand. Call it from a click.
export async function copyTable(table, { plain = toMarkdown(table), rich = true, clipboard = globalThis.navigator?.clipboard } = {}) {
  try {
    if (rich && globalThis.ClipboardItem && clipboard?.write) await clipboard.write([new ClipboardItem({ "text/html": new Blob([toHtml(table)], { type: "text/html" }), "text/plain": new Blob([plain], { type: "text/plain" }) })]);
    else await clipboard.writeText(plain);
    return "copied";
  } catch { return plain; }
}
