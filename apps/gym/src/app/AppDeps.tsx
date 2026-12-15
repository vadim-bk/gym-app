import type { PhoneStore } from "../storage/phone-storage.js";
import type { PhoneSync } from "../sync/phone-sync.js";
import { createContext, useContext, type ReactNode } from "react";

export type AppDeps = {
  store: PhoneStore;
  now: () => Date;
  sync: PhoneSync;
};

const AppDepsContext = createContext<AppDeps | null>(null);

export function AppDepsProvider({ deps, children }: { deps: AppDeps; children: ReactNode }) {
  return <AppDepsContext.Provider value={deps}>{children}</AppDepsContext.Provider>;
}

export function useAppDeps(): AppDeps {
  const value = useContext(AppDepsContext);
  if (value === null) throw new Error("AppDeps missing");
  return value;
}