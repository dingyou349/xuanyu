import type { AnyRouter } from "@tanstack/react-router";
import { useChartFormSync } from "./useChartFormSync";
import { useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { getSession, getSessionGeneration } from "../api";
import { archiveRepository } from "../archive/repository";
import { resolveWorkbench } from "../design/workbench";
import { resolveTechniqueCapabilities } from "../design/techniqueCapabilities";
import { resolveUnhydratedRecovery, sameRoute } from "./routeRecovery";
import { routerHistoryHrefFor } from "./appRouteHelpers";
import { temporaryDirectionSource, type TemporaryDirectionSource } from "../direction/temporaryDirectionSource";
import type { PageMotionMode } from "../hooks/usePageMotion";
import type { PcChart } from "../pc/contract";
import { alignBaziChartIfRaw } from "../platform/bazi/baziAgeAlign";
import { isElectionCase } from "../platform/election/electionCase";
import { isHoraryCase } from "../platform/horary/horaryCase";
import { isMundaneCase } from "../platform/mundane/mundaneCase";
import { zeriCaseSubtab } from "../platform/zeri/zeriCase";
import { directionProfileKey as profileKey } from "../profile/profileIdentity";
import { getActiveProfile, setActiveProfileId, type UserProfile } from "../profile/profileManager";
import { SHUSUAN_KINDS } from "../renderers/shusuan/shusuanPageSettings";
import { parseRouteFromLocation, routeToRouterPath, stripAppBasepath, type AppPageId, type Route, type RouteMode } from "../routes/appRoute";
import { loadWorkbenchDraft, loadWorkbenchSource, loadWorkbenchView, saveWorkbenchDraft, saveWorkbenchSource, workbenchDraftIdentity, type WorkbenchSource, type WorkbenchView } from "../routes/workbenchSession";
import type { Chart, Kind, ModuleDefinition, ResultProvenance, SavedCalculation } from "../types";
import { consumePendingPopDirection, consumeSkipNextPopViewTransition } from "../design/sharedElementMorph";
import { resolveRouteTransitionForRoutes, runViewTransition } from "../design/viewTransition";
import { spatialModeForPage } from "../shell/PrecisionTopRail";

export interface UseAppRouteRestoreDeps {
  tanstackRouter: AnyRouter;
  kind: Kind;
  setKind: Dispatch<SetStateAction<Kind>>;
  modules: ModuleDefinition[];
  page: string;
  setPage: Dispatch<SetStateAction<AppPageId>>;
  step: "input" | "result";
  setStep: Dispatch<SetStateAction<"input" | "result">>;
  mode: RouteMode;
  setMenuId: Dispatch<SetStateAction<string | undefined>>;
  setSubtabId: Dispatch<SetStateAction<string | undefined>>;
  setLidianSubtab: Dispatch<SetStateAction<string | undefined>>;
  setXuanshiSubtab?: Dispatch<SetStateAction<string | undefined>>;
  chart: Chart | null;
  setPcChart: Dispatch<SetStateAction<PcChart | null>>;
  setActiveProfile: Dispatch<SetStateAction<UserProfile>>;
  setFormSource: Dispatch<SetStateAction<WorkbenchSource>>;
  setFormDraft: Dispatch<SetStateAction<Record<string, string>>>;
  setFormError: Dispatch<SetStateAction<string>>;
  setCalculating: Dispatch<SetStateAction<boolean>>;
  setAuth: Dispatch<SetStateAction<"login" | "register" | null>>;
  setSaveChart: Dispatch<SetStateAction<SavedCalculation | null>>;
  setNotice: Dispatch<SetStateAction<string>>;
  setPageMotionMode: Dispatch<SetStateAction<PageMotionMode>>;
  setReuseAiChart: Dispatch<SetStateAction<boolean>>;
  setAiUsesDirectionSource: Dispatch<SetStateAction<boolean>>;
  aiUsesDirectionSource: boolean;
  aiUsesDirectionSourceRef: MutableRefObject<boolean>;
  directionContext: boolean;
  setDirectionSource: Dispatch<SetStateAction<TemporaryDirectionSource | null>>;
  setDirectionRecoveryRequired: Dispatch<SetStateAction<boolean>>;
  calculateEpoch: MutableRefObject<number>;
  route: MutableRefObject<Route>;
  routeEpoch: MutableRefObject<number>;
  views: MutableRefObject<Map<string, WorkbenchView>>;
  currentView: MutableRefObject<WorkbenchView | null>;
  lastAiRoute: MutableRefObject<{ route: Route; generation: number; direction: boolean } | null>;
  pendingSave: MutableRefObject<{
    chart: SavedCalculation;
    provenance: ResultProvenance;
    directionSourceSignature?: string;
  } | null>;
  recentEntryId: MutableRefObject<string | undefined>;
  restoreRecentFocus: MutableRefObject<boolean>;
  profileIdentityRef: MutableRefObject<string>;
  applyingProfile: MutableRefObject<boolean>;
  handledProfileEvent: MutableRefObject<{ key: string } | null>;
  identityForProfile: (profile: UserProfile) => string;
  resolveRouteMotion: (from: Route, to: Route) => PageMotionMode;
  rememberPageExit: (destination: string) => void;
  show: (view: WorkbenchView | null, preserveResultIdentity?: boolean) => void;
  triggerTechnique: (
    targetKind: string,
    params?: Partial<Chart["params"]> | Record<string, unknown>,
    name?: string,
    options?: { force?: boolean; profileKey?: string; menuId?: string; subtabId?: string },
  ) => void;
}

/**
 * Manages DOM form synchronization, cross-component active profile switching,
 * and Browser History route restoration for AppContent.
 */
export function useAppRouteRestore(deps: UseAppRouteRestoreDeps) {
  const {
    tanstackRouter,
    kind,
    setKind,
    modules,
    page,
    setPage,
    step,
    setStep,
    mode,
    setMenuId,
    setSubtabId,
    setLidianSubtab,
    setXuanshiSubtab,
    chart,
    setPcChart,
    setActiveProfile,
    setFormSource,
    setFormDraft,
    setFormError,
    setCalculating,
    setAuth,
    setSaveChart,
    setNotice,
    setPageMotionMode,
    setReuseAiChart,
    setAiUsesDirectionSource,
    aiUsesDirectionSource,
    aiUsesDirectionSourceRef,
    directionContext,
    setDirectionSource,
    setDirectionRecoveryRequired,
    calculateEpoch,
    route,
    routeEpoch,
    views,
    currentView,
    lastAiRoute,
    pendingSave,
    recentEntryId,
    restoreRecentFocus,
    profileIdentityRef,
    applyingProfile,
    handledProfileEvent,
    identityForProfile,
    resolveRouteMotion,
    rememberPageExit,
    show,
    triggerTechnique,
  } = deps;

  useChartFormSync(chart, setFormDraft);

  const applyProfileToForm = (profile: UserProfile) => {
    setFormError("");
    setDirectionSource(null);
    setDirectionRecoveryRequired(false);
    setActiveProfile(profile);
    applyingProfile.current = true;
    try {
      setActiveProfileId(profile.id);
    } finally {
      applyingProfile.current = false;
    }
    const nextIdentity = identityForProfile(profile);
    setFormSource("profile");
    saveWorkbenchSource(kind, nextIdentity, "profile");
    const savedDraft = loadWorkbenchDraft(kind, workbenchDraftIdentity(nextIdentity, "profile"));
    const profileDraft = Object.fromEntries(
      Object.entries(savedDraft).filter(
        ([key]) => !["name", "date", "time", "zone", "latitude", "longitude", "gender", "cityName", "place"].includes(key),
      ),
    );
    setFormDraft(profileDraft);
    saveWorkbenchDraft(kind, workbenchDraftIdentity(nextIdentity, "profile"), profileDraft);
    if (directionContext) {
      calculateEpoch.current++;
      setCalculating(false);
      if (route.current.viewId) {
        const { viewId: _temporaryViewId, ...next } = route.current;
        route.current = next;
        tanstackRouter.history.replace(routeToRouterPath(next), { ...tanstackRouter.history.location.state, xuanyu: next });
        tanstackRouter.history.flush();
      }
      return;
    }
    const activeCaps = resolveTechniqueCapabilities({
      menuId: route.current.menu,
      subtabId: route.current.subtab,
      kind,
    });
    if (route.current.page !== "home" && (chart || step === "result") && activeCaps.supportsProfileSwitch) {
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
        { profileKey: profileKey(profile) },
      );
    }
  };

  useEffect(() => {
    const handler = (event: Event) => {
      if (applyingProfile.current) return;
      const prof = getActiveProfile();
      const eventId = (event as CustomEvent<{ profileId?: string }>).detail?.profileId;
      if (eventId && eventId !== prof.id) return;
      const token = { key: profileKey(prof) };
      handledProfileEvent.current = token;
      queueMicrotask(() => {
        if (handledProfileEvent.current === token) handledProfileEvent.current = null;
      });
      applyProfileToForm(prof);
    };
    window.addEventListener("xuanyu:active_profile_changed", handler);
    return () => window.removeEventListener("xuanyu:active_profile_changed", handler);
  }, [chart, step, kind, page, mode, aiUsesDirectionSource]);

  const kindRef = useRef(kind);
  kindRef.current = kind;
  const modulesRef = useRef(modules);
  modulesRef.current = modules;
  const triggerTechniqueRef = useRef(triggerTechnique);
  triggerTechniqueRef.current = triggerTechnique;

  useEffect(() => {
    const restore = async (actionType?: string) => {
      const loc = tanstackRouter.history.location;
      const currentHref = `${stripAppBasepath(loc.pathname)}${loc.search}`;
      const stored = ((loc.state ?? (typeof history !== "undefined" ? history.state : undefined)) as { xuanyu?: Route } | undefined)?.xuanyu;
      const next: Route = stored && routeToRouterPath(stored) === currentHref ? stored : parseRouteFromLocation(loc.pathname, loc.search);
      const isPopAction = actionType === "POP" || actionType === "BACK" || actionType === "FORWARD" || actionType === "GO";
      const isSameOwnPush = (actionType === "PUSH" || actionType === "REPLACE") && sameRoute(route.current, next);
      const needsLocalRestore = Boolean(next.localId && !currentView.current && isPopAction);
      if (isSameOwnPush || (!needsLocalRestore && isPopAction && next.page !== "ai" && sameRoute(route.current, next))) return;
      calculateEpoch.current++;
      setCalculating(false);
      setFormError("");
      const token = ++routeEpoch.current;
      const previous = route.current;
      if (next.page === "home" && previous.page === "chart" && recentEntryId.current && previous.viewId === recentEntryId.current) {
        restoreRecentFocus.current = true;
      }
      rememberPageExit(next.page);
      setPageMotionMode(resolveRouteMotion(previous, next));
      if (next.page === "ai") {
        aiUsesDirectionSourceRef.current = history.state?.aiUsesDirectionSource === true;
        setAiUsesDirectionSource(aiUsesDirectionSourceRef.current);
        if (route.current.page !== "ai") {
          const previousAi = lastAiRoute.current;
          setReuseAiChart(previousAi?.generation === getSessionGeneration() && !previousAi.direction && !aiUsesDirectionSourceRef.current);
        }
      }
      route.current = next;
      const isCurrentPath = () => {
        const cur = tanstackRouter.history.location;
        return routeToRouterPath(next) === `${stripAppBasepath(cur.pathname)}${cur.search}`;
      };
      const ownsRoute = () => token === routeEpoch.current && route.current === next && isCurrentPath();
      const commitRestoreState = () => {
        setPage(next.page);
        setStep(next.step);
        if (next.page === "lidian") setLidianSubtab(next.subtab);
        if (next.page === "xuanshi") setXuanshiSubtab?.(next.subtab);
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
        setAuth(next.modal === "auth" ? "login" : null);
        setSaveChart(next.modal === "save" || next.save ? (pendingSave.current?.chart ?? null) : null);
      };
      const skipPopVt = consumeSkipNextPopViewTransition();
      const forcedPop = consumePendingPopDirection();
      const restoreVtType =
        isPopAction &&
        !skipPopVt &&
        (previous.page !== next.page || previous.subtab !== next.subtab || previous.step !== next.step)
          ? (forcedPop
              ? "pop"
              : resolveRouteTransitionForRoutes(previous, next, spatialModeForPage(previous.page), spatialModeForPage(next.page)))
          : undefined;
      if (restoreVtType) runViewTransition(commitRestoreState, { type: restoreVtType });
      else commitRestoreState();

      const recoverUnhydratedResult = async () => {
        const recoveryEpoch = routeEpoch.current;
        await Promise.resolve();
        if (recoveryEpoch !== routeEpoch.current || route.current !== next || !isCurrentPath() || currentView.current) {
          return;
        }
        const plan = resolveUnhydratedRecovery(next, kindRef.current, modulesRef.current);
        if (!plan) return;
        if (plan.action === "input") {
          show(null);
          setStep("input");
          return;
        }
        triggerTechniqueRef.current(plan.targetKind, plan.params, plan.name, {
          profileKey: plan.profileKey,
          menuId: plan.menuId,
          subtabId: plan.subtabId,
        });
      };

      const restoreSubtabSource = (view: WorkbenchView): boolean => {
        if (next.page !== "chart" || next.step !== "result") return false;
        const target = resolveWorkbench(next.menu, next.subtab)?.kind;
        if (!target) return false;
        if (next.menu === "mingother" && ["dongya", "zhufang"].includes(target) && view.chart.kind !== target) {
          triggerTechniqueRef.current(target, view.chart.params, view.chart.name, { profileKey: view.profileKey ?? "", menuId: next.menu, subtabId: next.subtab });
          return true;
        }
        if (next.menu === "shusuan" && SHUSUAN_KINDS.has(target)) {
          const currentKind = view.chart.kind === "shusuan" ? "shaozi" : view.chart.kind === "zhengguan" ? "zhengchuan" : view.chart.kind;
          const targetKind = target === "shusuan" ? "shaozi" : target === "zhengguan" ? "zhengchuan" : target;
          if (currentKind !== targetKind) {
            triggerTechniqueRef.current(targetKind, view.chart.params, view.chart.name, { profileKey: view.profileKey ?? "", menuId: next.menu, subtabId: next.subtab });
            return true;
          }
        }
        if (next.menu && next.menu !== "shusuan" && view.chart.kind !== target) {
          const plan = resolveUnhydratedRecovery(next, target as Kind, modulesRef.current);
          if (plan?.action === "input") {
            const source = loadWorkbenchSource(target, profileIdentityRef.current);
            setFormSource(source);
            setFormDraft(loadWorkbenchDraft(target, workbenchDraftIdentity(profileIdentityRef.current, source)));
            show(null);
            setStep("input");
            return true;
          }
          show(null);
          triggerTechniqueRef.current(target, undefined, undefined, { force: true, menuId: next.menu, subtabId: next.subtab });
          return true;
        }
        return false;
      };

      if (!next.viewId && !next.localId) {
        setDirectionSource(null);
        setDirectionRecoveryRequired(false);
        if (currentView.current) restoreSubtabSource(currentView.current);
        else void recoverUnhydratedResult();
        return;
      }
      const view = next.viewId
        ? (views.current.get(next.viewId) ?? loadWorkbenchView(next.viewId, getSession()?.user.id, getSessionGeneration()))
        : undefined;
      if (
        (next.page === "chart" && (next.mode === "direction" || next.menu === "direction")) ||
        (next.page === "ai" && history.state?.aiUsesDirectionSource === true)
      ) {
        const restoredSource = temporaryDirectionSource(view, next.viewId, profileIdentityRef.current);
        setDirectionSource(restoredSource);
        setDirectionRecoveryRequired(Boolean(next.viewId && !restoredSource));
      } else {
        setDirectionSource(null);
        setDirectionRecoveryRequired(false);
      }
      if (view) {
        if (next.viewId) views.current.set(next.viewId, view);
        if (!restoreSubtabSource(view)) show(view);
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
                next.menu = caseMenu;
                next.subtab = caseSubtab;
                setMenuId(caseMenu);
                setSubtabId(caseSubtab);
                tanstackRouter.history.replace(routerHistoryHrefFor(tanstackRouter.basepath, next), { ...tanstackRouter.history.location.state, xuanyu: next });
                tanstackRouter.history.flush();
              }
            }
            const restoredChart = record.chart.kind === "bazi" ? alignBaziChartIfRaw(record.chart) : record.chart;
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
            setStep("input");
            setNotice("此本地档案不存在或仍待适配，请在本地列表查看原始资料。");
          }
        } catch {
          if (ownsRoute()) {
            show(null);
            setStep("input");
            setNotice("无法读取本地档案，请检查存储权限后重试。");
          }
        }
      } else if (next.viewId && next.page === "chart" && next.step === "result") {
        show(null);
        void recoverUnhydratedResult();
      }
    };
    const scrollRestoration = history.scrollRestoration;
    if (scrollRestoration) history.scrollRestoration = "manual";
    const fullInitialHref = routerHistoryHrefFor(tanstackRouter.basepath, route.current);
    const curLoc = tanstackRouter.history.location;
    if (`${curLoc.pathname}${curLoc.search}` !== fullInitialHref || !(curLoc.state as { xuanyu?: Route } | undefined)?.xuanyu) {
      tanstackRouter.history.replace(fullInitialHref, { ...curLoc.state, xuanyu: route.current });
      tanstackRouter.history.flush();
    }
    const unsubscribeHistory = tanstackRouter.history.subscribe(({ action }: { action: { type: string } }) => {
      if (action.type === "BACK" || action.type === "FORWARD" || action.type === "GO" || action.type === "PUSH" || action.type === "REPLACE") {
        void restore(action.type);
      }
    });
    void restore("INIT");
    return () => {
      calculateEpoch.current++;
      routeEpoch.current++;
      unsubscribeHistory();
      if (scrollRestoration) history.scrollRestoration = scrollRestoration;
    };
  }, [tanstackRouter]);

  return { applyProfileToForm };
}
