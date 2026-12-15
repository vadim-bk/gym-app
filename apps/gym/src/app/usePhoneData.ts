import type { PhoneData } from "../storage/types.js";
import { useCallback, useEffect, useState } from "react";
import { useAppDeps } from "./AppDeps.js";

export function usePhoneData(): {
  data: PhoneData | null;
  refresh: () => Promise<void>;
} {
  const { store, sync } = useAppDeps();
  const [data, setData] = useState<PhoneData | null>(null);

  const refresh = useCallback(async () => {
    setData(await store.read());
  }, [store]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    let active = true;
    const unsubscribe = store.onPastWorkoutEdited(async () => {
      await sync.afterLocalChange();
      if (!active) return;
      await refresh();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [store, sync, refresh]);

  return { data, refresh };
}