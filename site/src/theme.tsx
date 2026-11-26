import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { THEME_STORAGE_KEY } from "./config";

export type ThemeMode = "system" | "ink" | "paper";

interface ThemeContextValue {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isThemeMode(value: string | null): value is ThemeMode {
  return value === "system" || value === "ink" || value === "paper";
}

export function applyThemeMode(mode: ThemeMode) {
  const root = document.documentElement;
  if (mode === "ink" || mode === "paper") {
    const scheme = mode === "ink" ? "dark" : "light";
    root.setAttribute("data-theme", mode);
    root.style.colorScheme = scheme;
    for (const link of document.querySelectorAll<HTMLLinkElement>("link[data-horosa-icon-scheme]")) {
      const match = link.getAttribute("data-horosa-icon-scheme") === scheme;
      link.setAttribute("media", match ? "all" : "not all");
    }
  } else {
    root.removeAttribute("data-theme");
    root.style.removeProperty("color-scheme");
    for (const link of document.querySelectorAll<HTMLLinkElement>("link[data-horosa-icon-scheme]")) {
      const scheme = link.getAttribute("data-horosa-icon-scheme");
      link.setAttribute("media", scheme === "light" ? "(prefers-color-scheme: light)" : "(prefers-color-scheme: dark)");
    }
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    /* The visual state still applies when storage is blocked. */
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>("system");

  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    } catch {
      saved = null;
    }
    if (isThemeMode(saved)) {
      setModeState(saved);
      applyThemeMode(saved);
    } else {
      setModeState("system");
    }

    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY && isThemeMode(event.newValue)) {
        setModeState(event.newValue);
        applyThemeMode(event.newValue);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      setMode: (next) => {
        setModeState(next);
        applyThemeMode(next);
      },
    }),
    [mode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeMode(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useThemeMode must be used inside ThemeProvider");
  return context;
}
