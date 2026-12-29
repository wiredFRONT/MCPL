// MCPL. Put one wording part, one actions part and one layout part together for one display record.
// A part never reaches the page except through here, so the choice of parts is always known and recorded.
import { esc } from "./escape.js";

export const KINDS = ["layout", "wording", "actions"];
export const ID = /^(layout|wording|actions)\.[a-z0-9]+(-[a-z0-9]+)*\.v[1-9][0-9]*$/;

export async function load(ids, base = new URL("../parts/", import.meta.url)) {
  const parts = {};
  for (const id of ids) {
    if (!ID.test(id)) throw new Error(`not a canonical part id: ${id}`);
    const kind = id.split(".")[0];
    if (parts[kind]) throw new Error(`two ${kind} parts chosen`);
    const module = await import(new URL(`${id}.js`, base));
    if (module.id !== id) throw new Error(`${id}.js declares id ${module.id}`);
    parts[kind] = module;
  }
  for (const kind of KINDS) if (!parts[kind]) throw new Error(`no ${kind} part chosen`);
  return parts;
}

const STAFF_CSS = `
.mcpl-staff{border:2px dashed var(--mcpl-staff,#7a3db8);border-radius:16px;padding:6px;display:flex;flex-direction:column;gap:6px}
.mcpl-staff-mark{align-self:flex-start;padding:2px 10px;border-radius:99px;background:var(--mcpl-staff,#7a3db8);color:#fff;font-weight:700;font-size:12px;letter-spacing:.04em;text-transform:uppercase}`;

export function compose(parts, record) {
  const wording = parts.wording.wording(record);
  const actions = parts.actions.actions(record);
  const key = KINDS.map((kind) => parts[kind].id);
  const audience = record.audience === "staff" ? "staff" : "user";
  const body = parts.layout.render({ wording, actions, record, esc });
  // A staff view is always marked, whatever layout is chosen, so it cannot be mistaken for what a user sees.
  const html = audience === "staff" ? `<div class="mcpl-staff" data-mcpl-audience="staff"><div class="mcpl-staff-mark">Staff only</div>${body}</div>` : body;
  return { html, css: parts.layout.css + STAFF_CSS, parts: key, audience };
}
