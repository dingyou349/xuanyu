import type { AnyRouter } from "@tanstack/react-router";
import type { MutableRefObject } from "react";
import { caseSourceFromChart, type CaseLaunch } from "../ai/caseConversation";
import type { ChartAnchorRef } from "../ai/provenanceContracts";
import { sourceSignature } from "../ai/sourceIdentity";
import { getSession, getSessionGeneration, isSessionCurrent, setSession } from "../api";
import { cloneJson, newLocalId, validateCalculation } from "../archive/types";
import { rememberSubTab } from "../design/subTabMemory";
import { SMALL_TOOLS_DIRECTORY_ID } from "../design/techniqueDirectory";
import {
  quantifiedViewFor,
  type QuantifiedView,
  type TechniqueMenuItem,
  type TechniqueSubtab,
} from "../design/techniqueMenu";
import { isViewTransitionActive, resolveRouteTransitionForRoutes, runViewTransition } from "../design/viewTransition";
import { markPendingPopDirection } from "../design/sharedElementMorph";
import { menuById, subtabTarget } from "../design/workbench";
import { temporaryDirectionSource } from "../direction/temporaryDirectionSource";
import type { PageMotionMode } from "../hooks/usePageMotion";
import { clearObservationReturnState, type ObservationTraceTarget } from "../pages/home/observation/observationTrace";
import type { PcChart } from "../pc/contract";
import {
  normalizeXuanShiSubtab,
  type Route,
} from "../routes/appRoute";
import {
  computeWorkbenchHistoryMeta,
  resolvePushStackBackAction,
  shouldReplacePeerHistory,
  type PushStackFallbackPage,
} from "../routes/workbenchNavigationHistory";
import { loadWorkbenchView, type WorkbenchView } from "../routes/workbenchSession";
import { spatialModeForPage } from "../shell/PrecisionTopRail";
import { getShellScrollTop } from "../shell/shellScroll";
import type { Chart, Kind, ResultProvenance, SavedCalculation, Session } from "../types";
import { resolveNavigateTargetRoute, resolveRouteMotion, routerHistoryHrefFor } from "./appRouteHelpers";
import { executeOpenResult } from "./openResultHelper";

type DirectionSourceValue = ReturnType<typeof temporaryDirectionSource>;

export function useAppResultRouter(deps: {
  tanstackRouter: AnyRouter;
  page: string;
  step: string;
  kind: Kind;
  subtabId: string | undefined;
  lidianSubtab: string | undefined;
  activeMenu: TechniqueMenuItem | undefined;
  activeSubtab: TechniqueSubtab | undefined;
  hasCalendarResult: boolean;
  chart: Chart | null;
  pcChart: PcChart | null;
  saveChart: SavedCalculation | null;
  session: Session | null;
  generation: number;
  profileIdentity: string;
  directionContext: boolean;
  directionCurrentChart: Chart | null;
  canSaveCurrent: boolean;
  route: MutableRefObject<Route>;
  routeEpoch: MutableRefObject<number>;
  pageScroll: MutableRefObject<Record<string, number>>;
  lastAiRoute: MutableRefObject<{ route: Route; generation: number; direction: boolean } | null>;
  aiUsesDirectionSourceRef: MutableRefObject<boolean>;
  currentView: MutableRefObject<WorkbenchView | null>;
  views: MutableRefObject<Map<string, WorkbenchView>>;
  pendingResultProfile: MutableRefObject<{ chart: Chart; profileKey: string | null; temporaryOwnerKey?: string } | null>;
  pendingSave: MutableRefObject<{ chart: SavedCalculation; provenance: ResultProvenance; directionSourceSignature?: string } | null>;
  homeProjectionRef: MutableRefObject<{ targetKind: string; anchor?: ChartAnchorRef; expiresAt: number } | null>;
  pendingChartFocusRef: MutableRefObject<{ targetKind: string; anchor: ChartAnchorRef; expiresAt: number } | null>;
  resetLiveEdits: () => void;
  resolveSyncChartForSave: (view: WorkbenchView) => SavedCalculation | null | "async";
  resolveChartForSave: (view: WorkbenchView) => Promise<SavedCalculation | null>;
  setResultViewIdentity: (updater: (id: number) => number) => void;
  setPcChart: (v: PcChart | null) => void;
  setChart: (v: Chart | null) => void;
  setChartProfileKey: (v: string | null) => void;
  setProvenance: (v: ResultProvenance) => void;
  setKind: (v: Kind) => void;
  setMenuId: (v: string | undefined) => void;
  setSubtabId: (v: string | undefined) => void;
  setLidianSubtab: (v: string | undefined) => void;
  setXuanshiSubtab?: (v: string | undefined) => void;
  setPage: (v: Route["page"]) => void;
  setStep: (v: Route["step"]) => void;
  setPageMotionMode: (v: PageMotionMode) => void;
  setFormError: (v: string) => void;
  setAiUsesDirectionSource: (v: boolean) => void;
  setReuseAiChart: (v: boolean) => void;
  setAiSourceLaunchId: (updater: (id: number) => number) => void;
  setAiCaseLaunch: (updater: (prev: (CaseLaunch & { generation: number }) | null) => (CaseLaunch & { generation: number }) | null) => void;
  setQuickAskOrigin: (v: "tabbar" | "workbench") => void;
  setQuickAskVisited: (v: boolean) => void;
  setQuickAskOpen: (v: boolean) => void;
  setAuth: (v: "login" | "register" | null) => void;
  setSaveChart: (v: SavedCalculation | null) => void;
  setSaveKey: (v: string) => void;
  setNotice: (v: string) => void;
  setActiveObservationTrace: (v: ObservationTraceTarget | null) => void;
  setDirectionSource: (v: DirectionSourceValue) => void;
  setDirectionRecoveryRequired: (v: boolean) => void;
  setPickerOpen: (v: boolean) => void;
  setCommandPaletteOpen: (v: boolean) => void;
  openSmallTools: () => void;
  autoStartTechnique: (nextKind: Kind, nextMenuId?: string, nextSubtabId?: string, options?: { view?: QuantifiedView }) => void;
}) {
  function show(view: WorkbenchView | null, preserveResultIdentity = false) {
    if (!preserveResultIdentity) deps.setResultViewIdentity((id) => id + 1);
    deps.routeEpoch.current++;
    deps.resetLiveEdits();
    deps.currentView.current = view;
    if (view) deps.setPcChart(null);
    deps.setChart(view?.chart ?? null);
    deps.setChartProfileKey(view?.profileKey ?? null);
    if (view) {
      deps.setProvenance(view.provenance);
      deps.setKind(view.chart.kind);
    }
  }

  function rememberPageExit(destination: string) {
    const previous = deps.route.current;
    if (previous.page === destination) return;
    deps.pageScroll.current[previous.page] = getShellScrollTop();
    if (previous.page === "ai") {
      deps.lastAiRoute.current = {
        route: previous,
        generation: getSessionGeneration(),
        direction: deps.aiUsesDirectionSourceRef.current,
      };
    }
  }

  function push(next: Route, retainedAiDirection?: boolean, replace = false) {
    if (
      next.page === "chart" &&
      (next.menu !== deps.route.current.menu ||
        next.subtab !== deps.route.current.subtab ||
        (next.inputKind !== undefined && next.inputKind !== deps.kind))
    ) {
      deps.setFormError("");
    }
    rememberPageExit(next.page);
    deps.setPageMotionMode(resolveRouteMotion(deps.route.current, next));
    if (next.page === "ai" && deps.route.current.page !== "ai") {
      const fromDirection =
        retainedAiDirection ??
        (deps.route.current.page === "chart" &&
          (deps.route.current.mode === "direction" || deps.route.current.menu === "direction"));
      deps.aiUsesDirectionSourceRef.current = fromDirection;
      deps.setAiUsesDirectionSource(fromDirection);
      deps.setReuseAiChart(retainedAiDirection === false);
    }
    const prevRoute = deps.route.current;
    const effectiveReplace = shouldReplacePeerHistory(prevRoute, next, replace);
    deps.routeEpoch.current++;
    deps.route.current = next;
    const historyMeta = computeWorkbenchHistoryMeta(
      prevRoute,
      next,
      typeof history !== "undefined" ? history.state : undefined,
      effectiveReplace,
    );
    const historyState = {
      xuanyu: next,
      ...historyMeta,
      ...(next.page === "ai" ? { aiUsesDirectionSource: deps.aiUsesDirectionSourceRef.current } : {}),
    };
    const historyHref = routerHistoryHrefFor(deps.tanstackRouter.basepath, next);
    if (effectiveReplace) deps.tanstackRouter.history.replace(historyHref, historyState);
    else deps.tanstackRouter.history.push(historyHref, historyState);
    deps.tanstackRouter.history.flush();
    const commitState = () => {
      deps.setPage(next.page);
      deps.setStep(next.step);
      if (next.page === "lidian") deps.setLidianSubtab(next.subtab);
      if (next.page === "xuanshi") deps.setXuanshiSubtab?.(normalizeXuanShiSubtab(next.subtab));
      if (next.page === "chart") {
        if (next.mode === "direction") deps.setMenuId("direction");
        else if (next.menu) deps.setMenuId(next.menu);
        deps.setSubtabId(next.subtab);
      }
    };
    const isPendingChartHydration =
      effectiveReplace && prevRoute.page === "chart" && next.page === "chart" && prevRoute.step === "result" && next.step === "result" &&
      !prevRoute.viewId && Boolean(next.viewId) && (!next.menu || next.menu === prevRoute.menu);
    const routeVisualChanged = !isPendingChartHydration && (prevRoute.page !== next.page || prevRoute.subtab !== next.subtab || prevRoute.step !== next.step || prevRoute.menu !== next.menu || prevRoute.mode !== next.mode);
    const autoVtType = routeVisualChanged ? resolveRouteTransitionForRoutes(prevRoute, next, spatialModeForPage(prevRoute.page), spatialModeForPage(next.page)) : undefined;
    if (!isViewTransitionActive() && autoVtType) runViewTransition(commitState, { type: autoVtType });
    else commitState();
  }

  function navigate(next: string) {
    const performNavigation = () => {
      if (next.startsWith("/")) {
        const target = resolveNavigateTargetRoute(next, deps.route.current, deps.lidianSubtab);
        if (target.page !== "chart") deps.setActiveObservationTrace(null);
        push(target);
        deps.setNotice("");
        return;
      }
      if (next !== "chart") {
        deps.setActiveObservationTrace(null);
        if (next !== "home") clearObservationReturnState();
      }
      if (next === "chart") {
        if (deps.route.current.page === "chart" || deps.route.current.page === "techniques") {
          deps.setNotice("");
          return;
        }
        if (deps.route.current.step !== "result" || (!deps.chart && !deps.pcChart && !deps.directionContext)) {
          push({ ...deps.route.current, page: "techniques", step: "input", viewId: undefined, localId: undefined, modal: undefined, save: undefined });
          deps.setNotice("");
          return;
        }
      }
      if (next !== deps.route.current.page || next === "lidian") {
        const previousAi = deps.lastAiRoute.current;
        if (next === "ai" && previousAi?.generation === deps.generation) {
          const aiRoute = previousAi.route;
          if (previousAi.direction) {
            const id = aiRoute.viewId;
            const view = id ? (deps.views.current.get(id) ?? loadWorkbenchView(id, deps.session?.user.id, deps.generation)) : null;
            const source = temporaryDirectionSource(view, id, deps.profileIdentity);
            deps.setDirectionSource(source);
            deps.setDirectionRecoveryRequired(Boolean(id && !source));
          }
          push({ ...aiRoute, modal: undefined, save: undefined }, previousAi.direction);
        } else {
          const resolved = resolveNavigateTargetRoute(next, deps.route.current, deps.lidianSubtab);
          if (next !== deps.route.current.page || resolved.subtab !== deps.route.current.subtab) {
            push(resolved);
          }
        }
      }
      deps.setNotice("");
    };
    const prevRoute = deps.route.current;
    const resolvedTarget = next === "chart" && prevRoute.page !== "chart" && prevRoute.page !== "techniques" && (prevRoute.step !== "result" || (!deps.chart && !deps.pcChart && !deps.directionContext))
      ? { ...prevRoute, page: "techniques" as const, step: "input" as const }
      : resolveNavigateTargetRoute(next, prevRoute, deps.lidianSubtab);
    const isRouteSwitch = resolvedTarget.page !== prevRoute.page || resolvedTarget.subtab !== prevRoute.subtab || resolvedTarget.step !== prevRoute.step;
    const vtType = isRouteSwitch ? resolveRouteTransitionForRoutes(prevRoute, resolvedTarget, spatialModeForPage(prevRoute.page), spatialModeForPage(resolvedTarget.page)) : undefined;
    runViewTransition(performNavigation, { enabled: isRouteSwitch && Boolean(vtType), type: vtType });
  }

  function navigatePushStackBack(fallbackPage: PushStackFallbackPage) {
    deps.setPageMotionMode("pop");
    const action = resolvePushStackBackAction(
      deps.route.current,
      typeof history !== "undefined" ? history.state : undefined,
      typeof history !== "undefined" ? history.length : 0,
      fallbackPage,
    );
    if (action.type === "history-back") {
      markPendingPopDirection();
      deps.tanstackRouter.history.back();
      return;
    }
    if (action.type === "history-go") {
      markPendingPopDirection();
      deps.tanstackRouter.history.go(action.delta);
      return;
    }
    navigate(action.page);
  }

  function exitAskPage() {
    if (Boolean(history.state?.xuanyuCanBack) && window.history.length > 1) deps.tanstackRouter.history.back();
    else navigate("home");
  }

  function openAiForChart() {
    deps.setAiSourceLaunchId((id) => id + 1);
    push({ ...deps.route.current, page: "ai" });
  }

  function openQuickAsk(origin: "tabbar" | "workbench" = "tabbar") {
    deps.setQuickAskOrigin(origin);
    deps.setQuickAskVisited(true);
    deps.setQuickAskOpen(true);
  }

  function openAiCase(value: SavedCalculation, source: ResultProvenance) {
    if (source.origin === "cloud" && (source.userId !== getSession()?.user.id || !isSessionCurrent(source.generation))) {
      return;
    }
    const identity = caseSourceFromChart(value, source);
    if (!identity) return;
    const currentGeneration = getSessionGeneration();
    deps.setAiCaseLaunch((previous) => ({
      source: identity,
      token: (previous?.token ?? 0) + 1,
      generation: currentGeneration,
    }));
    push({ ...deps.route.current, page: "ai" });
  }

  function openAuth() {
    if (deps.route.current.modal === "auth") return;
    push({ ...deps.route.current, modal: "auth", save: !!deps.saveChart });
    deps.setAuth("login");
  }

  function closeModal() {
    if (typeof history !== "undefined" && Boolean(history.state?.xuanyuCanBack) && history.length > 1) {
      deps.tanstackRouter.history.back();
      return;
    }
    push({ ...deps.route.current, modal: undefined, save: undefined }, undefined, true);
  }

  function completeAuthentication(value: Session, authMode: "login" | "register") {
    if (deps.route.current.modal !== "auth") return;
    setSession(value);
    deps.setAuth(null);
    closeModal();
    deps.setNotice(authMode === "register" ? "注册成功，已登录" : "登录成功");
  }

  function prepareSave(value: SavedCalculation, source: ResultProvenance, directionSourceSignature?: string) {
    validateCalculation(value);
    const snapshot = cloneJson(value);
    deps.pendingSave.current = { chart: snapshot, provenance: source, directionSourceSignature };
    deps.setSaveChart(snapshot);
    deps.setSaveKey(newLocalId());
    push({ ...deps.route.current, modal: "save" });
  }

  function save() {
    if (!deps.canSaveCurrent) return;
    if (deps.directionContext) {
      if (!deps.directionCurrentChart) return;
      prepareSave(deps.directionCurrentChart, { origin: "anonymous" }, sourceSignature(deps.directionCurrentChart));
      return;
    }
    const view = deps.currentView.current;
    if (!view) return;
    const syncValue = deps.resolveSyncChartForSave(view);
    if (syncValue === null) return;
    if (syncValue !== "async") {
      prepareSave(syncValue, view.provenance);
      return;
    }
    void deps.resolveChartForSave(view).then((value) => {
      if (value && deps.currentView.current === view) prepareSave(value, view.provenance);
    });
  }

  function openResult(
    value: SavedCalculation,
    source: ResultProvenance,
    calculationProfileKey?: string,
    temporaryOwnerKey?: string,
    replaceSource?: Chart,
    options?: { stayOnHome?: boolean; deferSessionPersist?: boolean },
  ) {
    executeOpenResult(
      {
        activeMenu: deps.activeMenu,
        subtabId: deps.subtabId,
        route: deps.route,
        pageScroll: deps.pageScroll,
        aiUsesDirectionSourceRef: deps.aiUsesDirectionSourceRef,
        currentView: deps.currentView,
        views: deps.views,
        pendingResultProfile: deps.pendingResultProfile,
        homeProjectionRef: deps.homeProjectionRef,
        pendingChartFocusRef: deps.pendingChartFocusRef,
        show,
        push,
        setPcChart: deps.setPcChart,
        setNotice: deps.setNotice,
      },
      value,
      source,
      calculationProfileKey,
      temporaryOwnerKey,
      replaceSource,
      options,
    );
  }

  function openPickerTarget(nextMenuId: string, nextSubtabId?: string, nextView?: string) {
    deps.setPickerOpen(false);
    deps.setCommandPaletteOpen(false);
    if (nextMenuId === SMALL_TOOLS_DIRECTORY_ID) {
      deps.openSmallTools();
      return;
    }
    const menu = menuById(nextMenuId);
    if (!menu) return;
    const tab = nextSubtabId ? menu.subtabs?.find((item) => item.id === nextSubtabId) : menu.subtabs?.[0];
    if (!tab) {
      if (menu.page) navigate(menu.page);
      else if (menu.kind) deps.autoStartTechnique(menu.kind, menu.id);
      return;
    }
    rememberSubTab(menu.id, tab.id);
    const target = subtabTarget(menu, tab);
    const view = quantifiedViewFor(menu.id, tab.id, nextView);
    if (target.page) {
      navigate(target.page);
      return;
    }
    if (deps.page === "chart" && deps.activeMenu?.id === "calendar" && menu.id === "calendar" && deps.hasCalendarResult) {
      if (deps.activeSubtab?.id !== tab.id) push({ ...deps.route.current, menu: menu.id, subtab: tab.id });
      return;
    }
    if (
      deps.page === "chart" &&
      (deps.step === "input" || Boolean(deps.chart)) &&
      deps.route.current.menu === menu.id &&
      (menu.id === "auxchart" || menu.id === "relativechart") &&
      target.kind === deps.kind
    ) {
      push({ ...deps.route.current, subtab: tab.id, view });
      return;
    }
    deps.autoStartTechnique(target.kind ?? deps.kind, menu.id, tab.id, view ? { view } : undefined);
  }

  return {
    show,
    rememberPageExit,
    push,
    navigate,
    navigatePushStackBack,
    exitAskPage,
    openAiForChart,
    openQuickAsk,
    openAiCase,
    openAuth,
    closeModal,
    completeAuthentication,
    prepareSave,
    save,
    openResult,
    openPickerTarget,
  };
}
