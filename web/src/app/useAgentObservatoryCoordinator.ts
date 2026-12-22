import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createAgentContextStore, type AgentContextStore, type SubmitAgentTurnOptions } from "../ai/agent/agentContextStore";
import {
  hasValidBirthProfile,
  pruneUnselectedOverviewPlaceholders,
  removeOverviewTechnique,
  resolveExtensionDef,
} from "../ai/agent/overviewCatalog";
import {
  canonicalizeOverviewExtensionKey,
  loadOverviewExtensionKeys,
  saveOverviewExtensionKeys,
} from "../ai/agent/overviewPreferences";
import type { AgentObservatoryCoordinator } from "../ai/hub/coordinatorContext";
import type { AgentConversationTurn, OrchestrationResult } from "../ai/agent/types";
import { resolveTechniqueRoute, type ChartAnchorRef } from "../ai/provenanceContracts";
import { dispatchChartFocusAnchor } from "../components/workbench/useChartAnchorFocus";
import { setMobileHomePane } from "../mobile/mobileHomeBridge";
import { calculateChartNative } from "../platform/tauriBridge";
import type { UserProfile } from "../profile/profileManager";
import type { Chart, ResultProvenance, SavedCalculation } from "../types";

export interface UseAgentObservatoryCoordinatorArgs {
  page?: string;
  activeProfile: UserProfile;
  appChart: Chart | null;
  onSelectSelfProfile: (profile: UserProfile) => void;
  onOpenProfileModal: () => void;
  onPrepareSave: (value: SavedCalculation, source: ResultProvenance) => void;
  onOpenStudio: (kind?: string, menuId?: string, subtabId?: string) => void;
  onProjectToWorkbench?: (chart: Chart, menuId?: string, subtabId?: string) => void;
  onNotice: (message: string) => void;
}

const LOCAL_PRECOMPUTE_KINDS = new Set(["bazi", "ziwei"]);

async function computeOfflineOnlyForPrecompute(
  kind: string,
  name: string,
  params: Record<string, unknown>,
): Promise<Chart> {
  if (!LOCAL_PRECOMPUTE_KINDS.has(kind)) {
    throw new Error("初始预览仅本地预排，联网盘面将于提问时实时计算");
  }
  const { calculateChartOffline } = await import("../platform/offlineCalculationEngine");
  return calculateChartOffline({ kind, name, params }) as unknown as Chart;
}

async function computeChartForAgent(
  kind: string,
  name: string,
  params: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<Chart> {
  const {
    AgentTechniqueWorkbenchOnlyError,
    calculateChartUnified,
    normalizeAgentChartKind,
    resolveAgentCalculationSupport,
  } = await import("../ai/agent/dimensionCalculators");
  const canonicalKind = normalizeAgentChartKind(kind);
  try {
    return await calculateChartUnified(canonicalKind, name, params, signal);
  } catch (err) {
    if (signal?.aborted || err instanceof AgentTechniqueWorkbenchOnlyError) throw err;
    if (resolveAgentCalculationSupport(canonicalKind).mode !== "calculate-chart") {
      throw err;
    }
    return calculateChartNative({ kind: canonicalKind, name, params });
  }
}

export function useAgentObservatoryCoordinator({
  page = "home",
  activeProfile,
  appChart,
  onSelectSelfProfile,
  onOpenProfileModal,
  onPrepareSave,
  onOpenStudio,
  onProjectToWorkbench,
  onNotice,
}: UseAgentObservatoryCoordinatorArgs): AgentObservatoryCoordinator {
  const storeRef = useRef<AgentContextStore | null>(null);
  if (!storeRef.current) {
    storeRef.current = createAgentContextStore({ selfProfile: activeProfile });
  }
  const store = storeRef.current;

  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const [selectedStageKind, setSelectedStageKind] = useState<string | null>(null);
  const [selectedOverviewExtensions, setSelectedOverviewExtensions] = useState<string[]>(() =>
    loadOverviewExtensionKeys(),
  );
  const selectedExtensionsRef = useRef<string[]>(selectedOverviewExtensions);
  const [hydratingKeys, setHydratingKeys] = useState<string[]>([]);
  const [stageModeRequest, setStageModeRequest] = useState<{
    mode: "chart" | "overview" | "dial" | "dome";
    token: number;
  } | null>(null);
  const stageTokenRef = useRef(0);
  const initialPrecomputedRef = useRef(false);
  const subjectEpochRef = useRef(0);

  const requestStageMode = useCallback((mode: "chart" | "overview" | "dial" | "dome") => {
    stageTokenRef.current += 1;
    setStageModeRequest({ mode, token: stageTokenRef.current });
  }, []);

  useEffect(() => {
    subjectEpochRef.current += 1;
    store.setSelfProfile(activeProfile);
    setSelectedStageKind(null);
  }, [activeProfile, store]);

  useEffect(() => {
    if (page !== "home") return;
    if (initialPrecomputedRef.current) return;
    if (!hasValidBirthProfile(activeProfile)) return;
    initialPrecomputedRef.current = true;
    const precomputeEpoch = subjectEpochRef.current;
    void store
      .precomputeInitialOrchestration({
        activeChartKind: appChart?.kind || "bazi",
        calculateChart: computeOfflineOnlyForPrecompute,
      })
      .then((res) => {
        if (!res) return;
        const latest = store.getSnapshot();
        if (subjectEpochRef.current !== precomputeEpoch || latest.busy || latest.turns.length > 0) return;
        store.patchOrchestration((current) =>
          pruneUnselectedOverviewPlaceholders(current, selectedExtensionsRef.current),
        );
        if (res.projection.primaryChart) {
          setSelectedStageKind(res.projection.primaryChart.kind);
        }
      })
      .catch(() => {
        // Precomputation failure should never surface on cold boot.
      });
  }, [activeProfile, appChart?.kind, page, store]);

  const handleProjection = useCallback(
    (orchestration: OrchestrationResult) => {
      const primary = orchestration.projection.primaryChart;
      if (!primary) return;
      setSelectedStageKind(primary.kind);
      requestStageMode("chart");
      onProjectToWorkbench?.(
        primary,
        orchestration.projection.primaryMenuId,
        orchestration.projection.primarySubtabId,
      );
    },
    [onProjectToWorkbench, requestStageMode],
  );

  const submitTurn = useCallback(
    async (options: Omit<SubmitAgentTurnOptions, "calculateChart" | "onProjection">) => {
      setSelectedStageKind(null);
      return store.submitTurn({
        ...options,
        calculateChart: computeChartForAgent,
        onProjection: handleProjection,
      });
    },
    [handleProjection, store],
  );

  const setSelfProfile = useCallback(
    (profile: UserProfile) => {
      onSelectSelfProfile(profile);
      store.setSelfProfile(profile);
      setSelectedStageKind(null);
      if (page === "home" && hasValidBirthProfile(profile)) {
        void store
          .precomputeInitialOrchestration({
            activeChartKind: selectedStageKind || "bazi",
            calculateChart: computeOfflineOnlyForPrecompute,
          })
          .then((res) => {
            if (!res) return;
            const latest = store.getSnapshot();
            if (latest.selfProfile?.id !== profile.id || latest.busy || latest.turns.length > 0) return;
            store.patchOrchestration((current) =>
              pruneUnselectedOverviewPlaceholders(current, selectedExtensionsRef.current),
            );
          })
          .catch(() => {});
      }
    },
    [onSelectSelfProfile, page, selectedStageKind, store],
  );

  const setPartnerProfile = useCallback(
    (profile: UserProfile | null) => {
      store.setPartnerProfile(profile);
    },
    [store],
  );

  const hydrateOverviewTechniqueRef = useRef<(techniqueKey: string, bypassFilter?: boolean) => Promise<void>>(
    async () => {},
  );

  const focusStageTarget = useCallback(
    (target: { kind?: string; anchor?: ChartAnchorRef; switchToChart?: boolean }) => {
      const orch = store.getSnapshot().orchestration;
      const route = target.anchor?.techniqueKey
        ? resolveTechniqueRoute(target.anchor.techniqueKey)
        : target.kind
          ? resolveTechniqueRoute(target.kind)
          : null;
      const targetKind = target.anchor?.kind || target.kind || route?.kind;

      if (targetKind && orch?.projection.secondaryCharts[targetKind]) {
        const chosenChart = orch.projection.secondaryCharts[targetKind];
        setSelectedStageKind(chosenChart.kind);
        onProjectToWorkbench?.(
          chosenChart,
          target.anchor?.menuId || route?.menu,
          target.anchor?.subtabId || route?.subtab,
        );
      } else if (targetKind && orch?.projection.primaryChart?.kind === targetKind) {
        setSelectedStageKind(orch.projection.primaryChart.kind);
        onProjectToWorkbench?.(
          orch.projection.primaryChart,
          target.anchor?.menuId || route?.menu,
          target.anchor?.subtabId || route?.subtab,
        );
      } else if (targetKind) {
        setSelectedStageKind(targetKind);
        const hydrateKey =
          targetKind === "astrology"
            ? "natal"
            : targetKind === "qizhengkin"
              ? "qizheng"
              : targetKind === "india"
                ? "vedic"
                : targetKind;
        if (["natal", "bazi", "ziwei", "qizheng", "vedic"].includes(hydrateKey)) {
          void hydrateOverviewTechniqueRef.current(hydrateKey, true);
        }
      }

      if (target.switchToChart !== false) {
        requestStageMode("chart");
        setMobileHomePane("stage");
      }

      if (target.anchor) {
        const anchorToFocus = target.anchor;
        window.setTimeout(() => {
          dispatchChartFocusAnchor(anchorToFocus);
        }, 60);
      }
      if (target.anchor?.label) {
        onNotice(`已在右侧实盘定位「${target.anchor.label}」`);
      }
    },
    [onNotice, onProjectToWorkbench, requestStageMode, store],
  );

  const activeStageChart = useMemo(() => {
    const proj = snapshot.orchestration?.projection;
    if (proj) {
      if (selectedStageKind && proj.secondaryCharts[selectedStageKind]) {
        return proj.secondaryCharts[selectedStageKind];
      }
      if (proj.primaryChart) return proj.primaryChart;
      const firstSecondary = Object.values(proj.secondaryCharts)[0];
      if (firstSecondary) return firstSecondary;
    }
    return appChart;
  }, [appChart, selectedStageKind, snapshot.orchestration]);

  const activeStageKind =
    (selectedStageKind && hydratingKeys.length > 0 ? selectedStageKind : undefined) ||
    activeStageChart?.kind ||
    selectedStageKind ||
    snapshot.orchestration?.projection.primaryKind ||
    "bazi";

  const hydrateOverviewTechnique = useCallback(
    async (techniqueKey: string, bypassExtensionFilter = false) => {
      const epoch = subjectEpochRef.current;
      const extKey = canonicalizeOverviewExtensionKey(techniqueKey);
      const trackKey = extKey ?? techniqueKey;
      setHydratingKeys((prev) => (prev.includes(trackKey) ? prev : [...prev, trackKey]));
      try {
        const snap = store.getSnapshot();
        const existingFact = snap.orchestration?.groundedFacts.find(
          (f) => f.key === trackKey || f.kind === trackKey,
        );
        const { computeOverviewTechnique, mergeOverviewTechnique } = await import("../ai/agent/overviewHydrator");
        const computed = await computeOverviewTechnique({
          techniqueKey: trackKey,
          existingFact,
          selfProfile: snap.selfProfile ?? activeProfile,
          calculateChart: computeChartForAgent,
        });
        if (subjectEpochRef.current !== epoch) return;
        if (!bypassExtensionFilter && extKey && !selectedExtensionsRef.current.includes(extKey)) return;
        store.patchOrchestration((current) => mergeOverviewTechnique(current, computed));
      } finally {
        setHydratingKeys((prev) => prev.filter((k) => k !== trackKey));
      }
    },
    [activeProfile, store],
  );
  hydrateOverviewTechniqueRef.current = hydrateOverviewTechnique;

  const removeOverviewExtension = useCallback(
    (techniqueKey: string) => {
      const extKey = canonicalizeOverviewExtensionKey(techniqueKey) ?? techniqueKey;
      const next = saveOverviewExtensionKeys(
        selectedExtensionsRef.current.filter((item) => item !== extKey),
      );
      selectedExtensionsRef.current = next;
      setSelectedOverviewExtensions(next);
      store.patchOrchestration((current) => removeOverviewTechnique(current, extKey));
      const removedKind = resolveExtensionDef(extKey)?.kind;
      if (removedKind) {
        setSelectedStageKind((prev) => (prev === removedKind ? null : prev));
      }
    },
    [store],
  );

  const toggleOverviewExtension = useCallback(
    async (techniqueKey: string) => {
      const extKey = canonicalizeOverviewExtensionKey(techniqueKey) ?? techniqueKey;
      if (selectedExtensionsRef.current.includes(extKey)) {
        removeOverviewExtension(extKey);
        return;
      }
      const next = saveOverviewExtensionKeys([...selectedExtensionsRef.current, extKey]);
      selectedExtensionsRef.current = next;
      setSelectedOverviewExtensions(next);
      const extDef = resolveExtensionDef(extKey);
      const alreadyComputed = store
        .getSnapshot()
        .orchestration?.groundedFacts.some(
          (f) => f.status === "computed" && (f.key === extKey || (extDef && f.kind === extDef.kind)),
        );
      if (!alreadyComputed) {
        await hydrateOverviewTechnique(extKey);
      }
    },
    [hydrateOverviewTechnique, removeOverviewExtension, store],
  );

  const saveChartToArchive = useCallback(
    (chartToSave?: Chart | null) => {
      const target = chartToSave ?? activeStageChart;
      if (!target) {
        onNotice("当前尚未生成可存入档案的实算盘面");
        return;
      }
      onPrepareSave(target, { origin: "anonymous" });
    },
    [activeStageChart, onNotice, onPrepareSave],
  );

  return useMemo(
    () => ({
      snapshot,
      activeStageChart,
      activeStageKind,
      stageModeRequest,
      submitTurn,
      abortActiveTurn: () => store.abortActiveTurn(),
      resetConversation: () => {
        store.resetConversation();
        setSelectedStageKind(null);
      },
      setSelfProfile,
      setPartnerProfile,
      setTechniquePolicy: (policy) => store.setTechniquePolicy(policy),
      dismissSwitchNotification: () => store.dismissSwitchNotification(),
      focusStageTarget,
      requestStageMode,
      selectedOverviewExtensions,
      toggleOverviewExtension,
      removeOverviewExtension,
      hydrateOverviewTechnique,
      hydratingKeys,
      saveChartToArchive,
      openProfileModal: onOpenProfileModal,
      openFullStudio: onOpenStudio,
    }),
    [
      activeStageChart,
      activeStageKind,
      focusStageTarget,
      hydrateOverviewTechnique,
      hydratingKeys,
      onOpenProfileModal,
      onOpenStudio,
      removeOverviewExtension,
      requestStageMode,
      saveChartToArchive,
      selectedOverviewExtensions,
      setPartnerProfile,
      setSelfProfile,
      snapshot,
      stageModeRequest,
      store,
      submitTurn,
      toggleOverviewExtension,
    ],
  );
}
