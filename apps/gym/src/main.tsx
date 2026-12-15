import { createIndexedDbAdapter } from "./storage/indexed-db.js";
import { createPhoneStorage } from "./storage/phone-storage.js";
import { createBrowserUpdates } from "./updates/browser-updates.js";
import { createRoot } from "react-dom/client";
import { App } from "./app/App.js";
import "./index.css";

async function requestPersistentStorage(): Promise<void> {
  if (!("storage" in navigator) || typeof navigator.storage.persist !== "function") return;
  try {
    await navigator.storage.persist();
  } catch {
    return;
  }
}

const root = document.querySelector("#root");
if (root instanceof HTMLElement) {
  void requestPersistentStorage();
  const store = createPhoneStorage(createIndexedDbAdapter());
  createRoot(root).render(<App store={store} updates={createBrowserUpdates()} />);
}
