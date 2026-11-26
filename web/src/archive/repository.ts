import type { SavedCalculation } from "../types";
import { getLocalStorageIdentity, getLocalStorageMode, probeLocalStorage, type LocalStorageMode } from "../storage/serviceStorage";
import { createHttpArchiveRepository } from "./httpRepository";
import { publishArchiveChanged } from "./archiveRevision";
import {
  type ArchiveLifecycle, type ArchiveMetadata, type ArchiveQuery, type ArchiveRecord, type ArchiveSummary,
  type ArchiveVersion, type ImportResult, type TrashEntry,
  MAX_VERSIONS, archiveLifecycle, assertUuid, cloneJson, createArchiveRecord, isObject, legacyIdentity,
  newLocalId, normalizeArchiveRecord, sameJson, summarize, validateGroup, validateImport, validateMemos,
  validateMetadata, validateTags,
} from "./types";

export interface ArchiveUpdate {
  name?: string;
  notes?: string;
  tags?: string[];
  pinned?: boolean;
  group?: string;
  memos?: Record<string, string>;
}
export interface ArchiveRepository {
  saveLocal(chart: SavedCalculation, metadata?: ArchiveMetadata): Promise<ArchiveRecord>;
  getLocal(id: string): Promise<ArchiveRecord | undefined>;
  listLocal(query?: ArchiveQuery): Promise<ArchiveSummary[]>;
  updateLocal(id: string, changes: ArchiveUpdate): Promise<ArchiveRecord>;
  /** Soft delete: the record moves into the recycle bin and disappears from reads. */
  deleteLocal(id: string): Promise<void>;
  /** Restore a trashed record back to the active list. */
  restoreLocal(id: string): Promise<ArchiveRecord>;
  /** Permanently delete a trashed record (and its version history). */
  purgeLocal(id: string): Promise<void>;
  /** Permanently delete every trashed record; returns how many were removed. */
  emptyTrashLocal(): Promise<number>;
  importLocal(records: ArchiveRecord[]): Promise<ImportResult>;
  /** Full records are reserved for explicit backup export (active + trashed). */
  getAllLocal(): Promise<ArchiveRecord[]>;
  /** Version history of one record, newest snapshot first. */
  listVersionsLocal(id: string): Promise<ArchiveVersion[]>;
  /** Restore a snapshot; the pre-rollback state is recorded as a new version too. */
  rollbackLocal(id: string, versionId: string): Promise<ArchiveRecord>;
  /** Last opened local record id (localStorage); malformed values read back as null. */
  getLastOpenedId(): string | null;
  setLastOpenedId(id: string): void;
}
const LAST_OPENED_KEY = "horosa.archive.lastOpenedId";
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
    request.onblocked = () => { failed = true; reject(new Error("Local archive open blocked: close other Horosa tabs and retry")); };
    request.onerror = () => { failed = true; reject(storageError("open failed", request.error)); };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      if (failed) db.close(); else resolve(db);
    };
  });
}
interface TransactionContext<T> {
  transaction: IDBTransaction;
  result(value: T): void;
  request<R>(request: IDBRequest<R>, success?: (value: R) => void): void;
  fail(error: unknown): void;
}
/** Request success never resolves storage operations; only transaction completion does. */
async function transact<T>(factory: IDBFactory | undefined, name: string, setup: (db: IDBDatabase) => void,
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
// The private receipt is committed with the record in the existing v1 main
// transaction. A crash before that commit leaves an invisible staged version.
type StoredSummary = ArchiveSummary & { archiveVersionReceipt?: string };
type StoredVersion = ArchiveVersion & { pending?: true };
type EditBase = { record?: ArchiveRecord; receipt?: string };

function writeRecord(context: TransactionContext<unknown>, record: ArchiveRecord, receipt?: string): void {
  const summary: StoredSummary = summarize(record);
  if (receipt) summary.archiveVersionReceipt = receipt;
  else delete summary.archiveVersionReceipt;
  context.request(context.transaction.objectStore("records").put(record));
  context.request(context.transaction.objectStore("summaries").put(summary));
}

function readEditBase<T>(context: TransactionContext<T>, id: string, report: (base: EditBase) => void): void {
  context.request(context.transaction.objectStore("records").get(id), (record: ArchiveRecord | undefined) => {
    context.request(context.transaction.objectStore("summaries").get(id), (summary: StoredSummary | undefined) => {
      report({ record, receipt: summary?.archiveVersionReceipt });
    });
  });
}

function committedVersion(entry: StoredVersion): ArchiveVersion {
  const { pending: _pending, ...version } = entry;
  return version;
}

function isVisibleVersion(entry: StoredVersion, receipt?: string): boolean {
  return !entry.pending || entry.versionId === receipt;
}

function visibleVersions(rows: StoredVersion[], receipt?: string): StoredVersion[] {
  return rows.filter((entry) => isVisibleVersion(entry, receipt)).sort((a, b) => b.seq - a.seq);
}
const setupMain = (db: IDBDatabase) => {
  db.createObjectStore("records", { keyPath: "id" });
  const summaries = db.createObjectStore("summaries", { keyPath: "id" });
  summaries.createIndex("legacyIdentity", "legacyIdentity");
};
const setupTrash = (db: IDBDatabase) => { db.createObjectStore("trash", { keyPath: "id" }); };
const setupVersions = (db: IDBDatabase) => {
  const versions = db.createObjectStore("versions", { keyPath: "versionId" });
  versions.createIndex("recordId", "recordId");
};
/** 同一 IndexedDB 内核的 v1 主库 + 回收站/版本库（独立库保持既有 v1 契约不变）。 */
function trashEntry(record: ArchiveRecord): TrashEntry {
  const trashed = normalizeArchiveRecord(record);
  return { id: trashed.id, deletedAt: trashed.deletedAt as string, record: trashed, summary: summarize(trashed) };
}
function sameRecordIgnoringDeletion(a: ArchiveRecord, b: ArchiveRecord): boolean {
  return sameJson(normalizeArchiveRecord({ ...a, deletedAt: null }), normalizeArchiveRecord({ ...b, deletedAt: null }));
}

const editQueues = new WeakMap<IDBFactory, Map<string, Promise<void>>>();

function serializeArchiveEdits<T>(factory: IDBFactory | undefined, name: string, edit: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (locks?.request) return locks.request(`horosa-archive-edit:${name}`, edit);
  if (!factory) return edit();
  let queues = editQueues.get(factory);
  if (!queues) { queues = new Map(); editQueues.set(factory, queues); }
  const edits = queues;
  const pending = (edits.get(name) ?? Promise.resolve()).then(edit);
  const settled = pending.then(() => {}, () => {});
  edits.set(name, settled);
  void settled.then(() => { if (edits.get(name) === settled) edits.delete(name); });
  return pending;
}

export function createArchiveRepository(options: { indexedDB?: IDBFactory; databaseName?: string } = {}): ArchiveRepository & {
  hasRecoverableHistory(): Promise<boolean>;
} {
  const name = options.databaseName ?? "horosa.archives";
  const trashName = `${name}.trash`;
  const versionsName = `${name}.versions`;
  // Resolve the browser factory on each call, without depending on account/session state.
  const factory = () => options.indexedDB ?? globalThis.indexedDB;
  const main = <T>(stores: string[], mode: IDBTransactionMode, operation: (context: TransactionContext<T>) => void) =>
    transact<T>(factory(), name, setupMain, stores, mode, operation);
  const trashStore = <T>(stores: string[], mode: IDBTransactionMode, operation: (context: TransactionContext<T>) => void) =>
    transact<T>(factory(), trashName, setupTrash, stores, mode, operation);
  const versionStore = <T>(stores: string[], mode: IDBTransactionMode, operation: (context: TransactionContext<T>) => void) =>
    transact<T>(factory(), versionsName, setupVersions, stores, mode, operation);
  async function readRecord(id: string): Promise<ArchiveRecord | undefined> {
    return main<ArchiveRecord | undefined>(["records"], "readonly", (context) => {
      context.request(context.transaction.objectStore("records").get(id), context.result);
    });
  }
  async function readTrashEntry(id: string): Promise<TrashEntry | undefined> {
    return trashStore<TrashEntry | undefined>(["trash"], "readonly", (context) => {
      context.request(context.transaction.objectStore("trash").get(id), context.result);
    });
  }
  async function countMain(): Promise<number> {
    return main<number>(["summaries"], "readonly", (context) => {
      context.request(context.transaction.objectStore("summaries").count(), context.result);
    });
  }
  async function countTrash(): Promise<number> {
    return trashStore<number>(["trash"], "readonly", (context) => {
      context.request(context.transaction.objectStore("trash").count(), context.result);
    });
  }
  function editBase(id: string): Promise<EditBase> {
    return main<EditBase>(["records", "summaries"], "readonly", (context) => readEditBase(context, id, context.result));
  }

  function stageVersion(record: ArchiveRecord, priorReceipt?: string): Promise<string> {
    const versionId = newLocalId();
    const savedAt = new Date().toISOString();
    const snapshot = normalizeArchiveRecord({ ...record, deletedAt: null });
    return versionStore<string>(["versions"], "readwrite", (context) => {
      const store = context.transaction.objectStore("versions");
      context.request(store.index("recordId").getAll(record.id), (rows: StoredVersion[]) => {
        const previous = rows.find((row) => row.pending && row.versionId === priorReceipt);
        if (previous) context.request(store.put(committedVersion(previous)));
        const seq = rows.reduce((max, row) => Math.max(max, row.seq), 0) + 1;
        const entry: StoredVersion = { versionId, recordId: record.id, seq, savedAt, record: snapshot, pending: true };
        context.request(store.add(entry));
        context.result(versionId);
      });
    });
  }

  function settleVersion(id: string, receipt: string): Promise<void> {
    return versionStore<void>(["versions"], "readwrite", (context) => {
      const store = context.transaction.objectStore("versions");
      context.request(store.index("recordId").getAll(id), (rows: StoredVersion[]) => {
        const committed = visibleVersions(rows, receipt);
        const entry = committed.find((row) => row.pending && row.versionId === receipt);
        if (entry) context.request(store.put(committedVersion(entry)));
        for (const stale of committed.slice(MAX_VERSIONS)) context.request(store.delete(stale.versionId));
        context.result(undefined);
      });
    });
  }

  function discardVersion(versionId: string): Promise<void> {
    return versionStore<void>(["versions"], "readwrite", (context) => {
      context.request(context.transaction.objectStore("versions").delete(versionId));
      context.result(undefined);
    });
  }

  function editWithVersion(id: string, build: (record: ArchiveRecord, receipt?: string) => ArchiveRecord | Promise<ArchiveRecord>): Promise<ArchiveRecord> {
    return serializeArchiveEdits(factory(), name, async () => {
      const { record: current, receipt } = await editBase(id);
      if (!current || current.deletedAt) throw new Error("Local archive record not found");
      const next = await build(current, receipt);
      const versionId = await stageVersion(current, receipt);
      try {
        await main<undefined>(["records", "summaries"], "readwrite", (context) => {
          readEditBase(context, id, (latest) => {
            if (!sameJson(latest.record, current) || latest.receipt !== receipt) {
              context.fail(new Error("档案已在其他操作中更新或移入回收站，请刷新后再试"));
              return;
            }
            writeRecord(context, next, versionId);
            context.result(undefined);
          });
        });
      } catch (failure) {
        // A staged snapshot without a main receipt never counts toward history.
        await discardVersion(versionId).catch(() => {});
        throw failure;
      }
      // The receipt makes the version readable even if cleanup fails or the
      // tab exits. The next edit or trash operation can finish the cleanup.
      await settleVersion(id, versionId).catch(() => {});
      return next;
    });
  }

  async function deleteVersions(id: string): Promise<void> {
    await versionStore<undefined>(["versions"], "readwrite", (context) => {
      const store = context.transaction.objectStore("versions");
      context.request(store.index("recordId").getAllKeys(id), (keys: IDBValidKey[]) => {
        for (const key of keys) context.request(store.delete(key));
        context.result(undefined);
      });
    });
  }
  /** 只移除已核实与导入活动记录完全相同、且导入期间未改变的回收站副本。 */
  async function removeIdenticalTrash(entries: Map<string, TrashEntry>): Promise<void> {
    if (!entries.size) return;
    await trashStore<undefined>(["trash"], "readwrite", (context) => {
      const store = context.transaction.objectStore("trash");
      const pending = [...entries.values()];
      let offset = 0;
      const next = () => {
        const expected = pending[offset++];
        if (!expected) { context.result(undefined); return; }
        context.request(store.get(expected.id), (current: TrashEntry | undefined) => {
          if (!current || !sameJson(current, expected)) {
            context.fail(new Error("导入期间回收站记录已改变；数据均已保留，请刷新后重试"));
            return;
          }
          context.request(store.delete(expected.id));
          next();
        });
      };
      next();
    });
  }
  async function reserveRestoreCopy(entry: TrashEntry): Promise<TrashEntry> {
    return trashStore<TrashEntry>(["trash"], "readwrite", (context) => {
      const store = context.transaction.objectStore("trash");
      context.request(store.get(entry.id), (current: TrashEntry | undefined) => {
        if (!current || !sameJson(current, entry)) {
          context.fail(new Error("回收站记录已改变，请刷新后重试"));
          return;
        }
        const reserved = { ...current, restoreAsId: newLocalId() };
        context.request(store.put(reserved));
        context.result(reserved);
      });
    });
  }
  function validateUpdateChanges(changes: Record<string, unknown>): Partial<ArchiveUpdate> {
    // Validate even when the target does not exist; the calculation never gets reconstructed.
    validateMetadata({ name: changes.name === undefined ? "" : changes.name,
      notes: changes.notes === undefined ? "" : changes.notes, recordType: "chart", settings: {} });
    const patch: Partial<ArchiveUpdate> = {};
    if (changes.name !== undefined) patch.name = changes.name as string;
    if (changes.notes !== undefined) patch.notes = changes.notes as string;
    if (changes.tags !== undefined) {
      validateTags(changes.tags);
      patch.tags = [...new Set(changes.tags as string[])];
    }
    if (changes.pinned !== undefined) {
      if (typeof changes.pinned !== "boolean") throw new Error("pinned must be a boolean");
      patch.pinned = changes.pinned;
    }
    if (changes.group !== undefined) {
      validateGroup(changes.group);
      patch.group = changes.group as string;
    }
    if (changes.memos !== undefined) {
      validateMemos(changes.memos);
      patch.memos = cloneJson(changes.memos as Record<string, string>);
    }
    return patch;
  }
  return {
    async saveLocal(chart, metadata) {
      const record = createArchiveRecord(chart, metadata);
      return main<ArchiveRecord>(["records", "summaries"], "readwrite", (context) => {
        writeRecord(context, record);
        context.result(record);
      });
    },
    async getLocal(id) {
      assertUuid(id);
      const record = await readRecord(id);
      return record && !record.deletedAt ? normalizeArchiveRecord(record) : undefined;
    },
    async listLocal(query) {
      const filters = typeof query === "string" ? { search: query } : query ?? {};
      const search = (filters.search ?? "").trim().toLocaleLowerCase();
      const wantsTrash = filters.trash === true;
      if (filters.tags !== undefined) validateTags(filters.tags);
      if (filters.group !== undefined) validateGroup(filters.group);
      const tags = filters.tags ?? [];
      const rows = wantsTrash
        ? await trashStore<ArchiveSummary[]>(["trash"], "readonly", (context) => {
            context.request(context.transaction.objectStore("trash").getAll(), (entries: TrashEntry[]) =>
              context.result(entries.map((entry) =>
                normalizeArchiveRecord({ ...entry.summary, deletedAt: entry.deletedAt }))));
          })
        : await main<ArchiveSummary[]>(["summaries"], "readonly", (context) => {
            context.request(context.transaction.objectStore("summaries").getAll(), (stored: StoredSummary[]) =>
              context.result(stored.map(({ archiveVersionReceipt: _receipt, ...row }) => normalizeArchiveRecord(row))));
          });
      return rows.filter((row) => {
        const lifecycle: ArchiveLifecycle = archiveLifecycle(row);
        if (wantsTrash ? !lifecycle.deletedAt : Boolean(lifecycle.deletedAt)) return false;
        if (filters.recordType && row.recordType !== filters.recordType) return false;
        if (filters.kind && row.kind !== filters.kind) return false;
        if (filters.group !== undefined && lifecycle.group !== filters.group) return false;
        if (tags.length && !tags.every((tag) => lifecycle.tags.includes(tag))) return false;
        return !search || [row.name, row.notes, row.kind].some((text) => text.toLocaleLowerCase().includes(search));
      }).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)
        || Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || b.id.localeCompare(a.id));
    },
    async updateLocal(id, changes) {
      assertUuid(id);
      if (!isObject(changes)) throw new Error("Local updates must be an object");
      if (Object.keys(changes).some((key) => !["name", "notes", "tags", "pinned", "group", "memos"].includes(key)))
        throw new Error("Local updates accept only name, notes, tags, pinned, group and memos");
      const patch = validateUpdateChanges(changes);
      return editWithVersion(id, (current) => {
        const base = normalizeArchiveRecord(current);
        return { ...base,
          name: patch.name ?? base.name, notes: patch.notes ?? base.notes,
          tags: patch.tags ?? base.tags, pinned: patch.pinned ?? base.pinned,
          group: patch.group ?? base.group, memos: patch.memos ?? base.memos,
          updatedAt: new Date().toISOString() };
      });
    },
    async deleteLocal(id) {
      assertUuid(id);
      const { record, receipt } = await editBase(id);
      if (!record) return;
      if (receipt) await settleVersion(id, receipt);
      const deletedAt = new Date().toISOString();
      // 先写回收站再清主库：任何一步失败都不会让档案凭空消失。
      await trashStore<undefined>(["trash"], "readwrite", (context) => {
        const store = context.transaction.objectStore("trash");
        context.request(store.get(id), (current: TrashEntry | undefined) => {
          if (current && !sameRecordIgnoringDeletion(current.record, record)) {
            context.fail(new Error("回收站已有同编号的不同档案；请先恢复该记录以保留两份数据"));
            return;
          }
          if (!current) context.request(store.put(trashEntry({ ...record, deletedAt })));
          context.result(undefined);
        });
      });
      await main<undefined>(["records", "summaries"], "readwrite", (context) => {
        readEditBase(context, id, (latest) => {
          if (latest.record && (!sameRecordIgnoringDeletion(latest.record, record) || latest.receipt !== receipt)) {
            context.fail(new Error("删除期间活动档案已改变；两份记录均已保留，请刷新后重试"));
            return;
          }
          context.request(context.transaction.objectStore("records").delete(id));
          context.request(context.transaction.objectStore("summaries").delete(id));
          context.result(undefined);
        });
      });
    },
    async restoreLocal(id) {
      assertUuid(id);
      let entry = await readTrashEntry(id);
      if (!entry) throw new Error("Local archive trash record not found");
      const active = await readRecord(id);
      if (entry.restoreAsId || (active && !sameRecordIgnoringDeletion(active, entry.record))) {
        if (entry.restoreAsId) assertUuid(entry.restoreAsId, "restoreAsId");
        else entry = await reserveRestoreCopy(entry);
        const copy = normalizeArchiveRecord({ ...entry.record, id: entry.restoreAsId as string,
          recoveredFromId: entry.record.recoveredFromId ?? id, deletedAt: null });
        const prior = await readRecord(copy.id);
        // A previously reserved copy may itself have been edited after an
        // interrupted restore. Keep it and reserve a new destination.
        if (prior && !sameJson(normalizeArchiveRecord(prior), copy)) {
          entry = await reserveRestoreCopy(entry);
        }
      }
      const restored = normalizeArchiveRecord({ ...entry.record,
        ...(entry.restoreAsId ? { id: entry.restoreAsId, recoveredFromId: entry.record.recoveredFromId ?? id } : { id }),
        deletedAt: null });
      await main<undefined>(["records", "summaries"], "readwrite", (context) => {
        const store = context.transaction.objectStore("records");
        context.request(store.get(restored.id), (current: ArchiveRecord | undefined) => {
          if (current && !sameJson(normalizeArchiveRecord(current), restored)) {
            context.fail(new Error("恢复目标已改变；未覆盖任何记录，请刷新后重试"));
            return;
          }
          if (!current) writeRecord(context, restored);
          context.result(undefined);
        });
      });
      await trashStore<undefined>(["trash"], "readwrite", (context) => {
        const store = context.transaction.objectStore("trash");
        context.request(store.get(id), (current: TrashEntry | undefined) => {
          if (!current || !sameJson(current, entry)) {
            context.fail(new Error("回收站记录已改变，未删除；请刷新后重试"));
            return;
          }
          context.request(store.delete(id));
          context.result(undefined);
        });
      });
      return restored;
    },
    async purgeLocal(id) {
      assertUuid(id);
      const entry = await readTrashEntry(id);
      if (!entry) throw new Error("Local archive trash record not found");
      // 旧的跨库中断可能让同编号活动记录仍存在；其版本史不得随回收站删除。
      if (!(await readRecord(id)) && !(entry.restoreAsId && await readRecord(entry.restoreAsId))) await deleteVersions(id);
      await trashStore<undefined>(["trash"], "readwrite", (context) => {
        const store = context.transaction.objectStore("trash");
        context.request(store.get(id), (current: TrashEntry | undefined) => {
          if (!current || !sameJson(current, entry)) {
            context.fail(new Error("回收站记录已改变，请刷新后重试"));
            return;
          }
          context.request(store.delete(id));
          context.result(undefined);
        });
      });
    },
    async emptyTrashLocal() {
      const entries = await trashStore<TrashEntry[]>(["trash"], "readonly", (context) => {
        context.request(context.transaction.objectStore("trash").getAll(), (rows: TrashEntry[]) => context.result(rows));
      });
      if (!entries.length) return 0;
      for (const entry of entries) {
        if (!(await readRecord(entry.id)) && !(entry.restoreAsId && await readRecord(entry.restoreAsId))) await deleteVersions(entry.id);
      }
      await trashStore<undefined>(["trash"], "readwrite", (context) => {
        const store = context.transaction.objectStore("trash");
        let offset = 0;
        const next = () => {
          const entry = entries[offset++];
          if (!entry) { context.result(undefined); return; }
          context.request(store.get(entry.id), (current: TrashEntry | undefined) => {
            if (!current || !sameJson(current, entry)) {
              context.fail(new Error("清空期间回收站记录已改变，请刷新后重试"));
              return;
            }
            context.request(store.delete(entry.id));
            next();
          });
        };
        next();
      });
      return entries.length;
    },
    async importLocal(records) {
      validateImport(records);
      const incoming = cloneJson(records);
      const incomingActive = incoming.filter((record) => !record.deletedAt);
      const trashed = incoming.filter((record) => Boolean(record.deletedAt));
      const result: ImportResult = { imported: 0, skipped: 0, conflicts: [], total: 0 };
      const trashEntries = await trashStore<TrashEntry[]>(["trash"], "readonly", (context) => {
        context.request(context.transaction.objectStore("trash").getAll(), context.result);
      });
      const trashById = new Map(trashEntries.map((entry) => [entry.id, entry]));
      const matchingTrash = new Map<string, TrashEntry>();
      const active = incomingActive.filter((record) => {
        const entry = trashById.get(record.id);
        if (entry && (entry.restoreAsId || !sameRecordIgnoringDeletion(entry.record, record))) {
          result.conflicts.push({ id: record.id, existingId: entry.id, reason: "id" });
          return false;
        }
        return true;
      });
      if (active.length) {
        await main<undefined>(["records", "summaries"], "readwrite", (context) => {
          const store = context.transaction.objectStore("records");
          const summaries = context.transaction.objectStore("summaries");
          let offset = 0;
          const next = () => {
            const record = active[offset++];
            if (!record) { context.result(undefined); return; }
            const classify = (existing: ArchiveRecord | undefined, reason: "id" | "legacy-identity") => {
              if (!existing) {
                writeRecord(context, record);
                result.imported++;
                const entry = trashById.get(record.id);
                if (entry) matchingTrash.set(record.id, entry);
              } else if (reason === "id" ? sameJson(normalizeArchiveRecord(existing), normalizeArchiveRecord(record)) : sameJson(existing.legacy?.raw, record.legacy?.raw)) {
                result.skipped++;
                const entry = trashById.get(record.id);
                if (reason === "id" && entry) matchingTrash.set(record.id, entry);
              } else result.conflicts.push({ id: record.id, existingId: existing.id, reason });
              next();
            };
            context.request(store.get(record.id), (existing: ArchiveRecord | undefined) => {
              if (existing) { classify(existing, "id"); return; }
              const identity = legacyIdentity(record);
              if (!identity) { classify(undefined, "id"); return; }
              context.request(summaries.index("legacyIdentity").get(identity), (summary: ArchiveSummary | undefined) => {
                if (!summary) classify(undefined, "legacy-identity");
                else context.request(store.get(summary.id), (row: ArchiveRecord | undefined) => classify(row, "legacy-identity"));
              });
            });
          };
          next();
        });
      }
      if (trashed.length) {
        // 主库中的活动同 ID 记录优先：旧备份不得把活动档案悄悄挪进回收站。
        const blocked = new Set<string>();
        await main<undefined>(["records"], "readonly", (context) => {
          const store = context.transaction.objectStore("records");
          let offset = 0;
          const next = () => {
            const record = trashed[offset++];
            if (!record) { context.result(undefined); return; }
            context.request(store.get(record.id), (existing: ArchiveRecord | undefined) => {
              if (existing) blocked.add(record.id);
              next();
            });
          };
          next();
        });
        const candidates = trashed.filter((record) => !blocked.has(record.id));
        for (const id of blocked) result.conflicts.push({ id, existingId: id, reason: "id" });
        if (candidates.length) {
          await trashStore<undefined>(["trash"], "readwrite", (context) => {
            const store = context.transaction.objectStore("trash");
            let offset = 0;
            const next = () => {
              const record = candidates[offset++];
              if (!record) { context.result(undefined); return; }
              context.request(store.get(record.id), (entry: TrashEntry | undefined) => {
                if (!entry) { context.request(store.put(trashEntry(record))); result.imported++; }
                else if (sameJson(entry.record, record)) result.skipped++;
                else result.conflicts.push({ id: record.id, existingId: entry.id, reason: "id" });
                next();
              });
            };
            next();
          });
        }
      }
      await removeIdenticalTrash(matchingTrash);
      result.total = (await countMain()) + (await countTrash());
      return result;
    },
    async getAllLocal() {
      const records = await main<ArchiveRecord[]>(["records"], "readonly", (context) => {
        context.request(context.transaction.objectStore("records").getAll(), context.result);
      });
      const trashed = await trashStore<TrashEntry[]>(["trash"], "readonly", (context) => {
        context.request(context.transaction.objectStore("trash").getAll(), (rows: TrashEntry[]) => context.result(rows));
      });
      return [...records, ...trashed.map((entry) => entry.record)];
    },
    async hasRecoverableHistory() {
      const [active, trashedIds] = await Promise.all([
        main<{ ids: IDBValidKey[]; summaries: StoredSummary[] }>(["records", "summaries"], "readonly", (context) => {
          context.request(context.transaction.objectStore("records").getAllKeys(), (ids) => {
            context.request(context.transaction.objectStore("summaries").getAll(), (summaries: StoredSummary[]) => {
              context.result({ ids, summaries });
            });
          });
        }),
        trashStore<IDBValidKey[]>(["trash"], "readonly", (context) => {
          context.request(context.transaction.objectStore("trash").getAllKeys(), context.result);
        }),
      ]);
      const recordIds = new Set([...active.ids, ...trashedIds]);
      if (!recordIds.size) return false;
      const receipts = new Map(active.summaries.map((row) => [row.id, row.archiveVersionReceipt]));
      return versionStore<boolean>(["versions"], "readonly", (context) => {
        context.request(context.transaction.objectStore("versions").openCursor(), (cursor) => {
          if (!cursor) { context.result(false); return; }
          const entry: StoredVersion = cursor.value;
          if (recordIds.has(entry.recordId) && isVisibleVersion(entry, receipts.get(entry.recordId))) {
            context.result(true);
            return;
          }
          cursor.continue();
        });
      });
    },
    async listVersionsLocal(id) {
      assertUuid(id);
      const receipt = await main<string | undefined>(["summaries"], "readonly", (context) => {
        context.request(context.transaction.objectStore("summaries").get(id), (summary: StoredSummary | undefined) =>
          context.result(summary?.archiveVersionReceipt));
      });
      const rows = await versionStore<StoredVersion[]>(["versions"], "readonly", (context) => {
        context.request(context.transaction.objectStore("versions").index("recordId").getAll(id), context.result);
      });
      return visibleVersions(rows, receipt).slice(0, MAX_VERSIONS)
        .map((entry) => ({ ...committedVersion(entry), record: normalizeArchiveRecord(entry.record) }));
    },
    async rollbackLocal(id, versionId) {
      assertUuid(id);
      assertUuid(versionId, "versionId");
      return editWithVersion(id, async (current, receipt) => {
        const entry = await versionStore<StoredVersion | undefined>(["versions"], "readonly", (context) => {
          context.request(context.transaction.objectStore("versions").get(versionId), context.result);
        });
        if (!entry || entry.recordId !== id || !isVisibleVersion(entry, receipt))
          throw new Error("Local archive version not found");
        return normalizeArchiveRecord({ ...entry.record, id: current.id, deletedAt: null,
          updatedAt: new Date().toISOString() });
      });
    },
    getLastOpenedId() {
      try {
        const value = globalThis.localStorage?.getItem(LAST_OPENED_KEY);
        if (!value) return null;
        assertUuid(value);
        return value;
      } catch { return null; }
    },
    setLastOpenedId(id) {
      assertUuid(id);
      const storage = globalThis.localStorage;
      if (!storage) throw new Error("Local archive last-opened failed: localStorage is unavailable");
      storage.setItem(LAST_OPENED_KEY, id);
    },
  };
}
/** Browser IndexedDB implementation; also the one-time source for SQLite migration. */
const indexedDbRepository = createArchiveRepository();
const SQLITE_BRIDGE_KEY = "horosa.archive.sqliteBridge.v1";
const FALLBACK_PENDING_KEY = "horosa.archive.browserEditsPending.v1";
export const ARCHIVE_HISTORY_HANDOFF_WARNING = "当前继续使用浏览器档案以保留版本史。JSON 备份只包含各档案当前记录，暂不能安全切换到本机 SQLite。";
let archiveMode: LocalStorageMode | null = null;
let archiveWarning: string | null = null;

function publishArchiveMode(mode: LocalStorageMode, warning: string | null): void {
  archiveMode = mode;
  archiveWarning = warning;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("horosa:archive-storage-mode", { detail: { mode, warning } }));
  }
}
export function getArchiveStorageMode(): LocalStorageMode { return archiveMode ?? getLocalStorageMode(); }
export function getArchiveStorageWarning(): string | null { return archiveWarning; }
export function getArchivePendingToken(): string | null {
  try { return globalThis.localStorage?.getItem(FALLBACK_PENDING_KEY) ?? null; } catch { return null; }
}
function hasBridgeMarker(store: Storage): boolean {
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (key?.startsWith(`${SQLITE_BRIDGE_KEY}:`) && store.getItem(key) === "1") return true;
  }
  return false;
}
function browserPendingWarning(): string {
  return "检测到服务不可用时对浏览器档案的修改。当前先显示浏览器版本；请导出备份后切换本机数据库，并核对修改和删除。";
}
function bridgeKey(): string {
  return `${SQLITE_BRIDGE_KEY}:${getLocalStorageIdentity() ?? "default"}`;
}
let selectedRepository: ArchiveRepository | null = null;
let selecting: Promise<ArchiveRepository> | null = null;

/**
 * When the Rust service is present, copy an existing browser archive into the
 * empty SQLite store once. The browser copy is kept as a safety net; nothing is
 * deleted. A marker prevents re-importing stale rows after the user empties the
 * newer SQLite archive later.
 */
async function selectRepository(): Promise<ArchiveRepository> {
  if (!(await probeLocalStorage())) {
    const store = globalThis.localStorage;
    const pending = Boolean(store?.getItem(FALLBACK_PENDING_KEY));
    publishArchiveMode("indexeddb", pending ? browserPendingWarning() : null);
    return indexedDbRepository;
  }
  const store = globalThis.localStorage;
  if (!store) {
    publishArchiveMode("indexeddb", "浏览器存储不可用，无法记录档案迁移状态；未切换数据库。");
    return indexedDbRepository;
  }
  const pending = store.getItem(FALLBACK_PENDING_KEY);
  const http = createHttpArchiveRepository();
  if (!pending && store.getItem(bridgeKey()) === "1") {
    publishArchiveMode("sqlite", null);
    return http;
  }
  // Initial migration and browser writes must not overlap. If this browser
  // cannot serialize the hand-off, keep the browser copy as the active store.
  if (typeof navigator === "undefined" || !navigator.locks?.request) {
    publishArchiveMode("indexeddb", pending ? browserPendingWarning() : "当前浏览器不支持安全迁移；浏览器档案仍保留，请先导出备份。");
    return indexedDbRepository;
  }
  return withArchiveHandoffLock(async () => {
    try {
      const pendingBrowserEdits = store.getItem(FALLBACK_PENDING_KEY);
      const needsMigration = store.getItem(bridgeKey()) !== "1";
      // The current import and backup formats carry records, with no version snapshots.
      if ((pendingBrowserEdits || needsMigration) && await indexedDbRepository.hasRecoverableHistory()) {
        publishArchiveMode("indexeddb", ARCHIVE_HISTORY_HANDOFF_WARNING);
        return indexedDbRepository;
      }
      if (pendingBrowserEdits) {
        publishArchiveMode("indexeddb", browserPendingWarning());
        return indexedDbRepository;
      }
      if (needsMigration) {
        // Import (not move). The importer reports conflicts instead of
        // overwriting SQLite records; the browser copy remains untouched.
        const local = await indexedDbRepository.getAllLocal();
        let imported = 0;
        let conflicts = 0;
        if (local.length) {
          const result = await http.importLocal(local);
          imported = result.imported;
          conflicts = result.conflicts.length;
        }
        if (conflicts > 0) {
          throw new Error(`有 ${conflicts} 条档案与本机数据库冲突；浏览器版本仍为当前来源，请先备份并核对`);
        }
        store.setItem(bridgeKey(), "1");
        if ((imported > 0 || conflicts > 0) && typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("horosa:archive-bridge", { detail: { imported, conflicts } }));
        }
      }
    } catch (failure) {
      // Keep the source active when migration fails; it remains available for
      // retry instead of showing an incomplete destination as the only store.
      const detail = failure instanceof Error ? failure.message : String(failure);
      publishArchiveMode("indexeddb", `浏览器档案迁入 SQLite 失败：${detail}`);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("horosa:archive-bridge", { detail: { error: detail } }));
      }
      return indexedDbRepository;
    }
    publishArchiveMode("sqlite", null);
    return http;
  }, true);
}

// A Web Lock keeps browser writes and the explicit hand-off serialized across
// tabs. Browser writes still work without Web Locks, but hand-off then fails
// closed because a concurrent tab could otherwise hide an unexported change.
async function withArchiveHandoffLock<T>(work: () => Promise<T>, requireLock = false): Promise<T> {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (locks?.request) return locks.request("horosa-archive-browser-handoff", work);
  if (requireLock) throw new Error("当前浏览器不支持安全切换，请保留浏览器档案及导出的备份");
  return work();
}
async function mutateArchive<T>(work: (repository: ArchiveRepository) => Promise<T>): Promise<T> {
  const repository = await resolveArchiveRepository();
  if (repository !== indexedDbRepository) return work(repository);
  return withArchiveHandoffLock(async () => {
    const store = globalThis.localStorage;
    if (!store) throw new Error("无法记录浏览器档案的存储来源，请恢复浏览器存储后重试");
    const shouldMark = hasBridgeMarker(store) || Boolean(store.getItem(FALLBACK_PENDING_KEY));
    const mark = () => store.setItem(FALLBACK_PENDING_KEY,
      globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`);
    if (shouldMark) {
      mark(); // Record intent even if the page closes during the write.
      if (archiveWarning !== ARCHIVE_HISTORY_HANDOFF_WARNING) publishArchiveMode("indexeddb", browserPendingWarning());
    }
    try { return await work(repository); }
    finally { if (shouldMark) mark(); }
  });
}

async function mutateArchiveAndNotify<T>(work: (repository: ArchiveRepository) => Promise<T>): Promise<T> {
  const result = await mutateArchive(work);
  publishArchiveChanged();
  return result;
}

/** Capture the backup and its change token while browser writes are excluded.
 * The file picker can finish later; a subsequent change invalidates the token. */
export async function captureArchiveBackup<T>(capture: () => Promise<T>): Promise<{ value: T; pendingToken: string | null }> {
  await resolveArchiveRepository();
  return withArchiveHandoffLock(async () => {
    const pendingToken = getArchivePendingToken();
    const value = await capture();
    if (pendingToken !== getArchivePendingToken()) throw new Error("备份期间浏览器档案发生变化，请重新导出");
    return { value, pendingToken };
  });
}

/** Explicit switch after exporting this exact browser version. Both copies
 * remain intact; importing the backup reports conflicts instead of overwriting. */
export async function switchArchiveToSqlite(expectedToken: string): Promise<void> {
  if (!(await probeLocalStorage())) throw new Error("本机数据库仍不可用，请在服务恢复后重新加载");
  return withArchiveHandoffLock(async () => {
    const store = globalThis.localStorage;
    if (!store || !expectedToken || store.getItem(FALLBACK_PENDING_KEY) !== expectedToken) {
      throw new Error("浏览器档案在备份后已改变，请重新导出后再切换");
    }
    if (await indexedDbRepository.hasRecoverableHistory()) {
      publishArchiveMode("indexeddb", ARCHIVE_HISTORY_HANDOFF_WARNING);
      throw new Error(ARCHIVE_HISTORY_HANDOFF_WARNING);
    }
    store.removeItem(FALLBACK_PENDING_KEY);
    selectedRepository = createHttpArchiveRepository();
    publishArchiveMode("sqlite", null);
  }, true);
}

export function resolveArchiveRepository(): Promise<ArchiveRepository> {
  if (selectedRepository) return Promise.resolve(selectedRepository);
  selecting ??= selectRepository().then((repository) => {
    selectedRepository = repository;
    return repository;
  }).catch((failure) => {
    selecting = null;
    throw failure;
  });
  return selecting;
}

/** Hybrid repository: first call decides IndexedDB vs SQLite for this session. */
export const archiveRepository: ArchiveRepository = {
  saveLocal: async (chart, metadata) => mutateArchiveAndNotify((repository) => repository.saveLocal(chart, metadata)),
  getLocal: async (id) => (await resolveArchiveRepository()).getLocal(id),
  listLocal: async (query) => (await resolveArchiveRepository()).listLocal(query),
  updateLocal: async (id, changes) => mutateArchiveAndNotify((repository) => repository.updateLocal(id, changes)),
  deleteLocal: async (id) => mutateArchiveAndNotify((repository) => repository.deleteLocal(id)),
  restoreLocal: async (id) => mutateArchiveAndNotify((repository) => repository.restoreLocal(id)),
  purgeLocal: async (id) => mutateArchiveAndNotify((repository) => repository.purgeLocal(id)),
  emptyTrashLocal: async () => mutateArchiveAndNotify((repository) => repository.emptyTrashLocal()),
  importLocal: async (records) => mutateArchiveAndNotify((repository) => repository.importLocal(records)),
  getAllLocal: async () => (await resolveArchiveRepository()).getAllLocal(),
  listVersionsLocal: async (id) => (await resolveArchiveRepository()).listVersionsLocal(id),
  rollbackLocal: async (id, versionId) => mutateArchiveAndNotify((repository) => repository.rollbackLocal(id, versionId)),
  getLastOpenedId: () => indexedDbRepository.getLastOpenedId(),
  setLastOpenedId: (id) => indexedDbRepository.setLastOpenedId(id),
};
export const saveLocal = archiveRepository.saveLocal;
export const getLocal = archiveRepository.getLocal;
export const listLocal = archiveRepository.listLocal;
export const updateLocal = archiveRepository.updateLocal;
export const deleteLocal = archiveRepository.deleteLocal;
export const importLocal = archiveRepository.importLocal;
export const restoreLocal = archiveRepository.restoreLocal;
export const purgeLocal = archiveRepository.purgeLocal;
export const emptyTrashLocal = archiveRepository.emptyTrashLocal;
export const getAllLocal = archiveRepository.getAllLocal;
export const listVersionsLocal = archiveRepository.listVersionsLocal;
export const rollbackLocal = archiveRepository.rollbackLocal;
export const getLastOpenedId = archiveRepository.getLastOpenedId;
export const setLastOpenedId = archiveRepository.setLastOpenedId;
