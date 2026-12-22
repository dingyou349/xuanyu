import { getSession } from "../api/sessionState";
import {
  fetchCloudDianjiBlobRaw,
  fetchCloudDianjiBook,
  fetchCloudDianjiChapter,
  fetchCloudDianjiFiles,
  type CloudDianjiFile,
} from "./cloudDianjiClient";
import {
  clearAllCloudDianjiOfflineStores,
  deleteCachedCloudBook,
  getCachedCloudBook,
  getCachedCloudPdf,
  inspectCloudDianjiOfflineSummary,
  pruneDeletedCloudBooks,
  putCachedCloudBook,
  putCachedCloudChapter,
  putCachedCloudPdf,
  type CloudDianjiOfflineSummary,
} from "./cloudDianjiOfflineStore";
import {
  getBackgroundNetworkGate,
  getDianjiAutoDownloadEnabled,
  hasSufficientStorageQuota,
  isOnline,
} from "./dianjiOfflineConfig";

/** 超过 5 MB 的个人云典 PDF 默认不自动后台缓存，在用户打开预览或手动点击「离线缓存」时保存 */
export const CLOUD_PDF_AUTO_CACHE_MAX_BYTES = 5 * 1024 * 1024;

export interface CloudDianjiOfflineManagerSnapshot {
  syncing: boolean;
  activeFileId: string | null;
  activeFileTitle: string;
  doneBooks: number;
  totalBooks: number;
  error: string;
  summary: CloudDianjiOfflineSummary;
}

const EMPTY_SUMMARY: CloudDianjiOfflineSummary = {
  bookCount: 0,
  completeBookCount: 0,
  chapterCount: 0,
  pdfCount: 0,
  totalBytes: 0,
  booksById: {},
};

let snapshot: CloudDianjiOfflineManagerSnapshot = {
  syncing: false,
  activeFileId: null,
  activeFileTitle: "",
  doneBooks: 0,
  totalBooks: 0,
  error: "",
  summary: EMPTY_SUMMARY,
};

const listeners = new Set<() => void>();
let activeAbort: AbortController | null = null;
let queuedTimer: number | null = null;
let boundAccountListener = false;

function notify(): void {
  for (const listener of listeners) listener();
}

function patch(next: Partial<CloudDianjiOfflineManagerSnapshot>): void {
  snapshot = { ...snapshot, ...next };
  notify();
}

function currentUserId(): string {
  return getSession()?.user.id ?? "";
}

function clearQueue(): void {
  if (queuedTimer !== null && typeof window !== "undefined") {
    window.clearTimeout(queuedTimer);
    queuedTimer = null;
  }
}

function ensureAccountListener(): void {
  if (boundAccountListener || typeof window === "undefined") return;
  boundAccountListener = true;
  window.addEventListener("xuanyu:session-account-changed", () => {
    void handleCloudDianjiAccountChanged();
  });
}

async function handleCloudDianjiAccountChanged(): Promise<void> {
  clearQueue();
  activeAbort?.abort();
  activeAbort = null;
  await clearAllCloudDianjiOfflineStores();
  patch({
    syncing: false,
    activeFileId: null,
    activeFileTitle: "",
    doneBooks: 0,
    totalBooks: 0,
    error: "",
    summary: EMPTY_SUMMARY,
  });
}

export function getCloudDianjiOfflineSnapshot(): CloudDianjiOfflineManagerSnapshot {
  return snapshot;
}

export function subscribeCloudDianjiOffline(listener: () => void): () => void {
  listeners.add(listener);
  ensureAccountListener();
  const uid = currentUserId();
  if (uid) {
    void refreshCloudDianjiOfflineSummary(uid);
  }
  return () => {
    listeners.delete(listener);
  };
}

export async function refreshCloudDianjiOfflineSummary(userId = currentUserId()): Promise<CloudDianjiOfflineSummary> {
  if (!userId) {
    patch({ summary: EMPTY_SUMMARY });
    return EMPTY_SUMMARY;
  }
  const summary = await inspectCloudDianjiOfflineSummary(userId);
  patch({ summary });
  return summary;
}

async function cacheSingleTextBook(
  userId: string,
  file: CloudDianjiFile,
  signal: AbortSignal,
): Promise<boolean> {
  const existing = await getCachedCloudBook(userId, file.id);
  if (existing && existing.complete && existing.updatedAt === file.updatedAt) {
    return false;
  }

  const detail = await fetchCloudDianjiBook(file.id, signal);
  if (signal.aborted) return false;

  const chapters = Array.isArray(detail.chapters) ? detail.chapters : [];
  let cachedChapters = 0;

  await putCachedCloudBook({
    userId,
    fileId: file.id,
    updatedAt: file.updatedAt,
    format: file.format,
    sizeBytes: file.sizeBytes,
    detail,
    totalChapters: chapters.length,
    cachedChapters: 0,
    complete: chapters.length === 0,
    syncedAt: Date.now(),
  });

  // Low-concurrency sequential batches (2 chapters at a time) to avoid starving foreground UI.
  const BATCH = 2;
  for (let i = 0; i < chapters.length; i += BATCH) {
    if (signal.aborted) return false;
    const slice = chapters.slice(i, i + BATCH);
    await Promise.all(
      slice.map(async (ch) => {
        const data = await fetchCloudDianjiChapter(file.id, ch.idx, signal);
        if (!signal.aborted) {
          await putCachedCloudChapter(userId, file.id, ch.idx, file.updatedAt, data);
          cachedChapters += 1;
        }
      }),
    );
    if (signal.aborted) return false;
    await putCachedCloudBook({
      userId,
      fileId: file.id,
      updatedAt: file.updatedAt,
      format: file.format,
      sizeBytes: file.sizeBytes,
      detail,
      totalChapters: chapters.length,
      cachedChapters,
      complete: cachedChapters >= chapters.length,
      syncedAt: Date.now(),
    });
  }
  return true;
}

async function cacheSinglePdfBook(
  userId: string,
  file: CloudDianjiFile,
  signal: AbortSignal,
): Promise<boolean> {
  const existing = await getCachedCloudPdf(userId, file.id);
  if (existing && existing.updatedAt === file.updatedAt && existing.size > 0) {
    return false;
  }
  const quotaOk = await hasSufficientStorageQuota(file.sizeBytes);
  if (!quotaOk) {
    throw new Error("本机剩余存储空间不足，暂无法缓存该 PDF");
  }
  const bytes = await fetchCloudDianjiBlobRaw(file.id, false, signal);
  if (signal.aborted) return false;
  await putCachedCloudPdf(userId, file.id, file.updatedAt, bytes);
  return true;
}

export async function syncCloudDianjiBooksNow(opts?: {
  userId?: string;
  files?: CloudDianjiFile[];
  manual?: boolean;
  includeLargePdfs?: boolean;
}): Promise<CloudDianjiOfflineSummary> {
  ensureAccountListener();
  const userId = opts?.userId ?? currentUserId();
  if (!userId || !isOnline()) {
    return refreshCloudDianjiOfflineSummary(userId);
  }
  if (!opts?.manual) {
    if (!getDianjiAutoDownloadEnabled()) {
      return refreshCloudDianjiOfflineSummary(userId);
    }
    const gate = getBackgroundNetworkGate();
    if (!gate.ok) {
      return refreshCloudDianjiOfflineSummary(userId);
    }
  }
  if (activeAbort) {
    return snapshot.summary;
  }

  const ctrl = new AbortController();
  activeAbort = ctrl;
  patch({ syncing: true, error: "", doneBooks: 0, totalBooks: 0, activeFileId: null, activeFileTitle: "" });

  try {
    let files = opts?.files;
    if (!files) {
      const listRes = await fetchCloudDianjiFiles(ctrl.signal);
      files = listRes.files;
    }
    if (ctrl.signal.aborted) return snapshot.summary;

    await pruneDeletedCloudBooks(userId, new Set(files.map((f) => f.id)));

    const eligible = files.filter((file) => {
      if (file.format !== "pdf") return true;
      if (opts?.includeLargePdfs) return true;
      return file.sizeBytes > 0 && file.sizeBytes <= CLOUD_PDF_AUTO_CACHE_MAX_BYTES;
    });

    const currentSummary = await inspectCloudDianjiOfflineSummary(userId);
    const pending = eligible.filter((file) => {
      const st = currentSummary.booksById[file.id];
      return !st || !st.complete || st.updatedAt !== file.updatedAt;
    });

    patch({ totalBooks: pending.length, doneBooks: 0, summary: currentSummary });

    let done = 0;
    for (const file of pending) {
      if (ctrl.signal.aborted || currentUserId() !== userId) break;
      if (!opts?.manual) {
        const gate = getBackgroundNetworkGate();
        if (!gate.ok) break;
      }
      patch({ activeFileId: file.id, activeFileTitle: file.title });
      try {
        if (file.format === "pdf") {
          await cacheSinglePdfBook(userId, file, ctrl.signal);
        } else {
          await cacheSingleTextBook(userId, file, ctrl.signal);
        }
      } catch (err) {
        if (ctrl.signal.aborted) break;
        if (opts?.manual) {
          patch({ error: err instanceof Error ? err.message : `《${file.title}》缓存未完成` });
        }
      }
      done += 1;
      const latest = await inspectCloudDianjiOfflineSummary(userId);
      patch({ doneBooks: done, summary: latest });
    }

    const finalSummary = await inspectCloudDianjiOfflineSummary(userId);
    patch({
      syncing: false,
      activeFileId: null,
      activeFileTitle: "",
      summary: finalSummary,
    });
    return finalSummary;
  } catch (err) {
    if (!ctrl.signal.aborted && opts?.manual) {
      patch({ error: err instanceof Error ? err.message : "云典离线同步失败，请稍后重试" });
    }
    const finalSummary = await inspectCloudDianjiOfflineSummary(userId);
    patch({ syncing: false, activeFileId: null, activeFileTitle: "", summary: finalSummary });
    return finalSummary;
  } finally {
    if (activeAbort === ctrl) {
      activeAbort = null;
    }
  }
}

export function scheduleCloudDianjiBackgroundSync(opts?: {
  userId?: string;
  files?: CloudDianjiFile[];
  priority?: "background" | "foreground";
}): void {
  if (typeof window === "undefined") return;
  ensureAccountListener();
  const userId = opts?.userId ?? currentUserId();
  if (!userId || !getDianjiAutoDownloadEnabled() || activeAbort) return;
  const gate = getBackgroundNetworkGate();
  if (!gate.ok) return;

  clearQueue();
  const delay = opts?.priority === "foreground" ? 350 : 2800;
  queuedTimer = window.setTimeout(() => {
    queuedTimer = null;
    void syncCloudDianjiBooksNow({
      userId,
      files: opts?.files,
      manual: false,
      includeLargePdfs: false,
    });
  }, delay);
}

export async function cacheCloudBookOnDemand(file: CloudDianjiFile): Promise<CloudDianjiOfflineSummary> {
  ensureAccountListener();
  const userId = currentUserId();
  if (!userId) return EMPTY_SUMMARY;
  const ctrl = new AbortController();
  patch({ syncing: true, activeFileId: file.id, activeFileTitle: file.title, error: "" });
  try {
    if (file.format === "pdf") {
      await cacheSinglePdfBook(userId, file, ctrl.signal);
    } else {
      await cacheSingleTextBook(userId, file, ctrl.signal);
    }
    const summary = await inspectCloudDianjiOfflineSummary(userId);
    patch({ syncing: false, activeFileId: null, activeFileTitle: "", summary });
    return summary;
  } catch (err) {
    const msg = err instanceof Error ? err.message : `《${file.title}》离线缓存失败`;
    const summary = await inspectCloudDianjiOfflineSummary(userId);
    patch({ syncing: false, activeFileId: null, activeFileTitle: "", error: msg, summary });
    throw err;
  }
}

export async function removeCloudBookOfflineCache(fileId: string): Promise<CloudDianjiOfflineSummary> {
  const userId = currentUserId();
  if (!userId) return EMPTY_SUMMARY;
  await deleteCachedCloudBook(userId, fileId);
  return refreshCloudDianjiOfflineSummary(userId);
}

export async function clearManagedCloudDianjiOfflineCache(): Promise<CloudDianjiOfflineSummary> {
  clearQueue();
  activeAbort?.abort();
  activeAbort = null;
  await clearAllCloudDianjiOfflineStores();
  patch({
    syncing: false,
    activeFileId: null,
    activeFileTitle: "",
    doneBooks: 0,
    totalBooks: 0,
    error: "",
    summary: EMPTY_SUMMARY,
  });
  return EMPTY_SUMMARY;
}
