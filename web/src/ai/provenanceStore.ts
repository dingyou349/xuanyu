import type { AnchoredEvidenceEntry, ToolTraceRecord } from "./provenanceContracts";

const PROVENANCE_DB_NAME = "xuanyu-ai-provenance-db";
const PROVENANCE_DB_VERSION = 1;
const PROVENANCE_STORE_NAME = "bundles";
const MAX_MEMORY_BUNDLES = 200;

/**
 * 存放在本机 IndexedDB（及内存镜像）中的单轮完整溯源数据包。
 * 绝不上传云端，按 `(owner, evidenceBundleId)` 隔离存储。
 */
export interface StoredProvenanceBundle {
  bundleKey: string;
  owner: string;
  evidenceBundleId: string;
  createdAt: number;
  updatedAt: number;
  entries: AnchoredEvidenceEntry[];
  toolTraces: ToolTraceRecord[];
  fullSystemPrompt?: string;
}

export interface SaveProvenanceBundleInput {
  entries?: readonly AnchoredEvidenceEntry[];
  toolTraces?: readonly ToolTraceRecord[];
  fullSystemPrompt?: string;
  createdAt?: number;
}

const memoryBundles = new Map<string, StoredProvenanceBundle>();
let dbPromise: Promise<IDBDatabase | null> | null = null;
let idbDisabled = false;

function provenanceBundleKey(owner: string, evidenceBundleId: string): string {
  return `${encodeURIComponent(owner || "guest")}::${evidenceBundleId}`;
}

function setMemoryBundle(key: string, bundle: StoredProvenanceBundle): void {
  if (memoryBundles.has(key)) {
    memoryBundles.delete(key);
  }
  memoryBundles.set(key, bundle);
  while (memoryBundles.size > MAX_MEMORY_BUNDLES) {
    const oldestKey = memoryBundles.keys().next().value;
    if (oldestKey === undefined) break;
    memoryBundles.delete(oldestKey);
  }
}

function getIndexedDbFactory(): IDBFactory | null {
  if (idbDisabled) return null;
  try {
    if (typeof globalThis === "undefined") return null;
    const factory = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
    if (!factory || typeof factory.open !== "function") return null;
    return factory;
  } catch {
    return null;
  }
}

function openProvenanceDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  const factory = getIndexedDbFactory();
  if (!factory) return Promise.resolve(null);

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    let settled = false;
    const finish = (db: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      if (!db) dbPromise = null;
      resolve(db);
    };

    try {
      const request = factory.open(PROVENANCE_DB_NAME, PROVENANCE_DB_VERSION);
      request.onupgradeneeded = () => {
        try {
          const db = request.result;
          if (!db.objectStoreNames.contains(PROVENANCE_STORE_NAME)) {
            const store = db.createObjectStore(PROVENANCE_STORE_NAME, { keyPath: "bundleKey" });
            store.createIndex("by_owner", "owner", { unique: false });
            store.createIndex("by_updatedAt", "updatedAt", { unique: false });
          }
        } catch {
          // Ignore upgrade errors; transaction will fall back to memory cache.
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        db.onclose = () => {
          dbPromise = null;
        };
        finish(db);
      };
      request.onerror = () => {
        idbDisabled = true;
        finish(null);
      };
      request.onblocked = () => {
        finish(null);
      };
    } catch {
      idbDisabled = true;
      finish(null);
    }
  });

  return dbPromise;
}

function buildBundleRecord(
  owner: string,
  evidenceBundleId: string,
  input: SaveProvenanceBundleInput,
  existing?: StoredProvenanceBundle | null,
): StoredProvenanceBundle {
  const now = Date.now();
  const bundleKey = provenanceBundleKey(owner, evidenceBundleId);
  return {
    bundleKey,
    owner: owner || "guest",
    evidenceBundleId,
    createdAt: existing?.createdAt ?? input.createdAt ?? now,
    updatedAt: now,
    entries: input.entries !== undefined ? [...input.entries] : [...(existing?.entries ?? [])],
    toolTraces: input.toolTraces !== undefined ? [...input.toolTraces] : [...(existing?.toolTraces ?? [])],
    ...(input.fullSystemPrompt !== undefined
      ? { fullSystemPrompt: input.fullSystemPrompt }
      : existing?.fullSystemPrompt !== undefined
        ? { fullSystemPrompt: existing.fullSystemPrompt }
        : {}),
  };
}

async function writeBundleToIdb(bundle: StoredProvenanceBundle): Promise<boolean> {
  const db = await openProvenanceDb();
  if (!db) return false;
  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(PROVENANCE_STORE_NAME, "readwrite");
      const store = tx.objectStore(PROVENANCE_STORE_NAME);
      store.put(bundle);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function readBundleFromIdb(bundleKey: string): Promise<StoredProvenanceBundle | null> {
  const db = await openProvenanceDb();
  if (!db) return null;
  return new Promise<StoredProvenanceBundle | null>((resolve) => {
    try {
      const tx = db.transaction(PROVENANCE_STORE_NAME, "readonly");
      const store = tx.objectStore(PROVENANCE_STORE_NAME);
      const req = store.get(bundleKey);
      req.onsuccess = () => {
        const value = req.result as StoredProvenanceBundle | undefined;
        resolve(value && typeof value.bundleKey === "string" ? value : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * 同步写入本机内存镜像并后台落盘到 IndexedDB（无阻塞，适合同步提交回答时调用）。
 */
export function saveProvenanceBundleSync(
  owner: string,
  evidenceBundleId: string,
  input: SaveProvenanceBundleInput,
): boolean {
  if (!evidenceBundleId) return false;
  const key = provenanceBundleKey(owner, evidenceBundleId);
  const existing = memoryBundles.get(key) ?? null;
  const record = buildBundleRecord(owner, evidenceBundleId, input, existing);
  setMemoryBundle(key, record);
  void writeBundleToIdb(record);
  return true;
}

/**
 * 异步保存完整溯源包到本机 IndexedDB（同时刷新同步内存镜像）。
 */
export async function saveProvenanceBundle(
  owner: string,
  evidenceBundleId: string,
  input: SaveProvenanceBundleInput,
): Promise<boolean> {
  if (!evidenceBundleId) return false;
  const key = provenanceBundleKey(owner, evidenceBundleId);
  const existing = memoryBundles.get(key) ?? (await readBundleFromIdb(key));
  const record = buildBundleRecord(owner, evidenceBundleId, input, existing);
  setMemoryBundle(key, record);
  const persisted = await writeBundleToIdb(record);
  // 内存兜底已成功保存，即使在无 IndexedDB 的 jsdom/隐私模式下也返回 true
  return persisted || memoryBundles.has(key);
}

/**
 * 同步读取内存镜像中的溯源包（供历史同步渲染组件零延迟兜底）。
 */
function readProvenanceBundleSync(
  owner: string,
  evidenceBundleId: string,
): StoredProvenanceBundle | null {
  if (!evidenceBundleId) return null;
  return memoryBundles.get(provenanceBundleKey(owner, evidenceBundleId)) ?? null;
}

/**
 * 异步读取完整溯源包（优先内存镜像，未命中时从 IndexedDB 恢复并回填内存）。
 */
export async function readProvenanceBundle(
  owner: string,
  evidenceBundleId: string,
): Promise<StoredProvenanceBundle | null> {
  if (!evidenceBundleId) return null;
  const key = provenanceBundleKey(owner, evidenceBundleId);
  const cached = memoryBundles.get(key);
  if (cached) return cached;
  const stored = await readBundleFromIdb(key);
  if (stored) {
    setMemoryBundle(key, stored);
  }
  return stored;
}

/**
 * 同步读取完整带锚点依据列表。
 */
export function readProvenanceEntriesSync(
  owner: string,
  evidenceBundleId: string,
): AnchoredEvidenceEntry[] {
  return readProvenanceBundleSync(owner, evidenceBundleId)?.entries ?? [];
}

/**
 * 异步读取完整带锚点依据列表（含完整全文 `fullText`）。
 */
export async function readProvenanceEntries(
  owner: string,
  evidenceBundleId: string,
): Promise<AnchoredEvidenceEntry[]> {
  const bundle = await readProvenanceBundle(owner, evidenceBundleId);
  return bundle?.entries ?? [];
}

/**
 * 异步读取完整工具轨迹列表（含完整返回值 `fullResultText`）。
 */
export async function readProvenanceToolTraces(
  owner: string,
  evidenceBundleId: string,
): Promise<ToolTraceRecord[]> {
  const bundle = await readProvenanceBundle(owner, evidenceBundleId);
  return bundle?.toolTraces ?? [];
}

export function clearProvenanceMemoryCache(): void {
  memoryBundles.clear();
  idbDisabled = false;
  dbPromise = null;
}
