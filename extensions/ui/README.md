# ui: the component library (draft, first primitives)

**MCPL:** Ours. Status: draft. No third-party code and no dependency.

Small functions that take data and return DOM. They know nothing about what the numbers mean; a page decides that. `tools/diagnostics/` is the first page built from them.

| Id | Function | What it draws |
|---|---|---|
| `ui.tile.v1` | `tile({ value, label, tone, plain })` | One number to see first, what it counts, one plain sentence |
| `ui.badge.v1` | `badge(tone, label)` | A state as a mark and a word |
| `ui.statebar.v1` | `stateBar(parts, { label })` | Parts of a whole as one bar; the legend carries the counts |
| `ui.bars.v1` | `bars(groups, { unit, series })` | A few values on one scale from zero, each with its number |
| `ui.meter.v1` | `meter(value, limit)` | A value against its limit |
| `ui.table.v1` | `table(columns, rows, { caption })` | A table that reads as labelled rows on a phone, with copy buttons |
| `ui.copy.v1` | `copyBar(data)` | Copy, Copy as Markdown, Copy as CSV |

`export.js` holds the conversions (`toMarkdown`, `toCsv`, `toHtml`) and `copyTable`.

## Rules the primitives follow

1. **A state is never colour alone.** A tone (`good`, `warn`, `bad`, `none`, `info`) is a meaning; it always shows a mark and a word. The stylesheet maps it to a colour.
2. **Every chart has its table.** Bars carry their numbers; the page puts the table beside them.
3. **Values are text, never markup.** Everything is set with `textContent` or as an attribute.
4. **Nothing moves unless the person acts.**
5. **Copy offers three things.** Copy writes an HTML table and plain text in one clipboard item, so a paste lands as a table in a spreadsheet and as text in a chat. Copy as Markdown and Copy as CSV write plain text. Where the page may not write the clipboard, the text appears in a box to copy by hand.
6. **CSV keeps formulas as text.** A cell starting with `=`, `+`, `-` or `@` gets a leading apostrophe. Line ends are CRLF and quotes are doubled, as RFC 4180 describes.

**UPSTREAM (research, from run R5, not re-read):** the clipboard item with several representations is from the W3C Clipboard API; the CSV rules are from RFC 4180. The formula risk was named in R5 with no primary source read. UNVERIFIED.

Colours: status and series values are the default validated palette's. On the light surface the second and third series colours are under 3:1 against it (the validator's warning), which is why rule 2 is a rule.

## Not established

- The ids are stated in this file and in `ui.js`. They are not in a registry and nothing yet stops a published primitive from being edited. The check that does this for view parts (`../views/check_views.py`) has not been extended to them.
- Tried in Chromium only, at 1180 and 390 pixels wide, light and dark.
- Not tried with a screen reader.
- No primitive for a trend over time, a comparison with ranges, or a single run's trace. Run R5 proposed them; none is built.
- No motion. A frame function and a player are a later module.
