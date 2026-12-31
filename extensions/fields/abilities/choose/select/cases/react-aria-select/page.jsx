import { createRoot } from "react-dom/client";
import { Button, Label, ListBox, ListBoxItem, Popover, Select, SelectValue } from "react-aria-components";

function Pick({ name, label, options }) {
  return (
    <Select name={name}>
      <Label>{label}</Label>
      <Button id={name}><SelectValue /></Button>
      <Popover><ListBox>{options.map(([v, words]) => <ListBoxItem key={v} id={v}>{words}</ListBoxItem>)}</ListBox></Popover>
    </Select>
  );
}

function App() {
  return (
    <form id="region">
      <Pick name="country" label="Country" options={[["ca", "Canada"], ["us", "United States"]]} />
      <Pick name="currency" label="Currency" options={[["cad", "Canadian dollar"], ["usd", "US dollar"]]} />
    </form>
  );
}

createRoot(document.getElementById("root")).render(<App />);
