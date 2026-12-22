import type { DianjiReleaseAssets } from "../platform/dianjiReleaseAssets";
import {
  clearDianjiOfflineLibrary,
  downloadFullDianjiOfflineLibrary,
  getDianjiOfflineStatus,
  isDianjiCacheOutdated,
  verifyDianjiOfflineIntegrity,
  type DianjiOfflineProgress,
  type DianjiOfflineStatus,
  type DianjiVerifyReport,
} from "./dianjiOffline";
import {
  DEFAULT_DIANJI_TOTAL_BYTES,
  emitDianjiWorkerReset,
  fetchRemoteDianjiAssets,
  getBackgroundNetworkGate,
  getBundledDianjiAssets,
  getDianjiAutoDownloadEnabled,
  getNetworkConnection,
  hasCacheStorage,
  hasSufficientStorageQuota,
  isBundledDianjiClient,
  isOnline,
  setDianjiAutoDownloadEnabled,
} from "./dianjiOfflineConfig";

export type DianjiOfflineJobState = "idle" | "queued" | "downloading" | "verifying" | "paused" | "error";
export type DianjiPauseReason = "" | "user" | "save-data" | "slow-network" | "offline" | "quota";

export interface DianjiOfflineManagerSnapshot {
  jobState: DianjiOfflineJobState;
  trigger: "auto" | "update" | "manual" | null;
  priority: "background" | "foreground";
  progress: DianjiOfflineProgress | null;
  error: string;
  pauseReason: DianjiPauseReason;
  autoEnabled: boolean;
  checkingUpdate: boolean;
  updateAvailableVersion: string | null;
  lastUpdateNotice: string;
  verifyReport: DianjiVerifyReport | null;
  status: DianjiOfflineStatus | null;
}

const UPDATE_CHECK_COOLDOWN_MS = 10 * 60 * 1000;

function createInitialSnapshot(): DianjiOfflineManagerSnapshot {
  return {
    jobState: "idle",
    trigger: null,
    priority: "background",
    progress: null,
    error: "",
    pauseReason: "",
    autoEnabled: getDianjiAutoDownloadEnabled(),
    checkingUpdate: false,
    updateAvailableVersion: null,
    lastUpdateNotice: "",
    verifyReport: null,
    status: null,
  };
}

let snapshot: DianjiOfflineManagerSnapshot = createInitialSnapshot();
const listeners = new Set<() => void>();
let activeAbort: AbortController | null = null;
let queuedTimer: number | null = null;
let lastUpdateCheckAt = 0;
let pendingRemoteAssets: DianjiReleaseAssets | null = null;
let networkBound = false;

function notify(): void {
  for (const listener of listeners) listener();
}

function patchSnapshot(patch: Partial<DianjiOfflineManagerSnapshot>): void {
  snapshot = { ...snapshot, ...patch };
  notify();
}

function clearQueuedTimer(): void {
  if (queuedTimer !== null && typeof window !== "undefined") {
    window.clearTimeout(queuedTimer);
    queuedTimer = null;
  }
}

export function getDianjiOfflineManagerSnapshot(): DianjiOfflineManagerSnapshot {
  return snapshot;
}

export function subscribeDianjiOfflineManager(listener: () => void): () => void {
  listeners.add(listener);
  ensureNetworkListeners();
  if (!snapshot.status) void refreshDianjiOfflineSnapshot();
  return () => {
    listeners.delete(listener);
  };
}

export async function refreshDianjiOfflineSnapshot(): Promise<DianjiOfflineStatus> {
  const status = await getDianjiOfflineStatus();
  patchSnapshot({ status, autoEnabled: getDianjiAutoDownloadEnabled() });
  return status;
}

function ensureNetworkListeners(): void {
  if (networkBound || typeof window === "undefined") return;
  networkBound = true;

  const onNetworkChange = () => {
    void refreshDianjiOfflineSnapshot();
    const gate = getBackgroundNetworkGate();
    if (!gate.ok) {
      if ((snapshot.jobState === "downloading" || snapshot.jobState === "queued") && snapshot.trigger !== "manual") {
        clearQueuedTimer();
        activeAbort?.abort();
        activeAbort = null;
        patchSnapshot({ jobState: "paused", pauseReason: gate.reason, progress: null });
      }
      return;
    }
    if (snapshot.jobState === "paused" && snapshot.pauseReason !== "user" && getDianjiAutoDownloadEnabled()) {
      scheduleDianjiBackgroundSync({ priority: snapshot.priority });
    }
  };

  window.addEventListener("online", onNetworkChange);
  window.addEventListener("offline", onNetworkChange);
  getNetworkConnection()?.addEventListener?.("change", onNetworkChange);
}

async function runDownloadJob(opts: {
  trigger: "auto" | "update" | "manual";
  priority: "background" | "foreground";
  assets?: DianjiReleaseAssets | null;
  forceRefresh?: boolean;
}): Promise<DianjiOfflineStatus | null> {
  if (isBundledDianjiClient()) return refreshDianjiOfflineSnapshot();
  if (!hasCacheStorage()) {
    if (opts.trigger === "manual") {
      patchSnapshot({ jobState: "error", error: "当前浏览器环境不支持本机离线存储" });
    }
    return null;
  }
  if (activeAbort) {
    if (opts.priority === "foreground" && snapshot.priority !== "foreground") {
      patchSnapshot({ priority: "foreground" });
    }
    return snapshot.status;
  }

  clearQueuedTimer();
  const targetAssets = opts.assets ?? pendingRemoteAssets ?? getBundledDianjiAssets();
  const neededBytes = targetAssets?.totalBytes ?? DEFAULT_DIANJI_TOTAL_BYTES;

  if (opts.trigger !== "manual") {
    const gate = getBackgroundNetworkGate();
    if (!gate.ok) {
      patchSnapshot({ jobState: "paused", trigger: opts.trigger, priority: opts.priority, pauseReason: gate.reason, progress: null });
      return null;
    }
    if (!(await hasSufficientStorageQuota(neededBytes))) {
      patchSnapshot({ jobState: "paused", trigger: opts.trigger, priority: opts.priority, pauseReason: "quota", progress: null });
      return null;
    }
  }

  const ctrl = new AbortController();
  activeAbort = ctrl;
  patchSnapshot({
    jobState: "downloading",
    trigger: opts.trigger,
    priority: opts.priority,
    error: "",
    pauseReason: "",
    lastUpdateNotice: "",
    progress: { stage: "assets", loadedBytes: 0, totalBytes: neededBytes, percent: 2 },
  });

  try {
    let nextStatus: DianjiOfflineStatus;
    try {
      nextStatus = await downloadFullDianjiOfflineLibrary({
        signal: ctrl.signal,
        assets: targetAssets,
        forceRefresh: opts.forceRefresh,
        onProgress: (p) => {
          if (!ctrl.signal.aborted) {
            patchSnapshot({ jobState: p.stage === "verifying" ? "verifying" : "downloading", progress: p });
          }
        },
      });
    } catch (firstErr) {
      const isIntegrityMismatch = firstErr instanceof Error && firstErr.message.includes("完整性校验");
      if (ctrl.signal.aborted || !isIntegrityMismatch || !isOnline()) {
        throw firstErr;
      }
      // Recover gracefully when a newly deployed release replaced fixed-path worker/runtime assets
      // while this tab still holds the previous build's embedded asset digests.
      const freshRemote = await fetchRemoteDianjiAssets(ctrl.signal);
      const changed =
        freshRemote &&
        (!targetAssets ||
          freshRemote.db.sha256 !== targetAssets.db.sha256 ||
          freshRemote.worker.sha256 !== targetAssets.worker.sha256);
      if (!changed || ctrl.signal.aborted) {
        throw firstErr;
      }
      pendingRemoteAssets = freshRemote;
      nextStatus = await downloadFullDianjiOfflineLibrary({
        signal: ctrl.signal,
        assets: freshRemote,
        forceRefresh: true,
        onProgress: (p) => {
          if (!ctrl.signal.aborted) {
            patchSnapshot({ jobState: p.stage === "verifying" ? "verifying" : "downloading", progress: p });
          }
        },
      });
    }
    pendingRemoteAssets = null;
    emitDianjiWorkerReset();
    patchSnapshot({
      jobState: "idle",
      trigger: null,
      progress: null,
      error: "",
      pauseReason: "",
      updateAvailableVersion: null,
      lastUpdateNotice: opts.trigger === "update" ? "典籍书库已静默更新至最新版本" : "",
      status: nextStatus,
    });
    return nextStatus;
  } catch (err) {
    if (ctrl.signal.aborted) return null;
    const msg = err instanceof Error && err.message ? err.message : "典籍离线缓存未完成，请稍后重试";
    patchSnapshot({
      jobState: opts.trigger === "manual" ? "error" : "paused",
      progress: null,
      error: opts.trigger === "manual" ? msg : "",
      pauseReason: opts.trigger === "manual" ? "" : isOnline() ? "" : "offline",
    });
    return null;
  } finally {
    if (activeAbort === ctrl) activeAbort = null;
  }
}

export async function checkAndApplyDianjiUpdate(opts?: {
  silent?: boolean;
  priority?: "background" | "foreground";
}): Promise<"updated" | "up-to-date" | "unavailable"> {
  if (isBundledDianjiClient() || !hasCacheStorage() || !isOnline() || activeAbort) return "unavailable";
  const silent = opts?.silent ?? true;
  if (!silent) patchSnapshot({ checkingUpdate: true, error: "", lastUpdateNotice: "" });

  try {
    lastUpdateCheckAt = Date.now();
    const target = (await fetchRemoteDianjiAssets()) ?? getBundledDianjiAssets();
    if (!target) {
      if (!silent) patchSnapshot({ checkingUpdate: false, lastUpdateNotice: "当前环境为本地开发模式，已使用本机最新典籍库" });
      return "up-to-date";
    }
    const status = await refreshDianjiOfflineSnapshot();
    const outdated = !status.fullLibraryReady || isDianjiCacheOutdated(target);
    if (!outdated) {
      patchSnapshot({
        checkingUpdate: false,
        updateAvailableVersion: null,
        ...(silent ? {} : { lastUpdateNotice: "当前典籍全库已是最新版本" }),
      });
      return "up-to-date";
    }

    pendingRemoteAssets = target;
    patchSnapshot({ checkingUpdate: false, updateAvailableVersion: target.booksVersion });

    if (!silent || getDianjiAutoDownloadEnabled()) {
      const result = await runDownloadJob({
        trigger: status.fullLibraryReady ? "update" : silent ? "auto" : "manual",
        priority: opts?.priority ?? (silent ? "background" : "foreground"),
        assets: target,
        forceRefresh: !silent,
      });
      return result?.fullLibraryReady ? "updated" : "unavailable";
    }
    return "unavailable";
  } catch {
    if (!silent) patchSnapshot({ checkingUpdate: false, error: "检查典籍更新失败，请稍后重试" });
    return "unavailable";
  }
}

export function scheduleDianjiBackgroundSync(opts?: {
  priority?: "background" | "foreground";
  forceCheckUpdate?: boolean;
}): void {
  if (typeof window === "undefined" || isBundledDianjiClient() || !hasCacheStorage()) return;
  ensureNetworkListeners();

  const priority = opts?.priority ?? "background";
  if (activeAbort) {
    if (priority === "foreground" && snapshot.priority !== "foreground") patchSnapshot({ priority: "foreground" });
    return;
  }
  if (!getDianjiAutoDownloadEnabled()) {
    void refreshDianjiOfflineSnapshot();
    return;
  }
  if (snapshot.jobState === "paused" && snapshot.pauseReason === "user" && priority === "background") return;

  const gate = getBackgroundNetworkGate();
  if (!gate.ok) {
    void refreshDianjiOfflineSnapshot().then((st) => {
      if (!st.fullLibraryReady) {
        patchSnapshot({ jobState: "paused", pauseReason: gate.reason, trigger: "auto", priority });
      }
    });
    return;
  }

  clearQueuedTimer();
  const delayMs = priority === "foreground" ? 180 : 1600;
  patchSnapshot({ priority, ...(snapshot.jobState === "idle" ? { jobState: "queued", trigger: "auto" } : {}) });

  queuedTimer = window.setTimeout(() => {
    queuedTimer = null;
    void (async () => {
      if (activeAbort || !getDianjiAutoDownloadEnabled()) return;
      const status = await refreshDianjiOfflineSnapshot();
      const bundled = getBundledDianjiAssets();
      const shouldCheckRemote = opts?.forceCheckUpdate || Date.now() - lastUpdateCheckAt >= UPDATE_CHECK_COOLDOWN_MS;

      if (!status.fullLibraryReady) {
        let target = bundled;
        if (shouldCheckRemote) {
          lastUpdateCheckAt = Date.now();
          target = (await fetchRemoteDianjiAssets()) ?? bundled;
        }
        await runDownloadJob({ trigger: "auto", priority, assets: target });
        return;
      }
      if (bundled && isDianjiCacheOutdated(bundled)) {
        await runDownloadJob({ trigger: "update", priority, assets: bundled });
        return;
      }
      if (shouldCheckRemote) {
        await checkAndApplyDianjiUpdate({ silent: true, priority });
      } else if (snapshot.jobState === "queued") {
        patchSnapshot({ jobState: "idle", trigger: null });
      }
    })();
  }, delayMs);
}

export function startManualDianjiDownload(forceRefresh = false): Promise<DianjiOfflineStatus | null> {
  ensureNetworkListeners();
  return runDownloadJob({
    trigger: "manual",
    priority: "foreground",
    assets: pendingRemoteAssets ?? getBundledDianjiAssets(),
    forceRefresh,
  });
}

export function pauseDianjiDownload(): void {
  clearQueuedTimer();
  activeAbort?.abort();
  activeAbort = null;
  patchSnapshot({ jobState: "paused", pauseReason: "user", progress: null });
}

export function resumeDianjiDownload(): Promise<DianjiOfflineStatus | null> {
  return startManualDianjiDownload(false);
}

export function toggleDianjiAutoDownload(enabled: boolean): void {
  setDianjiAutoDownloadEnabled(enabled);
  patchSnapshot({ autoEnabled: enabled });
  if (!enabled) {
    if (snapshot.trigger !== "manual" && (snapshot.jobState === "downloading" || snapshot.jobState === "queued")) {
      clearQueuedTimer();
      activeAbort?.abort();
      activeAbort = null;
      patchSnapshot({ jobState: "idle", trigger: null, progress: null, pauseReason: "" });
    }
  } else {
    patchSnapshot({ pauseReason: "" });
    scheduleDianjiBackgroundSync({ priority: "foreground" });
  }
}

export async function verifyAndRepairDianjiCache(): Promise<DianjiVerifyReport> {
  patchSnapshot({ jobState: "verifying", error: "", lastUpdateNotice: "" });
  try {
    const report = await verifyDianjiOfflineIntegrity(pendingRemoteAssets ?? getBundledDianjiAssets());
    const status = await refreshDianjiOfflineSnapshot();
    patchSnapshot({ jobState: "idle", verifyReport: report, status });
    if (report.corruptedFiles > 0) emitDianjiWorkerReset();
    return report;
  } catch {
    patchSnapshot({ jobState: "error", error: "完整性校验未完成，请稍后重试" });
    return { validFiles: 0, missingFiles: 0, corruptedFiles: 0, totalFiles: 0, bytes: 0 };
  }
}

export async function clearManagedDianjiOfflineCache(includeReadCache = false): Promise<DianjiOfflineStatus> {
  clearQueuedTimer();
  activeAbort?.abort();
  activeAbort = null;
  const next = await clearDianjiOfflineLibrary(includeReadCache);
  emitDianjiWorkerReset();
  patchSnapshot({
    jobState: "idle",
    trigger: null,
    progress: null,
    error: "",
    pauseReason: "user",
    verifyReport: null,
    lastUpdateNotice: "",
    status: next,
  });
  return next;
}

export function __resetDianjiOfflineManagerForTests(): void {
  clearQueuedTimer();
  activeAbort?.abort();
  activeAbort = null;
  lastUpdateCheckAt = 0;
  pendingRemoteAssets = null;
  snapshot = createInitialSnapshot();
  notify();
}
