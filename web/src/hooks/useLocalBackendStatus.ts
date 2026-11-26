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
    async function refresh() {
      if (request || closed || document.hidden) return;
      window.clearTimeout(timer);
      request = new AbortController();
      const timeout = window.setTimeout(() => request?.abort(), 3500);
      try {
        const next = await readLocalBackendStatus(request.signal);
        if (closed) return;
        if (next === "ready" && current && current !== "ready") setReadyCount(count => count + 1);
        current = next;
        setStatus(next);
      } catch {
        if (!closed && current) {
          current = "unavailable";
          setStatus(current);
        }
      } finally {
        window.clearTimeout(timeout);
        request = undefined;
        if (current && !closed) timer = window.setTimeout(refresh, current === "starting" ? 600 : 10000);
      }
    }
    retryRef.current = refresh;
    void refresh();
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      closed = true;
      request?.abort();
      window.clearTimeout(timer);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  return { status, readyCount, retry: () => retryRef.current() };
}
