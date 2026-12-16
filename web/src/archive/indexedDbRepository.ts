import type { SavedCalculation } from "../types";
import { transact, type TransactionContext } from "./indexedDbTransaction";
import {
  type ArchiveUpdate,
  type EditBase,
  type IndexedDbStoreContext,
  type StoredSummary,
  type StoredVersion,
  committedVersion,
  deleteLocalRecord,
  emptyLocalTrash,
  importLocalRecords,
  isVisibleVersion,
  purgeLocalRecord,
  readEditBase,
  restoreLocalRecord,
  serializeArchiveEdits,
  setupMain,
  setupTrash,
  setupVersions,
  validateUpdateChanges,
  visibleVersions,
  writeRecord,
} from "./indexedDbArchiveOps";
import {
  type ArchiveLifecycle,
  type ArchiveMetadata,
  type ArchiveQuery,
  type ArchiveRecord,
  type ArchiveSummary,
  type ArchiveVersion,
  type ImportResult,
  type TrashEntry,
  MAX_VERSIONS,
  archiveLifecycle,
  assertUuid,
  createArchiveRecord,
  isObject,
  newLocalId,
  normalizeArchiveRecord,
  sameJson,
  validateGroup,
  validateTags,
} from "./types";

export type { ArchiveUpdate };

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
  importLocal(records: ArchiveRecord[], sourceFormat?: string): Promise<ImportResult>;
  /** Full records are reserved for explicit backup export (active + trashed). */
  getAllLocal(onlyIds?: readonly string[]): Promise<ArchiveRecord[]>;
  /** Version history of one record, newest snapshot first. */
  listVersionsLocal(id: string): Promise<ArchiveVersion[]>;
  /** Restore a snapshot; the pre-rollback state is recorded as a new version too. */
  rollbackLocal(id: string, versionId: string): Promise<ArchiveRecord>;
  /** Last opened local record id (localStorage); malformed values read back as null. */
  getLastOpenedId(): string | null;
  setLastOpenedId(id: string): void;
}

const LAST_OPENED_KEY = "xuanyu.archive.lastOpenedId";

export function createArchiveRepository(options: { indexedDB?: IDBFactory; databaseName?: string } = {}): ArchiveRepository & {
  hasRecoverableHistory(): Promise<boolean>;
} {
  const name = options.databaseName ?? "xuanyu.archives";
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

  function editWithVersion(
    id: string,
    build: (record: ArchiveRecord, receipt?: string) => ArchiveRecord | Promise<ArchiveRecord>,
  ): Promise<ArchiveRecord> {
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

  const storeCtx: IndexedDbStoreContext = {
    main,
    trashStore,
    readRecord,
    readTrashEntry,
    countMain,
    countTrash,
    editBase,
    settleVersion,
    deleteVersions,
  };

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
        return {
          ...base,
          name: patch.name ?? base.name,
          notes: patch.notes ?? base.notes,
          tags: patch.tags ?? base.tags,
          pinned: patch.pinned ?? base.pinned,
          group: patch.group ?? base.group,
          memos: patch.memos ?? base.memos,
          updatedAt: new Date().toISOString(),
        };
      });
    },
    deleteLocal: (id) => deleteLocalRecord(storeCtx, id),
    restoreLocal: (id) => restoreLocalRecord(storeCtx, id),
    purgeLocal: (id) => purgeLocalRecord(storeCtx, id),
    emptyTrashLocal: () => emptyLocalTrash(storeCtx),
    importLocal: (records) => importLocalRecords(storeCtx, records),
    async getAllLocal(onlyIds) {
      const records = await main<ArchiveRecord[]>(["records"], "readonly", (context) => {
        context.request(context.transaction.objectStore("records").getAll(), context.result);
      });
      const trashed = await trashStore<TrashEntry[]>(["trash"], "readonly", (context) => {
        context.request(context.transaction.objectStore("trash").getAll(), (rows: TrashEntry[]) => context.result(rows));
      });
      const all = [...records, ...trashed.map((entry) => entry.record)];
      if (!onlyIds) return all;
      const selected = new Set(onlyIds);
      return all.filter(({ id }) => selected.has(id));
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
        return normalizeArchiveRecord({
          ...entry.record,
          id: current.id,
          deletedAt: null,
          updatedAt: new Date().toISOString(),
        });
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
