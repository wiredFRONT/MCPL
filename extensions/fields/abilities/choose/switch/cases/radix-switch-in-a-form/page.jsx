import { createRoot } from "react-dom/client";
import * as Switch from "@radix-ui/react-switch";

// Written the way an application would write it: a labelled Radix switch inside a form.
function App() {
  return (
    <form id="prefs">
      <label htmlFor="dark">Dark mode</label>
      <Switch.Root id="dark" name="dark"><Switch.Thumb /></Switch.Root>
      <label htmlFor="digest">Weekly digest</label>
      <Switch.Root id="digest" name="digest" defaultChecked><Switch.Thumb /></Switch.Root>
    </form>
  );
}

createRoot(document.getElementById("root")).render(<App />);
