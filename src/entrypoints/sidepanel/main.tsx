import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/shared/styles/extension.css";
import { Panel } from "./panel";

const root = document.getElementById("root");
if (!root) throw new Error("The side panel has no root element");

createRoot(root).render(
  <StrictMode>
    <Panel />
  </StrictMode>,
);
