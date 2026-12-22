import { clearAgentChartCache } from "../ai/agent/chartResultCache";
import { resolveAppRootUrl } from "./appBaseUrl";
import { clearChartPersistentCache } from "./chartPersistentCache";
import { browserCalculationAssets, type BrowserAssetGroup, type BrowserCalculationAssets } from "./browserCalculationAssets";
import {
  inspectBrowserAssetCache,
  loadBrowserAssetGroup,
  planRemoteEngineUpdate,
  removeBrowserAssetCache,
  requestPersistentEngineStorage,
  verifyBrowserAssetCache,
  type BrowserAssetDownloadPlan,
  type BrowserAssetProgress,
  type BrowserCacheVerificationReport,
  type BrowserCalculationCacheSummary,
  type BrowserEngineUpdatePlan,
} from "./browserCalculationCache";
import { checkWebReleaseInfo, readWebRelease } from "./webRelease";

export interface BrowserDownloadProgress extends BrowserAssetProgress {
  key: string;
  group: BrowserAssetGroup;
  source: "calculation" | "settings";
}

export interface BrowserDownloadPrompt {
  key: string;
  group: BrowserAssetGroup;
  bytes: number;
  mode?: "full" | "delta";
  fullBytes?: number;
  savedBytes?: number;
}

export type BrowserEngineUpdateCheckResult =
  | BrowserEngineUpdatePlan
  | { kind: "unavailable"; reason: "unconfigured" | "offline" };

type PendingDownload = {
  prompt: BrowserDownloadPrompt;
  waiters: Set<(approved: boolean) => void>;
};

const active = new Map<string, BrowserDownloadProgress>();
const pending = new Map<string, PendingDownload>();
const listeners = new Set<() => void>();
let snapshot: readonly BrowserDownloadProgress[] = [];
let cacheWarning: string | null = null;

export function getBrowserDownloads(): readonly BrowserDownloadProgress[] {
  return snapshot;
}

export function getBrowserDownloadPrompt(): BrowserDownloadPrompt | null {
  return pending.values().next().value?.prompt ?? null;
}

export function getBrowserCacheWarning(): string | null {
  return cacheWarning;
}

export function reportBrowserCacheWarning(message: string | null): void {
  if (cacheWarning === message) return;
  cacheWarning = message;
  notifyBrowserDownloads();
}

export function subscribeBrowserDownloads(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function notifyBrowserDownloads(): void {
  for (const listener of listeners) listener();
}

export function browserDownloadPromptKey(group: BrowserAssetGroup, plan: BrowserAssetDownloadPlan): string {
  return `${group}:${plan.bytes}:${plan.files.join("\n")}`;
}

/** Undefined means the requesting calculation went away before a decision. */
export function requestBrowserDownloadConsent(
  group: BrowserAssetGroup,
  plan: BrowserAssetDownloadPlan,
  signal: AbortSignal,
): Promise<boolean | undefined> {
  if (signal.aborted) return Promise.resolve(undefined);
  const key = browserDownloadPromptKey(group, plan);
  const existing = pending.get(key);
  const prompt: BrowserDownloadPrompt = {
    key,
    group,
    bytes: plan.bytes,
    ...(plan.mode ? { mode: plan.mode } : {}),
    ...(plan.fullBytes !== undefined ? { fullBytes: plan.fullBytes } : {}),
    ...(plan.savedBytes !== undefined ? { savedBytes: plan.savedBytes } : {}),
  };
  const entry: PendingDownload = existing ?? { prompt, waiters: new Set() };
  return new Promise(resolve => {
    const settle = (approved: boolean) => {
      signal.removeEventListener("abort", abort);
      resolve(approved);
    };
    const abort = () => {
      entry.waiters.delete(settle);
      if (!entry.waiters.size) {
        pending.delete(key);
        notifyBrowserDownloads();
      }
      resolve(undefined);
    };
    entry.waiters.add(settle);
    signal.addEventListener("abort", abort, { once: true });
    if (!existing) {
      pending.set(key, entry);
      notifyBrowserDownloads();
    }
  });
}

export function answerBrowserDownloadPrompt(prompt: BrowserDownloadPrompt, approved: boolean): void {
  const entry = pending.get(prompt.key);
  if (entry?.prompt !== prompt) return;
  const answered = approved ? [entry] : [...pending.values()].filter(item => item.prompt.group === prompt.group);
  for (const waiting of answered) {
    pending.delete(waiting.prompt.key);
    for (const settle of waiting.waiters) settle(approved);
  }
  notifyBrowserDownloads();
}

export function reportBrowserDownload(
  key: string,
  group: BrowserAssetGroup,
  source: BrowserDownloadProgress["source"],
  progress: BrowserAssetProgress | null,
): void {
  const previous = active.get(key);
  if (!progress && !previous) return;
  if (progress && previous?.group === group &&
      previous.received === progress.received && previous.total === progress.total) return;
  if (progress) active.set(key, { key, group, source, ...progress });
  else active.delete(key);
  snapshot = [...active.values()];
  notifyBrowserDownloads();
}

function resources() {
  if (!browserCalculationAssets) throw new Error("此网页未启用浏览器计算。");
  return { root: resolveAppRootUrl(), assets: browserCalculationAssets };
}

export async function inspectBrowserCalculationCache(): Promise<BrowserCalculationCacheSummary> {
  const { root, assets } = resources();
  return inspectBrowserAssetCache(root, assets);
}

export async function verifyBrowserCalculationCache(signal?: AbortSignal): Promise<BrowserCacheVerificationReport> {
  const { root, assets } = resources();
  const report = await verifyBrowserAssetCache(root, assets, { signal });
  if (report.corruptedFiles === 0) {
    reportBrowserCacheWarning(null);
  }
  return report;
}

export async function requestEnginePersistentStorage(): Promise<boolean> {
  return requestPersistentEngineStorage();
}

export async function checkBrowserEngineUpdate(signal?: AbortSignal): Promise<BrowserEngineUpdateCheckResult> {
  if (!browserCalculationAssets || typeof document === "undefined") {
    return { kind: "unavailable", reason: "unconfigured" };
  }
  const root = new URL(resolveAppRootUrl());
  const localVersion = readWebRelease(document);
  if (!localVersion) {
    return { kind: "unavailable", reason: "unconfigured" };
  }
  const controller = new AbortController();
  const timeout = typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(8_000) : undefined;
  const effectiveSignal = signal && timeout && typeof AbortSignal.any === "function"
    ? AbortSignal.any([signal, timeout, controller.signal])
    : signal ?? timeout ?? controller.signal;
  try {
    const remote = await checkWebReleaseInfo(root, effectiveSignal);
    if (!remote) return { kind: "unavailable", reason: "offline" };
    return await planRemoteEngineUpdate(root.href, browserCalculationAssets, remote.version, remote.engine, localVersion);
  } catch {
    return { kind: "unavailable", reason: "offline" };
  }
}

export async function prepareBrowserEngineUpdate(
  remoteAssets: BrowserCalculationAssets,
  signal?: AbortSignal,
): Promise<void> {
  const root = resolveAppRootUrl();
  const key = "settings:core";
  try {
    await loadBrowserAssetGroup(root, remoteAssets, "core", {
      authorizeDownload: "user-requested",
      signal,
      progress: progress => reportBrowserDownload(key, "core", "settings", progress),
      onPersistWarning: message => reportBrowserCacheWarning(message),
    });
    const summary = await inspectBrowserAssetCache(root, remoteAssets);
    if (!summary.available || summary.core.cachedFiles < summary.core.totalFiles) {
      throw new Error("部分新版引擎文件未能保存，请检查浏览器存储空间后重试。");
    }
    reportBrowserCacheWarning(null);
  } finally {
    reportBrowserDownload(key, "core", "settings", null);
  }
}

export async function downloadBrowserCalculationCache(group: BrowserAssetGroup, signal?: AbortSignal): Promise<void> {
  const { root, assets } = resources();
  const key = `settings:${group}`;
  try {
    await loadBrowserAssetGroup(root, assets, group, {
      authorizeDownload: "user-requested",
      signal,
      progress: progress => reportBrowserDownload(key, group, "settings", progress),
      onPersistWarning: message => reportBrowserCacheWarning(message),
    });
    const summary = await inspectBrowserAssetCache(root, assets);
    const status = summary[group];
    if (!summary.available || status.cachedFiles < status.totalFiles) {
      throw new Error("部分文件未能保存。请检查浏览器的剩余空间后继续下载。");
    }
    reportBrowserCacheWarning(null);
  } finally {
    reportBrowserDownload(key, group, "settings", null);
  }
}

export async function removeBrowserCalculationCache(group: BrowserAssetGroup | "obsolete"): Promise<void> {
  const { root, assets } = resources();
  reportBrowserCacheWarning(null);
  clearAgentChartCache();
  await Promise.all([
    removeBrowserAssetCache(root, assets, group),
    clearChartPersistentCache(),
  ]);
}
