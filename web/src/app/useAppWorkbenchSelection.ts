import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { recallSubTab } from "../design/subTabMemory";
import { TECHNIQUE_MENU } from "../design/techniqueMenu";
import { activeSubtabFor, menuById, menuForKind, resolveWorkbench, workbenchTabs } from "../design/workbench";
import type { PcChart } from "../pc/contract";
import { SHUSUAN_KINDS } from "../renderers/shusuan/shusuanPageSettings";
import type { Route } from "../routes/appRoute";
import { recordTechniqueVisit } from "../routes/recentTechniques";
import { buildTechniqueTrailKey, recordRecentTechnique } from "../routes/workbenchNavigationHistory";
import {
  loadWorkbenchDraft,
  loadWorkbenchSource,
  saveWorkbenchDraft,
  saveWorkbenchSource,
  workbenchDraftIdentity,
  type WorkbenchSource,
  type WorkbenchView,
} from "../routes/workbenchSession";
import { baseModules } from "../ModuleForm";
import type { Chart, Kind, ModuleDefinition, ResultProvenance } from "../types";

export function useAppWorkbenchSelection({
  initialRoute,
  page,
  step,
  chart,
  pcChart,
  provenance,
  modules,
  profileIdentity,
  route,
  views,
  currentView,
  onFormInterrupt,
}: {
  initialRoute: Route;
  page: Route["page"];
  step: Route["step"];
  chart: Chart | null;
  pcChart: PcChart | null;
  provenance: ResultProvenance;
  modules: ModuleDefinition[];
  profileIdentity: string;
  route: MutableRefObject<Route>;
  views: MutableRefObject<Map<string, WorkbenchView>>;
  currentView: MutableRefObject<WorkbenchView | null>;
  onFormInterrupt: () => void;
}) {
  const initialWorkbench = useRef(
    resolveWorkbench(
      initialRoute.menu,
      initialRoute.subtab,
      (initialRoute.step === "input" && initialRoute.inputKind) || "astrology",
    ),
  );

  const [kind, setKind] = useState<Kind>(
    ((initialRoute.step === "input" && initialRoute.inputKind) as Kind) ||
      (initialWorkbench.current?.kind as Kind) ||
      "astrology",
  );
  const [menuId, setMenuId] = useState<string | undefined>(initialRoute.menu ?? initialWorkbench.current?.menu.id);
  const [subtabId, setSubtabId] = useState<string | undefined>(() => {
    const group = initialRoute.menu ?? initialWorkbench.current?.menu.id;
    if (!group) return initialRoute.subtab;
    return recallSubTab(group, initialRoute.subtab ?? initialWorkbench.current?.subtab?.id);
  });

  useEffect(() => {
    const current = menuById(menuId);
    const ownsKind = current && (current.kind === kind || current.subtabs?.some((tab) => tab.kind === kind));
    if (ownsKind) return;
    const next = menuForKind(kind);
    if (next && next.id !== menuId) setMenuId(next.id);
    setSubtabId(undefined);
  }, [kind, menuId]);

  const moduleForKind = modules.find((m) => m.kind === kind);
  const selectedModule = moduleForKind || baseModules[0];
  const activeSelection = resolveWorkbench(menuId, subtabId, kind);
  const activeMenu = activeSelection?.menu ?? menuForKind(kind);
  const activeTabs = workbenchTabs(activeMenu);
  const hasCalendarResult = step === "result" && !pcChart && (chart?.kind === "calendar" || chart?.kind === "nongli");
  const resultOwnsSubtabs =
    (activeMenu?.id === "calendar" && hasCalendarResult) ||
    (activeMenu?.id === "shusuan" &&
      step === "result" &&
      !pcChart &&
      Boolean(chart) &&
      (SHUSUAN_KINDS.has(chart!.kind) || chart!.kind === "zhengguan"));
  const rememberedSubtabId = activeMenu ? recallSubTab(activeMenu.id) : undefined;
  const activeSubtab = activeSubtabFor(activeMenu, {
    tabId: subtabId,
    kind,
    remembered:
      activeMenu?.id === "calendar" && hasCalendarResult
        ? chart?.kind === "nongli"
          ? "nongli"
          : "huangli"
        : rememberedSubtabId,
  });
  const currentMenuPath =
    (page === "lidian" || page === "xuanshi") && route.current.subtab ? `/${page}/${route.current.subtab}` : `/${page}`;
  const pickerMenuId =
    page === "chart"
      ? activeMenu?.id
      : TECHNIQUE_MENU.find((item) => item.page === page || item.page === currentMenuPath)?.id;
  const pickerSubtabId = page === "chart" ? activeSubtab?.id : undefined;
  const { menu: routeMenuId, localId: routeLocalId, viewId: routeViewId } = route.current;

  useEffect(() => {
    if (!pickerMenuId) return;
    if (page === "chart" && step === "result" && !routeMenuId) {
      if (!chart || menuForKind(chart.kind)?.id !== pickerMenuId) return;
      if (routeLocalId && (provenance.origin !== "local" || provenance.id !== routeLocalId)) return;
      if (routeViewId && currentView.current !== views.current.get(routeViewId)) return;
    }
    recordTechniqueVisit(pickerMenuId, pickerSubtabId);
  }, [page, step, routeMenuId, routeLocalId, routeViewId, chart, provenance, pickerMenuId, pickerSubtabId, currentView, views]);

  const kindTabs = activeMenu?.subtabs?.filter((tab) => tab.kind === kind) ?? [];
  const kindSubtabLabel = kindTabs.length === 1 ? kindTabs[0].label : undefined;
  const kindOwnedByOtherMenu = Boolean(activeMenu && menuForKind(kind)?.id !== activeMenu.id);
  const topBarKindLabel =
    activeSubtab?.label ??
    (kindOwnedByOtherMenu ? activeMenu?.label : undefined) ??
    moduleForKind?.label ??
    activeMenu?.label ??
    selectedModule.label;

  useEffect(() => {
    if (page !== "chart") return;
    if (step === "result" && !routeMenuId && pickerMenuId) {
      if (!chart || menuForKind(chart.kind)?.id !== pickerMenuId) return;
      if (routeLocalId && (provenance.origin !== "local" || provenance.id !== routeLocalId)) return;
      if (routeViewId && currentView.current !== views.current.get(routeViewId)) return;
    }
    const isDirection = route.current.mode === "direction" || activeMenu?.id === "direction";
    const resolvedMenu = isDirection ? "direction" : pickerMenuId;
    const resolvedSubtab = isDirection ? undefined : pickerSubtabId;
    const resolvedView = route.current.view;
    const trailLabel = isDirection
      ? "星运推运"
      : activeSubtab?.label && activeMenu?.label && activeSubtab.label !== activeMenu.label
        ? `${activeMenu.label} · ${activeSubtab.label}`
        : topBarKindLabel;
    recordRecentTechnique({
      key: buildTechniqueTrailKey({ kind, menu: resolvedMenu, subtab: resolvedSubtab, view: resolvedView }),
      label: trailLabel,
      kind,
      menu: resolvedMenu,
      subtab: resolvedSubtab,
      view: resolvedView,
    });
  }, [page, step, kind, routeMenuId, routeLocalId, routeViewId, chart, provenance, pickerMenuId, pickerSubtabId, activeMenu, activeSubtab, topBarKindLabel, route, currentView, views]);

  const [formSource, setFormSource] = useState<WorkbenchSource>(() => loadWorkbenchSource(kind, profileIdentity));
  const [formDraft, setFormDraft] = useState<Record<string, string>>(() =>
    loadWorkbenchDraft(kind, workbenchDraftIdentity(profileIdentity, loadWorkbenchSource(kind, profileIdentity))),
  );

  function changeFormDraft(values: Record<string, string>) {
    if (route.current.step === "input") onFormInterrupt();
    setFormDraft(values);
    saveWorkbenchDraft(kind, workbenchDraftIdentity(profileIdentity, formSource), values);
  }

  function changeFormSource(source: WorkbenchSource) {
    if (source === formSource) return;
    saveWorkbenchDraft(kind, workbenchDraftIdentity(profileIdentity, formSource), formDraft);
    setFormSource(source);
    saveWorkbenchSource(kind, profileIdentity, source);
    setFormDraft(loadWorkbenchDraft(kind, workbenchDraftIdentity(profileIdentity, source)));
    if (route.current.step === "input") onFormInterrupt();
  }

  return {
    kind,
    setKind,
    menuId,
    setMenuId,
    subtabId,
    setSubtabId,
    moduleForKind,
    selectedModule,
    activeMenu,
    activeTabs,
    hasCalendarResult,
    resultOwnsSubtabs,
    rememberedSubtabId,
    activeSubtab,
    pickerMenuId,
    pickerSubtabId,
    kindSubtabLabel,
    topBarKindLabel,
    formSource,
    setFormSource,
    formDraft,
    setFormDraft,
    changeFormDraft,
    changeFormSource,
  };
}
