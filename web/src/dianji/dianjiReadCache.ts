export const DIANJI_OFFLINE_EVENT = "xuanyu:dianji-offline-changed";

const DIANJI_READ_CACHE_DB = "xuanyu-dianji-read-cache-v1";
const DIANJI_READ_CACHE_STORE = "entries";
const READ_CACHE_MAX_ENTRIES = 240;

export interface ReadCacheRecord {
  key: string;
  kind: "catalog" | "about" | "book" | "chapter";
  bookId: string;
  ts: number;
  data: unknown;
}

export function emitOfflineChanged(): void {
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(DIANJI_OFFLINE_EVENT));
    }
  } catch {
    // Ignore non-browser environments.
  }
}

let idbPromise: Promise<IDBDatabase | null> | null = null;

function openReadCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (!idbPromise) {
    idbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const req = indexedDB.open(DIANJI_READ_CACHE_DB, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(DIANJI_READ_CACHE_STORE)) {
            const store = db.createObjectStore(DIANJI_READ_CACHE_STORE, { keyPath: "key" });
            store.createIndex("ts", "ts", { unique: false });
            store.createIndex("bookId", "bookId", { unique: false });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return idbPromise;
}

export async function putDianjiReadCache(
  key: string,
  kind: ReadCacheRecord["kind"],
  bookId: string,
  data: unknown,
): Promise<void> {
  const db = await openReadCacheDb();
  if (!db) return;
  try {
    const tx = db.transaction(DIANJI_READ_CACHE_STORE, "readwrite");
    const store = tx.objectStore(DIANJI_READ_CACHE_STORE);
    const record: ReadCacheRecord = { key, kind, bookId, ts: Date.now(), data };
    store.put(record);
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
    // Trim oldest chapter entries if above cap
    const countTx = db.transaction(DIANJI_READ_CACHE_STORE, "readwrite");
    const countStore = countTx.objectStore(DIANJI_READ_CACHE_STORE);
    const countReq = countStore.count();
    countReq.onsuccess = () => {
      const excess = countReq.result - READ_CACHE_MAX_ENTRIES;
      if (excess <= 0) return;
      let removed = 0;
      const cursorReq = countStore.index("ts").openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (!cursor || removed >= excess) return;
        const val = cursor.value as ReadCacheRecord;
        if (val.kind !== "catalog" && val.kind !== "about") {
          cursor.delete();
          removed += 1;
        }
        cursor.continue();
      };
    };
    if (kind === "chapter" || kind === "book") {
      emitOfflineChanged();
    }
  } catch {
    // Non-fatal cache write failure.
  }
}

export async function getDianjiReadCache<T>(key: string): Promise<T | null> {
  const db = await openReadCacheDb();
  if (!db) return null;
  return new Promise<T | null>((resolve) => {
    try {
      const tx = db.transaction(DIANJI_READ_CACHE_STORE, "readonly");
      const req = tx.objectStore(DIANJI_READ_CACHE_STORE).get(key);
      req.onsuccess = () => {
        const rec = req.result as ReadCacheRecord | undefined;
        resolve(rec ? (rec.data as T) : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function inspectReadCacheSummary(): Promise<{ bookIds: string[]; chapterCount: number }> {
  const db = await openReadCacheDb();
  if (!db) return { bookIds: [], chapterCount: 0 };
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(DIANJI_READ_CACHE_STORE, "readonly");
      const req = tx.objectStore(DIANJI_READ_CACHE_STORE).getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as ReadCacheRecord[];
        const books = new Set<string>();
        let chapterCount = 0;
        for (const r of rows) {
          if (r.kind === "chapter") {
            chapterCount += 1;
            if (r.bookId) books.add(r.bookId);
          } else if (r.kind === "book" && r.bookId) {
            books.add(r.bookId);
          }
        }
        resolve({ bookIds: Array.from(books), chapterCount });
      };
      req.onerror = () => resolve({ bookIds: [], chapterCount: 0 });
    } catch {
      resolve({ bookIds: [], chapterCount: 0 });
    }
  });
}

export async function clearReadCacheDb(): Promise<void> {
  const db = await openReadCacheDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(DIANJI_READ_CACHE_STORE, "readwrite");
      tx.objectStore(DIANJI_READ_CACHE_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}
