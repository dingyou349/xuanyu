function storageError(operation: string, cause?: unknown): Error {
  const detail = cause instanceof Error || cause instanceof DOMException ? `${cause.name}: ${cause.message}` : String(cause ?? "unknown failure");
  return new Error(`Local archive ${operation}: ${detail}`);
}
function openDatabase(factory: IDBFactory | undefined, name: string, setup: (db: IDBDatabase) => void): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!factory) { reject(new Error("Local archive open failed: IndexedDB is unavailable")); return; }
    let failed = false;
    let request: IDBOpenDBRequest;
    try { request = factory.open(name, 1); } catch (error) { reject(storageError("open failed", error)); return; }
    request.onupgradeneeded = () => {
      try { setup(request.result); } catch (error) {
        failed = true;
        request.transaction?.abort();
        reject(storageError("upgrade failed", error));
      }
    };
    request.onblocked = () => { failed = true; reject(new Error("Local archive open blocked: close other Xuanyu tabs and retry")); };
    request.onerror = () => { failed = true; reject(storageError("open failed", request.error)); };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      if (failed) db.close(); else resolve(db);
    };
  });
}
export interface TransactionContext<T> {
  transaction: IDBTransaction;
  result(value: T): void;
  request<R>(request: IDBRequest<R>, success?: (value: R) => void): void;
  fail(error: unknown): void;
}
/** Request success never resolves storage operations; only transaction completion does. */
export async function transact<T>(factory: IDBFactory | undefined, name: string, setup: (db: IDBDatabase) => void,
  stores: string[], mode: IDBTransactionMode,
  operation: (context: TransactionContext<T>) => void): Promise<T> {
  const db = await openDatabase(factory, name, setup);
  return new Promise<T>((resolve, reject) => {
    let transaction: IDBTransaction;
    try { transaction = db.transaction(stores, mode); } catch (error) { db.close(); reject(storageError("transaction failed", error)); return; }
    let result: T;
    let failure: unknown;
    const fail = (error: unknown) => {
      failure ??= error;
      try { transaction.abort(); } catch (abortError) { db.close(); reject(storageError("transaction abort failed", failure ?? abortError)); }
    };
    transaction.oncomplete = () => { db.close(); resolve(result); };
    transaction.onerror = () => { failure ??= transaction.error; };
    transaction.onabort = () => { db.close(); reject(storageError("transaction aborted", failure ?? transaction.error ?? "AbortError")); };
    const context: TransactionContext<T> = {
      transaction, result: (value) => { result = value; }, fail,
      request: (request, success) => {
        request.onerror = () => { failure ??= request.error; };
        if (success) request.onsuccess = () => { try { success(request.result); } catch (error) { fail(error); } };
      },
    };
    try { operation(context); } catch (error) { fail(error); }
  });
}
