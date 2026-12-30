// MCPL. The ways the guided-entry report can be written for a model. Each has a canonical id (report.name.vN) and is
// never edited once published, only superseded, so a measurement of one form stays a measurement of that form.
// Every form takes the report lines from collect.js and returns the text the model would read.
// A form that loses information is not a form: `back` rebuilds the lines so a test can prove nothing was lost.
const group = (lines) => {
  const out = {};
  for (const l of lines) {
    if (l.status === "skipped") ((out.skipped ??= {})[l.skipped_by] ??= []).push(l.field);
    else if ("value" in l) (out[l.status] ??= {})[l.field] = l.value;
    else (out[l.status] ??= []).push(l.field);
  }
  return out;
};
const ungroup = (text) => {
  const out = [];
  for (const [status, body] of Object.entries(JSON.parse(text))) {
    if (status === "skipped") for (const [by, fields] of Object.entries(body)) for (const field of fields) out.push({ field, status, skipped_by: by });
    else if (Array.isArray(body)) for (const field of body) out.push({ field, status });
    else for (const [field, value] of Object.entries(body)) out.push({ field, status, value });
  }
  return out;
};

export const REPORT_FORMS = {
  // One object per field, minified. What collect.js returns today.
  "report.list.v1": { write: (lines) => JSON.stringify(lines), back: (text) => JSON.parse(text), keepsOrder: true },
  // One key per outcome. A field name is written once and no word is repeated per field. Field order is not kept.
  "report.grouped.v1": { write: (lines) => JSON.stringify(group(lines)), back: ungroup, keepsOrder: false },
};
export const DEFAULT_REPORT_FORM = "report.list.v1";
