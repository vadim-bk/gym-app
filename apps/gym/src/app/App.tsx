import { useState } from "react";
import type { PhoneStore } from "../storage/phone-storage.js";
import { AppDepsProvider } from "./AppDeps.js";
import { HomeScreen } from "./HomeScreen.js";
import { SettingsScreen } from "./SettingsScreen.js";

export type GymAppProps = {
  store: PhoneStore;
  now?: () => Date;
};

type Screen = "home" | "settings";

function defaultNow(): Date {
  return new Date();
}

export function App({ store, now = defaultNow }: GymAppProps) {
  const [screen, setScreen] = useState<Screen>("home");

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