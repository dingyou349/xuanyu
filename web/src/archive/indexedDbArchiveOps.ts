import type { TransactionContext } from "./indexedDbTransaction";
import {
  type ArchiveRecord, type ArchiveSummary, type ArchiveVersion, type ImportResult, type TrashEntry,
  assertUuid, cloneJson, legacyIdentity, newLocalId, normalizeArchiveRecord, sameJson, summarize,
  validateGroup, validateImport, validateMemos, validateMetadata, validateTags,
} from "./types";

export interface ArchiveUpdate {
  name?: string;
  notes?: string;
  tags?: string[];
  pinned?: boolean;
  group?: string;
  memos?: Record<string, string>;
}

// The private receipt is committed with the record in the existing v1 main
// transaction. A crash before that commit leaves an invisible staged version.
export type StoredSummary = ArchiveSummary & { archiveVersionReceipt?: string };
export type StoredVersion = ArchiveVersion & { pending?: true };
export type EditBase = { record?: ArchiveRecord; receipt?: string };

export type StoreRunner = <T>(
  stores: string[],
  mode: IDBTransactionMode,
  operation: (context: TransactionContext<T>) => void,
) => Promise<T>;

export interface IndexedDbStoreContext {
  main: StoreRunner;
  trashStore: StoreRunner;
  readRecord: (id: string) => Promise<ArchiveRecord | undefined>;
  readTrashEntry: (id: string) => Promise<TrashEntry | undefined>;
  countMain: () => Promise<number>;
  countTrash: () => Promise<number>;
  editBase: (id: string) => Promise<EditBase>;
  settleVersion: (id: string, receipt: string) => Promise<void>;
  deleteVersions: (id: string) => Promise<void>;
}

export function writeRecord(context: TransactionContext<unknown>, record: ArchiveRecord, receipt?: string): void {
  const summary: StoredSummary = summarize(record);
  if (receipt) summary.archiveVersionReceipt = receipt;
  else delete summary.archiveVersionReceipt;
  context.request(context.transaction.objectStore("records").put(record));
  context.request(context.transaction.objectStore("summaries").put(summary));
}

export function readEditBase<T>(context: TransactionContext<T>, id: string, report: (base: EditBase) => void): void {
  context.request(context.transaction.objectStore("records").get(id), (record: ArchiveRecord | undefined) => {
    context.request(context.transaction.objectStore("summaries").get(id), (summary: StoredSummary | undefined) => {
      report({ record, receipt: summary?.archiveVersionReceipt });
    });
  });
}

export function committedVersion(entry: StoredVersion): ArchiveVersion {
  const { pending: _pending, ...version } = entry;
  return version;
}

export function isVisibleVersion(entry: StoredVersion, receipt?: string): boolean {
  return !entry.pending || entry.versionId === receipt;
}

export function visibleVersions(rows: StoredVersion[], receipt?: string): StoredVersion[] {
  return rows.filter((entry) => isVisibleVersion(entry, receipt)).sort((a, b) => b.seq - a.seq);
}

export const setupMain = (db: IDBDatabase) => {
  db.createObjectStore("records", { keyPath: "id" });
  const summaries = db.createObjectStore("summaries", { keyPath: "id" });
  summaries.createIndex("legacyIdentity", "legacyIdentity");
};

export const setupTrash = (db: IDBDatabase) => {
  db.createObjectStore("trash", { keyPath: "id" });
};

export const setupVersions = (db: IDBDatabase) => {
  const versions = db.createObjectStore("versions", { keyPath: "versionId" });
  versions.createIndex("recordId", "recordId");
};

/** 同一 IndexedDB 内核的 v1 主库 + 回收站/版本库（独立库保持既有 v1 契约不变）。 */
export function trashEntry(record: ArchiveRecord): TrashEntry {
  const trashed = normalizeArchiveRecord(record);
  return { id: trashed.id, deletedAt: trashed.deletedAt as string, record: trashed, summary: summarize(trashed) };
}

export function sameRecordIgnoringDeletion(a: ArchiveRecord, b: ArchiveRecord): boolean {
  return sameJson(normalizeArchiveRecord({ ...a, deletedAt: null }), normalizeArchiveRecord({ ...b, deletedAt: null }));
}

const editQueues = new WeakMap<IDBFactory, Map<string, Promise<void>>>();

export function serializeArchiveEdits<T>(factory: IDBFactory | undefined, name: string, edit: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (locks?.request) return locks.request(`xuanyu-archive-edit:${name}`, edit);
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

export function validateUpdateChanges(changes: Record<string, unknown>): Partial<ArchiveUpdate> {
  // Validate even when the target does not exist; the calculation never gets reconstructed.
  validateMetadata({
    name: changes.name === undefined ? "" : changes.name,
    notes: changes.notes === undefined ? "" : changes.notes,
    recordType: "chart",
    settings: {},
  });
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

/** 只移除已核实与导入活动记录完全相同、且导入期间未改变的回收站副本。 */
async function removeIdenticalTrash(trashStore: StoreRunner, entries: Map<string, TrashEntry>): Promise<void> {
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

async function reserveRestoreCopy(trashStore: StoreRunner, entry: TrashEntry): Promise<TrashEntry> {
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

export async function deleteLocalRecord(ctx: IndexedDbStoreContext, id: string): Promise<void> {
  assertUuid(id);
  const { record, receipt } = await ctx.editBase(id);
  if (!record) return;
  if (receipt) await ctx.settleVersion(id, receipt);
  const deletedAt = new Date().toISOString();
  // 先写回收站再清主库：任何一步失败都不会让档案凭空消失。
  await ctx.trashStore<undefined>(["trash"], "readwrite", (context) => {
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
  await ctx.main<undefined>(["records", "summaries"], "readwrite", (context) => {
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
}

export async function restoreLocalRecord(ctx: IndexedDbStoreContext, id: string): Promise<ArchiveRecord> {
  assertUuid(id);
  let entry = await ctx.readTrashEntry(id);
  if (!entry) throw new Error("Local archive trash record not found");
  const active = await ctx.readRecord(id);
  if (entry.restoreAsId || (active && !sameRecordIgnoringDeletion(active, entry.record))) {
    if (entry.restoreAsId) assertUuid(entry.restoreAsId, "restoreAsId");
    else entry = await reserveRestoreCopy(ctx.trashStore, entry);
    const copy = normalizeArchiveRecord({
      ...entry.record,
      id: entry.restoreAsId as string,
      recoveredFromId: entry.record.recoveredFromId ?? id,
      deletedAt: null,
    });
    const prior = await ctx.readRecord(copy.id);
    // A previously reserved copy may itself have been edited after an
    // interrupted restore. Keep it and reserve a new destination.
    if (prior && !sameJson(normalizeArchiveRecord(prior), copy)) {
      entry = await reserveRestoreCopy(ctx.trashStore, entry);
    }
  }
  const restored = normalizeArchiveRecord({
    ...entry.record,
    ...(entry.restoreAsId ? { id: entry.restoreAsId, recoveredFromId: entry.record.recoveredFromId ?? id } : { id }),
    deletedAt: null,
  });
  await ctx.main<undefined>(["records", "summaries"], "readwrite", (context) => {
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
  await ctx.trashStore<undefined>(["trash"], "readwrite", (context) => {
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
}

export async function purgeLocalRecord(ctx: IndexedDbStoreContext, id: string): Promise<void> {
  assertUuid(id);
  const entry = await ctx.readTrashEntry(id);
  if (!entry) throw new Error("Local archive trash record not found");
  // 旧的跨库中断可能让同编号活动记录仍存在；其版本史不得随回收站删除。
  if (!(await ctx.readRecord(id)) && !(entry.restoreAsId && await ctx.readRecord(entry.restoreAsId))) {
    await ctx.deleteVersions(id);
  }
  await ctx.trashStore<undefined>(["trash"], "readwrite", (context) => {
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
}

export async function emptyLocalTrash(ctx: IndexedDbStoreContext): Promise<number> {
  const entries = await ctx.trashStore<TrashEntry[]>(["trash"], "readonly", (context) => {
    context.request(context.transaction.objectStore("trash").getAll(), (rows: TrashEntry[]) => context.result(rows));
  });
  if (!entries.length) return 0;
  for (const entry of entries) {
    if (!(await ctx.readRecord(entry.id)) && !(entry.restoreAsId && await ctx.readRecord(entry.restoreAsId))) {
      await ctx.deleteVersions(entry.id);
    }
  }
  await ctx.trashStore<undefined>(["trash"], "readwrite", (context) => {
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
}

export async function importLocalRecords(ctx: IndexedDbStoreContext, records: ArchiveRecord[]): Promise<ImportResult> {
  validateImport(records);
  const incoming = cloneJson(records);
  const incomingActive = incoming.filter((record) => !record.deletedAt);
  const trashed = incoming.filter((record) => Boolean(record.deletedAt));
  const result: ImportResult = { imported: 0, skipped: 0, conflicts: [], total: 0 };
  const trashEntries = await ctx.trashStore<TrashEntry[]>(["trash"], "readonly", (context) => {
    context.request(context.transaction.objectStore("trash").getAll(), context.result);
  });
  const trashById = new Map(trashEntries.map((entry) => [entry.id, entry]));
  const trashIds = new Map(trashEntries.map(({ id }) => [id.toLowerCase(), id]));
  const casingConflict = (id: string, existingId: string | undefined) => {
    if (!existingId || existingId === id) return false;
    result.conflicts.push({ id, existingId, reason: "id" });
    return true;
  };
  const matchingTrash = new Map<string, TrashEntry>();
  const active = incomingActive.filter((record) => {
    if (casingConflict(record.id, trashIds.get(record.id.toLowerCase()))) return false;
    const entry = trashById.get(record.id);
    if (entry && (entry.restoreAsId || !sameRecordIgnoringDeletion(entry.record, record))) {
      result.conflicts.push({ id: record.id, existingId: entry.id, reason: "id" });
      return false;
    }
    return true;
  });
  if (active.length) {
    await ctx.main<undefined>(["records", "summaries"], "readwrite", (context) => {
      const store = context.transaction.objectStore("records");
      const summaries = context.transaction.objectStore("summaries");
      let offset = 0;
      const activeIds = new Map<string, string>();
      const next = () => {
        const record = active[offset++];
        if (!record) { context.result(undefined); return; }
        if (casingConflict(record.id, activeIds.get(record.id.toLowerCase()))) { next(); return; }
        const classify = (existing: ArchiveRecord | undefined, reason: "id" | "legacy-identity") => {
          if (!existing) {
            writeRecord(context, record);
            result.imported++;
            const entry = trashById.get(record.id);
            if (entry) matchingTrash.set(record.id, entry);
          } else if (
            reason === "id"
              ? sameJson(normalizeArchiveRecord(existing), normalizeArchiveRecord(record))
              : sameJson(existing.legacy?.raw, record.legacy?.raw)
          ) {
            result.skipped++;
            const entry = trashById.get(record.id);
            if (reason === "id" && entry) matchingTrash.set(record.id, entry);
          } else {
            result.conflicts.push({ id: record.id, existingId: existing.id, reason });
          }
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
      context.request(store.getAllKeys(), (keys) => {
        for (const key of keys) activeIds.set(String(key).toLowerCase(), String(key));
        next();
      });
    });
  }
  if (trashed.length) {
    // 主库中的活动同 ID 记录优先：旧备份不得把活动档案悄悄挪进回收站。
    const blocked = new Map<string, string>();
    await ctx.main<undefined>(["records"], "readonly", (context) => {
      const store = context.transaction.objectStore("records");
      context.request(store.getAllKeys(), (keys) => {
        for (const key of keys) blocked.set(String(key).toLowerCase(), String(key));
        context.result(undefined);
      });
    });
    const candidates = trashed.filter(({ id }) => {
      const existingId = blocked.get(id.toLowerCase());
      if (!existingId) return !casingConflict(id, trashIds.get(id.toLowerCase()));
      result.conflicts.push({ id, existingId, reason: "id" });
      return false;
    });
    if (candidates.length) {
      await ctx.trashStore<undefined>(["trash"], "readwrite", (context) => {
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
  await removeIdenticalTrash(ctx.trashStore, matchingTrash);
  result.total = (await ctx.countMain()) + (await ctx.countTrash());
  return result;
}
