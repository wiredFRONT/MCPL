import { createRoot } from "react-dom/client";
import { Checkbox, Field, Label } from "@headlessui/react";

function App() {
  return (
    <form id="signup">
      <Field><Checkbox name="terms" id="terms" style={{ display: "inline-block", width: 18, height: 18, border: "1px solid" }} /><Label>I accept the terms</Label></Field>
    </form>
  );
}

createRoot(document.getElementById("root")).render(<App />);
