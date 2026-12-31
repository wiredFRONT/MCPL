import { createRoot } from "react-dom/client";
import { Label, Radio, RadioGroup } from "react-aria-components";

function App() {
  return (
    <form id="billing">
      <RadioGroup name="plan" id="plan">
        <Label>Plan</Label>
        <Radio value="starter">Starter</Radio>
        <Radio value="growth">Growth</Radio>
      </RadioGroup>
    </form>
  );
}

createRoot(document.getElementById("root")).render(<App />);
