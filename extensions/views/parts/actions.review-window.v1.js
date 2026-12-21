// MCPL. A change that can be undone applies after a short visible countdown unless the person cancels.
// Used only when the action is reversible, has an undo and is not consequential. Otherwise: plain buttons.
import { actions as buttons } from "./actions.buttons.v1.js";

export const id = "actions.review-window.v1";
export const SECONDS = 5;

export function actions(record) {
  if (record.outcome === "accepted" && record.consequence === "reversible" && record.undo && record.approval !== "served-page") {
    return [{ id: "cancel", label: "Cancel", kind: "primary" }, { id: "apply", label: "Applying", kind: "secondary", countdown: SECONDS }];
  }
  return buttons(record);
}
