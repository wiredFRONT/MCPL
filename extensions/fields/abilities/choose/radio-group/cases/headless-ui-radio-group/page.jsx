import { createRoot } from "react-dom/client";
import { Radio, RadioGroup } from "@headlessui/react";

function App() {
  return (
    <form id="billing">
      <RadioGroup name="plan" aria-label="Plan" id="plan" defaultValue="starter">
        <Radio value="starter" id="plan-starter">Starter</Radio>
        <Radio value="growth" id="plan-growth">Growth</Radio>
        <Radio value="scale" id="plan-scale">Scale</Radio>
      </RadioGroup>
    </form>
  );
}

createRoot(document.getElementById("root")).render(<App />);
