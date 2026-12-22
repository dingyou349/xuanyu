import type { MutableRefObject } from "react";
import type { ChartAnchorRef } from "../ai/provenanceContracts";
import { saveBootPointer } from "../archive/bootRestore";
import { newLocalId, validateCalculation } from "../archive/types";
import { dispatchChartFocusAnchor } from "../components/workbench/useChartAnchorFocus";
import { quantifiedViewFor, type TechniqueMenuItem } from "../design/techniqueMenu";
import { activeSubtabFor, menuForKind, resolveWorkbench } from "../design/workbench";
import type { PcChart } from "../pc/contract";
import { isElectionCase } from "../platform/election/electionCase";
import { isHoraryCase } from "../platform/horary/horaryCase";
import { isMundaneCase } from "../platform/mundane/mundaneCase";
import { zeriCaseSubtab } from "../platform/zeri/zeriCase";
import { routeToRouterPath, stripAppBasepath, withAppBasepath, type Route } from "../routes/appRoute";
import { saveWorkbenchView, type WorkbenchView } from "../routes/workbenchSession";
import type { Chart, ResultProvenance, SavedCalculation } from "../types";

export interface OpenResultDeps {
  activeMenu: TechniqueMenuItem | undefined;
  subtabId: string | undefined;
  route: MutableRefObject<Route>;
  pageScroll: MutableRefObject<Record<string, number>>;
  aiUsesDirectionSourceRef: MutableRefObject<boolean>;
  currentView: MutableRefObject<WorkbenchView | null>;
  views: MutableRefObject<Map<string, WorkbenchView>>;
  pendingResultProfile: MutableRefObject<{ chart: Chart; profileKey: string | null; temporaryOwnerKey?: string } | null>;
  homeProjectionRef: MutableRefObject<{ targetKind: string; anchor?: ChartAnchorRef; expiresAt: number } | null>;
  pendingChartFocusRef: MutableRefObject<{ targetKind: string; anchor: ChartAnchorRef; expiresAt: number } | null>;
  show: (view: WorkbenchView | null, preserveResultIdentity?: boolean) => void;
  push: (next: Route, retainedAiDirection?: boolean, replace?: boolean) => void;
  setPcChart: (v: PcChart | null) => void;
  setNotice: (v: string) => void;
}

const deferredSessionPersistTimers = new Map<string, ReturnType<typeof setTimeout>>();

function persistWorkbenchViewSession(viewId: string, view: WorkbenchView, defer?: boolean): boolean {
  const existing = deferredSessionPersistTimers.get(viewId);
  if (existing) {
    clearTimeout(existing);
    deferredSessionPersistTimers.delete(viewId);
  }
  if (!defer) return saveWorkbenchView(viewId, view);
  const timer = setTimeout(() => {
    deferredSessionPersistTimers.delete(viewId);
    saveWorkbenchView(viewId, view);
  }, 420);
  deferredSessionPersistTimers.set(viewId, timer);
  return true;
}

export function executeOpenResult(
  deps: OpenResultDeps,
  value: SavedCalculation,
  source: ResultProvenance,
  calculationProfileKey?: string,
  temporaryOwnerKey?: string,
  replaceSource?: Chart,
  options?: { stayOnHome?: boolean; deferSessionPersist?: boolean },
) {
  const currentRoute = deps.route.current;
  const activeHomeProjection =
    deps.homeProjectionRef.current && Date.now() <= deps.homeProjectionRef.current.expiresAt
      ? deps.homeProjectionRef.current
      : null;
  const stayOnHome = Boolean(
    options?.stayOnHome ||
      (currentRoute.page === "home" &&
        ((activeHomeProjection && activeHomeProjection.targetKind === value.kind) ||
          (replaceSource && deps.currentView.current?.chart === replaceSource))),
  );
  if (
    !stayOnHome &&
    replaceSource &&
    (currentRoute.page !== "chart" || currentRoute.step !== "result" || deps.currentView.current?.chart !== replaceSource)
  ) {
    deps.pendingResultProfile.current = null;
    return;
  }
  if (
    !stayOnHome &&
    ((currentRoute.page === "chart" && (currentRoute.mode === "direction" || currentRoute.menu === "direction")) ||
      (currentRoute.page === "ai" && deps.aiUsesDirectionSourceRef.current))
  ) {
    deps.pendingResultProfile.current = null;
    return;
  }
  validateCalculation(value);
  if (value.calculationFormat === "pc-v1") {
    deps.show(null);
    deps.setPcChart(value as unknown as PcChart);
    deps.push({ page: "chart", step: "result", ...(source.origin === "local" ? { localId: source.id } : {}) });
    return;
  }
  const pending = deps.pendingResultProfile.current?.chart === value ? deps.pendingResultProfile.current : null;
  const associatedProfile = calculationProfileKey ?? pending?.profileKey ?? null;
  const temporaryOwner = temporaryOwnerKey ?? pending?.temporaryOwnerKey;
  deps.pendingResultProfile.current = null;
  const view: WorkbenchView = {
    chart: value,
    provenance: source,
    profileKey: associatedProfile,
    ...(value.kind === "astrology" && source.origin === "anonymous" && temporaryOwner
      ? { temporaryOwnerKey: temporaryOwner }
      : {}),
  };
  const viewId = replaceSource && !currentRoute.localId && currentRoute.viewId ? currentRoute.viewId : newLocalId();
  deps.views.current.set(viewId, view);
  const sessionSaved = persistWorkbenchViewSession(viewId, view, options?.deferSessionPersist);
  deps.show(view, Boolean(replaceSource));
  if (stayOnHome) {
    deps.homeProjectionRef.current = null;
    if (activeHomeProjection?.anchor) dispatchChartFocusAnchor(activeHomeProjection.anchor);
    if (!sessionSaved) deps.setNotice("本次结果无法保留到刷新后；可先保存到本地档案。");
    return;
  }
  if (replaceSource) {
    const { localId: _archiveId, ...existingRoute } = currentRoute;
    const next = { ...existingRoute, viewId };
    const nextPath = routeToRouterPath(next);
    deps.route.current = next;
    const currentPath =
      typeof window !== "undefined" ? `${stripAppBasepath(window.location.pathname)}${window.location.search}` : "";
    if (
      Boolean(currentRoute.localId) ||
      currentRoute.viewId !== viewId ||
      currentPath !== nextPath
    ) {
      history.replaceState({ ...history.state, xuanyu: next }, "", withAppBasepath(nextPath));
    }
    if (!sessionSaved) deps.setNotice("本次结果无法保留到刷新后；可先保存到本地档案。");
    return;
  }
  const routeSelection = deps.route.current.menu
    ? resolveWorkbench(deps.route.current.menu, deps.route.current.subtab)
    : undefined;
  const claimsKind = (menu: typeof deps.activeMenu) =>
    Boolean(menu && (menu.kind === value.kind || menu.subtabs?.some((tab) => tab.kind === value.kind)));
  const familyMenu = claimsKind(routeSelection?.menu)
    ? routeSelection?.menu
    : claimsKind(deps.activeMenu)
      ? deps.activeMenu
      : menuForKind(value.kind);
  const caseSubtab = isElectionCase(value)
    ? "election"
    : isMundaneCase(value)
      ? "mundane"
      : isHoraryCase(value)
        ? "horary"
        : undefined;
  const zeriSubtab = zeriCaseSubtab(value);
  const keepMenu = zeriSubtab ? "zeri" : caseSubtab ? "auxchart" : familyMenu?.subtabs?.length ? familyMenu.id : undefined;
  const candidateSubtab = deps.route.current.subtab ?? deps.subtabId;
  const familySubtab = familyMenu?.subtabs?.find((tab) => tab.id === candidateSubtab);
  const keepSubtab =
    zeriSubtab ??
    caseSubtab ??
    (familySubtab ? activeSubtabFor(familyMenu, { kind: value.kind, remembered: familySubtab.id })?.id : undefined);
  const keepView = quantifiedViewFor(keepMenu, keepSubtab, currentRoute.view);
  deps.pageScroll.current.chart = 0;
  const replacePending =
    currentRoute.page === "chart" &&
    currentRoute.step === "result" &&
    !currentRoute.localId &&
    currentRoute.mode !== "direction" &&
    currentRoute.menu !== "direction" &&
    (!currentRoute.viewId || !deps.views.current.has(currentRoute.viewId));
  deps.push(
    {
      page: "chart",
      step: "result",
      viewId,
      ...(keepMenu ? { menu: keepMenu } : {}),
      ...(keepMenu && keepSubtab ? { subtab: keepSubtab } : {}),
      ...(keepView ? { view: keepView } : {}),
      ...(currentRoute.referenceDate &&
      keepMenu === currentRoute.menu &&
      keepSubtab === currentRoute.subtab &&
      source.origin === "anonymous"
        ? { referenceDate: currentRoute.referenceDate }
        : {}),
      ...(source.origin === "local" ? { localId: source.id } : {}),
    },
    undefined,
    replacePending,
  );
  if (source.origin === "local") saveBootPointer(source.id);
  if (!sessionSaved) deps.setNotice("本次结果无法保留到刷新后；可先保存到本地档案。");
  const pendingFocus = deps.pendingChartFocusRef.current;
  if (pendingFocus && Date.now() <= pendingFocus.expiresAt && pendingFocus.targetKind === value.kind) {
    deps.pendingChartFocusRef.current = null;
    dispatchChartFocusAnchor(pendingFocus.anchor);
  }
  const mainEl = document.querySelector("main");
  if (mainEl) mainEl.scrollTop = 0;
  requestAnimationFrame(() => {
    if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
  });
}
