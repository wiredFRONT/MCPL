// Run: node --test extensions/ui/ui.test.js
import assert from "node:assert/strict";
import { test } from "node:test";
import { copyTable, toCsv, toHtml, toMarkdown } from "./export.js";

const t = { head: ["Name", "Note"], rows: [["a|b", "line one\nline two"], ['say "hi", ok', "=SUM(A1:A9)"], [7, null]] };

test("Markdown: one row per line, pipes escaped, line breaks flattened", () => {
  assert.equal(toMarkdown(t), "| Name | Note |\n| --- | --- |\n| a\\|b | line one line two |\n| say \"hi\", ok | =SUM(A1:A9) |\n| 7 |  |\n");
});

test("CSV: CRLF line ends, quotes doubled, and a cell a spreadsheet would run as a formula is kept as text", () => {
  assert.equal(toCsv(t), 'Name,Note\r\na|b,"line one\nline two"\r\n"say ""hi"", ok",\'=SUM(A1:A9)\r\n7,\r\n');
  for (const start of ["=", "+", "-", "@"]) assert.ok(toCsv({ head: ["x"], rows: [[`${start}cmd`]] }).includes(`'${start}cmd`));
});

test("HTML: values are text, never markup", () => {
  const html = toHtml({ head: ["<b>"], rows: [['<img src=x onerror="alert(1)">']] });
  assert.ok(!html.includes("<img") && html.includes("&lt;img") && html.includes("&lt;b&gt;"));
});

test("copy: plain text only when asked; the text comes back when the clipboard refuses, so it can be shown to copy by hand", async () => {
  const wrote = [];
  assert.equal(await copyTable(t, { plain: "P", rich: false, clipboard: { writeText: async (x) => wrote.push(x) } }), "copied");
  assert.deepEqual(wrote, ["P"]);
  assert.equal(await copyTable(t, { plain: "P", rich: false, clipboard: { writeText: async () => { throw new Error("blocked"); } } }), "P");
  assert.equal(await copyTable(t, { plain: "P", clipboard: undefined }), "P");
});
