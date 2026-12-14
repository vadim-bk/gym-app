import { useState } from "react";
import type { PhoneStore } from "../storage/phone-storage.js";
import { AppDepsProvider } from "./AppDeps.js";
import { HomeScreen } from "./HomeScreen.js";
import { SettingsScreen } from "./SettingsScreen.js";

export type GymAppProps = {
  store: PhoneStore;
};

type Screen = "home" | "settings";

export function App({ store }: GymAppProps) {
  const [screen, setScreen] = useState<Screen>("home");

  return (
    <AppDepsProvider deps={{ store }}>
      {screen === "home" ? (
        <HomeScreen onOpenSettings={() => setScreen("settings")} />
      ) : (
        <SettingsScreen onBack={() => setScreen("home")} onImported={() => setScreen("home")} />
      )}
    </AppDepsProvider>
  );
}