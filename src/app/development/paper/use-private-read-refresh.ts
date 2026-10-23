"use client";
import {useCallback, useEffect, useRef, useState} from "react";
import {createPrivateReadRefresh, type PrivateReadOutcome, type PrivateReadRefresh} from "@/modules/paper-trading/private-read-refresh";

export function usePrivateReadRefresh(
  read: (signal: AbortSignal) => Promise<PrivateReadOutcome>,
  onError: () => void,
  enabled = true
) {
  const coordinator = useRef<PrivateReadRefresh | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [paused, setPaused] = useState<"offline" | "hidden" | null>(null);
  useEffect(() => {
    setRefreshing(false);
    const reader = createPrivateReadRefresh({read, onError, onBusy: setRefreshing});
    coordinator.current = reader;
    const synchronize = () => {
      const reason = !navigator.onLine ? "offline" : document.visibilityState !== "visible" ? "hidden" : null;
      setPaused(reason);
      reader.setActive(enabled && reason === null);
    };
    document.addEventListener("visibilitychange", synchronize);
    window.addEventListener("online", synchronize);
    window.addEventListener("offline", synchronize);
    synchronize();
    return () => {
      reader.dispose();
      coordinator.current = null;
      document.removeEventListener("visibilitychange", synchronize);
      window.removeEventListener("online", synchronize);
      window.removeEventListener("offline", synchronize);
    };
  }, [read, onError, enabled]);
  const refresh = useCallback(() => coordinator.current?.refresh() ?? Promise.resolve(), []);
  return {refresh, refreshing, paused};
}
