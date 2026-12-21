// MCPL. One clear button per choice. Nothing happens on its own.
export const id = "actions.buttons.v1";

export function actions(record) {
  const open = record.screen ? [{ id: "open", label: "Show me where", kind: "secondary" }] : [];
  switch (record.outcome) {
    case "accepted":
      return record.consequence === "read"
        ? [{ id: "dismiss", label: "Done", kind: "primary" }, ...open]
        : [{ id: "approve", label: record.approval === "served-page" ? "Review and approve" : "Approve", kind: "primary" },
           { id: "cancel", label: "Cancel", kind: "secondary" }, ...open];
    case "confirm":
      return [{ id: "cancel", label: "Go back", kind: "primary" }, { id: "continue", label: "Continue anyway", kind: "danger" }];
    case "ask":
      return [{ id: "answer", label: "Answer", kind: "primary" }, { id: "cancel", label: "Not now", kind: "secondary" }];
    default:
      return [{ id: "dismiss", label: "OK", kind: "primary" }, ...open];
  }
}
