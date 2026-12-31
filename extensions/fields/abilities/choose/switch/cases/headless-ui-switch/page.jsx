import { createRoot } from "react-dom/client";
import { Field, Label, Switch } from "@headlessui/react";

function App() {
  return (
    <form id="prefs">
      <Field><Label>Dark mode</Label><Switch name="dark" id="dark" /></Field>
      <Field><Label>Weekly digest</Label><Switch name="digest" id="digest" defaultChecked /></Field>
    </form>
  );
}

createRoot(document.getElementById("root")).render(<App />);
