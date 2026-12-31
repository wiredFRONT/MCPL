import { createRoot } from "react-dom/client";
import * as Checkbox from "@radix-ui/react-checkbox";

function App() {
  return (
    <form id="signup">
      <Checkbox.Root id="terms" name="terms"><Checkbox.Indicator>✓</Checkbox.Indicator></Checkbox.Root>
      <label htmlFor="terms">I accept the terms</label>
      <Checkbox.Root id="news" name="news"><Checkbox.Indicator>✓</Checkbox.Indicator></Checkbox.Root>
      <label htmlFor="news">Send me news</label>
    </form>
  );
}

createRoot(document.getElementById("root")).render(<App />);
