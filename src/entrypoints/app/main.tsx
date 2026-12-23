import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/shared/styles/extension.css";
import { App } from "./app";

const root = document.getElementById("root");
if (!root) throw new Error("The app page has no root element");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
