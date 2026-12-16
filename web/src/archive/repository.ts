import { getLocalStorageIdentity, getLocalStorageMode, probeLocalStorage, type LocalStorageMode } from "../storage/serviceStorage";
import { createHttpArchiveRepository } from "./httpRepository";
import { publishArchiveChanged } from "./archiveRevision";
import { getSessionGeneration } from "../api";
import { publishTaskTrigger } from "../ai/taskSchedule";
import { createArchiveRepository, type ArchiveRepository, type ArchiveUpdate } from "./indexedDbRepository";

export { createArchiveRepository, type ArchiveRepository, type ArchiveUpdate };

/** Browser IndexedDB implementation; also the one-time source for SQLite migration. */
const indexedDbRepository = createArchiveRepository();
const SQLITE_BRIDGE_KEY = "xuanyu.archive.sqliteBridge.v1";
const FALLBACK_PENDING_KEY = "xuanyu.archive.browserEditsPending.v1";
export const ARCHIVE_HISTORY_HANDOFF_WARNING = "当前继续使用浏览器档案以保留历史修改记录。备份文件仅含当前档案状态，暂不能安全切换到本机档案库。";
let archiveMode: LocalStorageMode | null = null;
let archiveWarning: string | null = null;

function publishArchiveMode(mode: LocalStorageMode, warning: string | null): void {
  archiveMode = mode;
  archiveWarning = warning;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("xuanyu:archive-storage-mode", { detail: { mode, warning } }));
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
  return "检测到服务不可用时在浏览器中修改了档案。当前先显示浏览器版本；请导出备份后再切换至本机档案库，并核对修改和删除。";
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
    publishArchiveMode("indexeddb", "当前浏览器存储受限，无法记录档案迁移状态；未切换档案库。");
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
    publishArchiveMode("indexeddb", pending ? browserPendingWarning() : "当前浏览器暂不支持自动迁移；原档案已保留，请先导出备份。");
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
          throw new Error(`有 ${conflicts} 条档案与本机档案库冲突；当前继续保留浏览器版本，请先备份并核对`);
        }
        store.setItem(bridgeKey(), "1");
        if ((imported > 0 || conflicts > 0) && typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("xuanyu:archive-bridge", { detail: { imported, conflicts } }));
        }
      }
    } catch (failure) {
      // Keep the source active when migration fails; it remains available for
      // retry instead of showing an incomplete destination as the only store.
      const detail = failure instanceof Error ? failure.message : String(failure);
      publishArchiveMode("indexeddb", `浏览器档案迁入本机档案库失败：${detail}`);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("xuanyu:archive-bridge", { detail: { error: detail } }));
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
  if (locks?.request) return locks.request("xuanyu-archive-browser-handoff", work);
  if (requireLock) throw new Error("当前浏览器不支持安全切换，请保留原档案及导出的备份");
  return work();
}
async function mutateArchive<T>(work: (repository: ArchiveRepository) => Promise<T>): Promise<T> {
  const repository = await resolveArchiveRepository();
  if (repository !== indexedDbRepository) return work(repository);
  return withArchiveHandoffLock(async () => {
    const store = globalThis.localStorage;
    if (!store) throw new Error("无法记录浏览器档案的保存状态，请检查浏览器存储权限后重试");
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
  if (!(await probeLocalStorage())) throw new Error("本机档案库仍不可用，请在服务恢复后重新加载");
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
  saveLocal: async (chart, metadata) => {
    const generation = getSessionGeneration();
    const saved = await mutateArchiveAndNotify(repository => repository.saveLocal(chart, metadata));
    publishTaskTrigger({ trigger: "record-saved", recordType: saved.recordType }, generation);
    return saved;
  },
  getLocal: async (id) => (await resolveArchiveRepository()).getLocal(id),
  listLocal: async (query) => (await resolveArchiveRepository()).listLocal(query),
  updateLocal: async (id, changes) => mutateArchiveAndNotify((repository) => repository.updateLocal(id, changes)),
  deleteLocal: async (id) => mutateArchiveAndNotify((repository) => repository.deleteLocal(id)),
  restoreLocal: async (id) => mutateArchiveAndNotify((repository) => repository.restoreLocal(id)),
  purgeLocal: async (id) => mutateArchiveAndNotify((repository) => repository.purgeLocal(id)),
  emptyTrashLocal: async () => mutateArchiveAndNotify((repository) => repository.emptyTrashLocal()),
  importLocal: async (records, sourceFormat) => mutateArchiveAndNotify((repository) => repository.importLocal(records, sourceFormat)),
  getAllLocal: async (onlyIds) => (await resolveArchiveRepository()).getAllLocal(onlyIds),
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
