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

export function compose(parts, record) {
  const wording = parts.wording.wording(record);
  const actions = parts.actions.actions(record);
  const key = KINDS.map((kind) => parts[kind].id);
  return { html: parts.layout.render({ wording, actions, record, esc }), css: parts.layout.css, parts: key };
}
