import { bridgeCall, hasNative } from "../bridge";
import { invokeRustBackend, isMobileDevice, isTauriRuntime } from "./tauriWindowBridge";

export type UpdateSourceMode = "auto" | "mirror" | "github" | "custom";

export interface ClientUpdatePreferences {
  autoCheck: boolean;
  sourceMode: UpdateSourceMode;
  customFeedUrl: string;
  lastCheckedAt: string | null;
}

export interface ClientAvailableUpdate {
  version: string;
  publishedAt: string | null;
  releaseNotes: string;
  installerSizeBytes: number;
  fullSizeBytes: number;
  canUseDelta: boolean;
  deltaSizeBytes: number | null;
  savedBytes: number;
  savedPercent: number;
  feedUrl: string;
  stagedReady: boolean;
}

export interface ClientUpdateProgress {
  phase: string;
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  usingDelta: boolean;
  message: string;
}

export interface ClientUpdateState {
  supported: boolean;
  platform: "windows" | "android" | "web" | string;
  configured: boolean;
  installedViaNsis: boolean;
  currentVersion: string;
  phase: string;
  primaryFeedUrl: string;
  mirrorFeedUrls: string[];
  preferences: ClientUpdatePreferences;
  available: ClientAvailableUpdate | null;
  progress: ClientUpdateProgress | null;
  error: string | null;
}

export const OSS_RELEASES_PAGE_URL = "https://github.com/dingyou349/xuanyu/releases";

export function detectUpdaterRuntime(): "windows" | "android" | "web" {
  if (isTauriRuntime() && !isMobileDevice()) return "windows";
  if (hasNative()) return "android";
  return "web";
}

export function formatUpdateBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  const digits = idx >= 2 ? 1 : 0;
  return `${value.toFixed(digits)} ${units[idx]}`;
}

export function createWebFallbackUpdateState(appVersion = "0.3.0"): ClientUpdateState {
  return {
    supported: false,
    platform: "web",
    configured: false,
    installedViaNsis: false,
    currentVersion: appVersion,
    phase: "idle",
    primaryFeedUrl: "https://github.com/dingyou349/xuanyu/releases/latest/download/windows-x64-latest.json",
    mirrorFeedUrls: [],
    preferences: {
      autoCheck: true,
      sourceMode: "auto",
      customFeedUrl: "",
      lastCheckedAt: null,
    },
    available: null,
    progress: null,
    error: null,
  };
}

export async function fetchClientUpdateState(appVersion = "0.3.0"): Promise<ClientUpdateState> {
  const runtime = detectUpdaterRuntime();
  if (runtime === "windows") {
    return await invokeRustBackend<ClientUpdateState>("updater_get_state");
  }
  if (runtime === "android") {
    return (await bridgeCall("updaterGetState", {})) as ClientUpdateState;
  }
  return createWebFallbackUpdateState(appVersion);
}

export async function saveClientUpdatePreferences(
  patch: Partial<Pick<ClientUpdatePreferences, "autoCheck" | "sourceMode" | "customFeedUrl">>,
): Promise<ClientUpdateState> {
  const runtime = detectUpdaterRuntime();
  if (runtime === "windows") {
    return await invokeRustBackend<ClientUpdateState>("updater_set_preferences", {
      autoCheck: patch.autoCheck,
      sourceMode: patch.sourceMode,
      customFeedUrl: patch.customFeedUrl,
    });
  }
  if (runtime === "android") {
    return (await bridgeCall("updaterSetPreferences", patch)) as ClientUpdateState;
  }
  return createWebFallbackUpdateState();
}

export async function checkClientUpdateNow(): Promise<ClientUpdateState> {
  const runtime = detectUpdaterRuntime();
  if (runtime === "windows") {
    return await invokeRustBackend<ClientUpdateState>("updater_check_now");
  }
  if (runtime === "android") {
    return (await bridgeCall("updaterCheckNow", {}, { timeoutMs: 45_000 })) as ClientUpdateState;
  }
  return createWebFallbackUpdateState();
}

export async function downloadClientUpdate(): Promise<ClientUpdateState> {
  const runtime = detectUpdaterRuntime();
  if (runtime === "windows") {
    return await invokeRustBackend<ClientUpdateState>("updater_download_and_stage");
  }
  if (runtime === "android") {
    return (await bridgeCall("updaterDownloadAndStage", {}, { timeoutMs: 10 * 60_000 })) as ClientUpdateState;
  }
  throw new Error("当前为网页端，无需手动下载客户端更新包。");
}

export async function installClientUpdate(): Promise<{ started: boolean }> {
  const runtime = detectUpdaterRuntime();
  if (runtime === "windows") {
    return await invokeRustBackend<{ started: boolean }>("updater_install_staged");
  }
  if (runtime === "android") {
    return (await bridgeCall("updaterInstallStaged", {})) as { started: boolean };
  }
  throw new Error("当前为网页端，不支持安装本地更新包。");
}

export async function subscribeClientUpdateProgress(
  onProgress: (progress: ClientUpdateProgress) => void,
): Promise<() => void> {
  const runtime = detectUpdaterRuntime();
  if (runtime === "windows") {
    try {
      const { listen } = await import("@tauri-apps/api/event");
      const unlisten = await listen<ClientUpdateProgress>("xuanyu:updater-progress", (event) => {
        if (event.payload) onProgress(event.payload);
      });
      return unlisten;
    } catch {
      return () => {};
    }
  }
  if (runtime === "android" && typeof window !== "undefined") {
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<ClientUpdateProgress>).detail;
      if (detail) onProgress(detail);
    };
    window.addEventListener("xuanyu:updater-progress", listener);
    return () => window.removeEventListener("xuanyu:updater-progress", listener);
  }
  return () => {};
}
