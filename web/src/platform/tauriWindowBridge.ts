/**
 * Xuanyu Tauri 2 Window / Device / Core IPC Primitives
 * Split from tauriBridge.ts (zero explicit any).
 */
import { apiFetch } from "./apiTransport";
import { wakeLocalBackend } from "./localBackendStatus";
import { SCRIPT_APPLIED_EVENT, toDisplayScript } from "../locale/scriptMode.js";

export type PlatformType = "ios" | "android" | "harmony" | "windows" | "macos" | "linux" | "web";
export type HapticStyle = "selection" | "light" | "medium" | "heavy";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__ || window.__TAURI__);
}

async function shouldWakeLocalBackend(response: Response): Promise<boolean> {
  if (response.status !== 502 && response.status !== 503) return false;
  const contentType = response.headers?.get?.("content-type") || "";
  if (!contentType.includes("application/json")) return true;
  try {
    const data = (await response.clone().json()) as { code?: unknown } | null;
    return data?.code === "LOCAL_BACKEND_UNAVAILABLE" || data?.code === "BACKEND_UNAVAILABLE";
  } catch {
    return true;
  }
}

export async function apiFetchWithLocalWake(path: string, init: RequestInit): Promise<Response> {
  const signal = init.signal ?? undefined;
  let response: Response;
  try {
    response = await apiFetch(path, init);
  } catch (error) {
    if (signal?.aborted) throw error;
    if ((await wakeLocalBackend(signal)) === "ready") {
      return await apiFetch(path, init);
    }
    throw error;
  }
  if (!response.ok && await shouldWakeLocalBackend(response)) {
    if ((await wakeLocalBackend(signal)) === "ready") {
      return await apiFetch(path, init);
    }
  }
  return response;
}

export function isMobileDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const userAgent = navigator.userAgent.toLowerCase();
  return /iphone|ipad|ipod|android|mobile|harmony/i.test(userAgent);
}

export function getPlatform(): PlatformType {
  if (typeof navigator === "undefined") return "web";
  const userAgent = navigator.userAgent.toLowerCase();

  if (/iphone|ipad|ipod/i.test(userAgent)) return "ios";
  if (/android/i.test(userAgent)) return "android";
  // HarmonyOS NEXT 壳的 ArkWeb UA 含 OpenHarmony / ArkWeb，须早于 linux 判定（其 UA 也带 Linux 片段）。
  if (/harmony|arkweb/i.test(userAgent)) return "harmony";
  if (/win/i.test(userAgent)) return "windows";
  if (/mac/i.test(userAgent)) return "macos";
  if (/linux/i.test(userAgent)) return "linux";
  return "web";
}

/**
 * Triggers physical haptic feedback (iOS Taptic Engine / Android Vibrator / Web Vibration API).
 */
export function triggerHaptic(style: HapticStyle = "selection"): void {
  try {
    if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;

    switch (style) {
      case "selection":
        navigator.vibrate(8);
        break;
      case "light":
        navigator.vibrate(12);
        break;
      case "medium":
        navigator.vibrate([16, 20, 16]);
        break;
      case "heavy":
        navigator.vibrate([30, 40, 30]);
        break;
      default:
        navigator.vibrate(8);
    }
  } catch {
    // Graceful fallback on non-haptic environments
  }
}

let lastRawWindowTitle = "";
let titleSyncBound = false;

async function applyResolvedWindowTitle(rawTitle: string): Promise<void> {
  const displayTitle = toDisplayScript(rawTitle);
  if (typeof document !== "undefined") {
    document.title = displayTitle;
  }
  if (!isTauriRuntime()) return;

  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const appWindow = getCurrentWindow();
    await appWindow.setTitle(displayTitle);
  } catch {
    // Fallback quietly if window API is not available
  }
}

/** Safely updates application / window title and keeps it synced across 简体 / 繁體 / English switches. */
export async function setWindowTitle(title: string): Promise<void> {
  lastRawWindowTitle = title;
  if (!titleSyncBound && typeof window !== "undefined") {
    titleSyncBound = true;
    window.addEventListener(SCRIPT_APPLIED_EVENT, () => {
      if (lastRawWindowTitle) void applyResolvedWindowTitle(lastRawWindowTitle);
    });
  }
  await applyResolvedWindowTitle(title);
}

/** Safely minimizes the window in desktop Tauri environment. */
export async function minimizeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().minimize();
  } catch {}
}

/** Safely toggles maximize/restore in desktop Tauri environment. */
export async function toggleMaximizeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().toggleMaximize();
  } catch {}
}

/** Safely closes the window in desktop Tauri environment. */
export async function closeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().close();
  } catch {}
}

/** Safely opens an external link in system browser across Tauri, Web, and WebView. */
export async function openExternalUrl(url: string): Promise<boolean> {
  if (typeof window === "undefined") return false;

  if (isTauriRuntime()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      try {
        await invoke("plugin:opener|open_url", { url });
        return true;
      } catch {
        try {
          await invoke("plugin:shell|open", { path: url });
          return true;
        } catch {}
      }
    } catch {}
  }

  try {
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {}

  try {
    const win = window.open(url, "_blank", "noopener,noreferrer");
    if (win) return true;
  } catch {}

  try {
    window.location.href = url;
    return true;
  } catch {}

  return false;
}

/** Copies text safely to clipboard with fallback for non-secure / restricted environments. */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
  }

  try {
    const textArea = document.createElement("textarea");
    textArea.value = text;
    textArea.style.position = "fixed";
    textArea.style.left = "-9999px";
    textArea.style.top = "-9999px";
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    const successful = document.execCommand("copy");
    document.body.removeChild(textArea);
    return successful;
  } catch {
    return false;
  }
}

/** Tauri command rejections can be bare Rust String values, not Error objects. */
export function normalizeNativeInvocationError(reason: unknown, command: string): Error {
  if (reason instanceof Error) return reason;
  if (typeof reason === "string" && reason.trim()) return new Error(reason.trim());
  if (reason && typeof reason === "object") {
    const value = reason as { message?: unknown; error?: unknown };
    for (const candidate of [value.message, value.error]) {
      if (typeof candidate === "string" && candidate.trim()) return new Error(candidate.trim());
    }
  }
  console.error("[TauriBridge] 原生调用失败:", command, reason);
  return new Error("本机排盘引擎暂未响应，请稍后重试");
}

/** Safely invokes a Tauri 2 Rust command with error handling. */
export async function invokeRustBackend<T = unknown>(
  cmd: string,
  args?: Record<string, unknown>,
): Promise<T> {
  if (!isTauriRuntime()) {
    console.error("[TauriBridge] Not running under Tauri environment:", cmd);
    throw new Error("当前环境暂不支持桌面端本地直连");
  }
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<T>(cmd, args);
  } catch (reason) {
    throw normalizeNativeInvocationError(reason, cmd);
  }
}

/** Checks whether native Rust backend is running and responsive. */
export async function isRustBackendAvailable(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  try {
    const res = await invokeRustBackend<{ engine?: unknown } | null>("get_backend_info");
    return Boolean(res && res.engine === "tauri-rust-native");
  } catch {
    return false;
  }
}
