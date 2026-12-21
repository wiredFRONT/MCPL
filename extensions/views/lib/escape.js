// MCPL. Every string a view shows is untrusted: it may come from an AI, a person or an upstream source.
const MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => MAP[c]);
