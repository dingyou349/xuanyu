import { useEffect, useRef, useState } from "react";
import { readLocalBackendStatus, type LocalBackendStatus } from "../platform/localBackendStatus";

export function useLocalBackendStatus() {
  const [status, setStatus] = useState<LocalBackendStatus | null>(null);
  const [readyCount, setReadyCount] = useState(0);
  const retryRef = useRef<() => void>(() => {});

  useEffect(() => {
    let current: LocalBackendStatus | null = null;
    let timer: number | undefined;
    let request: AbortController | undefined;
    let closed = false;
    async function refresh(forceWake = false) {
      if (closed || (document.hidden && !forceWake)) return;
      if (request) {
        if (!forceWake) return;
        request.abort();
      }
      window.clearTimeout(timer);
      if (forceWake) {
        current = "starting";
        setStatus("starting");
      }
      const controller = new AbortController();
      request = controller;
      const timeout = window.setTimeout(() => controller.abort(), forceWake ? 38000 : 3500);
      try {
        const next = await readLocalBackendStatus(controller.signal, forceWake, forceWake);
        if (closed || request !== controller) return;
        if (next === "ready" && current && current !== "ready") setReadyCount(count => count + 1);
        current = next;
        setStatus(next);
      } catch {
        if (!closed && request === controller && current) {
          current = "unavailable";
          setStatus(current);
        }
      } finally {
        window.clearTimeout(timeout);
        if (request === controller) {
          request = undefined;
          if (current && !closed) {
            const delayMs = current === "starting" ? 600 : current === "unavailable" ? 3000 : 10000;
            timer = window.setTimeout(() => void refresh(false), delayMs);
          }
        }
      }
    }
    retryRef.current = () => void refresh(true);
    void refresh(false);
    const onResume = () => void refresh(false);
    window.addEventListener("online", onResume);
    document.addEventListener("visibilitychange", onResume);
    return () => {
      closed = true;
      request?.abort();
      window.clearTimeout(timer);
      window.removeEventListener("online", onResume);
      document.removeEventListener("visibilitychange", onResume);
    };
  }, []);

  return { status, readyCount, retry: () => retryRef.current() };
}
