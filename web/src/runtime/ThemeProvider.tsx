import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { applyAppTheme } from "../design/theme";
import { normalizeThemeId, type ThemeId } from "../design/tokens";
import { triggerHaptic } from "../platform/tauriBridge";

const THEME_STORAGE_KEY = "horosa-theme";

export interface ThemeContextValue {
  theme: ThemeId;
  setTheme: (theme: string | null | undefined) => void;
  toggleTheme: () => void;
}

export interface ThemeProviderProps {
  children: ReactNode;
  /** Overrides the persisted theme on first render (used by App/tests). */
  initial?: string | null;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredTheme(): ThemeId {
  try {
    return normalizeThemeId(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "ink";
  }
}

function persistTheme(theme: ThemeId) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* storage unavailable (private mode / native sandbox) */
  }
}

export function ThemeProvider({ children, initial }: ThemeProviderProps) {
  const [theme, setThemeState] = useState<ThemeId>(() =>
    normalizeThemeId(initial !== undefined ? initial : readStoredTheme()),
  );

  useEffect(() => {
    if (typeof document !== "undefined") applyAppTheme(theme);
    persistTheme(theme);
  }, [theme]);

  const setTheme = useCallback((next: string | null | undefined) => {
    const normalized = normalizeThemeId(next);
    triggerHaptic("selection");
    setThemeState(normalized);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((current) => {
      const next: ThemeId = current === "ink" ? "paper" : "ink";
      if (typeof document !== "undefined") {
        /* apply immediately so the toggle feels synchronous */
        applyAppTheme(next);
      }
      persistTheme(next);
      return next;
    });
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, setTheme, toggleTheme }),
    [theme, setTheme, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme must be used inside ThemeProvider");
  return value;
}
