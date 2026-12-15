import { useEffect, useMemo, useState } from "react";
import type { PhoneStore } from "../storage/phone-storage.js";
import { createPhoneSync } from "../sync/phone-sync.js";
import { AppDepsProvider } from "./AppDeps.js";
import { CreditsScreen } from "./CreditsScreen.js";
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

type Screen = "home" | "settings" | "credits";

function defaultNow(): Date {
  return new Date();
}

export function App({ store, now = defaultNow, updates }: GymAppProps) {
  const [screen, setScreen] = useState<Screen>("home");
  const [ready, setReady] = useState(false);
  const sync = useMemo(() => createPhoneSync(store, now), [store, now]);

  useEffect(() => {
    let active = true;
    void (async () => {
      await store.clearLaunchNotices();
      if (!active) return;
      await sync.onLaunch();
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
  }, [store, updates, sync]);

  if (!ready) return null;

  return (
    <AppDepsProvider deps={{ store, now, sync }}>
      {screen === "home" ? (
        <HomeScreen onOpenSettings={() => setScreen("settings")} onOpenCredits={() => setScreen("credits")} />
      ) : screen === "credits" ? (
        <CreditsScreen onBack={() => setScreen("home")} />
      ) : (
        <SettingsScreen onBack={() => setScreen("home")} onImported={() => setScreen("home")} />
      )}
    </AppDepsProvider>
  );
}
