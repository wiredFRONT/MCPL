import { createRoot } from "react-dom/client";
import * as RadioGroup from "@radix-ui/react-radio-group";

function App() {
  return (
    <form id="billing">
      <RadioGroup.Root name="plan" aria-label="Plan" id="plan">
        <RadioGroup.Item value="starter" id="plan-starter" /><label htmlFor="plan-starter">Starter</label>
        <RadioGroup.Item value="growth" id="plan-growth" /><label htmlFor="plan-growth">Growth</label>
        <RadioGroup.Item value="scale" id="plan-scale" /><label htmlFor="plan-scale">Scale</label>
      </RadioGroup.Root>
    </form>
  );
}

createRoot(document.getElementById("root")).render(<App />);
