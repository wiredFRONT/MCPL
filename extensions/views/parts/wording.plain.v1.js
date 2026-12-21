// MCPL. Plain words for a person who does not know how the application works inside.
export const id = "wording.plain.v1";

const TITLES = {
  accepted: (r) => `Ready: ${r.action.title}`,
  confirm: () => "Check this before you continue",
  ask: () => "One question first",
  denied: () => "You don't have access to this",
  unavailable: () => "This isn't available here",
};
const TONES = { accepted: "ok", confirm: "ask", ask: "ask", rejected: "stop", denied: "stop", unavailable: "info" };

export function wording(record) {
  const lines = [];
  let title = TITLES[record.outcome]?.(record);
  if (record.outcome === "rejected") {
    title = record.by === "guard" ? "Stopped before anything changed" : "That request doesn't fit";
    if (record.by === "schema") lines.push("The app can't accept it the way it was written. Nothing was changed. Try saying what you want another way.");
  }
  if (record.preview) lines.push(record.preview);
  if (record.message) lines.push(record.message);
  if (record.outcome === "accepted") {
    if (record.consequence === "consequential") lines.push("Nothing changes until you approve it.");
    else if (record.undo) lines.push("You can undo this afterwards.");
  }
  return { tone: TONES[record.outcome] ?? "info", title, lines, detail: [] };
}
