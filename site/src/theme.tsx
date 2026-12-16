import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { THEME_STORAGE_KEY } from "./config";

export type ThemeMode = "ink" | "paper" | "snow";
export type ResolvedTheme = "ink" | "paper";

interface ThemeContextValue {
  mode: ThemeMode;
  resolved: ResolvedTheme;
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isThemeMode(value: string | null): value is ThemeMode {
  return value === "ink" || value === "paper" || value === "snow";
}

const WEB_THEME_STORAGE_KEY = "xuanyu-theme";
const WEB_PAPER_TONE_STORAGE_KEY = "xuanyu.paper.tone";
const THEME_COLOR_BY_MODE: Record<ThemeMode, string> = {
  ink: "#0B0A09",
  paper: "#F6F1E7",
  snow: "#F3F4F7",
};

function readUnifiedThemeMode(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemeMode(saved)) return saved;
    const webTheme = window.localStorage.getItem(WEB_THEME_STORAGE_KEY);
    const webTone = window.localStorage.getItem(WEB_PAPER_TONE_STORAGE_KEY);
    if (webTheme === "paper" || webTheme === "suxue" || webTheme === "moonlit") {
      return webTone === "snow" ? "snow" : "paper";
    }
    if (webTheme === "ink") return "ink";
  } catch {
    /* Fall back to default ink theme when storage is unavailable. */
  }
  return "ink";
}

function applyThemeMode(mode: ThemeMode) {
  const root = document.documentElement;
  const scheme = mode === "ink" ? "dark" : "light";
  root.setAttribute("data-theme", mode === "ink" ? "ink" : "paper");
  root.setAttribute("data-tone", scheme);
  if (mode === "snow") {
    root.setAttribute("data-xuanyu-tone", "snow");
  } else if (mode === "paper") {
    root.setAttribute("data-xuanyu-tone", "xuan");
  } else {
    root.removeAttribute("data-xuanyu-tone");
  }
  root.style.colorScheme = scheme;
  const colorSchemeMeta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (colorSchemeMeta) colorSchemeMeta.setAttribute("content", scheme);
  const themeColorMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeColorMeta) themeColorMeta.setAttribute("content", THEME_COLOR_BY_MODE[mode]);
  for (const link of document.querySelectorAll<HTMLLinkElement>("link[data-xuanyu-icon-scheme]")) {
    const match = link.getAttribute("data-xuanyu-icon-scheme") === scheme;
    link.setAttribute("media", match ? "all" : "not all");
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    window.localStorage.setItem(WEB_THEME_STORAGE_KEY, mode === "ink" ? "ink" : "paper");
    if (mode !== "ink") {
      window.localStorage.setItem(WEB_PAPER_TONE_STORAGE_KEY, mode === "snow" ? "snow" : "xuan");
    }
  } catch {
    /* Visual state still applies when storage is blocked. */
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  // 默认呈现松墨（ink），并与 /app/ 工作台共享 松墨 / 宣纸 / 素白 三主题持久化状态。
  const [mode, setModeState] = useState<ThemeMode>("ink");

  useEffect(() => {
    const initial = readUnifiedThemeMode();
    setModeState(initial);
    applyThemeMode(initial);

    const onStorage = (event: StorageEvent) => {
      if (
        event.key === THEME_STORAGE_KEY ||
        event.key === WEB_THEME_STORAGE_KEY ||
        event.key === WEB_PAPER_TONE_STORAGE_KEY
      ) {
        const next = readUnifiedThemeMode();
        setModeState(next);
        applyThemeMode(next);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const resolved: ResolvedTheme = mode === "ink" ? "ink" : "paper";

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      resolved,
      setMode: (next) => {
        setModeState(next);
        applyThemeMode(next);
      },
    }),
    [mode, resolved],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeMode(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useThemeMode must be used inside ThemeProvider");
  return context;
}
