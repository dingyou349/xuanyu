import type { Session } from "../types";

const IDB_NAME = "xuanyu.auth.vault";
const IDB_VERSION = 1;
const IDB_STORE = "session";
const IDB_KEY = "active";

interface StoredSessionRecord {
  session: Session;
  savedAt: number;
}

function openVault(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function writeSessionBackup(session: Session | null, savedAt: number): Promise<void> {
  const db = await openVault();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      const store = tx.objectStore(IDB_STORE);
      if (session) {
        store.put({ session, savedAt } satisfies StoredSessionRecord, IDB_KEY);
      } else {
        store.delete(IDB_KEY);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    /* Restricted WebView / private browsing ignores backup mirror */
  } finally {
    try {
      db.close();
    } catch {
      /* Ignore */
    }
  }
}

export async function readSessionBackup(
  parse: (value: unknown) => Session | null,
): Promise<{ session: Session; savedAt: number } | null> {
  const db = await openVault();
  if (!db) return null;
  try {
    return await new Promise<{ session: Session; savedAt: number } | null>((resolve) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => {
        const record = req.result as Partial<StoredSessionRecord> | undefined;
        const parsed = record ? parse(record.session) : null;
        if (!parsed) {
          resolve(null);
          return;
        }
        const savedAt = typeof record?.savedAt === "number" && Number.isFinite(record.savedAt)
          ? record.savedAt
          : Date.now();
        resolve({ session: parsed, savedAt });
      };
      req.onerror = () => resolve(null);
      tx.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    try {
      db.close();
    } catch {
      /* Ignore */
    }
  }
}
