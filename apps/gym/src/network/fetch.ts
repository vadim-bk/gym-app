export type AppFetch = typeof fetch;

let appFetch: AppFetch = globalThis.fetch.bind(globalThis);

export function getAppFetch(): AppFetch {
  return appFetch;
}

export function setAppFetch(next: AppFetch): void {
  appFetch = next;
}

export function resetAppFetch(): void {
  appFetch = globalThis.fetch.bind(globalThis);
}