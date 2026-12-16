import { useEffect, useState, type MutableRefObject } from "react";
import {
  resolveOracleAnchorRef,
  resolveOracleAnchorText,
  useOracleAskListener,
  useOracleProjectListener,
  type OracleProjectPayload,
} from "../ai/oracleBridge";
import {
  anchorFromTechniqueRoute,
  resolveTechniqueRoute,
  type ChartAnchorRef,
} from "../ai/provenanceContracts";
import { dispatchChartFocusAnchor } from "../components/workbench/useChartAnchorFocus";
import type { QuantifiedView } from "../design/techniqueMenu";
import { menuForKind } from "../design/workbench";
import { directionProfileKey as profileKey } from "../profile/profileIdentity";
import type { UserProfile } from "../profile/profileManager";
import type { Route } from "../routes/appRoute";
import type { Chart, Kind, Params, ResultProvenance, SavedCalculation } from "../types";
import { profileFromSubjectSnapshot, snapshotMatchesChart } from "./appRouteHelpers";

type ExtendedOracleProjectPayload = OracleProjectPayload & {
  chart?: Chart | null;
  partnerChart?: Chart | null;
};

export interface AiReturnTraceState {
  label: string;
  anchorLabel?: string;
  returnRoute: Route;
}

export function useAppOracleBridge({
  page,
  step,
  chart,
  activeProfile,
  route,
  homeProjectionRef,
  pendingChartFocusRef,
  setKind,
  setMenuId,
  setSubtabId,
  setDirectionTab,
  setNotice,
  push,
  navigate,
  openResult,
  autoStartTechnique,
  triggerTechnique,
}: {
  page: string;
  step: string;
  chart: Chart | null;
  activeProfile: UserProfile;
  route: MutableRefObject<Route>;
  homeProjectionRef: MutableRefObject<{ targetKind: string; anchor?: ChartAnchorRef; expiresAt: number } | null>;
  pendingChartFocusRef: MutableRefObject<{ targetKind: string; anchor: ChartAnchorRef; expiresAt: number } | null>;
  setKind: (kind: Kind) => void;
  setMenuId: (menuId: string | undefined) => void;
  setSubtabId: (subtabId: string | undefined) => void;
  setDirectionTab: (tab: string) => void;
  setNotice: (msg: string) => void;
  push: (next: Route, retainedAiDirection?: boolean, replace?: boolean) => void;
  navigate: (next: string) => void;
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
  triggerTechnique: (
    nextKind: Kind,
    params: Params,
    title: string,
    options?: { force?: boolean; freshProfile?: boolean; profileKey?: string; menuId?: string; subtabId?: string },
  ) => void;
}) {
  const [aiReturnTrace, setAiReturnTrace] = useState<AiReturnTraceState | null>(null);

  useEffect(() => {
    if (page !== "chart" && aiReturnTrace) {
      setAiReturnTrace(null);
    }
  }, [page, aiReturnTrace]);

  useOracleProjectListener((rawPayload) => {
    const payload = rawPayload as ExtendedOracleProjectPayload;
    const incomingAnchor = resolveOracleAnchorRef(payload);
    const routeEntry = resolveTechniqueRoute(
      incomingAnchor?.techniqueKey || payload.subtab || payload.menu || payload.kind,
    );
    const rawKind = incomingAnchor?.kind || payload.kind || routeEntry?.kind || "astrology";
    const targetKind = (
      routeEntry &&
      (rawKind === "liureng" ||
        rawKind === "liuyao" ||
        rawKind === "vedic" ||
        rawKind === "qizheng" ||
        rawKind === "relative")
        ? routeEntry.kind
        : rawKind
    ) as Kind;
    const targetMenu = incomingAnchor?.menuId || payload.menu || routeEntry?.menu;
    const targetSubtab = incomingAnchor?.subtabId || payload.subtab || routeEntry?.subtab;
    const anchorHighlight = resolveOracleAnchorText(payload);
    const resolvedAnchor: ChartAnchorRef =
      incomingAnchor ??
      (routeEntry
        ? anchorFromTechniqueRoute(routeEntry, {
            ...(anchorHighlight ? { highlightText: anchorHighlight } : {}),
            ...(payload.label ? { label: payload.label } : {}),
          })
        : {
            kind: targetKind,
            menuId: targetMenu || menuForKind(targetKind)?.id || targetKind,
            ...(targetSubtab ? { subtabId: targetSubtab } : {}),
            ...(anchorHighlight ? { highlightText: anchorHighlight } : {}),
            ...(payload.label ? { label: payload.label } : {}),
          });

    const shouldStayOnHome = payload.stayOnHome === true || (page === "home" && payload.stayOnHome !== false);
    const snap = payload.subjectSnapshot;
    const snapshotProfile = profileFromSubjectSnapshot(activeProfile, snap);
    const feedbackLabel = payload.label || resolvedAnchor.label;

    const recordAiReturnIfNeeded = () => {
      if (page === "ai") {
        setAiReturnTrace({
          label: feedbackLabel || "AI 溯源定位",
          anchorLabel: resolvedAnchor.highlightText || resolvedAnchor.label,
          returnRoute: { ...route.current },
        });
      }
    };

    if (payload.chart && payload.chart.kind === targetKind) {
      if (shouldStayOnHome) {
        if (targetMenu) setMenuId(targetMenu);
        if (targetSubtab) setSubtabId(targetSubtab);
        homeProjectionRef.current = { targetKind, anchor: resolvedAnchor, expiresAt: Date.now() + 15000 };
        openResult(payload.chart, { origin: "anonymous" }, undefined, undefined, undefined, { stayOnHome: true });
        if (feedbackLabel) setNotice(`星台已投影「${feedbackLabel}」`);
      } else {
        recordAiReturnIfNeeded();
        pendingChartFocusRef.current = { targetKind, anchor: resolvedAnchor, expiresAt: Date.now() + 15000 };
        if (targetMenu) setMenuId(targetMenu);
        if (targetSubtab) setSubtabId(targetSubtab);
        openResult(payload.chart, { origin: "anonymous" });
      }
      return;
    }

    if (chart && chart.kind === targetKind && snapshotMatchesChart(snap, chart)) {
      if (shouldStayOnHome) {
        if (targetMenu && targetMenu !== "direction") setMenuId(targetMenu);
        if (targetSubtab && targetMenu !== "direction") setSubtabId(targetSubtab);
        dispatchChartFocusAnchor(resolvedAnchor);
        if (feedbackLabel) setNotice(`星台已投影「${feedbackLabel}」`);
      } else {
        recordAiReturnIfNeeded();
        if (targetMenu === "direction") {
          if (targetSubtab) setDirectionTab(targetSubtab);
          autoStartTechnique("astrology", "direction", targetSubtab, {
            freshProfile: Boolean(snap),
            profileOverride: snapshotProfile,
          });
          dispatchChartFocusAnchor(resolvedAnchor);
        } else {
          if (targetMenu) setMenuId(targetMenu);
          if (targetSubtab) setSubtabId(targetSubtab);
          if (
            page !== "chart" ||
            step !== "result" ||
            route.current.menu !== targetMenu ||
            route.current.subtab !== targetSubtab
          ) {
            push({
              page: "chart",
              step: "result",
              mode: "natal",
              ...(route.current.viewId ? { viewId: route.current.viewId } : {}),
              ...(targetMenu ? { menu: targetMenu } : {}),
              ...(targetSubtab ? { subtab: targetSubtab } : {}),
            });
          }
          dispatchChartFocusAnchor(resolvedAnchor);
        }
      }
      return;
    }

    if (shouldStayOnHome) {
      const homeKind = targetMenu === "direction" ? ("astrology" as Kind) : targetKind;
      setKind(homeKind);
      if (targetMenu && targetMenu !== "direction") setMenuId(targetMenu);
      if (targetSubtab && targetMenu !== "direction") setSubtabId(targetSubtab);
      homeProjectionRef.current = { targetKind: homeKind, anchor: resolvedAnchor, expiresAt: Date.now() + 15000 };
      triggerTechnique(
        homeKind,
        {
          date: snapshotProfile.date,
          time: snapshotProfile.time,
          zone: snapshotProfile.zone,
          latitude: snapshotProfile.latitude,
          longitude: snapshotProfile.longitude,
          gender: snapshotProfile.gender,
          cityName: snapshotProfile.cityName,
          place: snapshotProfile.cityName,
        },
        snapshotProfile.name,
        { force: true, freshProfile: true, profileKey: profileKey(snapshotProfile) },
      );
      if (feedbackLabel) setNotice(`星台已投影「${feedbackLabel}」`);
    } else {
      recordAiReturnIfNeeded();
      if (targetMenu === "direction") {
        if (targetSubtab) setDirectionTab(targetSubtab);
        autoStartTechnique("astrology", "direction", targetSubtab, {
          freshProfile: Boolean(snap),
          profileOverride: snapshotProfile,
        });
        dispatchChartFocusAnchor(resolvedAnchor);
      } else {
        pendingChartFocusRef.current = { targetKind, anchor: resolvedAnchor, expiresAt: Date.now() + 15000 };
        autoStartTechnique(targetKind, targetMenu, targetSubtab, {
          freshProfile: Boolean(snap),
          profileOverride: snapshotProfile,
        });
      }
    }
  });

  useOracleAskListener(() => {
    if (page !== "home" && page !== "ai" && page !== "dianji") {
      navigate("home");
    }
  });

  return { aiReturnTrace, setAiReturnTrace };
}
