import { localServiceRequest, setLocalServiceOrigin } from "../api";
import { isTauri } from "../platform/tauriBridge";
import { readLocalBackendStatus } from "../platform/localBackendStatus";

/**
 * One probe per page session decides where local data lives.
 *
 * - `sqlite`: the Rust service reports a ready SQLite store; archives and
 *   profiles use the HTTP API.
 * - `indexeddb`: no local service; the existing browser store stays in charge.
 *
 * The probe uses the configured API entry first. An explicitly configured
 * `window.HOROSA_LOCAL_SERVICE_URL` remains a legacy fallback; the app never
 * silently probes a separate Rust port when the gateway is configured.
 *
 * A managed Web host can retry while detecting. Once a store is selected,
 * keep it for the page session so the user's archive stays in one database.
 */
export type LocalStorageMode = "detecting" | "sqlite" | "indexeddb";

interface HealthPayload {
  coreVersion?: string;
  storage?: { engine?: string; ready?: boolean; path?: string | null; id?: string | null };
}

let mode: LocalStorageMode = import.meta.env.MODE === "test" && !isTauri() ? "indexeddb" : "detecting";
let probe: Promise<boolean> | null = null;
let storageIdentity: string | null = null;

export function getLocalStorageMode(): LocalStorageMode {
  return mode;
}

/** Stable id of the SQLite data directory, used to scope one-time migrations. */
export function getLocalStorageIdentity(): string | null {
  return storageIdentity;
}

function setMode(next: LocalStorageMode): void {
  if (mode === next) return;
  mode = next;
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent("horosa:local-storage-mode", { detail: { mode: next } }));
  } catch {}
}

function candidateOrigins(): (string | undefined)[] {
  const configured = typeof window === "undefined"
    ? undefined
    : (window as any).HOROSA_LOCAL_SERVICE_URL;
  const candidates: (string | undefined)[] = [undefined];
  for (const value of [configured]) {
    if (typeof value !== "string" || !value.trim()) continue;
    const origin = value.trim().replace(/\/$/, "");
    if (!candidates.includes(origin)) candidates.push(origin);
  }
  return candidates;
}

export async function probeLocalStorage(): Promise<boolean> {
  if (mode !== "detecting") return mode === "sqlite";
  if (probe) return probe;
  if (isTauri()) {
    probe = (async () => {
      try {
        const health = await localServiceRequest<HealthPayload>("/health");
        if (health?.coreVersion !== "rust-engine" || health?.storage?.ready !== true || health?.storage?.engine !== "sqlite") {
          throw new Error("本机数据库尚未就绪");
        }
        storageIdentity = health.storage.id ?? null;
        setMode("sqlite");
        return true;
      } catch (failure) {
        probe = null;
        const detail = failure instanceof Error ? failure.message : String(failure);
        throw new Error(`本机数据库不可用：${detail}`);
      }
    })();
    return probe;
  }
  probe = (async () => {
    // A managed cold start is allowed to finish before storage is selected.
    // Once selected, the existing hand-off rules still apply.
    const startupController = new AbortController();
    const startupTimer = setTimeout(() => startupController.abort(), 38000);
    const startup = await readLocalBackendStatus(startupController.signal, true).catch(() => null)
      .finally(() => clearTimeout(startupTimer));
    if (startup === "unavailable" || startup === "starting") {
      probe = null;
      throw new Error("本地计算服务未就绪，无法连接本机数据库。");
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const candidates = candidateOrigins();
      for (const [index, origin] of candidates.entries()) {
        const attempt = new AbortController();
        const cancelAttempt = () => attempt.abort();
        controller.signal.addEventListener("abort", cancelAttempt, { once: true });
        // Reserve time for an explicitly configured fallback if the gateway hangs.
        const attemptTimer = index === 0 && candidates.length > 1 ? setTimeout(cancelAttempt, 1250) : null;
        try {
          const health = await localServiceRequest<HealthPayload>("/health", "GET", undefined, attempt.signal, origin ?? null);
          if (health?.coreVersion === "rust-engine" && health?.storage?.ready === true && health?.storage?.engine === "sqlite") {
            if (origin) setLocalServiceOrigin(origin);
            storageIdentity = health.storage.id ?? null;
            setMode("sqlite");
            return true;
          }
        } catch {
          if (controller.signal.aborted) break;
        } finally {
          if (attemptTimer !== null) clearTimeout(attemptTimer);
          controller.signal.removeEventListener("abort", cancelAttempt);
        }
      }
    } finally {
      clearTimeout(timer);
    }
    if (startup === "ready") {
      probe = null;
      throw new Error("本机数据库暂未就绪，请在服务恢复后重试。");
    }
    setMode("indexeddb");
    return false;
  })();
  return probe;
}
