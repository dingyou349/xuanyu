import { SMALL_DIVINATION_KEYS, smallDivinationCaseForArchive } from './platform/smallDivinationCase';
import { hasManticCastOptions, manticCastOptions } from './platform/manticCastOptions';
import { huangjiCaseForArchive } from './platform/huangjiCase';
import { sanshiCaseForArchive } from './platform/sanshiCase';
import { taiyiCaseForArchive } from './platform/taiyi/case';
import { Button as ShadcnButton } from "@/components/ui/button";
import { version as appVersion } from "../package.json";
import { Activity, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  publicApi,
  getSession,
  getSessionGeneration,
  isSessionCurrent,
  refreshAccountProfile,
  setSession,
  logout,
} from "./api";
import { WorkspaceChunk, WorkspaceFailure, type WorkspaceChunkStatus } from "./components/WorkspaceChunk";
import {
  baseModules,
  CLIENT_STANDALONE_MODULES,
  DEFAULT_SHORTCUT_KINDS,
  serializeOptions,
} from "./ModuleForm";
import { COMPLETE_MODULE_DIRECTORY } from "./components/moduleForm/completeModuleDirectory";
import { AppShell } from "./shell/AppShell";
import { LocalBackendNotice } from "./components/LocalBackendNotice";
import { useLocalBackendStatus } from "./hooks/useLocalBackendStatus";
import { Icon } from "./design/icons";
import { SMALL_TOOLS_DIRECTORY_ID } from "./design/techniqueDirectory";
import { quantifiedViewFor, TECHNIQUE_MENU, type QuantifiedView } from "./design/techniqueMenu";
import { HomePage } from "./pages/home/HomePage";
import { TechniquePage } from "./pages/technique/TechniquePage";
import { TechniqueInput } from "./pages/technique/TechniqueInput";
import {
  activeSubtabFor,
  menuById,
  menuForKind,
  resolveWorkbench,
  subtabTarget,
  techniqueLabelForKind,
  workbenchTabs,
  requiresWorkbenchOptions,
} from "./design/workbench";
import { TechniquePicker } from "./pages/technique/TechniquePicker";
import { resolveThemeId } from "./design/theme";
import type { RouteMode } from "./routes/appRoute";
import { isTauri, setWindowTitle } from "./platform/tauriBridge";
import { isClientComputedKind } from "./platform/clientPanels";
import { enrichBaziChart } from "./platform/bazi/baziChartEnrich";
import { alignBaziChartIfRaw } from "./platform/bazi/baziAgeAlign";
import { PageHeading } from "./components/PageHeading";
import { LoginRequired } from "./components/LoginRequired";
import {
  type UserProfile,
  getActiveProfile,
  setActiveProfileId,
} from "./profile/profileManager";
import type { ProfileEditorEntry } from "./profile/ProfileModal";
import { hydrateProfilesFromBackend } from "./profile/profileBackend";
import { TechniqueGlyph } from "./components/TechniqueGlyph";
import {
  type ThemeId,
  getThemeTokens,
  applyThemeCssVariables,
} from "./theme";
import type { SaveOperation } from "./archive/SavePanel";
import { archiveRepository } from "./archive/repository";
import { isElectionCase } from "./platform/election/electionCase";
import { isMundaneCase } from "./platform/mundane/mundaneCase";
import { isHoraryCase } from "./platform/horary/horaryCase";
import { zeriCaseSubtab } from "./platform/zeri/zeriCase";
import { tarotCaseForArchive } from "./renderers/tarot/tarotCaseArchive";
import { guiceCaseForArchive } from "./platform/guice/guiceCase";
import { resolveTechniqueSnapshotForChart } from "./ai/techniqueSnapshots";
import { saveBootPointer, shouldRestoreBoot } from "./archive/bootRestore";
import { cloneJson, newLocalId, validateCalculation, PC_RENDERER_UNAVAILABLE } from "./archive/types";
import type { PcChart } from "./pc/contract";
import type {
  Chart,
  SavedCalculation,
  ResultProvenance,
  ModuleDefinition,
  Kind,
  Session,
} from "./types";
import { useDirectionRadix } from "./direction/useDirectionRadix";
import { temporaryDirectionSource, type TemporaryDirectionSource } from "./direction/temporaryDirectionSource";
import { canonicalSourceValue, sourceSignature } from "./ai/sourceIdentity";
import { directionProfileKey as profileKey } from "./profile/profileIdentity";
import { DIRECTION_TECHNIQUES } from "./direction/directionConstants";
import {
  type Route,
  readRoute,
  readInitialRoute,
  routeHash,
  isPushStackRoute,
  ASTRO_HOUSE_SYSTEMS,
  ASTRO_RELATED_KINDS,
} from "./routes/appRoute";
import {
  stepTimeInput,
  syncProfileToFormInputs,
} from "./hooks/useTimeStepper";
import { AppModals } from "./components/modals/AppModals";
import { AboutModal } from "./components/AboutModal";
import { SpatioTemporalCard } from "./components/chart/SpatioTemporalCard";
import { MobileFloatingCalculateBar } from "./components/chart/MobileFloatingCalculateBar";
import { EmptyChartState } from "./components/chart/EmptyChartState";
import { AppFooter } from "./components/AppFooter";
import { MobileStepToggleBar } from "./components/chart/MobileStepToggleBar";
import { useTechniqueCalculation } from "./hooks/useTechniqueCalculation";
import { SHUSUAN_KINDS } from "./renderers/shusuan/shusuanPageSettings";
import { techniqueCalculationErrorMessage } from "./utils/techniqueCalculationError";
import { XQToastNotice, XQToastProvider } from "./components/xq-ui";
import { useXQToast } from "./components/xq-ui/XQToast";
import { ScheduledTaskRunner } from "./ai/scheduledTaskRunner";
import { GoalTaskRunner } from "./ai/goalTaskRunner";
import { goalTaskStore } from "./ai/goalTaskStore";
import { browserDesktopNotificationEnvironment, DesktopTaskNotifier } from "./ai/desktopTaskNotifications";
import { currentGoalDependencies, executeGoalJudge, executeGoalWork } from "./ai/goalTaskExecution";
import { scheduledTaskStore } from "./ai/scheduledTaskStore";
import { executeCurrentScheduledTask, scheduledOwner } from "./ai/scheduledTaskRuntime";
import { TopBarActions } from "./shell/TopBarActions";
import { AccountAvatar } from "./auth/AccountAvatar";
import { applyPaperTone, applySurfaceMood, readPaperTone, savePaperTone, surfaceMoodForPage } from "./shell/appearance";
import type { PaperTone } from "./shell/appearance";
import {
  SOLAR_TERM_PREF_EVENT,
  applySolarTermTheme,
  readEffectiveSolarTerm,
  readSolarTermPref,
} from "./design/solarTerms";
import { LidianRootShell, normalizeLidianTab } from "./pages/lidian/LidianRootShell";
import { useDesktopLayout } from "./shell/useDesktopLayout";
import { buildAiExportDocument, buildAuxiliaryExportDocument, copyAiExportText, exportAiDocument, type AiExportFormat } from "./platform/aiExport";
import { prepareTechniqueSnapshot } from "./ai/prepareTechniqueSnapshot";
import { recallSubTab, rememberSubTab } from "./design/subTabMemory";
import { resolveHelpKey } from "./renderers/help/helpKeys";
import { chartZoneCurrentCivil } from "./renderers/astroOriginalRadixParams";
import { CLASSICAL_PARAM_SPEC } from "./renderers/astroClassical/classicalParamSpec.js";
import { loadWorkbenchDraft, loadWorkbenchSource, workbenchDraftIdentity, saveWorkbenchSource, type WorkbenchSource, type WorkbenchView, type RelativeReturnTarget, loadLatestWorkbenchView, loadMostRecentWorkbenchView, loadRelativeReturnTarget, loadWorkbenchView, saveRelativeReturnTarget, saveWorkbenchDraft, saveWorkbenchView } from "./routes/workbenchSession";
import { relativePairIdentity, rememberRelativeOrbs, type RelativeOrbSettings } from "./platform/relative/relativeOrbSession";
import { preloadResultWorkspace, resultPanelWorkspace } from "./resultWorkspaceLoaders";

/** 帮助手册按需加载：首屏不必为空态手册付代价。 */
const HelpSheet = lazy(() => import("./renderers/help/HelpSheet"));
const QuickProfileDrawer = lazy(() => import("./profile/QuickProfileDrawer").then(({ QuickProfileDrawer }) => ({ default: QuickProfileDrawer })));
const ResultPanel = resultPanelWorkspace.Component;
const PcDirectHost = lazy(() => import("./pc/PcDirectHost").then((module) => ({ default: module.PcDirectHost })));
const AstroDirectBoard = lazy(() => import("./direction/AstroDirectBoard").then((module) => ({ default: module.AstroDirectBoard })));
const SmallToolsDialog = lazy(() => import("./tools/SmallToolsDialog"));
// Secondary destinations are independent of the home and chart input paths.
const WanxiangPage = lazy(() => import("./pages/technique/WanxiangPage").then((module) => ({ default: module.WanxiangPage })));
const AIPanel = lazy(() => import("./AIPanel").then((module) => ({ default: module.AIPanel })));
const Membership = lazy(() => import("./Membership").then((module) => ({ default: module.Membership })));
const ProfileCenter = lazy(() => import("./profile/ProfileCenter").then((module) => ({ default: module.ProfileCenter })));
const PlanetariumPage = lazy(() => import("./pages/planetarium/PlanetariumPage").then((module) => ({ default: module.PlanetariumPage })));
const AstrodataView = lazy(() => import("./database/AstrodataView").then((module) => ({ default: module.AstrodataView })));
const XuanShiView = lazy(() => import("./xuanshi/XuanShiView").then((module) => ({ default: module.XuanShiView })));

function RetainedPage({ active, children }: { active: boolean; children: ReactNode }) {
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);
  return visited ? <Activity mode={active ? "visible" : "hidden"}>{children}</Activity> : null;
}

export default function App() {
  return <XQToastProvider><AppContent /></XQToastProvider>;
}

function AppContent() {
  const [theme, setTheme] = useState<ThemeId>(() => {
    if (typeof window !== "undefined") {
      try {
        const queryTheme = new URLSearchParams(window.location.search).get("theme");
        if (queryTheme) return resolveThemeId(queryTheme);
        return resolveThemeId(localStorage.getItem("horosa-theme"));
      } catch {}
    }
    return "ink";
  });
  const [paperTone, setPaperTone] = useState<PaperTone>(readPaperTone);
  // 偏好事件监听只注册一次，用 ref 读取最新主题，避免重复绑新监听。
  const themeRef = useRef<ThemeId>(theme);
  themeRef.current = theme;
  const [showHelp, setShowHelp] = useState(false);
  const [openedHelp, setOpenedHelp] = useState(false);
  const [showSmallTools, setShowSmallTools] = useState(false);
  const [openedSmallTools, setOpenedSmallTools] = useState(false);

  useEffect(() => {
    const normalized = resolveThemeId(theme);
    document.documentElement.setAttribute("data-theme", normalized);
    document.body.setAttribute("data-theme", normalized);
    const isDark = getThemeTokens(normalized).meta.isDark;
    document.documentElement.setAttribute("data-horosa-appearance", isDark ? "dark" : "light");
    document.body.setAttribute("data-horosa-appearance", isDark ? "dark" : "light");
    applyThemeCssVariables(normalized);
    applyPaperTone(normalized, paperTone);
    // 主题换档后当令色要按当前时令偏好重算（applyAppTheme 内部只认实算节气）。
    applySolarTermTheme(readEffectiveSolarTerm(), document.documentElement, {
      isDark,
      mode: readSolarTermPref().mode,
    });
    try {
      localStorage.setItem("horosa-theme", normalized);
    } catch {}
  }, [theme, paperTone]);

  // 时令偏好变更（自动 / 驻留 / 静默）后立刻重绘当令色，不需要等到下一次分钟级刷新。
  useEffect(() => {
    const repaint = () => {
      const normalized = resolveThemeId(themeRef.current);
      applySolarTermTheme(readEffectiveSolarTerm(), document.documentElement, {
        isDark: getThemeTokens(normalized).meta.isDark,
        mode: readSolarTermPref().mode,
      });
    };
    window.addEventListener(SOLAR_TERM_PREF_EVENT, repaint);
    return () => window.removeEventListener(SOLAR_TERM_PREF_EVENT, repaint);
  }, []);

  const [session, updateSession] = useState(getSession);
  const [generation, updateGeneration] = useState(getSessionGeneration);
  const toast = useXQToast();
  useEffect(() => {
    const owner = scheduledOwner(session);
    let errorShown = false;
    const runner = new ScheduledTaskRunner({ store: scheduledTaskStore, owner,
      execute: (task, signal) => executeCurrentScheduledTask(task, generation, signal),
      onError: () => {
        if (!errorShown && isSessionCurrent(generation) && scheduledOwner(getSession()) === owner) {
          errorShown = true;
          toast('定时任务运行器无法读取或保存任务，请检查本机存储。', 'warning');
        }
      },
      onFinished: (task, ok) => {
        if (task.notify && isSessionCurrent(generation) && scheduledOwner(getSession()) === owner)
          toast(`定时任务「${task.title}」${ok ? '已完成' : '未完成'}，可在任务中心查看。`, ok ? 'success' : 'warning');
      },
    });
    const sessionChanged = () => { if (!isSessionCurrent(generation) || scheduledOwner(getSession()) !== owner) runner.stop(); };
    window.addEventListener('horosa:session', sessionChanged);
    runner.start();
    return () => { window.removeEventListener('horosa:session', sessionChanged); runner.stop(); };
  }, [generation, session?.user.id, toast]);
  useEffect(() => {
    const owner = scheduledOwner(session), deps = currentGoalDependencies(owner, generation);
    let errorShown = false;
    const runner = new GoalTaskRunner({ store: goalTaskStore, owner,
      work: (task, signal) => executeGoalWork(task, deps, signal),
      judge: (task, signal) => executeGoalJudge(task, deps, signal),
      onError: () => {
        if (!errorShown && isSessionCurrent(generation) && scheduledOwner(getSession()) === owner) {
          errorShown = true; toast('目标任务运行器无法读取或保存任务，请检查本机存储。', 'warning');
        }
      },
      onFinished: task => {
        if (isSessionCurrent(generation) && scheduledOwner(getSession()) === owner)
          toast(`目标任务「${task.goal.slice(0, 30)}」${task.status === 'done' ? '的模型自检已完成' : '已停止'}，可在任务中心查看。`, task.status === 'done' ? 'success' : 'warning');
      },
    });
    const sessionChanged = () => { if (!isSessionCurrent(generation) || scheduledOwner(getSession()) !== owner) runner.stop(); };
    window.addEventListener('horosa:session', sessionChanged); runner.start();
    return () => { window.removeEventListener('horosa:session', sessionChanged); runner.stop(); };
  }, [generation, session?.user.id, toast]);
  useEffect(() => {
    const owner = scheduledOwner(session);
    const current = () => isSessionCurrent(generation) && scheduledOwner(getSession()) === owner;
    const environment = browserDesktopNotificationEnvironment(current);
    if (!environment) return;
    let errorShown = false;
    const notifier = new DesktopTaskNotifier(owner, scheduledTaskStore, goalTaskStore, environment, () => {
      if (!errorShown && current()) { errorShown = true; toast('系统通知不可用，请检查权限或本机存储。', 'warning'); }
    });
    const sessionChanged = () => { if (!current()) notifier.stop(); };
    window.addEventListener('horosa:session', sessionChanged); notifier.start();
    return () => { window.removeEventListener('horosa:session', sessionChanged); notifier.stop(); };
  }, [generation, session?.user.id, toast]);
  const initial = useRef(readInitialRoute());
  const initialWorkbench = useRef(
    resolveWorkbench(initial.current.menu, initial.current.subtab,
      (initial.current.step === "input" && initial.current.inputKind) || "astrology"),
  );
  const route = useRef<Route>(initial.current);
  const routeEpoch = useRef(0);
  const [page, setPage] = useState(initial.current.page);
  const [lidianSubtab, setLidianSubtab] = useState(initial.current.page === "lidian" ? initial.current.subtab : undefined);
  const lastAiRoute = useRef<{ route: Route; generation: number; direction: boolean } | null>(null);
  const [reuseAiChart, setReuseAiChart] = useState(false);
  const [aiSourceLaunchId, setAiSourceLaunchId] = useState(0);
  const pageScroll = useRef<Record<string, number>>({});
  const recentHomeButton = useRef<HTMLButtonElement>(null);
  const recentEntryId = useRef<string | undefined>(undefined);
  const restoreRecentFocus = useRef(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (document.scrollingElement) document.scrollingElement.scrollTop = pageScroll.current[page] ?? 0;
      if (page === "home" && restoreRecentFocus.current) {
        restoreRecentFocus.current = false;
        recentHomeButton.current?.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [page]);
  const [kind, setKind] = useState<Kind>(
    ((initial.current.step === "input" && initial.current.inputKind) as Kind) || (initialWorkbench.current?.kind as Kind) || "astrology",
  );
  const [menuId, setMenuId] = useState<string | undefined>(
    initial.current.menu ?? initialWorkbench.current?.menu.id,
  );
  const [subtabId, setSubtabId] = useState<string | undefined>(() => {
    const group = initial.current.menu ?? initialWorkbench.current?.menu.id;
    if (!group) return initial.current.subtab;
    // A reload without a sub-tab deep link should land on the sub-tab the user
    // last worked in for that workbench, not silently fall back to the first one.
    return recallSubTab(
      group,
      initial.current.subtab ?? initialWorkbench.current?.subtab?.id,
    );
  });

  // A calculation kind chosen outside the sub-tab bar (technique picker, saved
  // chart restore, deep link) must move the workbench to its owning menu and
  // drop a stale sub-tab. The current menu wins while it still claims the kind.
  useEffect(() => {
    const current = menuById(menuId);
    const ownsKind =
      current &&
      (current.kind === kind || current.subtabs?.some((tab) => tab.kind === kind));
    if (ownsKind) return;
    const next = menuForKind(kind);
    if (next && next.id !== menuId) setMenuId(next.id);
    setSubtabId(undefined);
  }, [kind, menuId]);
  const [chart, setChart] = useState<Chart | null>(null);
  const [chartProfileKey, setChartProfileKey] = useState<string | null>(null);
  const [provenance, setProvenance] = useState<ResultProvenance>({
    origin: "anonymous",
  });
  const currentView = useRef<WorkbenchView | null>(null);
  // Keep completed workbench results while visiting sibling techniques.
  // Restored controls, AI snapshots and save actions must refer to that result.
  const parkedDivination = useRef(new Map<string, {
    view: WorkbenchView;
    viewId?: string;
    localId?: string;
    profile: string;
    generation: number;
  }>());
  const views = useRef(
    new Map<string, WorkbenchView>(),
  );
  const liveSanshiOptions = useRef<{ source: Chart; options: Record<string, string | number | boolean>; workspace: Record<string, string | number> } | null>(null);
  const liveTaiyiWorkspace = useRef<{ source: Chart; current: Chart } | null>(null);
  const liveLiuyaoEdit = useRef<{ source: Chart; updated: Chart } | null>(null);
  const liveLiuyaoSave = useRef<{ source: Chart; params: Chart["params"] | null } | null>(null);
  const liveTarotEdit = useRef<{ source: Chart; updated: Chart } | null>(null);
  const liveLingqiEdit = useRef<{ source: Chart; updated: Chart; valid: boolean } | null>(null);
  // An externally opened result owns a fresh workbench, even if another
  // saved reading has the same birth parameters. Internal Tarot writes keep it.
  const [resultViewIdentity, setResultViewIdentity] = useState(0);
  const pendingResultProfile = useRef<{chart: Chart; profileKey: string | null; temporaryOwnerKey?: string} | null>(null);
  const [saveChart, setSaveChart] = useState<SavedCalculation | null>(null);
  // pc-v1 档案由主应用内的本命源码工作台渲染。
  const [pcChart, setPcChart] = useState<PcChart | null>(null);
  const [saveKey, setSaveKey] = useState("");
  const pendingSave = useRef<{
    chart: SavedCalculation;
    provenance: ResultProvenance;
    directionSourceSignature?: string;
  } | null>(null);
  const saveOperations = useRef<SaveOperation[]>([]);
  const [modules, setModules] = useState<ModuleDefinition[]>(COMPLETE_MODULE_DIRECTORY);
  const [catalogNotice, setCatalogNotice] = useState("");
  const [step, setStep] = useState(initial.current.step);
  const pushStack = isPushStackRoute({ page, step });
  // 推栈页不渲染根底栏；工作台操作条 portal 到 body，拿不到 .xy-shell 祖先，
  // 因此把同一判定写到 <html>，由 CSS 释放底部 64px 的根底栏占位。
  useEffect(() => {
    document.documentElement.setAttribute("data-shell-stack", pushStack ? "push" : "root");
    return () => document.documentElement.removeAttribute("data-shell-stack");
  }, [pushStack]);
  // 双场域：根页面随时令宣彩，排盘台与天文馆回到纯净画布。
  const surfaceMood = surfaceMoodForPage(page);
  useEffect(() => {
    applySurfaceMood(surfaceMood);
  }, [surfaceMood]);
  const moduleForKind = modules.find((m) => m.kind === kind);
  const selectedModule = moduleForKind || baseModules[0];
  const activeSelection = resolveWorkbench(menuId, subtabId, kind);
  const activeMenu = activeSelection?.menu ?? menuForKind(kind);
  const activeTabs = workbenchTabs(activeMenu);
  const hasCalendarResult = step === "result" && !pcChart && (chart?.kind === "calendar" || chart?.kind === "nongli");
  const resultOwnsSubtabs = (activeMenu?.id === "calendar" && hasCalendarResult) ||
    (activeMenu?.id === "shusuan" && step === "result" && !pcChart && chart &&
      (SHUSUAN_KINDS.has(chart.kind) || chart.kind === "zhengguan"));
  // Sub-tab bar truth: route sub-tab → the tab claiming this engine kind → the
  // last sub-tab the user worked in (subTabMemory) → first declared tab. A deep
  // link or saved chart that only carries the kind must still mark the right
  // tab (cntradition + auxiliary-gong12 is the second one) instead of silently
  // marking the first.
  const rememberedSubtabId = activeMenu ? recallSubTab(activeMenu.id) : undefined;
  const activeSubtab = activeSubtabFor(activeMenu, {
    tabId: subtabId,
    kind,
    remembered: activeMenu?.id === "calendar" && hasCalendarResult
      ? chart?.kind === "nongli" ? "nongli" : "huangli"
      : rememberedSubtabId,
  });
  // Restoring a saved chart only carries its kind, not the sub-tab. When this
  // kind belongs to exactly one tab, that tab is the truthful workbench label
  // (e.g. xiaoliuren → 小六壬); shared host kinds (germany/synastry) stay on
  // the menu label because the first matching tab would be arbitrary.
  const kindTabs = activeMenu?.subtabs?.filter((tab) => tab.kind === kind) ?? [];
  const kindSubtabLabel = kindTabs.length === 1 ? kindTabs[0].label : undefined;
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [auth, setAuth] = useState<"login" | "register" | null>(null);
  const { status: localBackendStatus, readyCount, retry: retryLocalBackend } = useLocalBackendStatus();
  const [online, setOnline] = useState(navigator.onLine);
  const [timeStep, setTimeStep] = useState<string>("4m");
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        if (params.get("sidebar") === "collapsed") return true;
        if (params.get("sidebar") === "expanded") return false;
      }
      return localStorage.getItem("horosa.sidebar.collapsed") === "true";
    } catch {
      return false;
    }
  });
  const [workspaceWide, setWorkspaceWide] = useState(false);
  const [coordinatesCollapsed, setCoordinatesCollapsed] = useState(false);
  const [techniqueHovered, setTechniqueHovered] = useState(false);
  const [techniqueDismissed, setTechniqueDismissed] = useState(false);
  const techniqueLeaveTimeout = useRef<any>(null);

  const closeTechniqueHover = useCallback(() => {
    if (techniqueLeaveTimeout.current) clearTimeout(techniqueLeaveTimeout.current);
    setTechniqueDismissed(true);
    setTechniqueHovered(false);
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  useEffect(() => {
    if (!techniqueHovered) return;
    const handleDocumentClick = (e: MouseEvent | TouchEvent) => {
      const container = document.querySelector(".topbar-technique-hover-container");
      if (container && !container.contains(e.target as Node)) {
        closeTechniqueHover();
      }
    };
    document.addEventListener("mousedown", handleDocumentClick);
    document.addEventListener("touchstart", handleDocumentClick);
    return () => {
      document.removeEventListener("mousedown", handleDocumentClick);
      document.removeEventListener("touchstart", handleDocumentClick);
    };
  }, [techniqueHovered, closeTechniqueHover]);

  const [customShortcuts, setCustomShortcuts] = useState<string[]>(() => {
    try {
      if (typeof window !== "undefined") {
        const stored = localStorage.getItem("horosa.custom_shortcuts");
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) return parsed;
        }
      }
    } catch {}
    return DEFAULT_SHORTCUT_KINDS;
  });

  const [activeProfile, setActiveProfile] = useState<UserProfile>(getActiveProfile);
  const identityForProfile = (profile: UserProfile) => JSON.stringify([profile.id, profile.date, profile.time,
    profile.zone, profile.latitude, profile.longitude, profile.gender,
    profile.cityName, profile.name, profile.isDst]);
  const profileIdentity = identityForProfile(activeProfile);
  const profileIdentityRef = useRef(profileIdentity);
  profileIdentityRef.current = profileIdentity;
  const [directionSource, setDirectionSource] = useState<TemporaryDirectionSource | null>(() => {
    const first = initial.current;
    if (!first.viewId || !(first.menu === "direction" || first.mode === "direction" ||
        (first.page === "ai" && history.state?.aiUsesDirectionSource === true))) return null;
    return temporaryDirectionSource(loadWorkbenchView(first.viewId, getSession()?.user.id, getSessionGeneration()), first.viewId, profileIdentity);
  });
  const [directionRecoveryRequired, setDirectionRecoveryRequired] = useState(() => {
    const first = initial.current;
    const isDirection = (first.page === "chart" && (first.menu === "direction" || first.mode === "direction")) ||
      (first.page === "ai" && history.state?.aiUsesDirectionSource === true);
    return Boolean(isDirection && first.viewId && !directionSource);
  });
  const applyingProfile = useRef(false);
  const handledProfileEvent = useRef<{ key: string } | null>(null);
  const [aiUsesDirectionSource, setAiUsesDirectionSource] = useState(
    () => initial.current.page === "ai" && history.state?.aiUsesDirectionSource === true,
  );
  const [directionWorkspace, setDirectionWorkspace] = useState<{
    status: WorkspaceChunkStatus; tab: string; profileKey: string; requestId: number; radixStatus: string;
  } | null>(null);
  const [directionTechnique, setDirectionTechnique] = useState<{
    status: WorkspaceChunkStatus; tab: string; profileKey: string; requestId: number; radixStatus: string;
  } | null>(null);
  const [resultWorkspace, setResultWorkspace] = useState<{
    status: WorkspaceChunkStatus; chart: Chart | null; subtab: string | undefined; kind: Kind;
  } | null>(null);
  const [directionTab, setDirectionTab] = useState(() => {
    try {
      const saved = sessionStorage.getItem("horosa.direction.currentTab");
      if (saved && DIRECTION_TECHNIQUES.some(item => item.key === saved)) return saved;
    } catch { /* session storage is optional */ }
    return "primarydirect";
  });
  useEffect(() => {
    try { sessionStorage.setItem("horosa.direction.currentTab", directionTab); } catch { /* keep in-memory selection */ }
  }, [directionTab]);
  const aiUsesDirectionSourceRef = useRef(aiUsesDirectionSource);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [quickProfileOpen, setQuickProfileOpen] = useState(false);
  const [quickProfileVisited, setQuickProfileVisited] = useState(false);
  const quickProfileTrigger = useRef<HTMLElement | undefined>(undefined);
  const [profileEditorEntry, setProfileEditorEntry] = useState<ProfileEditorEntry>();
  const profileModalTrigger = useRef<HTMLElement | undefined>(undefined);
  const openProfileModal = (trigger?: HTMLElement) => {
    profileModalTrigger.current = trigger;
    setShowProfileModal(true);
  };
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [aboutModalTab, setAboutModalTab] = useState<"about" | "legal">("about");
  const [showWheelDatePicker, setShowWheelDatePicker] = useState(false);
  const [showWheelCityPicker, setShowWheelCityPicker] = useState(false);
  const [mobileView, setMobileView] = useState<"portal" | "workbench">("portal");
  const [showTimeEdit, setShowTimeEdit] = useState(false);
  // 占星 / 星运是两个独立顶层模块：模块身份由**当前菜单**决定，不再单独存一份 mode。
  // 双真值（menu=direction 而 mode 仍是 natal）会让星运板开着却把「本命」标成选中。
  const mode: RouteMode = menuId === "direction" ? "direction" : "natal";
  const directionContext = (page === "chart" && mode === "direction") || (page === "ai" && aiUsesDirectionSource);
  const sourceForDirection = directionSource?.ownerKey === profileIdentity ? directionSource : null;
  const directionProfile = sourceForDirection?.profile ?? activeProfile;
  const directionRadix = useDirectionRadix({enabled: directionContext && !directionRecoveryRequired, profile: directionProfile,
    initialChart: sourceForDirection?.view.chart ?? chart,
    initialProfileKey: sourceForDirection ? profileKey(directionProfile) : chartProfileKey});
  const directionCurrentChart = directionRecoveryRequired && directionContext ? null : directionRadix.chart;
  // A previously ready chunk must not authorize actions for a newly selected
  // technique or chart while its renderer is still being loaded.
  const setDirectionWorkspaceStatus = useCallback((status: WorkspaceChunkStatus) => {
    setDirectionWorkspace({ status, tab: directionTab, profileKey: directionRadix.profileKey,
      requestId: directionRadix.requestId, radixStatus: directionRadix.status });
  }, [directionTab, directionRadix.profileKey, directionRadix.requestId, directionRadix.status]);
  const setDirectionTechniqueStatus = useCallback((status: WorkspaceChunkStatus) => {
    setDirectionTechnique({ status, tab: directionTab, profileKey: directionRadix.profileKey,
      requestId: directionRadix.requestId, radixStatus: directionRadix.status });
  }, [directionTab, directionRadix.profileKey, directionRadix.requestId, directionRadix.status]);
  const directionStatusForCurrent = (state: typeof directionWorkspace): WorkspaceChunkStatus =>
    state?.tab === directionTab && state.profileKey === directionRadix.profileKey &&
    state.requestId === directionRadix.requestId && state.radixStatus === directionRadix.status
      ? state.status : "loading";
  const outerDirectionStatus = directionStatusForCurrent(directionWorkspace);
  const techniqueDirectionStatus = directionStatusForCurrent(directionTechnique);
  const directionWorkspaceStatus: WorkspaceChunkStatus = outerDirectionStatus === "error" || techniqueDirectionStatus === "error"
    ? "error" : outerDirectionStatus === "ready" && techniqueDirectionStatus === "ready" ? "ready" : "loading";
  const resultSubtab = activeSubtab?.id;
  const setResultWorkspaceStatus = useCallback((status: WorkspaceChunkStatus) => {
    setResultWorkspace({ status, chart, subtab: resultSubtab, kind });
  }, [chart, resultSubtab, kind]);
  const resultWorkspaceStatus: WorkspaceChunkStatus = resultWorkspace?.chart === chart &&
    resultWorkspace?.subtab === resultSubtab && resultWorkspace?.kind === kind
      ? resultWorkspace.status : "loading";
  const liveAiOptions = liveSanshiOptions.current;
  function currentSanshiChart(source: Chart | null): Chart | null {
    if (source?.kind === 'taiyi') {
      const live = liveTaiyiWorkspace.current;
      if (live?.source === source) return live.current;
      try { return taiyiCaseForArchive(source, resolveTechniqueSnapshotForChart('taiyi', source)); }
      catch { return source; }
    }
    if (source?.kind !== 'sanshi') return source;
    try { return sanshiCaseForArchive(source, resolveTechniqueSnapshotForChart('sanshiunited', source)); }
    catch {
      const live = liveSanshiOptions.current;
      const current = live?.source === source ? chartWithSanshiOptions(source, live.options, live.workspace) : source;
      const draft = { ...current, recordType: 'case' as const };
      const changed = canonicalSourceValue(draft.params) !== canonicalSourceValue(source.params);
      return changed && (draft.result as any)?.schema === 'sanshi-case-v1' ? { ...draft, result: {} } : draft;
    }
  }
  const chartForAi = useMemo(() => {
    const baseChart = aiUsesDirectionSource ? directionCurrentChart : chart?.kind === 'heluo' && liveAiOptions?.source === chart
      ? chartWithSanshiOptions(chart, liveAiOptions.options, liveAiOptions.workspace) : chart;
    if (baseChart?.kind === 'guazhan') {
      const snapshot = liveLiuyaoSave.current;
      const params = snapshot?.source === baseChart ? snapshot.params : baseChart.params;
      return params ? { ...baseChart, params, recordType: 'case' as const } : null;
    }
    return currentSanshiChart(baseChart);
  }, [aiUsesDirectionSource, directionCurrentChart, chart, liveAiOptions, page]);
  const directionAi = page === "ai" && aiUsesDirectionSource;
  const showAiWorkspace = page === "ai" && (!directionAi ||
    (!directionRecoveryRequired && directionWorkspaceStatus === "ready" && Boolean(directionCurrentChart)));
  const aiSourceSignature = directionAi && directionCurrentChart ? sourceSignature(directionCurrentChart) : undefined;
  const aiInput = useMemo(() => ({ generation, chart: chartForAi, sourceSignature: aiSourceSignature, launchId: aiSourceLaunchId }),
    [generation, chartForAi, aiSourceSignature, aiSourceLaunchId]);
  // Hold the last usable source while away or while a new direction source is loading.
  const [lastAiInput, setLastAiInput] = useState<typeof aiInput | null>(null);
  const previousAiInput = lastAiInput?.generation === generation ? lastAiInput : null;
  const reuseAiInput = reuseAiChart && !directionAi && previousAiInput && previousAiInput.sourceSignature === undefined;
  const aiWorkspace = showAiWorkspace && !reuseAiInput ? aiInput : previousAiInput;
  if (aiWorkspace !== lastAiInput) setLastAiInput(aiWorkspace);
  const directionSaveSignature = pendingSave.current?.directionSourceSignature;
  const validSaveDraft = !directionSaveSignature || Boolean(directionContext && directionCurrentChart &&
    sourceSignature(directionCurrentChart) === directionSaveSignature);
  useEffect(() => {
    if (validSaveDraft) return;
    pendingSave.current = null;
    setSaveChart(null);
  }, [validSaveDraft]);
  const [moreOpen, setMoreOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [formSource, setFormSource] = useState<WorkbenchSource>(() => loadWorkbenchSource(kind, profileIdentity));
  const [formDraft, setFormDraft] = useState<Record<string, string>>(() => loadWorkbenchDraft(kind, workbenchDraftIdentity(profileIdentity, loadWorkbenchSource(kind, profileIdentity))));

  function changeFormDraft(values: Record<string, string>) {
    calculateEpoch.current++;
    setCalculating(false);
    setFormDraft(values);
    saveWorkbenchDraft(kind, workbenchDraftIdentity(profileIdentity, formSource), values);
  }

  function changeFormSource(source: WorkbenchSource) {
    if (source === formSource) return;
    saveWorkbenchDraft(kind, workbenchDraftIdentity(profileIdentity, formSource), formDraft);
    setFormSource(source);
    saveWorkbenchSource(kind, profileIdentity, source);
    setFormDraft(loadWorkbenchDraft(kind, workbenchDraftIdentity(profileIdentity, source)));
    calculateEpoch.current++;
    setCalculating(false);
  }

  // ⌘K / Ctrl+K：原版页头「当前模块」按钮的键盘等价物，随处唤出技法选择器。
  // 输入框里按不抢键（中文输入 / 表单编辑优先）。
  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      if (typeof event.key !== "string" || event.key.toLowerCase() !== "k") return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
      event.preventDefault();
      setPickerOpen(true);
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  useEffect(() => {
    const handleOpenAbout = (e: Event) => {
      const customEvent = e as CustomEvent;
      setAboutModalTab(customEvent.detail === "legal" ? "legal" : "about");
      setShowAboutModal(true);
    };
    window.addEventListener("horosa:open-about", handleOpenAbout);
    return () => window.removeEventListener("horosa:open-about", handleOpenAbout);
  }, []);


  useEffect(() => {
    const pageTitles: Record<string, string> = {
      chart: "排盘 · 玄语",
      direction: "星运 · 玄语",
      history: "命盘 · 玄语",
      ai: "问策 · 玄语",
      lidian: "历典 · 玄语",
      techniques: "万象 · 玄语",
      member: "会员 · 玄语",
      profile: "个人中心 · 玄语",
      astrodata: "名人数据库 · 玄语",
      xuanshi: "中国玄学史 · 玄语",
      planetarium: "天文馆 · 玄语",
    };
    const title = pageTitles[page] || "玄语 · 观星识己";
    setWindowTitle(title);
  }, [page]);

  const saveCustomShortcuts = (kinds: string[]) => {
    setCustomShortcuts(kinds);
    try {
      localStorage.setItem("horosa.custom_shortcuts", JSON.stringify(kinds));
    } catch {}
  };

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("horosa.sidebar.collapsed", String(next));
      } catch {}
      return next;
    });
  };

  const handleStepTime = (direction: 1 | -1) => {
    stepTimeInput(direction, timeStep);
  };

  function show(view: WorkbenchView | null,
    preserveResultIdentity = false) {
    if (!preserveResultIdentity) setResultViewIdentity(id => id + 1);
    routeEpoch.current++;
    liveSanshiOptions.current = null;
    liveTaiyiWorkspace.current = null;
    liveLiuyaoEdit.current = null;
    liveLiuyaoSave.current = null;
    liveTarotEdit.current = null;
    liveLingqiEdit.current = null;
    currentView.current = view;
    if (view) setPcChart(null);
    setChart(view?.chart ?? null);
    setChartProfileKey(view?.profileKey ?? null);
    if (view) {
      setProvenance(view.provenance);
      setKind(view.chart.kind);
    }
  }

  // Restored records must hydrate the named form fields even when the input
  // panel is visually hidden behind the result step.
  useEffect(() => {
    if (!chart) return;
    const params = (chart.params ?? {}) as unknown as Record<string, unknown>;
    const form = document.querySelector("#xy-technique-form") as HTMLFormElement | null;
    if (!form) return;
    const draft: Record<string, string> = {};
    const set = (name: string, value: unknown) => {
      if (value === undefined || value === null || value === "") return;
      const field = form.elements.namedItem(name) as HTMLInputElement | null;
      if (!field) return;
      const text = String(value);
      field.value = text;
      draft[name] = text;
    };
    set("date", params.date);
    set("time", params.time);
    set("zone", params.zone);
    set("latitude", params.latitude);
    set("longitude", params.longitude);
    set("gender", params.gender);
    set("cityName", params.cityName ?? params.place);
    set("place", params.place ?? params.cityName);
    if (chart.kind === "synastry" || chart.kind === "composite") {
      set("name", params.name ?? chart.name);
      const pairOptions = chart.params.options ?? {};
      for (const [key, value] of Object.entries(pairOptions)) set(`option.${key}`, value);
      draft["option.secondName"] = String(params.secondName ?? pairOptions.secondName ?? "");
      draft["option.secondCityName"] = String(params.secondCityName ?? pairOptions.secondCityName ?? "");
    }
    if (Object.keys(draft).length) setFormDraft((previous) => ({ ...previous, ...draft }));
  }, [chart]);

  function rememberPageExit(destination: string) {
    const previous = route.current;
    if (previous.page === destination) return;
    pageScroll.current[previous.page] = document.scrollingElement?.scrollTop ?? window.scrollY;
    if (previous.page === "ai") {
      lastAiRoute.current = { route: previous, generation: getSessionGeneration(), direction: aiUsesDirectionSourceRef.current };
    }
  }

  function push(next: Route, retainedAiDirection?: boolean) {
    if (next.page === "chart" && (next.menu !== route.current.menu || next.subtab !== route.current.subtab ||
      (next.inputKind !== undefined && next.inputKind !== kind))) setFormError("");
    rememberPageExit(next.page);
    if (next.page === "ai" && route.current.page !== "ai") {
      const fromDirection = retainedAiDirection ?? (route.current.page === "chart" &&
        (route.current.mode === "direction" || route.current.menu === "direction"));
      aiUsesDirectionSourceRef.current = fromDirection;
      setAiUsesDirectionSource(fromDirection);
      setReuseAiChart(retainedAiDirection === false);
    }
    routeEpoch.current++;
    route.current = next;
    history.pushState({ horosa: next, ...(next.page === "ai" ? { aiUsesDirectionSource: aiUsesDirectionSourceRef.current } : {}) }, "", routeHash(next));
    setPage(next.page);
    setStep(next.step);
    if (next.page === "lidian") setLidianSubtab(next.subtab);
    if (next.page === "chart") {
      // 星运的模式就是模块：路由只带 mode 时也要把菜单落到 direction（menuId 是 mode 的真值源）。
      if (next.mode === "direction") setMenuId("direction");
      else if (next.menu) setMenuId(next.menu);
      setSubtabId(next.subtab);
    }
    if (next.step === "input") {
      setCoordinatesCollapsed(false);
    }
  }

  function openAiForChart() {
    setAiSourceLaunchId(id => id + 1);
    push({ ...route.current, page: "ai" });
  }

  function openAuth() {
    if (route.current.modal === "auth") return;
    push({ ...route.current, modal: "auth", save: !!saveChart });
    setAuth("login");
  }

  function closeModal() {
    history.back();
  }

  function openResult(value: SavedCalculation, source: ResultProvenance, calculationProfileKey?: string,
    temporaryOwnerKey?: string, replaceSource?: Chart) {
    // A general calculation started before entering direction must not replace
    // its authoritative radix or navigate the user away when it finishes late.
    const currentRoute = route.current;
    if (replaceSource && (currentRoute.page !== "chart" || currentRoute.step !== "result" ||
        currentView.current?.chart !== replaceSource)) {
      pendingResultProfile.current = null;
      return;
    }
    if ((currentRoute.page === "chart" && (currentRoute.mode === "direction" || currentRoute.menu === "direction")) ||
        (currentRoute.page === "ai" && aiUsesDirectionSourceRef.current)) {
      pendingResultProfile.current = null;
      return;
    }
    validateCalculation(value);
    if (value.calculationFormat === "pc-v1") {
      // 源渲染器已就绪：交给 PC 宿主以 restore 模式呈现原版三栏工作台。
      show(null);
      setPcChart(value as unknown as PcChart);
      setCoordinatesCollapsed(true);
      push({ page: "chart", step: "result", ...(source.origin === "local" ? { localId: source.id } : {}) });
      return;
    }
    const pending = pendingResultProfile.current?.chart === value ? pendingResultProfile.current : null;
    const associatedProfile = calculationProfileKey ?? pending?.profileKey ?? null;
    const temporaryOwner = temporaryOwnerKey ?? pending?.temporaryOwnerKey;
    pendingResultProfile.current = null;
    const view: WorkbenchView = { chart: value, provenance: source, profileKey: associatedProfile,
      ...(value.kind === "astrology" && source.origin === "anonymous" && temporaryOwner ? {temporaryOwnerKey: temporaryOwner} : {}) };
    const viewId = replaceSource && !currentRoute.localId && currentRoute.viewId ? currentRoute.viewId : newLocalId();
    views.current.set(viewId, view);
    const sessionSaved = saveWorkbenchView(viewId, view);
    show(view, Boolean(replaceSource));
    setCoordinatesCollapsed(true);
    if (replaceSource) {
      const { localId: _archiveId, ...existingRoute } = currentRoute;
      const next = { ...existingRoute, viewId };
      route.current = next;
      history.replaceState({ ...history.state, horosa: next }, "", routeHash(next));
      if (!sessionSaved) setNotice("本次结果无法保留到刷新后；可先保存到本地档案。");
      return;
    }
    // The route may have been advanced synchronously before an async
    // calculation resolves (auto-start from a technique pick). Prefer it over
    // the render-time state so the result keeps the selected menu/subtab.
    const routeSelection = route.current.menu
      ? resolveWorkbench(route.current.menu, route.current.subtab)
      : undefined;
    const claimsKind = (menu: typeof activeMenu) => Boolean(menu &&
      (menu.kind === value.kind || menu.subtabs?.some((tab) => tab.kind === value.kind)));
    const familyMenu = claimsKind(routeSelection?.menu)
      ? routeSelection?.menu
      : claimsKind(activeMenu) ? activeMenu : menuForKind(value.kind);
    const caseSubtab = isElectionCase(value) ? "election" : isMundaneCase(value) ? "mundane" : isHoraryCase(value) ? "horary" : undefined;
    const zeriSubtab = zeriCaseSubtab(value);
    const keepMenu = zeriSubtab ? "zeri" : caseSubtab ? "auxchart" : familyMenu?.subtabs?.length ? familyMenu.id : undefined;
    // 异步结果可能在用户已经切到别的技法之后才回来（E8 实测：合盘 → 数算 会让
    // 数算的路由带上合盘的 Comp 子页）。只保留「当前菜单真的拥有」的子页。
    const candidateSubtab = route.current.subtab ?? subtabId;
    const familySubtab = familyMenu?.subtabs?.find((tab) => tab.id === candidateSubtab);
    const keepSubtab = zeriSubtab ?? caseSubtab ?? (familySubtab
      ? activeSubtabFor(familyMenu, { kind: value.kind, remembered: familySubtab.id })?.id
      : undefined);
    const keepView = quantifiedViewFor(keepMenu, keepSubtab, currentRoute.view);
    pageScroll.current.chart = 0;
    push({
      page: "chart",
      step: "result",
      viewId,
      ...(keepMenu ? { menu: keepMenu } : {}),
      ...(keepMenu && keepSubtab ? { subtab: keepSubtab } : {}),
      ...(keepView ? { view: keepView } : {}),
      ...(source.origin === "local" ? { localId: source.id } : {}),
    });
    // 温启指针：记住最近一次打开的本地命盘（原版 bootChartRestore 的等价物）
    if (source.origin === "local") saveBootPointer(source.id);
    if (!sessionSaved) setNotice("本次结果无法保留到刷新后；可先保存到本地档案。");
    const mainEl = document.querySelector("main");
    if (mainEl) mainEl.scrollTop = 0;
    requestAnimationFrame(() => { if (document.scrollingElement) document.scrollingElement.scrollTop = 0; });
  }

  const {
    calculating,
    setCalculating,
    formError,
    setFormError,
    calculateEpoch,
    triggerTechnique,
    indiaChartRequests,
  } = useTechniqueCalculation({
    modules,
    chart,
    activeProfile,
    setKind,
    setMobileView,
    setShowTimeEdit,
    setCoordinatesCollapsed,
    setWorkspaceWide,
    setNotice,
    openResult: (result, source, replaceSource) => openResult(result, source, undefined, undefined, replaceSource),
    onResultProfile: (resultChart, resultProfileKey, temporaryOwnerKey) => {
      pendingResultProfile.current = {chart: resultChart, profileKey: resultProfileKey, temporaryOwnerKey};
    },
  });

  const resultActionsReady = Boolean(chart && chart.kind === kind) && !calculating &&
    (Boolean(pcChart) || resultWorkspaceStatus === "ready");

  useEffect(() => {
    if (!directionContext) return;
    calculateEpoch.current++;
    setCalculating(false);
  }, [directionContext, calculateEpoch, setCalculating]);

  /**
   * Start from the selected profile. Techniques that need extra inputs open
   * their form. Other techniques open a result shell before calculating so the
   * calculation keeps the selected menu and subtab.
   */
  const autoStartTechnique = (
    nextKind: string,
    nextMenu?: string,
    nextSubtab?: string,
    request?: { settings?: Record<string, unknown>; fullAstrology?: boolean; moment?: { date: string; time: string }; view?: QuantifiedView },
  ) => {
    const selection = resolveWorkbench(nextMenu, nextSubtab, nextKind);
    // A picker may only know the engine kind. Prefer the matching sub-tab so
    // "太玄" does not fall back to the host menu's first kind.
    const matchedSubtab = selection?.subtab
      ?? selection?.menu.subtabs?.find((tab) => tab.kind === nextKind);
    const resolvedKind = (matchedSubtab?.kind ?? nextKind) as Kind;
    const resolvedMenuId = selection?.menu.id ?? nextMenu;
    // 星运是独立模块（与占星并列）：它复用当前档案/已算好的基准盘进推运板，
    // 不再借占星那条「先算一张本命盘再切模式」的路径。
    if (resolvedMenuId === "direction") {
      const previous = route.current;
      const view = currentView.current;
      const explicitTemporary = previous.page === "chart" && previous.step === "result" &&
        previous.menu !== "direction" && previous.mode !== "direction" && view?.chart === chart &&
        view.temporaryOwnerKey === profileIdentity;
      const temporary = explicitTemporary ? temporaryDirectionSource(view, previous.viewId, profileIdentity) : null;
      if (explicitTemporary && !temporary) {
        setNotice("临时本命盘的出生资料不完整，无法进入星运；请先检查日期、时区和经纬度。");
        return;
      }
      setKind(resolvedKind);
      setMenuId(resolvedMenuId);
      setSubtabId(matchedSubtab?.id ?? nextSubtab);
      setDirectionSource(temporary);
      setDirectionRecoveryRequired(false);
      push({
        page: "chart",
        step: chart ? "result" : "input",
        mode: "direction",
        menu: "direction",
        ...(temporary ? { viewId: temporary.viewId } : {}),
      });
      return;
    }
    setKind(resolvedKind);
    setMenuId(resolvedMenuId);
    setSubtabId(matchedSubtab?.id ?? nextSubtab);
    // 选中「星运」菜单就是进入星运模块（模式由菜单推导），其余技法一律本命。
    const routeMode: RouteMode = "natal";
    const routeMenu = selection?.menu.id ?? nextMenu;
    const siblingNavigation = route.current.page === "chart" && route.current.menu === "cnyibu" && routeMenu === "cnyibu";
    const currentKind = currentView.current?.chart.kind;
    if (siblingNavigation && currentView.current && currentKind && selection?.menu.subtabs?.some(tab => tab.kind === currentKind) && resolvedKind !== currentKind) {
      // Some workbenches persist live settings without replacing their mounted
      // chart. Park that updated session view instead of the original result.
      const live = liveSanshiOptions.current;
      const updatedView = live?.source === currentView.current.chart && route.current.viewId
        ? views.current.get(route.current.viewId) : undefined;
      parkedDivination.current.set(currentKind, { view: updatedView ?? currentView.current, viewId: route.current.viewId, localId: route.current.localId,
        profile: profileIdentity, generation: getSessionGeneration() });
    } else if (!siblingNavigation) {
      parkedDivination.current.clear();
    }
    const candidate = parkedDivination.current.get(resolvedKind);
    const parked = siblingNavigation && candidate?.profile === profileIdentity && candidate.generation === getSessionGeneration()
      ? candidate : null;
    // 专项计算的目标时刻、地点或第二人资料需要由用户填写。
    const needsOptionInput = !routeMenu && requiresWorkbenchOptions(modules.find(module => module.kind === resolvedKind));
    if (resolvedKind === "synastry" || needsOptionInput) {
      // An earlier calculation from another workbench must not replace this
      // newly opened input form after its asynchronous request completes.
      calculateEpoch.current++;
      setCalculating(false);
      const source = loadWorkbenchSource(resolvedKind, profileIdentity);
      setFormSource(source);
      setFormDraft(loadWorkbenchDraft(resolvedKind, workbenchDraftIdentity(profileIdentity, source)));
      setNotice("");
      push({
        page: "chart",
        step: "input",
        mode: routeMode,
        ...(needsOptionInput ? { inputKind: resolvedKind } : {}),
        ...(routeMenu ? { menu: routeMenu } : {}),
        ...(routeMenu && (matchedSubtab?.id ?? nextSubtab)
          ? { subtab: matchedSubtab?.id ?? nextSubtab }
          : {}),
      });
      return;
    }
    // The two arts pages share the current edited birth, including temporary
    // values that have not been written back to a profile.
    const artsBirth = ["dongya", "zhufang"].includes(resolvedKind) && chart &&
      ["dongya", "zhufang"].includes(chart.kind) ? chart : null;
    // Commit the selection and its loading state together. A transition would
    // retain the previous revealed panel while the new technique chunk loads.
    if (parked) {
      // Invalidate any sibling calculation still in flight before restoring
      // the original view and its provenance, rather than copying draft
      // options onto an unrelated result.
      calculateEpoch.current++;
      setCalculating(false);
      setNotice("");
      show(parked.view);
      push({ page: "chart", step: "result", mode: routeMode, menu: "cnyibu", subtab: matchedSubtab?.id ?? nextSubtab,
        ...(parked.viewId ? { viewId: parked.viewId } : {}), ...(parked.localId ? { localId: parked.localId } : {}) });
      return;
    }
    // A different technique must not display or save the old chart while
    // its new calculation is pending. The prior view remains in history.
    if (chart && chart.kind !== resolvedKind) show(null);
    push({
      page: "chart",
      step: "result",
      mode: routeMode,
      ...(routeMenu ? { menu: routeMenu } : {}),
      ...(routeMenu && (matchedSubtab?.id ?? nextSubtab)
        ? { subtab: matchedSubtab?.id ?? nextSubtab }
        : {}),
      ...(request?.view ? { view: request.view } : {}),
    });
    triggerTechnique(
      resolvedKind,
      {
        date: request?.moment?.date ?? activeProfile.date,
        time: request?.moment?.time ?? activeProfile.time,
        zone: activeProfile.zone,
        latitude: activeProfile.latitude,
        longitude: activeProfile.longitude,
        gender: activeProfile.gender,
        cityName: activeProfile.cityName,
        place: activeProfile.cityName,
        ...(artsBirth?.params ?? {}),
        ...(request?.fullAstrology ? { ...request.settings, birth: `${activeProfile.date} ${activeProfile.time}`,
          ad: String(activeProfile.date).startsWith("-") ? -1 : 1 } : {}),
      },
      artsBirth?.name ?? activeProfile.name,
      { fullAstrology: request?.fullAstrology, ...(artsBirth ? {profileKey: chartProfileKey ?? ""} : {}) },
    );
    preloadResultWorkspace(resolvedKind, matchedSubtab?.variant ?? (resolvedKind === "zeri" ? matchedSubtab?.id ?? nextSubtab : undefined));
  };

  function quickCastQimen() {
    let moment: ReturnType<typeof chartZoneCurrentCivil>;
    try {
      moment = chartZoneCurrentCivil(new Date(), activeProfile.zone);
    } catch {
      setNotice("当前档案的时区无效，请在观象检查后重试。");
      return;
    }
    autoStartTechnique("qimen", "dunjia", undefined, { moment });
  }

  const relativeReturnTarget = useRef<RelativeReturnTarget | null>(null);
  const openMultiFromSingle = (settings?: RelativeOrbSettings) => {
    const tab = recallSubTab("relativechart");
    const target = relativeReturnTarget.current ?? loadRelativeReturnTarget();
    if (target && "localId" in target) {
      rememberRelativeOrbs(target.pairIdentity, settings);
      calculateEpoch.current++;
      setCalculating(false);
      show(null);
      push({ page: "chart", step: "result", menu: "relativechart", subtab: tab, localId: target.localId });
      // Reuse the guarded archive restore path, including missing-record handling.
      window.dispatchEvent(new PopStateEvent("popstate"));
      return;
    }
    const userId = getSession()?.user.id;
    const currentGeneration = getSessionGeneration();
    const usable = (view: { chart: Chart; provenance: ResultProvenance } | null | undefined) =>
      view?.chart.kind === "synastry" && (view.provenance.origin !== "cloud" ||
        (view.provenance.userId === userId && isSessionCurrent(view.provenance.generation)));
    const targetView = target && "viewId" in target
      ? views.current.get(target.viewId) ?? loadWorkbenchView(target.viewId, userId, currentGeneration)
      : null;
    const memoryEntry = !target ? Array.from(views.current.entries()).reverse().find(([, view]) => usable(view)) : undefined;
    const saved = target && "viewId" in target
      ? usable(targetView) && targetView ? { id: target.viewId, view: targetView } : null
      : memoryEntry ? { id: memoryEntry[0], view: memoryEntry[1] }
      : loadLatestWorkbenchView("synastry", userId, currentGeneration);
    if (!saved) {
      autoStartTechnique("synastry", "relativechart", tab);
      return;
    }
    rememberRelativeOrbs(target?.pairIdentity || relativePairIdentity(saved.view.chart.params), settings);
    calculateEpoch.current++;
    setCalculating(false);
    views.current.set(saved.id, saved.view);
    show(saved.view);
    push({ page: "chart", step: "result", menu: "relativechart", subtab: tab, viewId: saved.id,
      ...(saved.view.provenance.origin === "local" ? { localId: saved.view.provenance.id } : {}) });
  };

  const applyProfileToForm = (profile: UserProfile) => {
    setFormError("");
    setDirectionSource(null);
    setDirectionRecoveryRequired(false);
    setActiveProfile(profile);
    // This can synchronously emit the same event listened to below.
    applyingProfile.current = true;
    try { setActiveProfileId(profile.id); } finally { applyingProfile.current = false; }
    setShowTimeEdit(false);
    const nextIdentity = identityForProfile(profile);
    setFormSource("profile");
    saveWorkbenchSource(kind, nextIdentity, "profile");
    const savedDraft = loadWorkbenchDraft(kind, workbenchDraftIdentity(nextIdentity, "profile"));
    const profileDraft = Object.fromEntries(Object.entries(savedDraft).filter(([key]) =>
      !["name", "date", "time", "zone", "latitude", "longitude", "gender", "cityName", "place"].includes(key)));
    setFormDraft(profileDraft);
    saveWorkbenchDraft(kind, workbenchDraftIdentity(nextIdentity, "profile"), profileDraft);
    if (directionContext) {
      // The direction controller calculates its own full native radix. Invalidate
      // older general calculations so they cannot navigate away on completion.
      calculateEpoch.current++;
      setCalculating(false);
      // Re-selecting even the same profile replaces a temporary direction
      // source; refreshing this history entry must not revive the old source.
      if (route.current.viewId) {
        const { viewId: _temporaryViewId, ...next } = route.current;
        route.current = next;
        history.replaceState({ ...history.state, horosa: next }, "", routeHash(next));
      }
      return;
    }
    if (chart || step === "result") {
      triggerTechnique(
        kind,
        {
          date: profile.date,
          time: profile.time,
          zone: profile.zone,
          latitude: profile.latitude,
          longitude: profile.longitude,
          gender: profile.gender,
          cityName: profile.cityName,
          place: profile.cityName,
        },
        profile.name,
        {profileKey: profileKey(profile)},
      );
    }
  };

  useEffect(() => {
    const handler = (event: Event) => {
      if (applyingProfile.current) return;
      const prof = getActiveProfile();
      const eventId = (event as CustomEvent<{ profileId?: string }>).detail?.profileId;
      // An unsaved celebrity can be selected by the modal even though it is
      // not returned by getActiveProfile; its callback supplies the profile.
      if (eventId && eventId !== prof.id) return;
      const token = { key: profileKey(prof) };
      handledProfileEvent.current = token;
      queueMicrotask(() => { if (handledProfileEvent.current === token) handledProfileEvent.current = null; });
      applyProfileToForm(prof);
    };
    window.addEventListener("horosa:active_profile_changed", handler);
    return () => window.removeEventListener("horosa:active_profile_changed", handler);
  }, [chart, step, kind, page, mode, aiUsesDirectionSource]);

  useEffect(() => {
    const restore = async () => {
      // History or an archive selection supersedes any older calculation.
      calculateEpoch.current++;
      setCalculating(false);
      setFormError("");
      const token = ++routeEpoch.current;
      const stored: Route | undefined = history.state?.horosa;
      const next: Route =
        stored && routeHash(stored) === location.hash ? stored : readRoute();
      const previous = route.current;
      if (next.page === "home" && previous.page === "chart" && recentEntryId.current && previous.viewId === recentEntryId.current) {
        restoreRecentFocus.current = true;
      }
      rememberPageExit(next.page);
      if (next.page === "ai") {
        aiUsesDirectionSourceRef.current = history.state?.aiUsesDirectionSource === true;
        setAiUsesDirectionSource(aiUsesDirectionSourceRef.current);
        if (route.current.page !== "ai") {
          const previousAi = lastAiRoute.current;
          setReuseAiChart(previousAi?.generation === getSessionGeneration() && !previousAi.direction && !aiUsesDirectionSourceRef.current);
        }
      }
      route.current = next;
      const ownsRoute = () =>
        token === routeEpoch.current &&
        route.current === next &&
        routeHash(next) === location.hash;
      setPage(next.page);
      setStep(next.step);
      if (next.page === "lidian") setLidianSubtab(next.subtab);
      if (next.page === "chart") {
        setMenuId(next.mode === "direction" ? "direction" : next.menu);
        setSubtabId(next.subtab);
        if (next.step === "input" && next.inputKind) {
          setKind(next.inputKind as Kind);
          const source = loadWorkbenchSource(next.inputKind, profileIdentityRef.current);
          setFormSource(source);
          setFormDraft(loadWorkbenchDraft(next.inputKind, workbenchDraftIdentity(profileIdentityRef.current, source)));
        } else if (next.menu) {
          const selection = resolveWorkbench(next.menu, next.subtab);
          if (selection?.kind) setKind(selection.kind as Kind);
        }
      }
      if (next.step === "input") {
        setCoordinatesCollapsed(false);
      }
      setAuth(next.modal === "auth" ? "login" : null);
      setSaveChart(
        next.modal === "save" || next.save
          ? (pendingSave.current?.chart ?? null)
          : null,
      );
      const restoreArtsSource = (view: WorkbenchView): boolean => {
        const target = next.page === "chart" && next.step === "result" && next.menu === "mingother"
          ? resolveWorkbench(next.menu, next.subtab)?.kind : undefined;
        if (!target || !["dongya", "zhufang"].includes(target) || view.chart.kind === target) return false;
        triggerTechnique(target, view.chart.params, view.chart.name, {profileKey: view.profileKey ?? ""});
        return true;
      };
      if (!next.viewId && !next.localId) {
        setDirectionSource(null);
        setDirectionRecoveryRequired(false);
        if (currentView.current) restoreArtsSource(currentView.current);
        return;
      }
      const view = next.viewId
        ? views.current.get(next.viewId) ?? loadWorkbenchView(next.viewId, getSession()?.user.id, getSessionGeneration())
        : undefined;
      if ((next.page === "chart" && (next.mode === "direction" || next.menu === "direction")) ||
          (next.page === "ai" && history.state?.aiUsesDirectionSource === true)) {
        const restoredSource = temporaryDirectionSource(view, next.viewId, profileIdentityRef.current);
        setDirectionSource(restoredSource);
        setDirectionRecoveryRequired(Boolean(next.viewId && !restoredSource));
      } else {
        setDirectionSource(null);
        setDirectionRecoveryRequired(false);
      }
      if (view) {
        if (next.viewId) views.current.set(next.viewId, view);
        if (!restoreArtsSource(view)) show(view);
        return;
      }
      if (next.localId) {
        try {
          const record = await archiveRepository.getLocal(next.localId);
          if (!ownsRoute()) return;
          if (record?.chart?.calculationFormat === "pc-v1") {
            show(null);
            setPcChart(record.chart as unknown as PcChart);
          } else if (record?.chart) {
            if (!next.menu && !next.subtab) {
              const zeriSubtab = zeriCaseSubtab(record);
              const auxSubtab = isElectionCase(record) ? "election" : isMundaneCase(record) ? "mundane" : isHoraryCase(record) ? "horary" : undefined;
              const caseMenu = zeriSubtab ? "zeri" : auxSubtab ? "auxchart" : undefined;
              const caseSubtab = zeriSubtab ?? auxSubtab;
              if (caseMenu && caseSubtab) {
                next.menu = caseMenu; next.subtab = caseSubtab;
                setMenuId(caseMenu); setSubtabId(caseSubtab);
                history.replaceState({ ...history.state, horosa: next }, "", routeHash(next));
              }
            }
            const restoredChart = record.chart.kind === "bazi"
              ? alignBaziChartIfRaw(record.chart as any)
              : record.chart;
            show({
              chart: {
                ...restoredChart,
                name: record.name,
                notes: record.notes,
                recordType: record.recordType,
                settings: record.settings,
              },
              provenance: { origin: "local", id: record.id },
            });
          } else {
            show(null);
            setNotice("此本地档案不存在或仍待适配，请在本地列表查看原始资料。");
          }
        } catch {
          if (ownsRoute())
            setNotice("无法读取本地档案，请检查存储权限后重试。");
        }
      } else if (next.viewId && next.page === "chart" && next.step === "result") {
        show(null);
        setStep("input");
      }
    };
    const scrollRestoration = history.scrollRestoration;
    if (scrollRestoration) history.scrollRestoration = "manual";
    history.replaceState(
      { ...history.state, horosa: route.current },
      "",
      routeHash(route.current),
    );
    window.addEventListener("popstate", restore);
    window.addEventListener("hashchange", restore);
    restore();
    const network = () => setOnline(navigator.onLine);
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    return () => {
      calculateEpoch.current++;
      routeEpoch.current++;
      window.removeEventListener("popstate", restore);
      window.removeEventListener("hashchange", restore);
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
      if (scrollRestoration) history.scrollRestoration = scrollRestoration;
    };
  }, []);

  // 温启「直接显示上次的盘」：仅桌面壳、无深链、指针在 7 天内时，走既有 localId 恢复管线。
  useEffect(() => {
    if (typeof localStorage === "undefined") return;
    // 清掉旧版原版快照键（不同结构，不混用）
    try { localStorage.removeItem("horosa.boot.lastChart.legacy"); } catch {}
    const ptr = shouldRestoreBoot({
      isDesktop: isTauri(),
      hasRouteHash: typeof location !== "undefined" && !!location.hash && location.hash !== "#",
    });
    if (!ptr) return;
    const next = { ...route.current, page: "chart", step: "result", localId: ptr.localId } as Route;
    history.replaceState({ horosa: next }, "", routeHash(next));
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, []);

  useEffect(() => {
    let currentGeneration = getSessionGeneration();
    const handler = () => {
      const next = getSessionGeneration();
      if (next !== currentGeneration) {
        saveOperations.current = saveOperations.current.filter(
          (operation) => !operation.cloudOrigin,
        );
        for (const [id, view] of views.current)
          if (view.provenance.origin === "cloud") views.current.delete(id);
        if (currentView.current?.provenance.origin === "cloud") {
          currentView.current = null;
          setChart(null);
          if (
            route.current.page !== "chart" ||
            route.current.step !== "result" ||
            !route.current.localId
          )
            setStep("input");
        }
        if (pendingSave.current?.provenance.origin === "cloud") {
          pendingSave.current = null;
          setSaveChart(null);
        }
        setBusy(false);
        setNotice("");
        currentGeneration = next;
        updateGeneration(next);
      }
      updateSession(getSession());
    };
    window.addEventListener("horosa:session", handler);
    // SQLite is optional: when the Rust service is present, profiles are
    // hydrated/merged once; otherwise the browser cache remains authoritative.
    void hydrateProfilesFromBackend();
    return () => window.removeEventListener("horosa:session", handler);
  }, []);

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
        )
          throw Error("invalid directory");
        if (alive) {
          const merged = [
            ...data,
            ...CLIENT_STANDALONE_MODULES.filter(
              (c) => !data.some((d) => d.kind === c.kind),
            ),
          ];
          setModules(merged);
          setCatalogNotice("");
        }
      })
      .catch(() => {
        if (alive) {
          // 目录是静态真值，不是计算结果：接口不可用时使用本机完整目录，
          // 让本地面板（黄历/塔罗/风水/玄学史等）仍可进入；需要后端的技法
          // 在排盘时按真实错误 fail-closed，不伪造结果。
          setModules([
            ...COMPLETE_MODULE_DIRECTORY,
            ...CLIENT_STANDALONE_MODULES.filter(
              (c) => !COMPLETE_MODULE_DIRECTORY.some((d) => d.kind === c.kind),
            ),
          ]);
          setCatalogNotice("模块目录接口不可用，已使用本机完整目录；需后端的技法会在排盘时如实报错。");
        }
      });
    return () => {
      alive = false;
    };
  }, [readyCount]);

  async function perform(fn: () => Promise<void>) {
    if (busy) return;
    const origin = getSessionGeneration();
    setBusy(true);
    setNotice("");
    try {
      await fn();
    } catch (e) {
      if (isSessionCurrent(origin))
        setNotice(e instanceof Error ? e.message : "操作失败，请重试");
    } finally {
      if (isSessionCurrent(origin)) setBusy(false);
    }
  }

  function navigate(next: string) {
    if (next !== route.current.page) {
      const previousAi = lastAiRoute.current;
      if (next === "lidian") {
        push({ page: next, step: "input", subtab: lidianSubtab });
      } else if (next === "ai" && previousAi?.generation === generation) {
        const aiRoute = previousAi.route;
        if (previousAi.direction) {
          const id = aiRoute.viewId;
          const view = id ? views.current.get(id) ?? loadWorkbenchView(id, session?.user.id, generation) : null;
          const source = temporaryDirectionSource(view, id, profileIdentity);
          setDirectionSource(source);
          setDirectionRecoveryRequired(Boolean(id && !source));
        }
        push({ ...aiRoute, modal: undefined, save: undefined }, previousAi.direction);
      } else {
        push({ ...route.current, page: next, modal: undefined, save: undefined });
      }
    }
    setNotice("");
  }

  useEffect(() => {
    if (page === "profile" && session) void refreshAccountProfile().catch(() => {});
  }, [page, generation]);

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!modules.some((module) => module.kind === kind)) {
      setFormError("当前技法不在本机目录中，请重新选择后再排盘。");
      return;
    }
    const f = new FormData(event.currentTarget);
    let options;
    try {
      options = manticCastOptions(kind, {
        ...(kind === "jinkou" ? { difen: "auto" } : {}),
        ...(kind === "india" && chart?.kind === "india" ? chart.params.options : {}),
        ...serializeOptions(f, selectedModule),
      });
      setFormError("");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "模块参数无效");
      return;
    }
    if (calculating) return;
    const epoch = ++calculateEpoch.current;
    const profileFields = {
      date: activeProfile.date, time: activeProfile.time, zone: activeProfile.zone,
      latitude: String(activeProfile.latitude), longitude: String(activeProfile.longitude),
      gender: activeProfile.gender, cityName: activeProfile.cityName ?? "",
    };
    const requestProfileKey = formSource === "profile" && Object.entries(profileFields).every(([name, value]) => String(f.get(name) ?? "") === value)
      ? profileKey(activeProfile) : undefined;
    const temporaryOwnerKey = kind === "astrology" && !requestProfileKey ? profileIdentity : undefined;
    setCalculating(true);
    setNotice("");

    const effCityName =
      (f.get("cityName") as string | null) ??
      (f.get("place") as string | null) ??
      activeProfile.cityName;

    if (isClientComputedKind(kind)) {
      const nowIso = new Date().toISOString();
      const clientChart: Chart = {
        kind,
        name: String(f.get("name") || (selectedModule ? selectedModule.label : "排盘")),
        coreVersion: "client-interactive-1.0",
        calculatedAt: nowIso,
        params: {
          date: String(f.get("date") || nowIso.slice(0, 10)),
          time:
            String(f.get("time")).length === 5
              ? `${f.get("time")}:00`
              : String(f.get("time") || "12:00:00"),
          zone: String(f.get("zone") || "+08:00"),
          gender: String(f.get("gender") || "male"),
          latitude: Number(f.get("latitude") || 39.9),
          longitude: Number(f.get("longitude") || 116.4),
          cityName: effCityName,
          place: effCityName,
          hsys: Number(f.get("hsys") !== null && f.get("hsys") !== "" ? f.get("hsys") : 1),
          zodiacal: Number(f.get("zodiacal") || 0),
          ...(selectedModule?.optionFields?.length ? { options } : {}),
        },
        result: {},
      };
      setCalculating(false);
      openResult(clientChart, { origin: "anonymous" }, requestProfileKey, temporaryOwnerKey);
      return;
    }

    const requestParams = {
      date: f.get("date"),
      time:
        String(f.get("time")).length === 5
          ? `${f.get("time")}:00`
          : f.get("time"),
      zone: f.get("zone"),
      latitude: Number(f.get("latitude")),
      longitude: Number(f.get("longitude")),
      cityName: effCityName,
      place: effCityName,
      gender: f.get("gender"),
      hsys: Number(f.get("hsys") !== null && f.get("hsys") !== "" ? f.get("hsys") : 1),
      zodiacal: Number(f.get("zodiacal") || 0),
      ...(hasManticCastOptions(kind) || selectedModule.optionFields.length ? { options } : {}),
    };
    preloadResultWorkspace(kind);
    publicApi<Chart>("/charts/calculate", "POST", {
      kind,
      name: f.get("name"),
      params: requestParams,
    })
      .then((data) => {
        if (epoch === calculateEpoch.current) {
          const computed = kind === "bazi" ? enrichBaziChart(data, requestParams) : data;
          // The HTTP contract omits display-only place names. Retain the exact
          // input name on the local result without changing calculation inputs.
          const pairLabels = kind === "synastry" || kind === "composite" ? {
            name: String(f.get("name") ?? ""),
            secondName: String(f.get("option.secondName") ?? ""),
            secondCityName: String(f.get("option.secondCityName") ?? ""),
          } : {};
          const chartWithLocation = { ...computed, params: { ...computed.params,
            cityName: effCityName, place: effCityName, ...pairLabels } };
          openResult(
            chartWithLocation,
            { origin: "anonymous" },
            requestProfileKey,
            temporaryOwnerKey,
          );
        }
      })
      .catch((error) => {
        if (epoch === calculateEpoch.current)
          setFormError(techniqueCalculationErrorMessage(error, kind, selectedModule.label));
      })
      .finally(() => {
        if (epoch === calculateEpoch.current) setCalculating(false);
      });
  }

  function chartWithSanshiOptions(source: Chart, options: Record<string, string | number | boolean>, workspace: Record<string, string | number>): Chart {
    return { ...source, params: { ...source.params, ...workspace,
      ...(options.sex === 0 || options.sex === 1 ? { gender: options.sex === 0 ? "female" : "male" } : {}),
      options: { ...source.params.options, ...options } } };
  }

  function persistSanshiWorkspace(view: { chart: Chart; provenance: ResultProvenance; profileKey?: string | null },
    options: Record<string, string | number | boolean>, workspace: Record<string, string | number>, completeChart?: Chart) {
    // Editing an archived course creates a session copy; the archive itself is
    // changed only if the user explicitly saves it again.
    const detachArchive = Boolean(route.current.localId);
    const id = detachArchive || !route.current.viewId ? newLocalId() : route.current.viewId;
    const provenance: ResultProvenance = view.provenance.origin === "local" ? { origin: "anonymous" } : view.provenance;
    const draft = chartWithSanshiOptions(view.chart, options, workspace);
    const staleSanshi = draft.kind === 'sanshi' && (draft.result as any)?.schema === 'sanshi-case-v1' &&
      canonicalSourceValue(draft.params) !== canonicalSourceValue(view.chart.params);
    const updated = { ...view, provenance, chart: completeChart ?? (staleSanshi ? { ...draft, result: {} } : draft) };
    views.current.set(id, updated);
    const saved = saveWorkbenchView(id, updated);
    if (detachArchive || !route.current.viewId) {
      const { localId: _archiveId, ...currentRoute } = route.current;
      const next = { ...currentRoute, viewId: id };
      route.current = next;
      history.replaceState({ ...history.state, horosa: next }, "", routeHash(next));
    }
    if (!saved) setNotice("本次设置无法保留到刷新后；可先保存到本地档案。");
  }

  function updateSanshiOptions(source: Chart, options: Record<string, string | number | boolean>) {
    const view = currentView.current;
    if (!view || view.chart !== source || !["sanshi", "suzhan", "jinkou", "wuzhao", "taixuan", "jingjue", "shenyishu", "yizhangjing", "cetian-yiyu", "xianqin", "heluo", "zhengchuan", "liureng-gods", "liureng", "liuren"].includes(source.kind)) return;
    if (view.provenance.origin === "cloud" &&
        (view.provenance.userId !== getSession()?.user.id || !isSessionCurrent(view.provenance.generation))) return;
    const prior = liveSanshiOptions.current;
    const workspace = prior?.source === source ? prior.workspace : {};
    liveSanshiOptions.current = { source, options, workspace };
    persistSanshiWorkspace(view, options, workspace);
  }

  function updateSanshiWorkspace(source: Chart, patch: Record<string, string | number>) {
    const view = currentView.current;
    if (!view || view.chart !== source || source.kind !== "sanshi") return;
    if (view.provenance.origin === "cloud" &&
        (view.provenance.userId !== getSession()?.user.id || !isSessionCurrent(view.provenance.generation))) return;
    const prior = liveSanshiOptions.current;
    const options = prior?.source === source ? prior.options : {};
    const workspace = { ...(prior?.source === source ? prior.workspace : {}), ...patch };
    liveSanshiOptions.current = { source, options, workspace };
    persistSanshiWorkspace(view, options, workspace);
  }

  function updateTaiyiWorkspace(source: Chart, current: Chart) {
    const view = currentView.current;
    if (!view || view.chart !== source || source.kind !== 'taiyi') return;
    if (view.provenance.origin === 'cloud' &&
        (view.provenance.userId !== getSession()?.user.id || !isSessionCurrent(view.provenance.generation))) return;
    const prior = liveTaiyiWorkspace.current;
    if (prior?.source === source && canonicalSourceValue(prior.current) === canonicalSourceValue(current)) return;
    liveTaiyiWorkspace.current = { source, current };
    const detachArchive = Boolean(route.current.localId);
    const id = detachArchive || !route.current.viewId ? newLocalId() : route.current.viewId;
    const provenance: ResultProvenance = view.provenance.origin === 'local' ? { origin: 'anonymous' } : view.provenance;
    const updated = { ...view, provenance, chart: current };
    views.current.set(id, updated);
    if (!saveWorkbenchView(id, updated)) setNotice('本次太乙设置无法保留到刷新后；可先保存到本地档案。');
    if (detachArchive || !route.current.viewId) {
      const { localId: _archiveId, ...currentRoute } = route.current;
      const next = { ...currentRoute, viewId: id };
      route.current = next;
      history.replaceState({ ...history.state, horosa: next }, '', routeHash(next));
    }
  }

  function updateSanshiSnapshot(source: Chart, snapshot: string) {
    const view = currentView.current;
    if (!snapshot || !view || view.chart !== source || source.kind !== 'sanshi') return;
    if (view.provenance.origin === 'cloud' &&
        (view.provenance.userId !== getSession()?.user.id || !isSessionCurrent(view.provenance.generation))) return;
    const live = liveSanshiOptions.current;
    if (live?.source !== source) return;
    try {
      const complete = sanshiCaseForArchive(source, resolveTechniqueSnapshotForChart('sanshiunited', source));
      persistSanshiWorkspace(view, live.options, live.workspace, complete);
    } catch { /* Pending results keep their draft inputs until all three boards are ready. */ }
  }

  function updateLiuyaoWorkspace(source: Chart, params: Chart["params"]) {
    const view = currentView.current;
    const prior = liveLiuyaoEdit.current;
    if (!view || source.kind !== "guazhan" || view.chart.kind !== "guazhan" ||
        (view.chart !== source && !(prior?.source === source && prior.updated === view.chart))) return;
    if (view.provenance.origin === "cloud" &&
        (view.provenance.userId !== getSession()?.user.id || !isSessionCurrent(view.provenance.generation))) return;
    const updatedChart = { ...view.chart, params };
    const provenance: ResultProvenance = view.provenance.origin === "local"
      ? { origin: "anonymous" } : view.provenance;
    const updatedView = { ...view, chart: updatedChart, provenance };
    const id = route.current.viewId || newLocalId();
    views.current.set(id, updatedView);
    const saved = saveWorkbenchView(id, updatedView);
    show(updatedView);
    liveLiuyaoEdit.current = { source, updated: updatedChart };
    if (!route.current.viewId || route.current.localId) {
      const { localId: _archiveId, ...currentRoute } = route.current;
      const next = { ...currentRoute, viewId: id };
      route.current = next;
      history.replaceState({ ...history.state, horosa: next }, "", routeHash(next));
    }
    if (!saved) setNotice("本次时地修改无法保留到刷新后；可先保存到本地档案。");
  }

  function updateTarotWorkspace(source: Chart, result: Record<string, unknown> | null) {
    const view = currentView.current;
    const prior = liveTarotEdit.current;
    if (!view || source.kind !== "tarot" || view.chart.kind !== "tarot" ||
        (view.chart !== source && !(prior?.source === source && prior.updated === view.chart))) return;
    if (view.provenance.origin === "cloud" &&
        (view.provenance.userId !== getSession()?.user.id || !isSessionCurrent(view.provenance.generation))) return;
    const raw = view.chart.result;
    const nextResult: Record<string, unknown> = raw && typeof raw === "object" && !Array.isArray(raw)
      ? { ...raw } : {};
    if (result) nextResult.tarot = result; else delete nextResult.tarot;
    const updatedChart = { ...view.chart, result: nextResult };
    const provenance: ResultProvenance = view.provenance.origin === "local"
      ? { origin: "anonymous" } : view.provenance;
    const updatedView = { ...view, chart: updatedChart, provenance };
    const id = route.current.viewId || newLocalId();
    views.current.set(id, updatedView);
    const saved = saveWorkbenchView(id, updatedView);
    show(updatedView, true);
    liveTarotEdit.current = { source, updated: updatedChart };
    if (!route.current.viewId || route.current.localId) {
      const { localId: _archiveId, ...currentRoute } = route.current;
      const next = { ...currentRoute, viewId: id };
      route.current = next;
      history.replaceState({ ...history.state, horosa: next }, "", routeHash(next));
    }
    if (!saved) setNotice("本次塔罗结果无法保留到刷新后；可先保存到本地档案。");
  }

  function updateLingqiWorkspace(source: Chart, workspace: import("./renderers/LingQiJingBoard").LingQiWorkspace | null) {
    const view = currentView.current;
    const prior = liveLingqiEdit.current;
    if (!view || source.kind !== "lingqijing" || view.chart.kind !== "lingqijing" ||
        (view.chart !== source && !(prior?.source === source && prior.updated === view.chart))) return;
    if (view.provenance.origin === "cloud" &&
        (view.provenance.userId !== getSession()?.user.id || !isSessionCurrent(view.provenance.generation))) return;
    if (!workspace) {
      liveLingqiEdit.current = { source, updated: view.chart, valid: false };
      return;
    }
    const updatedChart: Chart = { ...view.chart, params: { ...view.chart.params, ...workspace.params }, result: workspace.result };
    if (JSON.stringify(updatedChart.params) === JSON.stringify(view.chart.params) && JSON.stringify(updatedChart.result) === JSON.stringify(view.chart.result)) {
      liveLingqiEdit.current = { source, updated: view.chart, valid: true };
      return;
    }
    const provenance: ResultProvenance = view.provenance.origin === "local" ? { origin: "anonymous" } : view.provenance;
    const updatedView = { ...view, chart: updatedChart, provenance };
    const id = route.current.viewId || newLocalId();
    views.current.set(id, updatedView);
    const saved = saveWorkbenchView(id, updatedView);
    show(updatedView, true);
    liveLingqiEdit.current = { source, updated: updatedChart, valid: true };
    if (!route.current.viewId || route.current.localId) {
      const { localId: _archiveId, ...currentRoute } = route.current;
      const next = { ...currentRoute, viewId: id };
      route.current = next;
      history.replaceState({ ...history.state, horosa: next }, "", routeHash(next));
    }
    if (!saved) setNotice("本次灵棋结果无法保留到刷新后；可先保存到本地档案。");
  }

  function updateLiuyaoSaveParams(source: Chart, params: Chart["params"] | null) {
    const view = currentView.current;
    if (!view || view.chart !== source || source.kind !== "guazhan") return;
    if (view.provenance.origin === "cloud" &&
        (view.provenance.userId !== getSession()?.user.id || !isSessionCurrent(view.provenance.generation))) return;
    liveLiuyaoSave.current = { source, params };
  }

  function save() {
    if (!canSaveCurrent) return;
    if (directionContext) {
      if (!directionCurrentChart) return;
      prepareSave(directionCurrentChart, { origin: "anonymous" }, sourceSignature(directionCurrentChart));
      return;
    }
    const view = currentView.current;
    if (!view) return;
    const live = liveSanshiOptions.current;
    let value = live && live.source === view.chart ? chartWithSanshiOptions(view.chart, live.options, live.workspace) : view.chart;
    if (view.chart.kind === "guazhan") {
      const snapshot = liveLiuyaoSave.current;
      if (!snapshot || snapshot.source !== view.chart || !snapshot.params) {
        setNotice("当前六爻尚未成盘，请先完成起卦并检查事盘设置。");
        return;
      }
      value = { ...view.chart, params: snapshot.params };
    }
    if (SMALL_DIVINATION_KEYS.includes(view.chart.kind as typeof SMALL_DIVINATION_KEYS[number])) {
      try { value = smallDivinationCaseForArchive(value, resolveTechniqueSnapshotForChart(view.chart.kind, view.chart)); }
      catch (error) { setNotice(error instanceof Error ? error.message : "当前术数无法保存。"); return; }
    }
    if (view.chart.kind === "sanshi") {
      try { value = sanshiCaseForArchive(view.chart, resolveTechniqueSnapshotForChart('sanshiunited', view.chart)); }
      catch (error) { setNotice(error instanceof Error ? error.message : "当前三式盘无法保存。"); return; }
    }
    if (view.chart.kind === "taiyi") {
      try { value = taiyiCaseForArchive(view.chart, resolveTechniqueSnapshotForChart('taiyi', view.chart)); }
      catch (error) { setNotice(error instanceof Error ? error.message : "当前太乙盘无法保存。"); return; }
    }
    if (view.chart.kind === "wangji") {
      try { value = huangjiCaseForArchive(value, resolveTechniqueSnapshotForChart('huangji', view.chart)); }
      catch (error) { setNotice(error instanceof Error ? error.message : "当前皇极盘无法保存。"); return; }
    }
    if (view.chart.kind === "guice") {
      try { value = guiceCaseForArchive(value, resolveTechniqueSnapshotForChart('guice', view.chart)); }
      catch (error) { setNotice(error instanceof Error ? error.message : "轨策事盘无法保存。"); return; }
    }
    if (view.chart.kind === "tarot") {
      if (liveTarotEdit.current?.updated !== view.chart) {
        setNotice("当前塔罗尚未完成抽牌，请等待计算成功后保存。");
        return;
      }
      try { value = tarotCaseForArchive(value); }
      catch (error) { setNotice(error instanceof Error ? error.message : "塔罗事盘无法保存。"); return; }
    }
    if (view.chart.kind === "lingqijing" && (!liveLingqiEdit.current?.valid || liveLingqiEdit.current.updated !== view.chart)) {
      setNotice("当前灵棋经尚未成卦，请等待起卦完成后保存。");
      return;
    }
    prepareSave(value, view.provenance);
  }

  function prepareSave(value: SavedCalculation, source: ResultProvenance, directionSourceSignature?: string) {
    validateCalculation(value);
    const snapshot = cloneJson(value);
    pendingSave.current = { chart: snapshot, provenance: source, directionSourceSignature };
    setSaveChart(snapshot);
    setSaveKey(newLocalId());
    push({ ...route.current, modal: "save" });
  }

  function completeAuthentication(value: Session, mode: "login" | "register") {
    if (route.current.modal !== "auth") return;
    setSession(value);
    setAuth(null);
    closeModal();
    setNotice(mode === "register" ? "注册成功，已登录" : "登录成功");
  }

  // ── 顶栏动作（填充 AppShell 的 header 插槽）────────────────────────────
  const isDesktopLayout = useDesktopLayout();
  const isDarkAppearance = getThemeTokens(resolveThemeId(theme)).meta.isDark;
  // 同一引擎 kind 被多个**独立模块**复用时（占星/星运 都用 astrology），标题必须取当前菜单，
  // 否则星运板会顶着一个「占星星盘」的标题 —— 那正是拆分前的老问题。
  const kindOwnedByOtherMenu = Boolean(activeMenu && menuForKind(kind)?.id !== activeMenu.id);
  const topBarKindLabel =
    activeSubtab?.label ??
    (kindOwnedByOtherMenu ? activeMenu?.label : undefined) ??
    moduleForKind?.label ??
    activeMenu?.label ??
    selectedModule.label;
  const mobilePageLabel = page === "chart" ? topBarKindLabel : ({
    home: "观象", ai: "问策", profile: "我的", history: "命盘档案", techniques: "万象",
    lidian: "历典", astrodata: "名人星盘", xuanshi: "玄学史", planetarium: "天文馆", member: "会员与订单",
  } as Record<string, string>)[page] || topBarKindLabel;

  /** 「新命盘」：生辰默认取此刻，回到输入页重新起盘（草稿优先于档案）。 */
  function startNewChart() {
    setFormError("");
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, "0");
    const draft = {
      date: now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate()),
      time: pad(now.getHours()) + ":" + pad(now.getMinutes()),
    };
    setFormSource("temporary");
    saveWorkbenchSource(kind, profileIdentity, "temporary");
    setFormDraft(draft);
    saveWorkbenchDraft(kind, workbenchDraftIdentity(profileIdentity, "temporary"), draft);
    setShowTimeEdit(false);
    push({
      page: "chart",
      step: "input",
      inputKind: kind,
      ...(activeMenu?.id ? { menu: activeMenu.id } : {}),
      ...(activeSubtab?.id ? { subtab: activeSubtab.id } : {}),
    });
    setNotice("已新建空白命盘：生辰默认取此刻，可直接排盘，或改回当前主档案。");
  }

  /** 「重算当前」：按当前结果命盘记下的参数重算，不改档案。 */
  function recalculateChart() {
    if (!chart) return;
    triggerTechnique(chart.kind, chart.params, chart.name, chart.kind === "astrology" ? { force: true } : undefined);
  }

  function editWorkbenchInput() {
    push({ ...route.current, step: "input", inputKind: kind, viewId: undefined, localId: undefined });
  }

  const canExportCurrent = directionContext
    ? Boolean(directionCurrentChart) && directionWorkspaceStatus === "ready"
    : page !== "chart" || step !== "result" || Boolean(pcChart) || resultActionsReady;
  const canSaveCurrent = directionContext ? Boolean(directionCurrentChart)
    : Boolean(chart) && (page !== "chart" || step !== "result" || resultActionsReady);
  const aiExportChart = page === "ai" ? aiWorkspace?.chart ?? null : chart;
  const exportIdentity = `${routeEpoch.current}:${page}:${step}:${activeMenu?.id}:${activeSubtab?.id}:${sourceSignature(directionContext ? directionCurrentChart : aiExportChart)}`;
  const latestExportIdentity = useRef(exportIdentity);
  latestExportIdentity.current = exportIdentity;

  /** AI 导出组稿：正文只取该技法真实判读快照，缺失时如实说明。 */
  function currentExportDocument() {
    const fromDirection = directionContext;
    const technique = DIRECTION_TECHNIQUES.find((item) => item.key === directionTab);
    const auxiliary = !fromDirection && page === "chart" && activeMenu?.id === "auxchart"
      ? buildAuxiliaryExportDocument({subtab:activeSubtab,chart,profileName:activeProfile.name}) : null;
    if(auxiliary)return auxiliary;
    return buildAiExportDocument({
      kind: fromDirection ? (directionTab === "progressions" ? "prog" : directionTab) : page === "ai" ? aiExportChart?.kind ?? kind : kind,
      chart: fromDirection ? directionCurrentChart : (page === "ai" ? aiExportChart : currentSanshiChart(chart)),
      profileName: fromDirection ? directionProfile.name : activeProfile.name,
      ...(fromDirection ? { requireMatchingChart: true, label: technique?.name ?? "星运" } : {}),
    });
  }

  async function preparedExportDocument() {
    const identity = exportIdentity;
    if (!directionContext && page === 'chart' && activeMenu?.id === 'auxchart' && activeSubtab?.id === 'relocation') {
      setNotice('正在准备重置盘完整资料…');
      try { await prepareTechniqueSnapshot('relocation', sourceSignature(chart)); }
      catch (error) {
        if (latestExportIdentity.current === identity) setNotice(error instanceof Error ? error.message : '重置盘资料准备失败，请重试');
        return null;
      }
    }
    if (latestExportIdentity.current !== identity) return null;
    return currentExportDocument();
  }

  async function copyAiExport() {
    if (!canExportCurrent) return;
    const document = await preparedExportDocument();
    if (!document) return;
    const ok = await copyAiExportText(document.text);
    setNotice(ok ? "已复制判读文本到剪贴板" : "复制失败：浏览器未授权剪贴板，请改用「导出 TXT」");
  }

  async function exportAi(format: AiExportFormat) {
    if (!canExportCurrent) return;
    const exportDocument = await preparedExportDocument();
    if (!exportDocument) return;
    const delivery = await exportAiDocument(exportDocument, format);
    const label = format === "word" ? "Word（.docx）" : format.toUpperCase();
    const hint = exportDocument.hasSnapshot ? "" : "（该技法暂无判读快照，正文只含命盘参数）";
    setNotice(delivery === "print" ? "未能直接生成 PDF，已打开打印视图；请选择“另存为 PDF”" + hint
      : delivery === "download" ? "已生成 " + label + hint
      : "导出失败：请检查浏览器下载和弹窗权限后重试");
  }

  function changePaperTone(nextTone: PaperTone) {
    setPaperTone(nextTone);
    savePaperTone(nextTone);
  }

  function toggleAppearance() {
    setTheme(isDarkAppearance ? "paper" : "ink");
  }

  async function signOutFromTopBar() {
    const pending = logout();
    const origin = getSessionGeneration();
    await pending;
    if (isSessionCurrent(origin)) setNotice("已退出登录");
  }

  /**
   * 技法选择器里没有 kind 的入口（页面型菜单、星运子页）：按「菜单 → 子页」解析后
   * 落到对应页面 / 星运模式 / 该子页真实 kind，保证没有点了不动的菜单项。
   */
  function openSmallTools() {
    setOpenedSmallTools(true);
    setShowSmallTools(true);
  }

  function openPickerTarget(nextMenuId: string, nextSubtabId?: string, nextView?: string) {
    setPickerOpen(false);
    if (nextMenuId === SMALL_TOOLS_DIRECTORY_ID) {
      openSmallTools();
      return;
    }
    const menu = menuById(nextMenuId);
    if (!menu) return;
    const tab = nextSubtabId
      ? menu.subtabs?.find((item) => item.id === nextSubtabId)
      : menu.subtabs?.[0];
    if (!tab) {
      if (menu.page) {
        navigate(menu.page);
      } else if (menu.kind) {
        autoStartTechnique(menu.kind, menu.id);
      }
      return;
    }
    rememberSubTab(menu.id, tab.id);
    const target = subtabTarget(menu, tab);
    const view = quantifiedViewFor(menu.id, tab.id, nextView);
    if (target.page) {
      navigate(target.page);
      return;
    }
    if (page === "chart" && activeMenu?.id === "calendar" && menu.id === "calendar" && hasCalendarResult) {
      if (activeSubtab?.id !== tab.id) push({ ...route.current, menu: menu.id, subtab: tab.id });
      return;
    }
    // These workbenches share the host calculation across their tabs.
    if (page === "chart" && route.current.menu === menu.id
      && (menu.id === "auxchart" || menu.id === "relativechart")
      && target.kind === kind) {
      push({ ...route.current, subtab: tab.id, view });
      return;
    }
    autoStartTechnique(target.kind ?? kind, menu.id, tab.id, view ? { view } : undefined);
  }

  const shareUrl = (() => {
    if (typeof window === "undefined") return "";
    return window.location.origin + window.location.pathname + routeHash(route.current);
  })();

  const isChartResultActive = page === "chart" && step === "result";
  const usingProfile = mode === "direction"
    ? !sourceForDirection
    : chart && isChartResultActive ? chartProfileKey === profileKey(activeProfile) : formSource === "profile";
  const quickProfileName = mode !== "direction" && formSource === "temporary" && !isChartResultActive
    ? formDraft.name?.trim() || "临时资料"
    : undefined;
  const isQizhengWorkbench = isChartResultActive && (kind === "qizheng" || kind === "qizhengkin");
  const isTarotWorkbench = isChartResultActive && kind === "tarot";
  const isBaziWorkbench = isChartResultActive && kind === "bazi";
  const isQimenWorkbench = isChartResultActive && kind === "qimen";
  const isZiweiWorkbench = isChartResultActive && kind === "ziwei";
  const isFullScreenWorkbench =
    isQizhengWorkbench || isTarotWorkbench || isBaziWorkbench || isQimenWorkbench || isZiweiWorkbench;
  // The direction workbench animates its own tab selection. Keep the full-page transition for navigation.
  const transitionKey = page === "chart"
    ? `${page}:${step}:${kind}:${activeMenu?.id ?? ""}:${mode === "direction" ? "" : activeSubtab?.id ?? ""}`
    : page === "lidian" ? `${page}:${normalizeLidianTab(lidianSubtab)}` : page;

  const recentHomeView = page === "home" ? (currentView.current ?? loadMostRecentWorkbenchView(session?.user.id, generation)?.view ?? null) : null;
  const directionRecovery = (
    <div className="xy-card xy-tone-default xy-empty" role="alert" aria-label="临时星运来源不可用">
      <h2>临时命盘无法恢复</h2>
      <p>原来的临时出生资料已失效或不可用，请选择档案后重新计算星运。</p>
      <ShadcnButton unstyled type="button" className="xy-btn xy-btn-primary xy-btn-md xy-empty-action"
        onClick={() => openProfileModal()}>重新选择档案</ShadcnButton>
    </div>
  );
  return (
    <div className={`app ${sidebarCollapsed ? "sidebar-collapsed" : ""}`} data-theme={resolveThemeId(theme)}>
      <AppShell
        page={page}
        transitionKey={transitionKey}
        notice={<LocalBackendNotice status={localBackendStatus} onRetry={retryLocalBackend} />}
        onNavigate={navigate}
        onMore={() => setMoreOpen(true)}
        moreOpen={moreOpen}
        onCloseMore={() => setMoreOpen(false)}
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={toggleSidebar}
        activeTab={mode === "direction" && page === "chart" ? "technique" : undefined}
        directionWorkspace={(mode === "direction" && page === "chart") || page === "planetarium"}
        account={
          <ShadcnButton unstyled
            type="button"
            className="xy-btn xy-btn-ghost xy-btn-sm"
            aria-label={session?.user.displayName || "登录 / 注册"}
            title={session?.user.displayName || "登录 / 注册"}
            onClick={() => (session ? navigate("profile") : openAuth())}
          >
            {session ? <AccountAvatar userId={session.user.id} name={session.user.displayName} className="xy-sidebar-account-icon size-5 shrink-0" />
              : <Icon name="user" size={20} className="xy-sidebar-account-icon" />}
            <span className="xy-sidebar-account-name">{session?.user.displayName || "登录 / 注册"}</span>
          </ShadcnButton>
        }
        showMobileBar={page !== "chart" && page !== "planetarium" && page !== "ai" && page !== "profile" && page !== "history"}
        hideBottomBar={pushStack}
        onOpenPicker={() => setPickerOpen(true)}
        showFooter={page !== "chart" && page !== "ai" && page !== "planetarium" && page !== "xuanshi"}
        header={
          <TopBarActions
            exportKind={kind}
            kindLabel={topBarKindLabel}
            mobilePageLabel={mobilePageLabel}
            showMobileNewChart={false}
            mobileBackLabel={page === "planetarium" ? "返回历典" : step === "result" && mode !== "direction" ? "返回输入" : "返回技法"}
            onMobileBack={
              // 推栈页都必须自带退路：天文馆收起根底栏后，返回历典是它唯一的出口。
              page === "planetarium" ? () => navigate("lidian")
                : page === "chart" ? () => {
                  if (step === "result" && mode !== "direction") editWorkbenchInput();
                  else navigate("techniques");
                } : undefined}
            onOpenPicker={() => setPickerOpen(true)}
            isRootStack={!pushStack}
            isDesktop={isDesktopLayout}
            isDark={isDarkAppearance}
            paperTone={paperTone}
            onToggleTheme={toggleAppearance}
            onPaperToneChange={changePaperTone}
            onNewChart={startNewChart}
            onRecalculate={recalculateChart}
            onSaveChart={save}
            onOpenChartList={() => navigate("history")}
            onOpenHelp={() => { setOpenedHelp(true); setShowHelp(true); }}
            onOpenTools={openSmallTools}
            onOpenSettings={() => navigate("profile")}
            onOpenMembership={() => navigate("member")}
            onOpenAbout={() => {
              setAboutModalTab("about");
              setShowAboutModal(true);
            }}
            onExportCopy={() => void copyAiExport()}
            onExportFormat={(format) => void exportAi(format)}
            canExport={canExportCurrent}
            exportScope={directionContext ? {chart: directionCurrentChart, requireMatchingChart: true} : undefined}
            canSave={canSaveCurrent}
            canRecalculate={Boolean(chart) && !directionContext}
            shareUrl={shareUrl}
            signedIn={Boolean(session)}
            accountUserId={session?.user.id}
            displayName={session?.user.displayName}
            onOpenProfile={() => navigate("profile")}
            onSignIn={openAuth}
            onSignOut={() => void signOutFromTopBar()}
            workbench={page === "chart" ? {
              label: mode === "direction" ? "星运推运" : topBarKindLabel,
              profileName: mode === "direction" ? directionProfile.name : activeProfile.name,
              chartName: mode === "direction" ? directionCurrentChart?.name ?? sourceForDirection?.profile.name
                : isChartResultActive ? chart?.name : quickProfileName,
              provenance: mode === "direction"
                ? (directionCurrentChart ? { origin: "anonymous" } : undefined)
                : (step === "result" && chart ? provenance : undefined),
              canAskAi: mode === "direction"
                ? Boolean(directionCurrentChart) && directionWorkspaceStatus === "ready"
                : step === "result" && resultActionsReady,
              canSave: (mode === "direction" || step === "result") && canSaveCurrent,
              onSwitchProfile: openProfileModal,
              onQuickSwitchProfile: (trigger) => {
                quickProfileTrigger.current = trigger;
                setQuickProfileVisited(true);
                setQuickProfileOpen(true);
              },
              onAskAi: openAiForChart,
              onSave: save,
            } : undefined}
          />
        }
      >
        <XQToastNotice message={notice} onConsumed={() => setNotice("")} />
        <XQToastNotice message={catalogNotice} tone="warning" onConsumed={() => setCatalogNotice("")} />

        <RetainedPage active={page === "home"}>
          <HomePage
            activeProfile={activeProfile}
            modules={modules}
            theme={resolveThemeId(theme)}
            customShortcuts={customShortcuts}
            onSaveCustomShortcuts={saveCustomShortcuts}
            onNewChart={startNewChart}
            recent={recentHomeView ? { name: recentHomeView.chart.name || "未命名命盘",
              label: techniqueLabelForKind(recentHomeView.chart.kind)
                ?? modules.find((item) => item.kind === recentHomeView.chart.kind)?.label ?? recentHomeView.chart.kind,
              date: recentHomeView.chart.calculatedAt?.slice(0, 10) } : null}
            recentActionRef={recentHomeButton}
            onContinueRecent={() => {
              if (!recentHomeView) return;
              openResult(recentHomeView.chart, recentHomeView.provenance,
                recentHomeView.profileKey ?? undefined, recentHomeView.temporaryOwnerKey);
              recentEntryId.current = route.current.viewId;
            }}
            onSelectTechnique={(nextKind, nextMenu, nextSubtab) => {
              autoStartTechnique(nextKind, nextMenu, nextSubtab);
            }}
            onOpenProfile={() => openProfileModal()}
            onNavigatePage={navigate}
          />
        </RetainedPage>

        {(page === "chart" || (page === "ai" && aiUsesDirectionSource)) && (
          <TechniquePage
            hidden={page !== "chart"}
            kind={kind}
            label={
              mode === "direction"
                ? "星运推运"
                : (activeSubtab?.label ??
                  kindSubtabLabel ??
                  // A menu named in the deep link is authoritative even when the
                  // module catalog is offline and only ships the three base
                  // modules (tarot/fengshui would otherwise fall back to 占星).
                  (route.current.menu ? activeMenu?.label : undefined) ??
                  moduleForKind?.label ??
                  activeMenu?.label ??
                  selectedModule.label)
            }
            mode={directionAi ? "direction" : mode}
            step={step}
            subTabs={resultOwnsSubtabs ? [] : activeTabs}
            subTabsLabel={activeMenu?.label}
            activeSubtab={activeSubtab?.id}
            onSelectSubtab={(id) => {
              if (!activeMenu) return;
              // 单一入口：记忆、页面跳转、星运切换、kind 排盘都复用选择器的解析，
              // 避免页内条与 ⌘K 面板两套分叉逻辑。
              openPickerTarget(activeMenu.id, id);
            }}
            input={
              <TechniqueInput
                activeProfile={activeProfile}
                module={selectedModule}
                formError={formError}
                calculating={calculating}
                onSubmit={calculate}
                onOpenProfile={() => openProfileModal()}
                onOpenDate={() => setShowWheelDatePicker(true)}
                onOpenCity={() => setShowWheelCityPicker(true)}
                draft={formDraft}
                source={formSource}
                onSourceChange={changeFormSource}
                onDraftChange={changeFormDraft}
                modules={modules}
                onKindChange={(nextKind) => {
                  if (nextKind === kind) return;
                  calculateEpoch.current++;
                  setCalculating(false);
                  const common = Object.fromEntries(Object.entries(formDraft).filter(([name]) => !name.startsWith("option.")));
                  const nextDraft = { ...loadWorkbenchDraft(nextKind, workbenchDraftIdentity(profileIdentity, formSource)), ...common };
                  setFormDraft(nextDraft);
                  saveWorkbenchSource(nextKind, profileIdentity, formSource);
                  saveWorkbenchDraft(nextKind, workbenchDraftIdentity(profileIdentity, formSource), nextDraft);
                  setKind(nextKind as Kind);
                  const menu = menuForKind(nextKind);
                  const tab = menu?.subtabs?.find((item) => item.kind === nextKind);
                  setMenuId(menu?.id);
                  push({ page: "chart", step: "input", inputKind: nextKind,
                    ...(menu ? { menu: menu.id } : {}), ...(tab ? { subtab: tab.id } : {}) });
                }}
              />
            }
            result={
              pcChart ? (
                <div className="pc-source-host-view" style={{ padding: 12 }}>
                  <WorkspaceChunk label="本命工作台" skeleton={{ kind: "astrology" }} loadingVariant="technique" resetOn={[pcChart]}>
                  <PcDirectHost
                    init={{ mode: "restore", chart: pcChart }}
                    onSave={async (snapshot) => {
                      try {
                        await archiveRepository.saveLocal(snapshot as any, { name: snapshot.name });
                        setNotice("PC 命盘快照已保存到本地档案");
                      } catch (error) {
                        setNotice(error instanceof Error ? error.message : "PC 快照保存失败");
                      }
                    }}
                    onView={() => {}}
                    onError={(message) => setNotice(`PC 宿主无法加载：${message}`)}
                    onNavigate={({ target }) => {
                      if (target === "direction") {
                        push({ page: "chart", step: "input", mode: "direction", menu: "direction" });
                      } else if (target === "aianalysis") openAiForChart();
                      else setNotice("该技法入口请从首页技法菜单打开");
                    }}
                  />
                  </WorkspaceChunk>
                </div>
              ) : chart ? (
                <WorkspaceChunk label="盘面" skeleton={{ kind: chart.kind, variant: activeSubtab?.variant ?? (kind === "zeri" ? activeSubtab?.id : undefined) }} loadingVariant="technique" resetOn={[chart, activeSubtab?.id, kind]} onStatusChange={setResultWorkspaceStatus}>
                  <ResultPanel
                    chart={chart}
                    provenance={provenance}
                    onSave={save}
                    onLoad={() => navigate("history")}
                    isWide={workspaceWide}
                    onToggleWide={() => setWorkspaceWide((w) => !w)}
                    onEditCoordinates={() => {
                      push({ ...route.current, step: "input", page: "chart", mode });
                      setWorkspaceWide(false);
                      setCoordinatesCollapsed(false);
                    }}
                    module={selectedModule}
                    variant={activeSubtab?.variant ?? (kind === "zeri" ? activeSubtab?.id : undefined)}
                    onSelectCalendarView={(view) => openPickerTarget("calendar", view)}
                    workspaceView={route.current.view}
                    onSanshiOptionsChange={updateSanshiOptions}
                    onSanshiWorkspaceChange={updateSanshiWorkspace}
                    onSanshiSnapshotChange={updateSanshiSnapshot}
                    onTaiyiWorkspaceChange={updateTaiyiWorkspace}
                    onLiuyaoWorkspaceChange={updateLiuyaoWorkspace}
                    onLiuyaoSaveParams={updateLiuyaoSaveParams}
                    onTarotWorkspaceChange={updateTarotWorkspace}
                    onLingqiWorkspaceChange={updateLingqiWorkspace}
                    resultViewIdentity={resultViewIdentity}
                    indiaChartRequests={indiaChartRequests}
                    onRecalculate={(updatedParams, updatedName) => {
                      const nextKind = (updatedParams as any)?.technique || kind;
                      triggerTechnique(nextKind, updatedParams, updatedName, { force: true,
                        updateShuSuan: SHUSUAN_KINDS.has(nextKind) && Boolean(updatedParams?.options) &&
                          (chart?.kind === nextKind || (chart?.kind === "shusuan" && nextKind === "shaozi")),
                        ...(nextKind === "astrology" ? { temporaryOwnerKey: profileIdentity } : {}) });
                    }}
                    calculating={calculating}
                    onRecalculateCancel={() => {
                      calculateEpoch.current++;
                      setCalculating(false);
                    }}
                    onOpenSingle={(settings) => {
                      const source = currentView.current?.provenance;
                      const pairIdentity = relativePairIdentity(chart?.params) || undefined;
                      const target = source?.origin === "local" ? { localId: source.id, pairIdentity }
                        : route.current.viewId ? { viewId: route.current.viewId, pairIdentity } : null;
                      relativeReturnTarget.current = target;
                      saveRelativeReturnTarget(target);
                      const keys = ["hsys", "zodiacal", "siderealAyanamsa", "userAyanT0", "userAyanDeg",
                        "aspectModel", "orbs", "orbScale", "customTermsDay", "customTermsNight"];
                      const selected = Object.fromEntries(keys.filter(key => settings[key] !== undefined).map(key => [key, settings[key]]));
                      // Preserve all applicable settings, including explicit
                      // defaults, so old options on the relationship chart do
                      // not silently win when the single chart is created.
                      for (const spec of CLASSICAL_PARAM_SPEC as Array<{ key: string; backendKey?: string; send: string }>) {
                        if (spec.send !== "never" && settings[spec.key] !== undefined)
                          selected[spec.backendKey || spec.key] = settings[spec.key];
                      }
                      autoStartTechnique("astrology", "astrochart", undefined, { settings: selected, fullAstrology: true });
                    }}
                    onOpenMulti={openMultiFromSingle}
                    onOpenDirection={(technique) => {
                      if (technique) setDirectionTab(technique);
                      autoStartTechnique("astrology", "direction");
                    }}
                    theme={resolveThemeId(theme)}
                    activeProfile={activeProfile}
                    onOpenAi={(presetPrompt) => {
                      if (presetPrompt) {
                        try {
                          localStorage.setItem("horosa-pending-ai-prompt", presetPrompt);
                        } catch {}
                      }
                      openAiForChart();
                    }}
                  />
                </WorkspaceChunk>
              ) : (
                <EmptyChartState
                  calculating={calculating}
                  moduleLabel={topBarKindLabel}
                  skeleton={{ kind, variant: activeSubtab?.variant ?? (kind === "zeri" ? activeSubtab?.id : undefined) }}
                  error={formError}
                  onEditInput={editWorkbenchInput}
                />
              )
            }
            directionContent={
              directionContext ? (
                directionRecoveryRequired ? directionRecovery :
                <WorkspaceChunk label="星运工作台" skeleton={{ directionTab }} loadingVariant="technique" resetOn={[directionTab, directionRadix.profileKey]} onStatusChange={setDirectionWorkspaceStatus}>
                  <AstroDirectBoard
                    radix={directionRadix}
                    currentTab={directionTab}
                    visible={page === "chart"}
                    onActiveTechniqueChange={setDirectionTab}
                    onTechniqueStatusChange={setDirectionTechniqueStatus}
                    onNavigateBack={() =>
                      push({ page: "chart", step: "input", mode: "natal", menu: "astrochart" })
                    }
                    onSwitchProfile={() => openProfileModal()}
                  />
                </WorkspaceChunk>
              ) : undefined
            }
          />
        )}

        <RetainedPage active={page === "techniques"}>
          <div>
            <WorkspaceChunk label="万象" skeleton={{ page: "techniques" }}>
              <WanxiangPage
                mobile={!isDesktopLayout}
                onNavigatePage={navigate}
                onQuickCast={quickCastQimen}
                onOpenAi={openAiForChart}
                onOpenAbout={() => {
                  setAboutModalTab("about");
                  setShowAboutModal(true);
                }}
                onOpenLegal={() => {
                  setAboutModalTab("legal");
                  setShowAboutModal(true);
                }}
                directory={{
                  modules, kind, menuId: activeMenu?.id, subtabId: activeSubtab?.id, theme: resolveThemeId(theme),
                  onSelectTechnique: chosenKind => { autoStartTechnique(chosenKind); },
                  onSelectTarget: openPickerTarget,
                }}
              />
            </WorkspaceChunk>
          </div>
        </RetainedPage>

        {directionAi && !showAiWorkspace && (
          <div className="xy-ai-transition">
            {directionRecoveryRequired ? directionRecovery : directionWorkspaceStatus === "error" ? (
              <WorkspaceFailure label="星运工作台" />
            ) : directionWorkspaceStatus === "loading" ? (
              <p role="status">正在加载星运工作台…</p>
            ) : (
              <p role={directionRadix.status === "error" ? "alert" : "status"}>
                {directionRadix.status === "error" ? "本命盘计算失败，请返回星运重试。" : "正在计算本命盘，请稍候。"}
              </p>
            )}
          </div>
        )}
        {aiWorkspace && (
          <div className="xy-ai-transition" hidden={!showAiWorkspace}>
            <WorkspaceChunk key={generation} label="AI 解读" skeleton={{ page: "ai" }}>
              <AIPanel
                visible={showAiWorkspace}
                session={session}
                currentChart={aiWorkspace.chart}
                requiredSourceSignature={aiWorkspace.sourceSignature}
                sourceLaunchId={aiWorkspace.launchId}
                onLogin={openAuth}
              />
            </WorkspaceChunk>
          </div>
        )}

        {page === "member" && (
          <div>
            <WorkspaceChunk label="会员页面" skeleton={{ page: "member" }}>
            <Membership key={generation} session={session} onLogin={openAuth} notice={setNotice} />
            </WorkspaceChunk>
          </div>
        )}

        {(["profile", "history"] as const).map((profilePage) => (
          <RetainedPage key={profilePage} active={page === profilePage}>
            <div>
              <WorkspaceChunk label="个人中心" skeleton={{ page: profilePage }}>
                <ProfileCenter
                  onOpenMore={() => setMoreOpen(true)}
                  session={session}
                  generation={generation}
                  defaultTab={profilePage === "history" ? "charts" : "profiles"}
                  onLogin={openAuth}
                  onLogout={async () => {
                    const pending = logout();
                    const origin = getSessionGeneration();
                    await pending;
                    if (isSessionCurrent(origin)) setNotice("已退出登录");
                  }}
                  onOpen={openResult}
                  onSave={prepareSave}
                  activeProfile={activeProfile}
                  onSwitchProfile={(p) => {
                    applyProfileToForm(p);
                    setNotice(`已切换当前排盘主档案为：${p.name}`);
                  }}
                  onSelectForChart={(p, preferredKind) => {
                    applyProfileToForm(p);
                    if (preferredKind && modules.some((m) => m.kind === preferredKind)) {
                      setKind(preferredKind as any);
                    }
                    push({ page: "chart", step: "input" });
                    setNotice(`已载入档案【${p.name}】，可立即排盘`);
                  }}
                  onOpenProfileModal={(entry) => {
                    setProfileEditorEntry(entry);
                    openProfileModal();
                  }}
                  notice={setNotice}
                  busy={busy}
                  theme={resolveThemeId(theme)}
                  onThemeChange={setTheme}
                />
              </WorkspaceChunk>
            </div>
          </RetainedPage>
        ))}

        <RetainedPage active={page === "lidian"}>
          <div>
            <LidianRootShell
              activeTab={normalizeLidianTab(lidianSubtab)}
              onSelectTab={(tab) => push({ page: "lidian", step: "input", subtab: tab })}
              onOpenTongshu={() => autoStartTechnique("calendar", "calendar", "tongshu")}
              onOpenXuanshi={() => navigate("xuanshi")}
              onOpenAstrodata={() => navigate("astrodata")}
              onOpenPlanetarium={() => navigate("planetarium")}
            />
          </div>
        </RetainedPage>

        {page === "planetarium" && (
          <div className="xy-planetarium-transition">
            <WorkspaceChunk label="星象馆" skeleton={{ page: "planetarium" }}>
            <PlanetariumPage
              theme={resolveThemeId(theme)}
              activeProfile={activeProfile}
              onBack={() => navigate("home")}
            />
            </WorkspaceChunk>
          </div>
        )}

        {page === "astrodata" && (
          <div>
            <WorkspaceChunk label="名人资料库" skeleton={{ page: "astrodata" }}>
            <AstrodataView
              theme={resolveThemeId(theme)}
              paperTone={paperTone}
              onNavigateBack={() => navigate("home")}
              onProfileImported={(profile) => {
                setActiveProfile(profile);
                setActiveProfileId(profile.id);
                setShowTimeEdit(false);
                syncProfileToFormInputs(profile);
                setMobileView("workbench");
                setCoordinatesCollapsed(true);
                setWorkspaceWide(true);
                push({ page: "chart", step: "result" });
                triggerTechnique(
                  kind,
                  {
                    date: profile.date,
                    time: profile.time,
                    zone: profile.zone,
                    latitude: profile.latitude,
                    longitude: profile.longitude,
                    gender: profile.gender,
                    cityName: profile.cityName,
                    place: profile.cityName,
                  },
                  profile.name,
                  {profileKey: profileKey(profile)},
                );
                setNotice(`已成功载入名人【${profile.name}】命盘，排盘推演已就绪！`);
              }}
              notice={setNotice}
            />
            </WorkspaceChunk>
          </div>
        )}

        {page === "xuanshi" && (
          <div className="xy-xuanshi-transition">
            <WorkspaceChunk label="玄史" skeleton={{ page: "xuanshi" }}>
            <XuanShiView
              theme={resolveThemeId(theme)}
              embedded
              onNavigateBack={() => navigate("home")}
              onProfileImported={(profile, target) => {
                setActiveProfile(profile);
                applyingProfile.current = true;
                try { setActiveProfileId(profile.id); } finally { applyingProfile.current = false; }
                setShowTimeEdit(false);
                syncProfileToFormInputs(profile);
                setMobileView("workbench");
                setCoordinatesCollapsed(true);
                setWorkspaceWide(true);
                if (target === "planetarium") {
                  // A pending chart must not navigate away from the requested sky.
                  calculateEpoch.current++;
                  setCalculating(false);
                  push({ page: "planetarium", step: "result" });
                  return;
                }
                const targetKind = target === "astrochart" ? "astrology" : target === "guolao" ? "qizhengkin" : kind;
                if (target) show(null);
                push({ page: "chart", step: "result", mode: "natal",
                  ...(target ? { menu: target } : {}) });
                triggerTechnique(
                  targetKind,
                  {
                    date: profile.date,
                    time: profile.time,
                    zone: profile.zone,
                    latitude: profile.latitude,
                    longitude: profile.longitude,
                    gender: profile.gender,
                    cityName: profile.cityName,
                    place: profile.cityName,
                  },
                  profile.name,
                  {profileKey: profileKey(profile)},
                );
              }}
              notice={setNotice}
            />
            </WorkspaceChunk>
          </div>
        )}

        {openedHelp && (
          <Suspense fallback={null}>
            <HelpSheet open={showHelp} kind={resolveHelpKey(page,page === "chart" ? (activeMenu?.helpKey ?? kind) : kind,{menu:activeMenu?.id,subtab:activeSubtab?.id})} ctx={{currentTab:activeMenu?.id,currentSubTab:activeMenu?.id === "direction" ? directionTab : activeSubtab?.id,hostTechnique:activeMenu?.id === 'mingother' ? activeSubtab?.id : kind}} onClose={() => setShowHelp(false)} />
          </Suspense>
        )}
      </AppShell>

      <TechniquePicker
        open={pickerOpen}
        shortcuts={customShortcuts}
        currentMenuId={page === "chart" ? activeMenu?.id : TECHNIQUE_MENU.find((item) => item.page === page)?.id}
        currentSubtabId={page === "chart" ? activeSubtab?.id : undefined}
        onClose={() => setPickerOpen(false)}
        onSelect={(nextKind, nextMenu, nextSubtab) => {
          setPickerOpen(false);
          if (nextMenu === "calendar" && nextSubtab) openPickerTarget(nextMenu, nextSubtab);
          else autoStartTechnique(nextKind, nextMenu, nextSubtab);
        }}
        onOpenTarget={openPickerTarget}
      />

      {quickProfileVisited && <Suspense fallback={null}>
        <QuickProfileDrawer
          isOpen={quickProfileOpen && page === "chart"}
          selectedId={usingProfile ? activeProfile.id : null}
          onClose={() => setQuickProfileOpen(false)}
          finalFocus={() => showProfileModal ? false : quickProfileTrigger.current?.isConnected ? quickProfileTrigger.current : null}
          onSelectProfile={(profile) => {
            applyProfileToForm(profile);
            setNotice(`已切换至档案：${profile.name}`);
          }}
          onManage={() => openProfileModal(quickProfileTrigger.current)}
          onCreateNew={() => {
            setProfileEditorEntry("new");
            openProfileModal(quickProfileTrigger.current);
          }}
        />
      </Suspense>}

      <AppModals
        saveChart={validSaveDraft ? saveChart : null}
        saveKey={saveKey}
        generation={generation}
        saveOperations={saveOperations.current}
        saveProvenance={
          pendingSave.current?.provenance ?? { origin: "anonymous" }
        }
        onOpenAuth={openAuth}
        onCloseModal={closeModal}
        auth={auth}
        onAuthenticated={completeAuthentication}
        onToggleAuthMode={(mode) => setAuth(mode)}
        showProfileModal={showProfileModal}
        profileEditorEntry={profileEditorEntry}
        profileFinalFocus={() => profileModalTrigger.current?.isConnected ? profileModalTrigger.current : null}
        onCloseProfileModal={() => {
          setShowProfileModal(false);
          setProfileEditorEntry(undefined);
        }}
        onProfileSelected={(p) => {
          // ProfileModal dispatches the change event immediately before this
          // callback. An already-selected profile emits no event and must be
          // applied again so its birth fields can restore a changed form.
          if (handledProfileEvent.current?.key !== profileKey(p)) applyProfileToForm(p);
          handledProfileEvent.current = null;
          setNotice(`已切换至档案：${p.name}`);
        }}
        showWheelDatePicker={showWheelDatePicker}
        onCloseWheelDatePicker={() => setShowWheelDatePicker(false)}
        activeProfile={activeProfile}
        draft={formDraft}
        onDateConfirm={(date, time) => changeFormDraft({ ...formDraft, date, time })}
        onCityConfirm={(location) => changeFormDraft({ ...formDraft, cityName: location.fullName || location.city,
          place: location.fullName || location.city, latitude: String(location.latitude), longitude: String(location.longitude), zone: location.zone })}
        showWheelCityPicker={showWheelCityPicker}
        onCloseWheelCityPicker={() => setShowWheelCityPicker(false)}
      />
      <AboutModal
        isOpen={showAboutModal}
        onClose={() => setShowAboutModal(false)}
        appVersion={appVersion}
        defaultTab={aboutModalTab}
      />
      {openedSmallTools && <Suspense fallback={null}><SmallToolsDialog open={showSmallTools} onClose={() => setShowSmallTools(false)} profile={activeProfile} /></Suspense>}
    </div>
  );
}

export { PageHeading } from "./components/PageHeading";
export { LoginRequired } from "./components/LoginRequired";
export type { Route } from "./routes/appRoute";
export { readRoute, routeHash, ASTRO_HOUSE_SYSTEMS, ASTRO_RELATED_KINDS } from "./routes/appRoute";
