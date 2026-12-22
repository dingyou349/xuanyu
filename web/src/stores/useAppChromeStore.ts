import { create } from "zustand";
import { DEFAULT_SHORTCUT_KINDS } from "../ModuleForm";

function readInitialSidebarCollapsed(): boolean {
  try {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("sidebar") === "collapsed") return true;
      if (params.get("sidebar") === "expanded") return false;
      return localStorage.getItem("xuanyu.sidebar.collapsed") === "true";
    }
  } catch {
    /* ignore */
  }
  return false;
}

function readInitialCustomShortcuts(): string[] {
  try {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("xuanyu.custom_shortcuts");
      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed)) return parsed.map(String);
      }
    }
  } catch {
    /* ignore */
  }
  return DEFAULT_SHORTCUT_KINDS;
}

export interface AppChromeState {
  notice: string;
  sidebarCollapsed: boolean;
  customShortcuts: string[];
  setNotice: (next: string | ((prev: string) => string)) => void;
  clearNotice: () => void;
  toggleSidebar: () => void;
  toggleCustomShortcut: (shortcutKey: string) => void;
  syncFromStorage: () => void;
}

/**
 * 全站轻量壳层原子切片（Zustand）。
 * 将高频瞬态（notice 提示、侧栏折叠、快捷方式）从 App.tsx 单体状态中剥离，
 * 避免一次 Toast 通知或局部壳层切换触发 AppWorkbenchStage / AppSecondaryPages 全树重渲染。
 */
export const useAppChromeStore = create<AppChromeState>((set, get) => ({
  notice: "",
  sidebarCollapsed: readInitialSidebarCollapsed(),
  customShortcuts: readInitialCustomShortcuts(),

  setNotice: (next) =>
    set((state) => ({
      notice: typeof next === "function" ? next(state.notice) : next,
    })),

  clearNotice: () => {
    if (get().notice !== "") set({ notice: "" });
  },

  toggleSidebar: () =>
    set((state) => {
      const next = !state.sidebarCollapsed;
      try {
        localStorage.setItem("xuanyu.sidebar.collapsed", String(next));
      } catch {
        /* ignore */
      }
      return { sidebarCollapsed: next };
    }),

  toggleCustomShortcut: (shortcutKey) =>
    set((state) => {
      const next = state.customShortcuts.includes(shortcutKey)
        ? state.customShortcuts.filter((item) => item !== shortcutKey)
        : [...state.customShortcuts, shortcutKey];
      try {
        localStorage.setItem("xuanyu.custom_shortcuts", JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return { customShortcuts: next };
    }),

  syncFromStorage: () =>
    set({
      sidebarCollapsed: readInitialSidebarCollapsed(),
      customShortcuts: readInitialCustomShortcuts(),
    }),
}));

export const dispatchAppNotice = (next: string | ((prev: string) => string)) => {
  useAppChromeStore.getState().setNotice(next);
};
