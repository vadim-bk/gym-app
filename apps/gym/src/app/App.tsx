import { useEffect, useState } from "react";
import type { PhoneStore } from "../storage/phone-storage.js";
import { AppDepsProvider } from "./AppDeps.js";
import { HomeScreen } from "./HomeScreen.js";
import { SettingsScreen } from "./SettingsScreen.js";

export type AppUpdates = {
  online: () => boolean;
  listen: (onWaiting: (install: () => Promise<void>) => Promise<void>) => void;
};

export type GymAppProps = {
  store: PhoneStore;
  now?: () => Date;
  updates?: AppUpdates;
};

type Screen = "home" | "settings";

function defaultNow(): Date {
  return new Date();
}

export function App({ store, now = defaultNow, updates }: GymAppProps) {
  const [screen, setScreen] = useState<Screen>("home");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      await store.clearNewProgramNotice();
      if (!active) return;
      updates?.listen(async (install) => {
        if (!updates.online()) return;
        const latest = await store.read();
        if (latest.inProgress !== null) return;
        await install();
      });
      if (!active) return;
      setReady(true);
    })();
    return () => {
      active = false;
    };
  }, [store, updates]);

  if (!ready) return null;

  return (
    <AppDepsProvider deps={{ store, now }}>
      {screen === "home" ? (
        <HomeScreen onOpenSettings={() => setScreen("settings")} />
      ) : (
        <SettingsScreen onBack={() => setScreen("home")} onImported={() => setScreen("home")} />
      )}
    </AppDepsProvider>
  );
}
