// frontend/src/main.jsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Fonts are bundled from npm (no request to Google), see index.css @theme.
import "@fontsource-variable/fraunces";
import "@fontsource-variable/inter";
import "./index.css";
import App from "./App.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);
