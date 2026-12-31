import { createRoot } from "react-dom/client";
import { Switch } from "react-aria-components";

function App() {
  return (
    <form id="prefs">
      <Switch name="dark" id="dark"><span className="track" style={{ display: "inline-block", width: 36, height: 20, border: "1px solid" }} /> Dark mode</Switch>
    </form>
  );
}

createRoot(document.getElementById("root")).render(<App />);
