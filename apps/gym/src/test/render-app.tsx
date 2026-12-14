import { cleanup, render } from "@testing-library/react";
import { App } from "../app/App.js";
import { resetAppFetch, setAppFetch, type AppFetch } from "../network/fetch.js";
import { createMemoryAdapter, createPhoneStorage, type PhoneStore } from "../storage/phone-storage.js";
import type { PhoneData } from "../storage/types.js";
import { afterEach } from "vitest";

export type RenderGymAppOptions = {
  initial?: PhoneData;
  fetch?: AppFetch;
  now?: () => Date;
  store?: PhoneStore;
};

export function createTestStore(initial?: PhoneData): PhoneStore {
  return createPhoneStorage(createMemoryAdapter(initial));
}

export function renderGymApp(options: RenderGymAppOptions = {}) {
  const store = options.store ?? createTestStore(options.initial);
  if (options.fetch !== undefined) {
    setAppFetch(options.fetch);
  }
  const view = render(<App store={store} now={options.now ?? (() => new Date())} />);
  return { ...view, store };
}

export function useFakeFetchStub(): AppFetch {
  return async () =>
    new Response(JSON.stringify({ error: "unmocked" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
}

export function cleanupNetworkMock(): void {
  resetAppFetch();
}

afterEach(() => {
  cleanup();
  cleanupNetworkMock();
});