/**
 * Persistent L2 chart calculation cache backed by IndexedDB with an in-memory
 * mirror for 0ms synchronous reads after boot hydration.
 *
 * - Scoped by engine + catalog version stamp so any engine/algorithm upgrade
 *   invalidates previous entries automatically.
 * - Bounded LRU (64 entries) with TTL and payload-size guard.
 * - Cleared automatically on account logout or local engine cache cleanup.
 * - Skips momentary/interactive divination kinds so casting rituals stay fresh.
 */
import { canonicalSourceValue } from "../ai/sourceIdentity";
import { browserCalculationAssets } from "./browserCalculationAssets";
import { sanitizeCalculateBody } from "./calculateContractParams";

const INDIA_CACHE_REV = "v3161-chara-dual-bphs46";

const DB_NAME = "xuanyu-chart-l2-cache";
const DB_VERSION = 1;
const STORE_NAME = "entries";
const L2_SCHEMA_REV = "v1";
const MAX_L2_ENTRIES = 64;
const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_ENTRY_BYTES = 2_500_000;

const PERSISTABLE_KINDS = new Set([
  "astrology",
  "bazi",
  "ziwei",
  "india",
  "qizhengkin",
  "qizheng",
  "germany",
  "synastry",
  "composite",
  "harmonic",
  "draconic",
  "relocation",
  "secondary",
  "profection",
  "solararc",
  "planetaryarc",
  "solarreturn",
  "lunarreturn",
  "zodiacalrelease",
  "chart3d",
  "heluo",
  "shaozi",
  "tieban",
  "fendjing",
  "beiji",
  "nanji",
  "chunzi",
  "zhengguan",
  "xianqin",
  "yizhangjing",
  "cetian-yiyu",
  "dongya",
  "zhufang",
  "suzhan",
  "calendar",
  "nongli",
]);

interface StoredChartRecord<T = unknown> {
  key: string;
  engineStamp: string;
  value: T;
  touchedAt: number;
  expiresAt: number;
}

const memoryMirror = new Map<string, StoredChartRecord>();
let dbPromise: Promise<IDBDatabase | null> | null = null;
let hydrationPromise: Promise<void> | null = null;
let hydrated = false;

export function currentChartCacheEngineStamp(): string {
  const engine = browserCalculationAssets?.engineVersion || "native";
  const catalog = browserCalculationAssets?.catalogVersion || "local";
  return `${L2_SCHEMA_REV}:${engine}:${catalog}`;
}

export function isPersistableChartKind(kind: string): boolean {
  return PERSISTABLE_KINDS.has(kind);
}

/** Canonical contract cache key shared between `#home` orchestrator and `#techniques` workbench. */
export function buildContractChartCacheKey(kind: string, params: Record<string, unknown>): string | null {
  if (!isPersistableChartKind(kind)) return null;
  const sanitized = (sanitizeCalculateBody({ kind, params }) as { params?: unknown }).params;
  return canonicalSourceValue([
    kind,
    sanitized,
    ...(kind === "india" ? [INDIA_CACHE_REV, new Date().toISOString().slice(0, 10)] : []),
  ]);
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== "undefined" && indexedDB !== null;
}

function scopedKey(namespace: string, key: string): string {
  return `${currentChartCacheEngineStamp()}::${namespace}::${key}`;
}

function openDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "key" });
          store.createIndex("touchedAt", "touchedAt", { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      request.onblocked = () => resolve(null);
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });
  return dbPromise;
}

function setMirrorEntry(record: StoredChartRecord): void {
  memoryMirror.delete(record.key);
  memoryMirror.set(record.key, record);
  while (memoryMirror.size > MAX_L2_ENTRIES) {
    const oldest = memoryMirror.keys().next().value;
    if (oldest === undefined) break;
    memoryMirror.delete(oldest);
  }
}

function isRecordValid(record: StoredChartRecord | undefined, now = Date.now()): record is StoredChartRecord {
  if (!record) return false;
  if (record.engineStamp !== currentChartCacheEngineStamp()) return false;
  if (record.expiresAt <= now) return false;
  return true;
}

/**
 * Hydrates the in-memory L2 mirror from IndexedDB in the background right after boot
 * and prunes entries from previous engine versions or expired TTLs.
 */
export function warmChartPersistentCache(): Promise<void> {
  if (!hasIndexedDb()) return Promise.resolve();
  if (hydrated) return Promise.resolve();
  if (hydrationPromise) return hydrationPromise;
  hydrationPromise = (async () => {
    const db = await openDb();
    if (!db) {
      hydrated = true;
      return;
    }
    const stamp = currentChartCacheEngineStamp();
    const now = Date.now();
    const staleKeys: string[] = [];
    const fresh: StoredChartRecord[] = [];
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const rows = Array.isArray(req.result) ? (req.result as StoredChartRecord[]) : [];
          for (const row of rows) {
            if (row && row.engineStamp === stamp && row.expiresAt > now) {
              fresh.push(row);
            } else if (row?.key) {
              staleKeys.push(row.key);
            }
          }
          resolve();
        };
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
    fresh.sort((a, b) => a.touchedAt - b.touchedAt);
    const excess = Math.max(0, fresh.length - MAX_L2_ENTRIES);
    for (let i = 0; i < excess; i++) staleKeys.push(fresh[i]!.key);
    for (const row of fresh.slice(excess)) setMirrorEntry(row);
    hydrated = true;
    if (staleKeys.length > 0) {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        for (const key of staleKeys) store.delete(key);
      } catch {
        /* best-effort cleanup */
      }
    }
  })().finally(() => {
    hydrationPromise = null;
  });
  return hydrationPromise;
}

/** Synchronous 0ms read from the hydrated in-memory L2 mirror. */
export function getPersistentChartSync<T>(namespace: string, key: string): T | null {
  if (!hasIndexedDb()) return null;
  const fullKey = scopedKey(namespace, key);
  const entry = memoryMirror.get(fullKey);
  if (!isRecordValid(entry)) {
    if (entry) memoryMirror.delete(fullKey);
    return null;
  }
  entry.touchedAt = Date.now();
  setMirrorEntry(entry);
  return entry.value as T;
}

/** Async L2 read that falls back to IndexedDB if called before boot hydration finishes. */
export async function getPersistentChart<T>(namespace: string, key: string): Promise<T | null> {
  if (!hasIndexedDb()) return null;
  const syncHit = getPersistentChartSync<T>(namespace, key);
  if (syncHit !== null) return syncHit;
  if (!hydrated) {
    await warmChartPersistentCache();
    const afterHydrate = getPersistentChartSync<T>(namespace, key);
    if (afterHydrate !== null) return afterHydrate;
  }
  const db = await openDb();
  if (!db) return null;
  const fullKey = scopedKey(namespace, key);
  const record = await new Promise<StoredChartRecord | undefined>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(fullKey);
      req.onsuccess = () => resolve(req.result as StoredChartRecord | undefined);
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
  if (!isRecordValid(record)) return null;
  record.touchedAt = Date.now();
  setMirrorEntry(record);
  return record.value as T;
}

function estimateSize(value: unknown): number {
  try {
    return JSON.stringify(value).length;
  } catch {
    return MAX_ENTRY_BYTES + 1;
  }
}

function scheduleIdlePersist(task: () => void): void {
  if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(() => task(), { timeout: 1500 });
    return;
  }
  setTimeout(task, 0);
}

/** Writes a chart result to both the in-memory L2 mirror and IndexedDB asynchronously. */
export function setPersistentChart<T>(
  namespace: string,
  key: string,
  value: T,
  ttlMs = DEFAULT_TTL_MS,
  knownBytes?: number,
): void {
  if (!hasIndexedDb()) return;
  if (knownBytes !== undefined && knownBytes > MAX_ENTRY_BYTES) return;
  const now = Date.now();
  const record: StoredChartRecord<T> = {
    key: scopedKey(namespace, key),
    engineStamp: currentChartCacheEngineStamp(),
    value,
    touchedAt: now,
    expiresAt: now + ttlMs,
  };
  setMirrorEntry(record);
  const persistToIdb = () => {
    if (knownBytes === undefined && estimateSize(value) > MAX_ENTRY_BYTES) {
      memoryMirror.delete(record.key);
      return;
    }
    void openDb().then((db) => {
      if (!db) return;
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        store.put(record);
        const countReq = store.count();
        countReq.onsuccess = () => {
          const overflow = countReq.result - MAX_L2_ENTRIES;
          if (overflow <= 0) return;
          let remaining = overflow;
          const cursorReq = store.index("touchedAt").openKeyCursor();
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (!cursor || remaining <= 0) return;
            store.delete(cursor.primaryKey);
            remaining -= 1;
            cursor.continue();
          };
        };
      } catch {
        /* storage quota or private browsing; memory mirror still holds entry */
      }
    });
  };
  if (knownBytes !== undefined) {
    persistToIdb();
  } else {
    scheduleIdlePersist(persistToIdb);
  }
}

/** Clears both the in-memory L2 mirror and all IndexedDB entries (logout / cache reset). */
export async function clearChartPersistentCache(): Promise<void> {
  memoryMirror.clear();
  hydrated = false;
  if (!hasIndexedDb()) return;
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const req = tx.objectStore(STORE_NAME).clear();
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/** Test-only helper to reset singleton handles when stubbing `indexedDB`. */
export function __resetChartPersistentCacheForTest(): void {
  memoryMirror.clear();
  dbPromise = null;
  hydrationPromise = null;
  hydrated = false;
}
