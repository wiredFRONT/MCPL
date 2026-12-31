import { createRoot } from "react-dom/client";
import { useState } from "react";
import { Field, Label, Listbox, ListboxButton, ListboxOption, ListboxOptions } from "@headlessui/react";

function Pick({ name, label, options }) {
  const [value, setValue] = useState("");
  return (
    <Field>
      <Label>{label}</Label>
      <Listbox name={name} value={value} onChange={setValue}>
        <ListboxButton id={name}>{options.find(([v]) => v === value)?.[1] ?? "Choose"}</ListboxButton>
        <ListboxOptions>{options.map(([v, words]) => <ListboxOption key={v} value={v}>{words}</ListboxOption>)}</ListboxOptions>
      </Listbox>
    </Field>
  );
}

function App() {
  return (
    <form id="region">
      <Pick name="language" label="Language" options={[["en", "English"], ["fr", "French"]]} />
      <Pick name="country" label="Country" options={[["ca", "Canada"], ["us", "United States"]]} />
    </form>
  );
}

createRoot(document.getElementById("root")).render(<App />);
