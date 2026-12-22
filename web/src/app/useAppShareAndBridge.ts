import { useMemo, type MutableRefObject } from "react";
import type { ChartAnchorRef } from "../ai/provenanceContracts";
import { buildChartShareUrl, useChartShareRestore } from "../components/BrandQrDialog";
import { resolveTechniqueCapabilities } from "../design/techniqueCapabilities";
import { buildSharedChartRestorePayload } from "../design/techniqueCapabilityParams";
import type { QuantifiedView, TechniqueMenuItem, TechniqueSubtab } from "../design/techniqueMenu";
import { menuForKind } from "../design/workbench";
import { useEdgeBackSwipe } from "../hooks/useEdgeBackSwipe";
import type { PushStackFallbackPage } from "../routes/workbenchNavigationHistory";
import type { useTechniqueCalculation } from "../hooks/useTechniqueCalculation";
import type { UserProfile } from "../profile/profileManager";
import { routeToRouterPath, type Route } from "../routes/appRoute";
import type { WorkbenchSource } from "../routes/workbenchSession";
import type { Chart, Kind, ResultProvenance, SavedCalculation } from "../types";
import { useAppAiExport } from "./useAppAiExport";
import { useAppOracleBridge } from "./useAppOracleBridge";

export function useAppShareAndBridge(deps: {
  page: string;
  lidianSubtab?: string;
  step: string;
  kind: Kind;
  chart: Chart | null;
  aiExportChart: Chart | null;
  activeMenu: TechniqueMenuItem | undefined;
  activeSubtab: TechniqueSubtab | undefined;
  activeProfile: UserProfile;
  isDesktopLayout: boolean;
  canExportCurrent: boolean;
  directionContext: boolean;
  directionTab: string;
  directionCurrentChart: Chart | null;
  directionProfileName: string;
  route: MutableRefObject<Route>;
  routeEpoch: MutableRefObject<number>;
  astrodataHostRef: MutableRefObject<HTMLDivElement | null>;
  astrodataEdgeRef: MutableRefObject<HTMLDivElement | null>;
  homeProjectionRef: MutableRefObject<{ targetKind: string; anchor?: ChartAnchorRef; expiresAt: number } | null>;
  pendingChartFocusRef: MutableRefObject<{ targetKind: string; anchor: ChartAnchorRef; expiresAt: number } | null>;
  resolveCurrentSanshiChart: (c: Chart | null) => Promise<Chart | null>;
  setFormSource: (s: WorkbenchSource) => void;
  setFormDraft: (updater: (prev: Record<string, string>) => Record<string, string>) => void;
  setKind: (k: Kind) => void;
  setMenuId: (m: string | undefined) => void;
  setSubtabId: (s: string | undefined) => void;
  setDirectionTab: (tab: string) => void;
  setNotice: (msg: string) => void;
  push: (next: Route, retainedAiDirection?: boolean, replace?: boolean) => void;
  navigate: (next: string) => void;
  navigatePushStackBack: (fallback: PushStackFallbackPage) => void;
  openResult: (
    value: SavedCalculation,
    source: ResultProvenance,
    calculationProfileKey?: string,
    temporaryOwnerKey?: string,
    replaceSource?: Chart,
    options?: { stayOnHome?: boolean },
  ) => void;
  autoStartTechnique: (
    nextKind: Kind,
    nextMenuId?: string,
    nextSubtabId?: string,
    options?: { freshProfile?: boolean; profileOverride?: UserProfile; view?: QuantifiedView },
  ) => void;
  triggerTechnique: ReturnType<typeof useTechniqueCalculation>["triggerTechnique"];
}) {
  useEdgeBackSwipe(deps.astrodataEdgeRef, {
    enabled: !deps.isDesktopLayout && deps.page === "lidian" && deps.lidianSubtab === "astrodata",
    onBack: () => deps.navigatePushStackBack("lidian"),
    transformTargetRef: deps.astrodataHostRef,
  });

  const { copyAiExport, exportAi } = useAppAiExport({
    canExportCurrent: deps.canExportCurrent,
    directionContext: deps.directionContext,
    directionTab: deps.directionTab,
    directionCurrentChart: deps.directionCurrentChart,
    directionProfileName: deps.directionProfileName,
    activeProfileName: deps.activeProfile.name,
    page: deps.page,
    step: deps.step,
    kind: deps.kind,
    chart: deps.chart,
    aiExportChart: deps.aiExportChart,
    activeMenu: deps.activeMenu,
    activeSubtab: deps.activeSubtab,
    routeEpoch: deps.routeEpoch,
    resolveCurrentSanshiChart: deps.resolveCurrentSanshiChart,
    setNotice: deps.setNotice,
  });

  const shareUrl = useMemo(
    () =>
      buildChartShareUrl({
        chart: deps.page === "chart" ? (deps.directionContext ? deps.directionCurrentChart : deps.chart) : null,
        kind: deps.kind,
        menu: deps.activeMenu?.id,
        subtab: deps.activeSubtab?.id,
        fallbackHash: routeToRouterPath(deps.route.current),
      }),
    [deps.page, deps.directionContext, deps.directionCurrentChart, deps.chart, deps.kind, deps.activeMenu?.id, deps.activeSubtab?.id, deps.route],
  );

  useChartShareRestore((shared) => {
    const targetMenu = shared.menu || menuForKind(shared.kind)?.id;
    const sharedCaps = resolveTechniqueCapabilities({ menuId: targetMenu, subtabId: shared.subtab, kind: shared.kind });
    const { draftPatch, params, title } = buildSharedChartRestorePayload(shared, deps.activeProfile, sharedCaps);
    deps.setFormSource("temporary");
    deps.setFormDraft((prev) => ({ ...prev, ...draftPatch }));
    deps.setKind(shared.kind);
    if (targetMenu) deps.setMenuId(targetMenu);
    if (shared.subtab) deps.setSubtabId(shared.subtab);
    deps.triggerTechnique(shared.kind, params, title, {
      force: true,
      freshProfile: true,
      menuId: targetMenu,
      subtabId: shared.subtab,
    });
  });

  const { aiReturnTrace, setAiReturnTrace } = useAppOracleBridge({
    page: deps.page,
    step: deps.step,
    chart: deps.chart,
    activeProfile: deps.activeProfile,
    route: deps.route,
    homeProjectionRef: deps.homeProjectionRef,
    pendingChartFocusRef: deps.pendingChartFocusRef,
    setKind: deps.setKind,
    setMenuId: deps.setMenuId,
    setSubtabId: deps.setSubtabId,
    setDirectionTab: deps.setDirectionTab,
    setNotice: deps.setNotice,
    push: deps.push,
    navigate: deps.navigate,
    openResult: deps.openResult,
    autoStartTechnique: deps.autoStartTechnique,
    triggerTechnique: deps.triggerTechnique,
  });

  return { copyAiExport, exportAi, shareUrl, aiReturnTrace, setAiReturnTrace };
}
