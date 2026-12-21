// MCPL. The plain wording, plus every fact behind it for a person who wants to check the work.
import { wording as plain } from "./wording.plain.v1.js";

export const id = "wording.detail.v1";

export function wording(record) {
  const base = plain(record);
  const detail = [
    ["Action", record.action.name],
    ["Outcome", record.by ? `${record.outcome} by ${record.by}` : record.outcome],
    ["Consequence", record.consequence],
    ["Approval route", record.approval],
    ["Undo", record.undo ? "available" : "none"],
  ];
  if (record.guard) detail.push(["Guard", record.guard]);
  if (record.screen) detail.push(["Screen", record.screen]);
  if (record.technical) detail.push(["Schema said", record.technical]);
  for (const step of record.trace) detail.push([`Stage: ${step.stage}`, step.result]);
  return { ...base, detail };
}
