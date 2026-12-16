import { localServiceRequest, setLocalServiceOrigin } from "../api";
import { usesBrowserCalculation, usesDeviceBrowserCalculation } from "../platform/apiTransport";
import { isTauri } from "../platform/tauriBridge";
import { readBrowserStorageBackendStatus, readLocalBackendStatus } from "../platform/localBackendStatus";

/**
 * One probe per page session decides where local data lives.
 *
 * - `sqlite`: the Rust service reports a ready SQLite store; archives and
 *   profiles use the HTTP API.
 * - `indexeddb`: no local service; the existing browser store stays in charge.
 *
 * The probe uses the configured API entry first. An explicitly configured
 * `window.XUANYU_LOCAL_SERVICE_URL` remains a legacy fallback; the app never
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
    window.dispatchEvent(new CustomEvent("xuanyu:local-storage-mode", { detail: { mode: next } }));
  } catch {}
}

interface LocalServiceWindow extends Window {
  XUANYU_LOCAL_SERVICE_URL?: unknown;
}

function candidateOrigins(): (string | undefined)[] {
  const configured = typeof window === "undefined"
    ? undefined
    : (window as LocalServiceWindow).XUANYU_LOCAL_SERVICE_URL;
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
        throw new Error(`本机数据库不可用：${detail}`, { cause: failure });
      }
    })();
    return probe;
  }
  const explicitLocalServiceUrl =
    typeof window === "undefined"
      ? undefined
      : (window as LocalServiceWindow).XUANYU_LOCAL_SERVICE_URL;
  const hasExplicitLocalService =
    typeof explicitLocalServiceUrl === "string" && Boolean(explicitLocalServiceUrl.trim());
  const usesOfflineStorageByDefault = usesDeviceBrowserCalculation() && !hasExplicitLocalService;
  if (usesOfflineStorageByDefault && !usesBrowserCalculation()) {
    setMode("indexeddb");
    return false;
  }
  probe = (async () => {
    // A managed cold start is allowed to finish before storage is selected.
    // Once selected, the existing hand-off rules still apply.
    const signal = AbortSignal.timeout(38000);
    const startup = usesOfflineStorageByDefault
      ? await readBrowserStorageBackendStatus(signal).catch(() => null)
      : await readLocalBackendStatus(signal, true).catch(() => null);
    if (usesOfflineStorageByDefault && startup === null) {
      setMode("indexeddb");
      return false;
    }
    if (startup === "unavailable" || startup === "starting") {
      probe = null;
      throw new Error("本地计算服务未就绪，无法连接本机数据库。");
    }
    const timeoutSignal = AbortSignal.timeout(2500);
    const candidates = candidateOrigins();
    for (const [index, origin] of candidates.entries()) {
      // Reserve time for an explicitly configured fallback if the gateway hangs.
      const signal = index === 0 && candidates.length > 1
        ? AbortSignal.any([timeoutSignal, AbortSignal.timeout(1250)])
        : timeoutSignal;
      try {
        const health = await localServiceRequest<HealthPayload>("/health", "GET", undefined, signal, origin ?? null);
        if (health?.coreVersion === "rust-engine" && health?.storage?.ready === true && health?.storage?.engine === "sqlite") {
          if (origin) setLocalServiceOrigin(origin);
          storageIdentity = health.storage.id ?? null;
          setMode("sqlite");
          return true;
        }
      } catch {
        if (timeoutSignal.aborted) break;
      }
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
