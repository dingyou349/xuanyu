import { browserCalculationAssets, type BrowserAssetGroup } from "./browserCalculationAssets";
import {
  inspectBrowserAssetCache,
  loadBrowserAssetGroup,
  removeBrowserAssetCache,
  type BrowserAssetDownloadPlan,
  type BrowserAssetProgress,
  type BrowserCalculationCacheSummary,
} from "./browserCalculationCache";

export interface BrowserDownloadProgress extends BrowserAssetProgress {
  key: string;
  group: BrowserAssetGroup;
  source: "calculation" | "settings";
}

export interface BrowserDownloadPrompt {
  key: string;
  group: BrowserAssetGroup;
  bytes: number;
}

type PendingDownload = {
  prompt: BrowserDownloadPrompt;
  waiters: Set<(approved: boolean) => void>;
};

const active = new Map<string, BrowserDownloadProgress>();
const pending = new Map<string, PendingDownload>();
const listeners = new Set<() => void>();
let snapshot: readonly BrowserDownloadProgress[] = [];

export function getBrowserDownloads(): readonly BrowserDownloadProgress[] {
  return snapshot;
}

export function getBrowserDownloadPrompt(): BrowserDownloadPrompt | null {
  return pending.values().next().value?.prompt ?? null;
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
  const entry: PendingDownload = existing ?? { prompt: { key, group, bytes: plan.bytes }, waiters: new Set() };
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
  return { root: new URL(".", document.baseURI).href, assets: browserCalculationAssets };
}

export async function inspectBrowserCalculationCache(): Promise<BrowserCalculationCacheSummary> {
  const { root, assets } = resources();
  return inspectBrowserAssetCache(root, assets);
}

export async function downloadBrowserCalculationCache(group: BrowserAssetGroup, signal?: AbortSignal): Promise<void> {
  const { root, assets } = resources();
  const key = `settings:${group}`;
  try {
    await loadBrowserAssetGroup(root, assets, group, {
      authorizeDownload: "user-requested",
      signal,
      progress: progress => reportBrowserDownload(key, group, "settings", progress),
    });
    const summary = await inspectBrowserAssetCache(root, assets);
    const status = summary[group];
    if (!summary.available || status.cachedFiles < status.totalFiles) {
      throw new Error("部分文件未能保存。请检查浏览器的剩余空间后继续下载。");
    }
  } finally {
    reportBrowserDownload(key, group, "settings", null);
  }
}

export async function removeBrowserCalculationCache(group: BrowserAssetGroup | "obsolete"): Promise<void> {
  const { root, assets } = resources();
  return removeBrowserAssetCache(root, assets, group);
}
