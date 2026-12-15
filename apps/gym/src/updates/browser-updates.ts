import type { AppUpdates } from "../app/App.js";

// The generated worker stays waiting until it receives this message.
const SKIP_WAITING = { type: "SKIP_WAITING" };

function installUpdate(worker: ServiceWorker): Promise<void> {
  const activated =
    worker.state === "activated"
      ? Promise.resolve()
      : new Promise<void>((resolve) => {
          worker.addEventListener("statechange", () => {
            if (worker.state === "activated") resolve();
          });
        });
  worker.postMessage(SKIP_WAITING);
  return activated.then(() => {
    window.location.reload();
  });
}

export function createBrowserUpdates(): AppUpdates {
  let deliver: ((install: () => Promise<void>) => Promise<void>) | null = null;
  let queued: (() => Promise<void>) | null = null;
  let offered = false;

  const offer = (install: () => Promise<void>) => {
    if (offered) return;
    offered = true;
    if (deliver !== null) {
      void deliver(install);
      return;
    }
    queued = install;
  };

  const consider = (registration: ServiceWorkerRegistration, worker: ServiceWorker | null) => {
    if (worker === null || navigator.serviceWorker.controller === null) return;
    offer(() => installUpdate(registration.waiting ?? worker));
  };

  if ("serviceWorker" in navigator) {
    void navigator.serviceWorker.register("/sw.js").then(
      (registration) => {
        consider(registration, registration.waiting);
        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (installing === null) return;
          installing.addEventListener("statechange", () => {
            if (installing.state !== "installed") return;
            consider(registration, registration.waiting ?? installing);
          });
        });
        if (!navigator.onLine) return;
        void registration.update().catch(() => undefined);
      },
      () => undefined,
    );
  }

  return {
    online: () => navigator.onLine,
    listen(onWaiting) {
      deliver = onWaiting;
      if (queued === null) return;
      const install = queued;
      queued = null;
      void onWaiting(install);
    },
  };
}
