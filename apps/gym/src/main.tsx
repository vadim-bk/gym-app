import { FORMAT_VERSION } from "@gym/core";
import { createRoot } from "react-dom/client";

const root = document.querySelector("#root");
if (root instanceof HTMLElement) {
  root.dataset.formatVersion = String(FORMAT_VERSION);
  createRoot(root).render(null);
}
