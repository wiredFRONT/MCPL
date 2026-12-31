import { createRoot } from "react-dom/client";
import * as Select from "@radix-ui/react-select";

function Pick({ name, label, options }) {
  return (
    <>
      <label id={`${name}-label`}>{label}</label>
      <Select.Root name={name}>
        <Select.Trigger id={name} aria-labelledby={`${name}-label`}><Select.Value placeholder="Choose" /></Select.Trigger>
        <Select.Portal>
          <Select.Content>
            <Select.Viewport>
              {options.map(([value, words]) => <Select.Item key={value} value={value}><Select.ItemText>{words}</Select.ItemText></Select.Item>)}
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </>
  );
}

function App() {
  return (
    <form id="region">
      <Pick name="country" label="Country" options={[["ca", "Canada"], ["us", "United States"]]} />
      <Pick name="language" label="Language" options={[["en", "English"], ["fr", "French"]]} />
      <Pick name="currency" label="Currency" options={[["cad", "Canadian dollar"], ["usd", "US dollar"]]} />
    </form>
  );
}

createRoot(document.getElementById("root")).render(<App />);
