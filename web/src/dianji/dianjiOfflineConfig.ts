import { isBundledMobileClient } from "../platform/apiTransport";
import { resolveAppRootUrl } from "../platform/appBaseUrl";
import { dianjiReleaseAssets, type DianjiReleaseAssets } from "../platform/dianjiReleaseAssets";
import { isTauri } from "../platform/tauriBridge";
import { checkWebReleaseInfo } from "../platform/webRelease";
import { emitOfflineChanged } from "./dianjiReadCache";

/** Desktop (Tauri) and installed mobile clients ship the full 186-book library inside the package. */
export function isBundledDianjiClient(): boolean {
  return isTauri() || isBundledMobileClient();
}

export const DIANJI_OFFLINE_CACHE_NAME = "xuanyu-dianji-offline-v1";
export const DIANJI_OFFLINE_META_KEY = "xuanyu.dianji.offline.meta.v1";
export const DIANJI_AUTO_DOWNLOAD_KEY = "xuanyu.dianji.offline.auto.v1";
export const DIANJI_WORKER_RESET_EVENT = "xuanyu:dianji-worker-reset";

export const HEADER_XUANYU_SHA256 = "X-Xuanyu-Sha256";
export const HEADER_XUANYU_SIZE = "X-Xuanyu-Size";

export const FALLBACK_DB_ASSET_PATH = "dianji/dianji.sqlite";
export const FALLBACK_WORKER_ASSET_PATH = "dianji/dianji-worker.js";
export const FALLBACK_RUNTIME_PATHS = [
  "astrodata/vendor/sql-wasm.js",
  "astrodata/vendor/sql-wasm.wasm",
  "astrodata/vendor/fflate.min.js",
] as const;

export const DEFAULT_DIANJI_TOTAL_BYTES = 22_500_000;

export interface OfflineMetaRecord {
  cachedAt: number;
  bytes: number;
  booksVersion?: string;
  dbUrl?: string;
  dbSha256?: string;
  workerSha256?: string;
  verifiedAt?: number;
}

export type BackgroundNetworkGate =
  | { ok: true }
  | { ok: false; reason: "offline" | "save-data" | "slow-network" };

interface NetworkConnectionLike {
  saveData?: boolean;
  effectiveType?: string;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

export function getNetworkConnection(): NetworkConnectionLike | undefined {
  if (typeof navigator === "undefined") return undefined;
  return (navigator as Navigator & { connection?: NetworkConnectionLike }).connection;
}

export function isOnline(): boolean {
  if (typeof navigator === "undefined") return true;
  return navigator.onLine !== false;
}

export function hasCacheStorage(): boolean {
  return typeof caches !== "undefined" && typeof caches.open === "function";
}

export function getBackgroundNetworkGate(): BackgroundNetworkGate {
  if (!isOnline()) return { ok: false, reason: "offline" };
  const conn = getNetworkConnection();
  if (conn?.saveData) return { ok: false, reason: "save-data" };
  if (conn?.effectiveType === "slow-2g" || conn?.effectiveType === "2g") {
    return { ok: false, reason: "slow-network" };
  }
  return { ok: true };
}

export function getDianjiAutoDownloadEnabled(): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return true;
    const raw = window.localStorage.getItem(DIANJI_AUTO_DOWNLOAD_KEY);
    if (raw === "0" || raw === "false") return false;
    return true;
  } catch {
    return true;
  }
}

export function setDianjiAutoDownloadEnabled(enabled: boolean): void {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(DIANJI_AUTO_DOWNLOAD_KEY, enabled ? "1" : "0");
    }
  } catch {
    // Ignore restricted storage errors.
  }
  emitOfflineChanged();
}

export function readOfflineMeta(): OfflineMetaRecord | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    const raw = window.localStorage.getItem(DIANJI_OFFLINE_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OfflineMetaRecord>;
    if (typeof parsed.cachedAt === "number" && typeof parsed.bytes === "number") {
      return {
        cachedAt: parsed.cachedAt,
        bytes: parsed.bytes,
        ...(typeof parsed.booksVersion === "string" ? { booksVersion: parsed.booksVersion } : {}),
        ...(typeof parsed.dbUrl === "string" ? { dbUrl: parsed.dbUrl } : {}),
        ...(typeof parsed.dbSha256 === "string" ? { dbSha256: parsed.dbSha256 } : {}),
        ...(typeof parsed.workerSha256 === "string" ? { workerSha256: parsed.workerSha256 } : {}),
        ...(typeof parsed.verifiedAt === "number" ? { verifiedAt: parsed.verifiedAt } : {}),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeOfflineMeta(meta: OfflineMetaRecord | null): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    if (!meta) {
      window.localStorage.removeItem(DIANJI_OFFLINE_META_KEY);
    } else {
      window.localStorage.setItem(DIANJI_OFFLINE_META_KEY, JSON.stringify(meta));
    }
  } catch {
    // Ignore storage quota errors.
  }
}

export function emitDianjiWorkerReset(): void {
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(DIANJI_WORKER_RESET_EVENT));
    }
  } catch {
    // Ignore non-browser environments.
  }
}

export function getBundledDianjiAssets(): DianjiReleaseAssets | null {
  return dianjiReleaseAssets;
}

export function resolveExpectedDbRelPath(meta?: OfflineMetaRecord | null): string {
  if (meta?.dbUrl && /^dianji\/[a-zA-Z0-9_.-]+\.sqlite$/.test(meta.dbUrl)) {
    return meta.dbUrl;
  }
  return dianjiReleaseAssets?.db.url ?? FALLBACK_DB_ASSET_PATH;
}

export function isContentAddressedDbPath(relPath: string): boolean {
  return /^dianji\/[a-f0-9]{24}-dianji\.sqlite$/.test(relPath);
}

export async function sha256Hex(buffer: ArrayBuffer | Uint8Array): Promise<string | null> {
  if (typeof crypto === "undefined" || !crypto.subtle || typeof crypto.subtle.digest !== "function") {
    return null;
  }
  try {
    const view = buffer instanceof Uint8Array
      ? new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
      : new Uint8Array(buffer);
    const copy = new Uint8Array(view.byteLength);
    copy.set(view);
    const digest = await crypto.subtle.digest("SHA-256", copy);
    const bytes = new Uint8Array(digest);
    let hex = "";
    for (let i = 0; i < bytes.length; i += 1) {
      hex += bytes[i].toString(16).padStart(2, "0");
    }
    return hex;
  } catch {
    return null;
  }
}

export async function verifyBytesIntegrity(
  buffer: ArrayBuffer | Uint8Array,
  expectedSize?: number,
  expectedSha256?: string,
): Promise<boolean> {
  const actualSize = buffer instanceof Uint8Array ? buffer.byteLength : buffer.byteLength;
  if (typeof expectedSize === "number" && expectedSize > 0 && actualSize !== expectedSize) {
    return false;
  }
  if (expectedSha256 && /^[a-f0-9]{64}$/.test(expectedSha256)) {
    const actualSha = await sha256Hex(buffer);
    if (actualSha && actualSha !== expectedSha256) {
      return false;
    }
  }
  return actualSize > 0;
}

export async function inspectStorageProtection(): Promise<{
  persisted: boolean | null;
  usage?: number;
  quota?: number;
}> {
  const storage = typeof navigator !== "undefined" ? navigator.storage : undefined;
  if (!storage) return { persisted: null };
  let persisted: boolean | null = null;
  let usage: number | undefined;
  let quota: number | undefined;
  if (typeof storage.persisted === "function") {
    try {
      persisted = await storage.persisted();
    } catch {
      persisted = null;
    }
  }
  if (typeof storage.estimate === "function") {
    try {
      const est = await storage.estimate();
      if (typeof est?.usage === "number" && typeof est?.quota === "number") {
        usage = est.usage;
        quota = est.quota;
      }
    } catch {
      // Ignore estimate errors.
    }
  }
  return { persisted, usage, quota };
}

export async function requestDianjiPersistentStorage(): Promise<boolean> {
  const storage = typeof navigator !== "undefined" ? navigator.storage : undefined;
  if (!storage || typeof storage.persist !== "function") return false;
  try {
    const already = typeof storage.persisted === "function" ? await storage.persisted() : false;
    if (already) return true;
    return await storage.persist();
  } catch {
    return false;
  }
}

export async function hasSufficientStorageQuota(neededBytes: number): Promise<boolean> {
  const { usage, quota } = await inspectStorageProtection();
  if (typeof usage !== "number" || typeof quota !== "number" || quota <= 0) return true;
  const remaining = quota - usage;
  // Keep at least 16 MB safety margin beyond needed payload.
  return remaining >= neededBytes + 16 * 1024 * 1024;
}

export async function fetchRemoteDianjiAssets(signal?: AbortSignal): Promise<DianjiReleaseAssets | null> {
  if (typeof window === "undefined" || !isOnline()) return null;
  try {
    const root = new URL(resolveAppRootUrl());
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 8_000);
    const combinedSignal =
      signal && typeof AbortSignal.any === "function"
        ? AbortSignal.any([signal, ctrl.signal])
        : signal ?? ctrl.signal;
    try {
      const info = await checkWebReleaseInfo(root, combinedSignal);
      return info?.dianji ?? null;
    } finally {
      window.clearTimeout(timer);
    }
  } catch {
    return null;
  }
}
