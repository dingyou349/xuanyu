/**
 * 外观模式（浅色 / 深色 / 跟随系统）——与原生 iOS 27 一致。
 * 底层仍通过 ThemeId (`paper` | `ink`) 驱动 data-theme，确保既有组件与测试契约无缝复用。
 * `SNOW_COLORS` 保持与 shared/design/tokens.ts `PAPER_SNOW_COLORS` 24 键严格同源。
 */
import { APP_THEMES, type ThemeId } from "../design/tokens";
import { syncThemeColorBase } from "../design/themeColor";

export type PaperTone = "xuan" | "snow";
export type AppearanceMode = "light" | "dark" | "system";

const PAPER_TONE_STORAGE_KEY = "xuanyu.paper.tone";
const APPEARANCE_MODE_STORAGE_KEY = "xuanyu.appearance.mode";
const APPEARANCE_MODE_EVENT = "xuanyu:appearance-mode-updated";

export interface AppearanceOptionDefinition {
  mode: AppearanceMode;
  id: AppearanceMode;
  label: string;
  desc: string;
  title: string;
}

export const APPEARANCE_OPTIONS: readonly AppearanceOptionDefinition[] = [
  { mode: "light", id: "light", label: "浅色", desc: "明亮中性浅底", title: "浅色外观（明亮中性浅底）" },
  { mode: "dark", id: "dark", label: "深色", desc: "纯净深黑暗底", title: "深色外观（纯净深黑底色）" },
  { mode: "system", id: "system", label: "跟随系统", desc: "自动随设备切换", title: "跟随系统明暗外观自动切换" },
];

export const APPEARANCE_LABELS: Record<AppearanceMode, string> = {
  light: "浅色",
  dark: "深色",
  system: "跟随系统",
};

/** 浅色别名色板：与 shared/design/tokens.ts 的 PAPER_SNOW_COLORS 严格同源（供 gen-tokens.test.mjs 校验）。 */
const SNOW_COLORS: typeof APP_THEMES.paper.colors = {
  bg: "#F2F2F7",
  bgDeep: "#E5E5EA",
  surface: "#FAFAFC",
  surfaceRaised: "#FFFFFF",
  surfaceSunken: "#ECECF0",
  surfaceSubtle: "#F7F7FA",
  border: "rgba(60, 60, 67, 0.14)",
  borderStrong: "rgba(60, 60, 67, 0.24)",
  text: "#000000",
  textSecondary: "#48484A",
  textMuted: "#58585C",
  accent: "#A64625",
  accentFill: "#B85332",
  accentContrast: "#FFFFFF",
  accentSoft: "#FAEDE7",
  accentDeep: "#6E2C15",
  accentInk: "#FFF2EC",
  seal: "#C41E16",
  gold: "#7A5200",
  info: "#005EC4",
  success: "#146C2E",
  warning: "#854900",
  danger: "#C41C24",
  focus: "#B85332",
};

export function normalizeAppearanceMode(value?: string | null): AppearanceMode {
  if (value === "light" || value === "paper" || value === "xuan" || value === "snow") return "light";
  if (value === "dark" || value === "ink") return "dark";
  return "system";
}

export function systemPrefersDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

export function resolveThemeForAppearance(mode: AppearanceMode): ThemeId {
  if (mode === "dark") return "ink";
  if (mode === "light") return "paper";
  return systemPrefersDark() ? "ink" : "paper";
}

export function readAppearanceMode(): AppearanceMode {
  if (typeof window === "undefined") return "system";
  try {
    const queryTheme = new URLSearchParams(window.location.search).get("theme");
    if (queryTheme) return normalizeAppearanceMode(queryTheme);
    const stored = window.localStorage.getItem(APPEARANCE_MODE_STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") return stored;
  } catch {
    /* 隐私模式：回退跟随系统 */
  }
  return "system";
}

export function saveAppearanceMode(mode: AppearanceMode): AppearanceMode {
  const normalized = normalizeAppearanceMode(mode);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(APPEARANCE_MODE_STORAGE_KEY, normalized);
    } catch {
      /* 隐私模式 / 配额：内存态仍生效 */
    }
    window.dispatchEvent(new CustomEvent<AppearanceMode>(APPEARANCE_MODE_EVENT, { detail: normalized }));
  }
  return normalized;
}

export function subscribeAppearanceMode(listener: (mode: AppearanceMode) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onEvent = (ev: Event) => {
    const detail = (ev as CustomEvent<AppearanceMode>).detail;
    listener(normalizeAppearanceMode(detail));
  };
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === APPEARANCE_MODE_STORAGE_KEY) listener(readAppearanceMode());
  };
  window.addEventListener(APPEARANCE_MODE_EVENT, onEvent);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(APPEARANCE_MODE_EVENT, onEvent);
    window.removeEventListener("storage", onStorage);
  };
}

export function getPaperToneColors(_tone?: PaperTone): typeof SNOW_COLORS {
  return SNOW_COLORS;
}

export function readPaperTone(): PaperTone {
  return "xuan";
}

export function savePaperTone(_tone: PaperTone): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PAPER_TONE_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function applyPaperTone(
  theme: string | null | undefined,
  _tone: PaperTone = "xuan",
  root?: HTMLElement | null,
): void {
  if (typeof document === "undefined") return;
  const target = root ?? document.documentElement;
  if (!target) return;
  target.removeAttribute("data-xuanyu-tone");
  if (!root || root === document.documentElement) {
    syncThemeColorBase(theme === "paper" ? APP_THEMES.paper.colors.bg : APP_THEMES.ink.colors.bg);
  }
}

/** 保持兼容导出：iOS 27 下全站统一纯色中性画布。 */
export type SurfaceMood = "seasonal" | "studio";

export function surfaceMoodForPage(_page: string): SurfaceMood {
  return "studio";
}

export function applySurfaceMood(page: string, root?: HTMLElement | null): SurfaceMood {
  const mood = surfaceMoodForPage(page);
  if (typeof document !== "undefined") {
    (root ?? document.documentElement)?.setAttribute("data-surface-mood", mood);
  }
  return mood;
}
