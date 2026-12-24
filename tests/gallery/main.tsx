import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BasicSection } from "./basic";
import { CompositionsSection } from "./compositions";
import { FormsSection } from "./forms";
import { DraftsSection } from "./drafts";
import "./gallery.css";
import { StructureSection } from "./structure";

const root = document.getElementById("root");
if (!root) throw new Error("The gallery page has no root element");

// Later design system tasks add their own section file here.
createRoot(root).render(
  <StrictMode>
    <main className="mx-auto flex max-w-reading flex-col gap-12 p-4">
      <h1 className="text-xl font-semibold">Component gallery</h1>
      <BasicSection />
      <FormsSection />
      <StructureSection />
      <CompositionsSection />
      <DraftsSection />
    </main>
  </StrictMode>,
);
