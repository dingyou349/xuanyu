import type { UserProfile } from "../../profile/profileManager";
import type { Chart } from "../../types";
import { sourceSignature } from "../sourceIdentity";
import { toUserFriendlyError } from "../../utils/userFriendlyError";
import {
  AgentTechniqueWorkbenchOnlyError,
  buildProfileChartParams,
  calculateChartUnified,
  extractChartFactSummary,
  extractChartFullSnapshotDetail,
  factAnchorFields,
  normalizeAgentChartKind,
  resolveInstantCaseParams,
  type ChartCalculatorFn,
} from "./dimensionCalculators";
import type { GroundedFact, OrchestrationResult } from "./types";

import {
  hasValidBirthProfile,
  mergePrecomputeOrchestration,
  OVERVIEW_EXTENSION_CATALOG,
  pruneUnselectedOverviewPlaceholders,
  removeOverviewTechnique,
  resolveExtensionDef,
  type OverviewExtensionDef,
} from "./overviewCatalog";

export {
  mergePrecomputeOrchestration,
  OVERVIEW_EXTENSION_CATALOG,
  pruneUnselectedOverviewPlaceholders,
  removeOverviewTechnique,
  resolveExtensionDef,
  type OverviewExtensionDef,
};

export interface ComputedOverviewTechnique {
  nextFact: GroundedFact;
  chart: Chart | null;
  kind: string;
  mode: "birth" | "instant";
  locationDisclosure?: string;
  error?: string;
}

export async function computeOverviewTechnique(args: {
  techniqueKey: string;
  existingFact?: GroundedFact;
  selfProfile: UserProfile | null;
  calculateChart?: ChartCalculatorFn;
  signal?: AbortSignal;
}): Promise<ComputedOverviewTechnique> {
  const { techniqueKey, existingFact, selfProfile, calculateChart, signal } = args;
  const def = resolveExtensionDef(techniqueKey);
  const rawKind = def?.kind || existingFact?.kind || techniqueKey;
  const kind = normalizeAgentChartKind(rawKind);
  const label = def?.label || existingFact?.label || techniqueKey;
  const mode = def?.mode || (["qimen", "guazhan", "liureng-gods", "taiyi"].includes(kind) ? "instant" : "birth");

  let chart: Chart | null = null;
  let errorMsg = "";
  let workbenchOnly = false;
  let locationDisclosure: string | undefined;

  try {
    if (mode === "instant") {
      const instant = resolveInstantCaseParams(selfProfile);
      locationDisclosure = instant.locationDisclosure;
      chart = await calculateChartUnified(kind, `${label}·即时起课`, instant.params, signal, calculateChart);
    } else {
      if (!hasValidBirthProfile(selfProfile)) {
        throw new Error("请先完善有效生辰日期与时刻后再排盘");
      }
      const params = buildProfileChartParams(selfProfile);
      chart = await calculateChartUnified(kind, selfProfile.name || "命主", params, signal, calculateChart);
    }
  } catch (err) {
    if (signal?.aborted) throw err;
    if (err instanceof AgentTechniqueWorkbenchOnlyError) {
      workbenchOnly = true;
      errorMsg = err.message;
    } else {
      errorMsg = toUserFriendlyError(err, `${label}当前环境暂未成盘，你可前往工作台起盘查看。`);
    }
  }

  const factKey = def?.key || existingFact?.key || techniqueKey;
  const nextFact: GroundedFact = chart
    ? {
        key: factKey,
        label,
        status: "computed",
        summary: extractChartFactSummary(chart, factKey),
        detail: extractChartFullSnapshotDetail(chart, factKey) || undefined,
        sourceSignature: sourceSignature(chart),
        ...factAnchorFields(factKey),
      }
    : {
        key: factKey,
        label,
        status: "missing",
        summary: errorMsg || `${label}暂未成盘`,
        ...(workbenchOnly ? { detail: "workbench-only" } : {}),
        sourceSignature: "",
        ...factAnchorFields(factKey),
      };

  return {
    nextFact,
    chart,
    kind,
    mode,
    locationDisclosure,
    error: errorMsg || undefined,
  };
}

/**
 * 纯函数原子合并器：配合 store.patchOrchestration((current) => ...) 使用，
 * 避免多个并发扩盘请求（如奇门 + 六爻 + 占星）互相覆盖状态。
 */
export function mergeOverviewTechnique(
  current: OrchestrationResult | null,
  computed: ComputedOverviewTechnique,
): OrchestrationResult {
  const { nextFact, chart, kind, mode, locationDisclosure } = computed;
  const base: OrchestrationResult = current ?? {
    plan: {
      intent: "comprehensive_natal",
      intentLabel: "全景命盘总览",
      serviceMode: mode === "instant" ? "instant_divination" : "multi_synthesis",
      recommendedTechniques: [
        { key: nextFact.key, label: nextFact.label, reason: "多维概览扩展排盘", priority: 1 },
      ],
      needsSelfBirth: mode === "birth",
      needsPartnerBirth: false,
      needsInstantCase: mode === "instant",
      primaryStageKind: kind,
      followupHints: [],
      source: "local",
    },
    steps: [],
    groundedFacts: [],
    projection: {
      primaryKind: kind,
      primaryChart: chart,
      secondaryCharts: {},
    },
    actions: {},
    computedAt: Date.now(),
    subjectSignature: chart ? sourceSignature(chart) : "",
  };

  const prevFacts = base.groundedFacts;
  const matchIdx = prevFacts.findIndex(
    (f) => f.key === nextFact.key || (nextFact.kind && f.kind === nextFact.kind && f.key !== "dayun"),
  );
  const nextFacts = matchIdx >= 0
    ? prevFacts.map((item, idx) => (idx === matchIdx ? nextFact : item))
    : [...prevFacts, nextFact];

  const nextSecondary: Record<string, Chart> = { ...base.projection.secondaryCharts };
  if (chart) nextSecondary[chart.kind] = chart;

  return {
    ...base,
    groundedFacts: nextFacts,
    projection: {
      ...base.projection,
      primaryChart: base.projection.primaryChart ?? chart,
      secondaryCharts: nextSecondary,
    },
    actions: {
      ...base.actions,
      ...(locationDisclosure ? { locationDisclosure } : {}),
    },
  };
}

export async function hydrateOrchestrationTechnique(args: {
  orchestration: OrchestrationResult | null;
  techniqueKey: string;
  selfProfile: UserProfile | null;
  calculateChart?: ChartCalculatorFn;
  signal?: AbortSignal;
}): Promise<{ orchestration: OrchestrationResult; chart: Chart | null; error?: string }> {
  const existingFact = args.orchestration?.groundedFacts.find(
    (f) => f.key === args.techniqueKey || f.kind === args.techniqueKey,
  );
  const computed = await computeOverviewTechnique({
    techniqueKey: args.techniqueKey,
    existingFact,
    selfProfile: args.selfProfile,
    calculateChart: args.calculateChart,
    signal: args.signal,
  });
  return {
    orchestration: mergeOverviewTechnique(args.orchestration, computed),
    chart: computed.chart,
    error: computed.error,
  };
}
