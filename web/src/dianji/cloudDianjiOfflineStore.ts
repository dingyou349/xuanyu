import type { CloudDianjiFile, CloudDianjiListResponse } from "./cloudDianjiClient";
import type { DianjiBookDetail, DianjiChapterResponse } from "./dianjiTypes";

const CLOUD_DIANJI_DB = "xuanyu-cloud-dianji-offline-v1";
const CLOUD_DIANJI_PDF_CACHE = "xuanyu-cloud-dianji-pdf-v1";
const STORE_LISTS = "lists";
const STORE_BOOKS = "books";
const STORE_CHAPTERS = "chapters";

export const CLOUD_DIANJI_OFFLINE_EVENT = "xuanyu:cloud-dianji-offline-changed";

export interface CachedCloudListRecord {
  userId: string;
  list: CloudDianjiListResponse;
  syncedAt: number;
}

export interface CachedCloudBookRecord {
  key: string;
  userId: string;
  fileId: string;
  updatedAt: string;
  format: CloudDianjiFile["format"];
  sizeBytes: number;
  detail: DianjiBookDetail;
  totalChapters: number;
  cachedChapters: number;
  complete: boolean;
  syncedAt: number;
}

export interface CachedCloudChapterRecord {
  key: string;
  userId: string;
  fileId: string;
  idx: number;
  updatedAt: string;
  data: DianjiChapterResponse;
}

export interface CloudBookOfflineState {
  fileId: string;
  format: CloudDianjiFile["format"];
  updatedAt: string;
  complete: boolean;
  cachedChapters: number;
  totalChapters: number;
  bytes: number;
}

export interface CloudDianjiOfflineSummary {
  bookCount: number;
  completeBookCount: number;
  chapterCount: number;
  pdfCount: number;
  totalBytes: number;
  booksById: Record<string, CloudBookOfflineState>;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

export function emitCloudDianjiOfflineChanged(): void {
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(CLOUD_DIANJI_OFFLINE_EVENT));
    }
  } catch {
    // Ignore non-browser environments.
  }
}

function hasPdfCacheStorage(): boolean {
  return typeof caches !== "undefined" && typeof caches.open === "function";
}

function bookKey(userId: string, fileId: string): string {
  return `${userId}:${fileId}`;
}

function chapterKey(userId: string, fileId: string, idx: number): string {
  return `${userId}:${fileId}:${idx}`;
}

function pdfCacheUrl(userId: string, fileId: string): string {
  return `https://xuanyu-local.invalid/cloud-pdf/${encodeURIComponent(userId)}/${encodeURIComponent(fileId)}`;
}

function openCloudDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const req = indexedDB.open(CLOUD_DIANJI_DB, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_LISTS)) {
            db.createObjectStore(STORE_LISTS, { keyPath: "userId" });
          }
          if (!db.objectStoreNames.contains(STORE_BOOKS)) {
            const store = db.createObjectStore(STORE_BOOKS, { keyPath: "key" });
            store.createIndex("userId", "userId", { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_CHAPTERS)) {
            const store = db.createObjectStore(STORE_CHAPTERS, { keyPath: "key" });
            store.createIndex("userId", "userId", { unique: false });
            store.createIndex("bookKey", "bookKey", { unique: false });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });
}

export async function putCachedCloudList(userId: string, list: CloudDianjiListResponse): Promise<void> {
  const db = await openCloudDb();
  if (!db || !userId) return;
  try {
    const tx = db.transaction(STORE_LISTS, "readwrite");
    const rec: CachedCloudListRecord = { userId, list, syncedAt: Date.now() };
    tx.objectStore(STORE_LISTS).put(rec);
    await txDone(tx);
  } catch {
    // Non-fatal persistence error.
  }
}

export async function getCachedCloudList(userId: string): Promise<CachedCloudListRecord | null> {
  const db = await openCloudDb();
  if (!db || !userId) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_LISTS, "readonly");
      const req = tx.objectStore(STORE_LISTS).get(userId);
      req.onsuccess = () => resolve((req.result as CachedCloudListRecord | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function putCachedCloudBook(rec: Omit<CachedCloudBookRecord, "key">): Promise<void> {
  const db = await openCloudDb();
  if (!db || !rec.userId || !rec.fileId) return;
  try {
    const tx = db.transaction(STORE_BOOKS, "readwrite");
    tx.objectStore(STORE_BOOKS).put({ ...rec, key: bookKey(rec.userId, rec.fileId) });
    await txDone(tx);
    emitCloudDianjiOfflineChanged();
  } catch {
    // Non-fatal persistence error.
  }
}

export async function getCachedCloudBook(userId: string, fileId: string): Promise<CachedCloudBookRecord | null> {
  const db = await openCloudDb();
  if (!db || !userId || !fileId) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_BOOKS, "readonly");
      const req = tx.objectStore(STORE_BOOKS).get(bookKey(userId, fileId));
      req.onsuccess = () => resolve((req.result as CachedCloudBookRecord | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function putCachedCloudChapter(
  userId: string,
  fileId: string,
  idx: number,
  updatedAt: string,
  data: DianjiChapterResponse,
): Promise<void> {
  const db = await openCloudDb();
  if (!db || !userId || !fileId) return;
  try {
    const tx = db.transaction(STORE_CHAPTERS, "readwrite");
    const rec: CachedCloudChapterRecord & { bookKey: string } = {
      key: chapterKey(userId, fileId, idx),
      bookKey: bookKey(userId, fileId),
      userId,
      fileId,
      idx,
      updatedAt,
      data,
    };
    tx.objectStore(STORE_CHAPTERS).put(rec);
    await txDone(tx);
  } catch {
    // Non-fatal persistence error.
  }
}

export async function getCachedCloudChapter(
  userId: string,
  fileId: string,
  idx: number,
): Promise<CachedCloudChapterRecord | null> {
  const db = await openCloudDb();
  if (!db || !userId || !fileId) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CHAPTERS, "readonly");
      const req = tx.objectStore(STORE_CHAPTERS).get(chapterKey(userId, fileId, idx));
      req.onsuccess = () => resolve((req.result as CachedCloudChapterRecord | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function putCachedCloudPdf(
  userId: string,
  fileId: string,
  updatedAt: string,
  bytes: ArrayBuffer,
): Promise<void> {
  if (!hasPdfCacheStorage() || !userId || !fileId) return;
  try {
    const cache = await caches.open(CLOUD_DIANJI_PDF_CACHE);
    const resp = new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Length": String(bytes.byteLength),
        "X-Xuanyu-Updated-At": updatedAt || "",
        "X-Xuanyu-Size": String(bytes.byteLength),
      },
    });
    await cache.put(pdfCacheUrl(userId, fileId), resp);
    emitCloudDianjiOfflineChanged();
  } catch {
    // Ignore cache storage quota failures.
  }
}

export async function getCachedCloudPdf(
  userId: string,
  fileId: string,
): Promise<{ bytes: ArrayBuffer; updatedAt: string; size: number } | null> {
  if (!hasPdfCacheStorage() || !userId || !fileId) return null;
  try {
    const cache = await caches.open(CLOUD_DIANJI_PDF_CACHE);
    const hit = await cache.match(pdfCacheUrl(userId, fileId));
    if (!hit) return null;
    const bytes = await hit.arrayBuffer();
    return {
      bytes,
      updatedAt: hit.headers.get("X-Xuanyu-Updated-At") || "",
      size: bytes.byteLength,
    };
  } catch {
    return null;
  }
}

export async function deleteCachedCloudBook(userId: string, fileId: string): Promise<void> {
  if (!userId || !fileId) return;
  const db = await openCloudDb();
  if (db) {
    try {
      const tx = db.transaction([STORE_BOOKS, STORE_CHAPTERS], "readwrite");
      const bk = bookKey(userId, fileId);
      tx.objectStore(STORE_BOOKS).delete(bk);
      const chIndex = tx.objectStore(STORE_CHAPTERS).index("bookKey");
      const range = IDBKeyRange.only(bk);
      const cursorReq = chIndex.openCursor(range);
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (!cursor) return;
        cursor.delete();
        cursor.continue();
      };
      await txDone(tx);
    } catch {
      // Ignore delete error.
    }
  }
  if (hasPdfCacheStorage()) {
    try {
      const cache = await caches.open(CLOUD_DIANJI_PDF_CACHE);
      await cache.delete(pdfCacheUrl(userId, fileId));
    } catch {
      // Ignore cache delete error.
    }
  }
  emitCloudDianjiOfflineChanged();
}

export async function pruneDeletedCloudBooks(userId: string, activeFileIds: Set<string>): Promise<void> {
  if (!userId) return;
  const summary = await inspectCloudDianjiOfflineSummary(userId);
  const staleIds = Object.keys(summary.booksById).filter((fid) => !activeFileIds.has(fid));
  for (const fid of staleIds) {
    await deleteCachedCloudBook(userId, fid);
  }
}

export async function clearAllCloudDianjiOfflineStores(): Promise<void> {
  const db = await openCloudDb();
  if (db) {
    try {
      const tx = db.transaction([STORE_LISTS, STORE_BOOKS, STORE_CHAPTERS], "readwrite");
      tx.objectStore(STORE_LISTS).clear();
      tx.objectStore(STORE_BOOKS).clear();
      tx.objectStore(STORE_CHAPTERS).clear();
      await txDone(tx);
    } catch {
      // Ignore cleanup errors.
    }
  }
  if (hasPdfCacheStorage()) {
    try {
      await caches.delete(CLOUD_DIANJI_PDF_CACHE);
    } catch {
      // Ignore cleanup errors.
    }
  }
  emitCloudDianjiOfflineChanged();
}

export async function inspectCloudDianjiOfflineSummary(userId: string): Promise<CloudDianjiOfflineSummary> {
  const booksById: Record<string, CloudBookOfflineState> = {};
  let chapterCount = 0;
  let pdfCount = 0;
  let totalBytes = 0;

  if (!userId) {
    return { bookCount: 0, completeBookCount: 0, chapterCount: 0, pdfCount: 0, totalBytes: 0, booksById };
  }

  const db = await openCloudDb();
  if (db) {
    const books = await new Promise<CachedCloudBookRecord[]>((resolve) => {
      try {
        const tx = db.transaction(STORE_BOOKS, "readonly");
        const req = tx.objectStore(STORE_BOOKS).index("userId").getAll(userId);
        req.onsuccess = () => resolve((req.result || []) as CachedCloudBookRecord[]);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
    for (const b of books) {
      booksById[b.fileId] = {
        fileId: b.fileId,
        format: b.format,
        updatedAt: b.updatedAt,
        complete: b.complete,
        cachedChapters: b.cachedChapters,
        totalChapters: b.totalChapters,
        bytes: b.sizeBytes,
      };
      chapterCount += b.cachedChapters;
      totalBytes += b.sizeBytes;
    }
  }

  if (hasPdfCacheStorage()) {
    try {
      const cache = await caches.open(CLOUD_DIANJI_PDF_CACHE);
      const prefix = `https://xuanyu-local.invalid/cloud-pdf/${encodeURIComponent(userId)}/`;
      const keys = await cache.keys();
      for (const req of keys) {
        if (!req.url.startsWith(prefix)) continue;
        const fileId = decodeURIComponent(req.url.slice(prefix.length));
        const resp = await cache.match(req);
        if (!resp) continue;
        const size = Number(resp.headers.get("X-Xuanyu-Size") || resp.headers.get("content-length") || 0);
        const updatedAt = resp.headers.get("X-Xuanyu-Updated-At") || "";
        pdfCount += 1;
        totalBytes += size;
        booksById[fileId] = {
          fileId,
          format: "pdf",
          updatedAt,
          complete: true,
          cachedChapters: 0,
          totalChapters: 0,
          bytes: size,
        };
      }
    } catch {
      // Ignore PDF cache inspection errors.
    }
  }

  const all = Object.values(booksById);
  const completeBookCount = all.filter((b) => b.complete).length;
  return {
    bookCount: all.length,
    completeBookCount,
    chapterCount,
    pdfCount,
    totalBytes,
    booksById,
  };
}
