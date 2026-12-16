import { useEffect, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { getSession, getSessionGeneration, publicApi, refreshAccountProfile } from "../api";
import { startSessionKeepalive } from "../auth/sessionKeepalive";
import { CLIENT_STANDALONE_MODULES, DEFAULT_SHORTCUT_KINDS } from "../ModuleForm";
import { COMPLETE_MODULE_DIRECTORY } from "../components/module-form/completeModuleDirectory";
import { shouldRestoreBoot } from "../archive/bootRestore";
import { hydrateProfilesFromBackend } from "../profile/profileBackend";
import { isTauri, setWindowTitle } from "../platform/tauriBridge";
import { routeHash, type Route } from "../routes/appRoute";
import { TECHNIQUE_MENU } from "../design/techniqueMenu";
import {
  readDefaultStudioViewMode,
  readStudioViewMode,
  writeDefaultStudioViewMode,
  writeStudioViewMode,
  type StudioPreferenceKey,
} from "../hooks/useStudioPreferences";
import { applySurfaceMood, surfaceMoodForPage } from "../shell/appearance";
import type { SaveOperation } from "../archive/SavePanel";
import type { WorkbenchView } from "../routes/workbenchSession";
import type { Chart, ModuleDefinition, ResultProvenance, SavedCalculation, Session } from "../types";

const PAGE_TITLES: Record<string, string> = {
  chart: "排盘 · 玄语",
  direction: "星运 · 玄语",
  history: "命盘 · 玄语",
  ai: "问策 · 玄语",
  lidian: "历典 · 玄语",
  techniques: "排盘 · 玄语",
  member: "会员 · 玄语",
  profile: "个人中心 · 玄语",
  astrodata: "名人数据库 · 玄语",
  xuanshi: "中国玄学史 · 玄语",
  dianji: "典籍 · 玄语",
  verify: "验证 · 玄语",
  planetarium: "天文馆 · 玄语",
};

export function useAppShellPreferences() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        if (params.get("sidebar") === "collapsed") return true;
        if (params.get("sidebar") === "expanded") return false;
      }
      return localStorage.getItem("xuanyu.sidebar.collapsed") === "true";
    } catch {
      return false;
    }
  });

  const [customShortcuts, setCustomShortcuts] = useState<string[]>(() => {
    try {
      if (typeof window !== "undefined") {
        const stored = localStorage.getItem("xuanyu.custom_shortcuts");
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) return parsed;
        }
      }
    } catch {
      /* ignore */
    }
    return DEFAULT_SHORTCUT_KINDS;
  });

  const toggleCustomShortcut = (shortcutKey: string) => {
    const next = customShortcuts.includes(shortcutKey)
      ? customShortcuts.filter((item) => item !== shortcutKey)
      : [...customShortcuts, shortcutKey];
    setCustomShortcuts(next);
    try {
      localStorage.setItem("xuanyu.custom_shortcuts", JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("xuanyu.sidebar.collapsed", String(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  return {
    sidebarCollapsed,
    toggleSidebar,
    customShortcuts,
    toggleCustomShortcut,
  };
}

export interface AppShellEffectsDeps {
  page: string;
  pushStack: boolean;
  readyCount: number;
  generation: number;
  session: Session | null;
  route: MutableRefObject<Route>;
  views: MutableRefObject<Map<string, WorkbenchView>>;
  currentView: MutableRefObject<WorkbenchView | null>;
  pendingSave: MutableRefObject<{
    chart: SavedCalculation;
    provenance: ResultProvenance;
    directionSourceSignature?: string;
  } | null>;
  saveOperations: MutableRefObject<SaveOperation[]>;
  setChart: Dispatch<SetStateAction<Chart | null>>;
  setStep: Dispatch<SetStateAction<"input" | "result">>;
  setSaveChart: Dispatch<SetStateAction<SavedCalculation | null>>;
  setNotice: Dispatch<SetStateAction<string>>;
  updateGeneration: Dispatch<SetStateAction<number>>;
  updateSession: Dispatch<SetStateAction<Session | null>>;
  setPickerOpen: Dispatch<SetStateAction<boolean>>;
  setCommandPaletteOpen: Dispatch<SetStateAction<boolean>>;
  setAboutModalTab: Dispatch<SetStateAction<"about" | "legal">>;
  setShowAboutModal: Dispatch<SetStateAction<boolean>>;
  setModules: Dispatch<SetStateAction<ModuleDefinition[]>>;
  setCatalogNotice: Dispatch<SetStateAction<string>>;
}

export function useAppShellEffects(deps: AppShellEffectsDeps) {
  const {
    page,
    pushStack,
    readyCount,
    generation,
    session,
    route,
    views,
    currentView,
    pendingSave,
    saveOperations,
    setChart,
    setStep,
    setSaveChart,
    setNotice,
    updateGeneration,
    updateSession,
    setPickerOpen,
    setCommandPaletteOpen,
    setAboutModalTab,
    setShowAboutModal,
    setModules,
    setCatalogNotice,
  } = deps;

  useEffect(() => {
    document.documentElement.setAttribute("data-shell-stack", pushStack ? "push" : "root");
    return () => document.documentElement.removeAttribute("data-shell-stack");
  }, [pushStack]);

  useEffect(() => {
    document.documentElement.setAttribute("data-xy-page", page);
    return () => document.documentElement.removeAttribute("data-xy-page");
  }, [page]);

  const surfaceMood = surfaceMoodForPage(page);
  useEffect(() => {
    applySurfaceMood(surfaceMood);
  }, [surfaceMood]);

  useEffect(() => {
    setWindowTitle(PAGE_TITLES[page] || "玄语 · 观星识己");
  }, [page]);

  useEffect(() => {
    const isEditableElement = (target: HTMLElement | null): boolean => {
      if (!target) return false;
      const tag = target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
      if (target.isContentEditable) return true;
      return Boolean(target.closest?.('[contenteditable="true"], [contenteditable=""]'));
    };

    const navigateHash = (hash: string) => {
      const normalized = hash.startsWith("#") ? hash : `#${hash}`;
      if (location.hash !== normalized) {
        location.hash = normalized;
      } else {
        window.dispatchEvent(new PopStateEvent("popstate"));
      }
    };

    const studioForCurrentChart = (): StudioPreferenceKey | null => {
      const chartKind = currentView.current?.chart.kind ?? "";
      const menu = route.current.menu ?? "";
      if (menu === "direction") return null;
      if (chartKind === "astrology" || menu === "astrochart") return "astro";
      if (chartKind === "bazi" || menu === "bazi") return "bazi";
      if (chartKind === "ziwei" || menu === "ziwei") return "ziwei";
      if (chartKind === "qizhengkin" || menu === "guolao") return "qizheng";
      if (chartKind === "india" || chartKind === "vedic" || chartKind === "jyotish" || menu === "indiachart") return "vedic";
      if (chartKind === "liureng-gods" || chartKind === "liureng" || menu === "liureng") return "liuren";
      if (chartKind === "qimen" || menu === "dunjia") return "qimen";
      if (chartKind === "tarot" || menu === "tarot") return "tarot";
      return chartKind === "guazhan" || menu === "guazhan" ? "liuyao" : null;
    };

    const stepInWorkbench = (delta: -1 | 1): boolean => {
      const activeMenuId = route.current.menu;
      if (route.current.page === "chart" && activeMenuId) {
        const menu = TECHNIQUE_MENU.find((item) => item.id === activeMenuId);
        if (menu?.subtabs && menu.subtabs.length > 1) {
          const currentIdx = Math.max(
            0,
            menu.subtabs.findIndex((t) => t.id === route.current.subtab),
          );
          const nextIdx = (currentIdx + delta + menu.subtabs.length) % menu.subtabs.length;
          const nextSubtab = menu.subtabs[nextIdx];
          if (nextSubtab) {
            navigateHash(
              routeHash({
                ...route.current,
                subtab: nextSubtab.id,
              }),
            );
            return true;
          }
        }
      }

      const tablists = Array.from(
        document.querySelectorAll<HTMLElement>('#xy-main [role="tablist"]'),
      ).filter((el) => el.offsetParent !== null);
      for (const tablist of tablists) {
        const tabs = Array.from(
          tablist.querySelectorAll<HTMLElement>('[role="tab"]:not([disabled]):not([aria-disabled="true"])'),
        );
        if (tabs.length < 2) continue;
        const activeIdx = Math.max(
          0,
          tabs.findIndex((t) => t.getAttribute("aria-selected") === "true"),
        );
        const nextIdx = (activeIdx + delta + tabs.length) % tabs.length;
        tabs[nextIdx]?.click();
        return true;
      }

      window.dispatchEvent(new CustomEvent("xuanyu:step-navigation", { detail: { direction: delta } }));
      return false;
    };

    const onShortcut = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      const keyLower = typeof event.key === "string" ? event.key.toLowerCase() : "";
      const target = event.target as HTMLElement | null;

      // 1. Mod+K (Ctrl+K / Cmd+K): always intercept even inside AI textarea or inputs
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && keyLower === "k") {
        event.preventDefault();
        setPickerOpen(false);
        setCommandPaletteOpen((open) => !open);
        return;
      }

      // 2. Alt-based professional global shortcuts
      if (event.altKey && !event.ctrlKey && !event.metaKey) {
        const closeModals = () => { setPickerOpen(false); setCommandPaletteOpen(false); };
        const altNav: Record<string, string> = { "1": "#home", "3": "#lidian", "4": "#profile" };
        if (altNav[event.key]) {
          event.preventDefault(); closeModals(); navigateHash(altNav[event.key]); return;
        }
        if (event.key === "2") {
          event.preventDefault(); closeModals();
          navigateHash(route.current.page !== "chart" && currentView.current ? routeHash({ ...route.current, page: "chart", step: "result" }) : "#techniques");
          return;
        }
        if (keyLower === "t") {
          event.preventDefault(); setCommandPaletteOpen(false); setPickerOpen((open) => !open); return;
        }
        if (keyLower === "p") {
          event.preventDefault(); closeModals();
          const quickBtn = document.querySelector<HTMLButtonElement>('button[aria-label="切换档案"]');
          if (route.current.page === "chart" && quickBtn) quickBtn.click();
          else window.dispatchEvent(new CustomEvent("xuanyu:open-quick-profile", { cancelable: true }));
          return;
        }
        if (keyLower === "m") {
          event.preventDefault();
          const studio = route.current.page === "chart" ? studioForCurrentChart() : null;
          if (studio) {
            const next = readStudioViewMode(studio) === "pro" ? "plain" : "pro";
            writeStudioViewMode(studio, next);
            setNotice(`已切换为${next === "pro" ? "专业研盘" : "简明解读"}`);
            window.dispatchEvent(
              new CustomEvent("xuanyu:toggle-view-mode", { detail: { studio, mode: next } }),
            );
          } else {
            const next = readDefaultStudioViewMode() === "pro" ? "plain" : "pro";
            writeDefaultStudioViewMode(next);
            setNotice(`全站默认已切换为${next === "pro" ? "专业研盘" : "简明解读"}`);
            window.dispatchEvent(
              new CustomEvent("xuanyu:toggle-view-mode", { detail: { studio: null, mode: next } }),
            );
          }
          return;
        }
      }

      // 3. Guard all non-modifier / single-key / Shift+R shortcuts when typing in inputs
      if (isEditableElement(target)) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      if (event.key === "?" || (event.key === "/" && event.shiftKey)) {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent("xuanyu:open-shortcuts", { cancelable: true }));
        return;
      }

      if (event.shiftKey && keyLower === "r") {
        event.preventDefault();
        if (!window.dispatchEvent(new CustomEvent("xuanyu:recalculate-chart", { cancelable: true }))) setNotice("已触发盘面复位 / 重算");
        return;
      }

      if (!event.shiftKey && event.key === "[") {
        event.preventDefault();
        stepInWorkbench(-1);
        return;
      }

      if (!event.shiftKey && event.key === "]") {
        event.preventDefault();
        stepInWorkbench(1);
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, [currentView, route, setCommandPaletteOpen, setNotice, setPickerOpen]);

  useEffect(() => {
    const handleOpenAbout = (e: Event) => {
      const customEvent = e as CustomEvent;
      setAboutModalTab(customEvent.detail === "legal" ? "legal" : "about");
      setShowAboutModal(true);
    };
    window.addEventListener("xuanyu:open-about", handleOpenAbout);
    return () => window.removeEventListener("xuanyu:open-about", handleOpenAbout);
  }, [setAboutModalTab, setShowAboutModal]);

  useEffect(() => {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.removeItem("xuanyu.boot.lastChart.legacy");
    } catch {
      /* ignore */
    }
    const ptr = shouldRestoreBoot({
      isDesktop: isTauri(),
      hasRouteHash: typeof location !== "undefined" && !!location.hash && location.hash !== "#",
    });
    if (!ptr) return;
    const next = { ...route.current, page: "chart", step: "result", localId: ptr.localId } as Route;
    history.replaceState({ xuanyu: next }, "", routeHash(next));
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, [route]);

  useEffect(() => {
    let currentGeneration = getSessionGeneration();
    const handler = () => {
      const next = getSessionGeneration();
      if (next !== currentGeneration) {
        saveOperations.current = saveOperations.current.filter((operation) => !operation.cloudOrigin);
        for (const [id, view] of views.current) {
          if (view.provenance.origin === "cloud") views.current.delete(id);
        }
        if (currentView.current?.provenance.origin === "cloud") {
          currentView.current = null;
          setChart(null);
          if (route.current.page !== "chart" || route.current.step !== "result" || !route.current.localId) {
            route.current = { ...route.current, step: "input", viewId: undefined }; setStep("input");
          }
        }
        if (pendingSave.current?.provenance.origin === "cloud") {
          pendingSave.current = null;
          setSaveChart(null);
        }
        setNotice("");
        currentGeneration = next;
        updateGeneration(next);
      }
      updateSession(getSession());
    };
    window.addEventListener("xuanyu:session", handler);
    const stopKeepalive = startSessionKeepalive();
    void hydrateProfilesFromBackend();
    return () => {
      window.removeEventListener("xuanyu:session", handler);
      stopKeepalive();
    };
  }, [currentView, pendingSave, route, saveOperations, setChart, setNotice, setSaveChart, setStep, updateGeneration, updateSession, views]);

  useEffect(() => {
    if (readyCount > 0) void hydrateProfilesFromBackend();
  }, [readyCount]);

  useEffect(() => {
    let alive = true;
    publicApi<ModuleDefinition[]>("/modules")
      .then((data) => {
        if (
          !Array.isArray(data) ||
          data.length < 3 ||
          !data.every(
            (m) =>
              typeof m.kind === "string" &&
              typeof m.label === "string" &&
              typeof m.group === "string" &&
              Array.isArray(m.optionFields),
          )
        ) {
          throw Error("invalid directory");
        }
        if (alive) {
          const merged = [
            ...data,
            ...CLIENT_STANDALONE_MODULES.filter((c) => !data.some((d) => d.kind === c.kind)),
          ];
          setModules(merged);
          setCatalogNotice("");
        }
      })
      .catch(() => {
        if (alive) {
          setModules([
            ...COMPLETE_MODULE_DIRECTORY,
            ...CLIENT_STANDALONE_MODULES.filter((c) => !COMPLETE_MODULE_DIRECTORY.some((d) => d.kind === c.kind)),
          ]);
          setCatalogNotice("暂时无法连接云端技法目录，已切换为本地完整列表；部分需联网计算的技法届时可能提示暂不可用。");
        }
      });
    return () => {
      alive = false;
    };
  }, [readyCount, setCatalogNotice, setModules]);

  useEffect(() => {
    if (page === "profile" && session) void refreshAccountProfile().catch(() => {});
  }, [page, generation, session]);
}
