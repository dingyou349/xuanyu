import { sourceSignature } from "../sourceIdentity";
import { resolveTechniqueRoute } from "../provenanceContracts";
import type { UserProfile } from "../../profile/profileManager";
import type { Chart } from "../../types";
import { toUserFriendlyError } from "../../utils/userFriendlyError";
import {
  buildMissingBirthFacts,
  calculateChartUnified,
  computeBirthChartSafe,
  extractChartFactSummary,
  extractChartFullSnapshotDetail,
  factAnchorFields,
  hasValidBirthProfile,
  normalizeAgentChartKind,
  resolveInstantCaseParams,
  type ChartCalculatorFn,
} from "./dimensionCalculators";
import type {
  AgentPlanResponse,
  AgentStepTrace,
  GroundedFact,
  OrchestrationActionFlags,
  OrchestrationResult,
} from "./types";

export interface MultiDimOrchestrationInput {
  query: string;
  plan: AgentPlanResponse;
  selfProfile?: UserProfile | null;
  partnerProfile?: UserProfile | null;
  instantCaseOverrides?: Partial<{
    date: string;
    time: string;
    zone: string;
    latitude: number;
    longitude: number;
    cityName: string;
  }>;
  electionOptions?: {
    windowDays?: number;
    startDate?: string;
    includeCelestialScan?: boolean;
  };
  /** Previously computed self charts for the exact same birth profile (0ms cross-turn reuse). */
  existingCharts?: Record<string, Chart>;
  calculateChart?: ChartCalculatorFn;
  signal?: AbortSignal;
}

function pickPrimaryChart(
  plan: AgentPlanResponse,
  secondaryCharts: Record<string, Chart>,
): Chart | null {
  const preferred = plan.primaryStageKind;
  if (preferred && secondaryCharts[preferred]) return secondaryCharts[preferred];
  if (preferred === "synastry" && secondaryCharts.synastry) return secondaryCharts.synastry;
  for (const key of ["bazi", "ziwei", "astrology", "qimen", "guazhan", "liureng-gods", "calendar"]) {
    if (secondaryCharts[key]) return secondaryCharts[key];
  }
  return Object.values(secondaryCharts)[0] ?? null;
}

/**
 * Orchestrate multi-dimensional metaphysical calculations for the planned turn.
 * Emits BOTH renderable `Chart` objects (for right-hand Observatory projection)
 * and structured `groundedFacts[]` (for LLM anti-hallucination & deterministic fallback cards).
 */
export async function orchestrateMultiDimServices(
  input: MultiDimOrchestrationInput,
): Promise<OrchestrationResult> {
  const { query, plan, selfProfile, partnerProfile, signal, calculateChart } = input;
  const secondaryCharts: Record<string, Chart> = {};
  let partnerChart: Chart | null = null;
  const groundedFacts: GroundedFact[] = [];
  const actions: OrchestrationActionFlags = {};

  const steps: AgentStepTrace[] = [
    {
      id: "step-plan",
      phase: "planning",
      label: `意图识别：${plan.intentLabel}`,
      status: "done",
      techniques: plan.recommendedTechniques.map((t) => t.label),
    },
    {
      id: "step-calc",
      phase: "calculating",
      label: "自动真盘实算",
      status: "running",
      techniques: plan.recommendedTechniques.map((t) => t.label),
    },
  ];

  if (plan.intent === "election") {
    const { runBoundedElectionScan } = await import("./electionScanner");
    const electionRes = await runBoundedElectionScan({
      query,
      selfProfile,
      windowDays: input.electionOptions?.windowDays,
      startDate: input.electionOptions?.startDate,
      includeCelestialScan: input.electionOptions?.includeCelestialScan,
      signal,
    });
    secondaryCharts.calendar = electionRes.chart;
    groundedFacts.push(...electionRes.facts);
    actions.zeriWindow = electionRes.zeriWindow;
  } else if (plan.intent === "divination") {
    const resolved = resolveInstantCaseParams(selfProfile, input.instantCaseOverrides);
    actions.usedDefaultLocation = resolved.usedDefaultLocation;
    actions.locationDisclosure = resolved.locationDisclosure;

    const divTechs = plan.recommendedTechniques.length
      ? plan.recommendedTechniques
      : [{ key: "qimen", label: "奇门遁甲", reason: "即时起局占事", priority: 1 as const }];

    const kindForKey = (key: string): string => {
      if (key === "liuyao" || key === "guazhan") return "guazhan";
      if (key === "liureng" || key === "liuren" || key === "liureng-gods") return "liureng-gods";
      if (key === "taiyi") return "taiyi";
      return "qimen";
    };

    const computedKinds = new Set<string>();
    const uniqueDivTechs = divTechs.filter((tech) => {
      const kind = kindForKey(tech.key);
      if (computedKinds.has(kind)) return false;
      computedKinds.add(kind);
      return true;
    });

    const divResults = await Promise.all(
      uniqueDivTechs.map(async (tech) => {
        if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");
        const kind = kindForKey(tech.key);
        try {
          const chart = await calculateChartUnified(
            kind,
            `${tech.label} · 即时起课`,
            resolved.params,
            signal,
            calculateChart,
          );
          return {
            kind,
            chart,
            fact: {
              key: tech.key,
              label: tech.label,
              status: "computed" as const,
              summary: extractChartFactSummary(chart, tech.key),
              detail: extractChartFullSnapshotDetail(chart, tech.key) || undefined,
              sourceSignature: sourceSignature(chart),
              disclosure: resolved.locationDisclosure,
              ...factAnchorFields(tech.key),
            },
          };
        } catch (error) {
          if (signal?.aborted) throw error;
          return {
            kind,
            chart: null,
            fact: {
              key: tech.key,
              label: tech.label,
              status: "missing" as const,
              summary: toUserFriendlyError(error, "即时起课暂未成盘，你可前往工作台起盘查看。"),
              sourceSignature: "",
              disclosure: resolved.locationDisclosure,
              ...factAnchorFields(tech.key),
            },
          };
        }
      }),
    );

    for (const item of divResults) {
      if (item.chart) secondaryCharts[item.kind] = item.chart;
      groundedFacts.push(item.fact);
    }
  } else if (plan.intent === "relationship") {
    const { runRelationshipOrchestration } = await import("./relationshipOrchestrator");
    partnerChart = await runRelationshipOrchestration({
      plan,
      selfProfile,
      partnerProfile,
      secondaryCharts,
      groundedFacts,
      actions,
      signal,
      calculateChart,
    });
  } else {
    const wantsCharts =
      plan.needsSelfBirth ||
      (plan.recommendedTechniques.length > 0 && hasValidBirthProfile(selfProfile));

    if (plan.needsSelfBirth && !hasValidBirthProfile(selfProfile)) {
      actions.missingSelfProfile = true;
      groundedFacts.push(...buildMissingBirthFacts(plan));
    } else if (wantsCharts && hasValidBirthProfile(selfProfile)) {
      const requestedKeys = plan.recommendedTechniques.map((t) => t.key);
      const needsBazi = requestedKeys.some((k) => k === "bazi" || k === "dayun");
      const needsZiwei = requestedKeys.some((k) => k === "ziwei" || k === "sihua");
      const needsAstro = requestedKeys.some((k) =>
        ["natal", "aspects", "profection", "solarreturn"].includes(k),
      );

      const extraKindSet = new Set<string>();
      for (const tech of plan.recommendedTechniques) {
        if (
          tech.key === "bazi" ||
          tech.key === "dayun" ||
          tech.key === "ziwei" ||
          tech.key === "sihua" ||
          ["natal", "aspects", "profection", "solarreturn"].includes(tech.key)
        ) {
          continue;
        }
        const customKind = normalizeAgentChartKind(resolveTechniqueRoute(tech.key)?.kind || tech.key);
        if (customKind) extraKindSet.add(customKind);
      }
      const extraKinds = Array.from(extraKindSet);

      const reusable = !calculateChart ? input.existingCharts : undefined;
      const reuseChart = (chart: Chart): { chart: Chart | null; error?: string; workbenchOnly?: boolean } => ({
        chart,
      });
      const [baziRes, ziweiRes, astroRes, ...extraResults] = await Promise.all([
        needsBazi
          ? reusable?.bazi
            ? Promise.resolve(reuseChart(reusable.bazi))
            : computeBirthChartSafe("bazi", selfProfile, signal, calculateChart)
          : Promise.resolve(null),
        needsZiwei
          ? reusable?.ziwei
            ? Promise.resolve(reuseChart(reusable.ziwei))
            : computeBirthChartSafe("ziwei", selfProfile, signal, calculateChart)
          : Promise.resolve(null),
        needsAstro
          ? reusable?.astrology
            ? Promise.resolve(reuseChart(reusable.astrology))
            : computeBirthChartSafe("astrology", selfProfile, signal, calculateChart)
          : Promise.resolve(null),
        ...extraKinds.map((customKind) =>
          reusable?.[customKind]
            ? Promise.resolve(reuseChart(reusable[customKind]))
            : computeBirthChartSafe(customKind, selfProfile, signal, calculateChart),
        ),
      ]);

      const extraResultByKind = new Map<string, { chart: Chart | null; error?: string; workbenchOnly?: boolean }>();
      extraKinds.forEach((customKind, idx) => {
        const res = extraResults[idx];
        if (res) {
          extraResultByKind.set(customKind, res);
          if (res.chart) secondaryCharts[customKind] = res.chart;
        }
      });

      if (baziRes?.chart) secondaryCharts.bazi = baziRes.chart;
      if (ziweiRes?.chart) secondaryCharts.ziwei = ziweiRes.chart;
      if (astroRes?.chart) secondaryCharts.astrology = astroRes.chart;

      for (const tech of plan.recommendedTechniques) {
        if (tech.key === "bazi" || tech.key === "dayun") {
          const chart = secondaryCharts.bazi;
          groundedFacts.push(
            chart
              ? {
                  key: tech.key,
                  label: tech.label,
                  status: "computed",
                  summary: extractChartFactSummary(chart, tech.key),
                  detail: extractChartFullSnapshotDetail(chart, tech.key) || undefined,
                  sourceSignature: sourceSignature(chart),
                  ...factAnchorFields(tech.key),
                }
              : {
                  key: tech.key,
                  label: tech.label,
                  status: "missing",
                  summary: baziRes?.error || "八字暂未成盘",
                  sourceSignature: "",
                  ...factAnchorFields(tech.key),
                },
          );
        } else if (tech.key === "ziwei" || tech.key === "sihua") {
          const chart = secondaryCharts.ziwei;
          groundedFacts.push(
            chart
              ? {
                  key: tech.key,
                  label: tech.label,
                  status: "computed",
                  summary: extractChartFactSummary(chart, tech.key),
                  detail: extractChartFullSnapshotDetail(chart, tech.key) || undefined,
                  sourceSignature: sourceSignature(chart),
                  ...factAnchorFields(tech.key),
                }
              : {
                  key: tech.key,
                  label: tech.label,
                  status: "missing",
                  summary: ziweiRes?.error || "紫微斗数暂未成盘",
                  sourceSignature: "",
                  ...factAnchorFields(tech.key),
                },
          );
        } else if (["natal", "aspects", "profection", "solarreturn"].includes(tech.key)) {
          const chart = secondaryCharts.astrology;
          const hasComputed = Boolean(chart && (tech.key === "natal" || tech.key === "aspects"));
          groundedFacts.push(
            hasComputed && chart
              ? {
                  key: tech.key,
                  label: tech.label,
                  status: "computed",
                  summary: extractChartFactSummary(chart, tech.key),
                  detail: extractChartFullSnapshotDetail(chart, tech.key) || undefined,
                  sourceSignature: sourceSignature(chart),
                  ...factAnchorFields(tech.key),
                }
              : {
                  key: tech.key,
                  label: tech.label,
                  status: "missing",
                  summary: astroRes?.error || `${tech.label}当前环境尚未成盘，待在线核心计算后补充。`,
                  sourceSignature: "",
                  ...factAnchorFields(tech.key),
                },
          );
        } else {
          const customKind = normalizeAgentChartKind(resolveTechniqueRoute(tech.key)?.kind || tech.key);
          const res = extraResultByKind.get(customKind) ?? { chart: null };
          if (res.chart) {
            secondaryCharts[customKind] = res.chart;
            groundedFacts.push({
              key: tech.key,
              label: tech.label,
              status: "computed",
              summary: extractChartFactSummary(res.chart, tech.key),
              detail: extractChartFullSnapshotDetail(res.chart, tech.key) || undefined,
              sourceSignature: sourceSignature(res.chart),
              ...factAnchorFields(tech.key),
            });
          } else {
            groundedFacts.push({
              key: tech.key,
              label: tech.label,
              status: "missing",
              summary: res.error || `${tech.label}当前环境暂未成盘`,
              ...(res.workbenchOnly ? { detail: "workbench-only" } : {}),
              sourceSignature: "",
              ...factAnchorFields(tech.key),
            });
          }
        }
      }
    }
  }

  const primaryChart = pickPrimaryChart(plan, secondaryCharts);
  const primaryRoute = primaryChart ? resolveTechniqueRoute(primaryChart.kind) : null;
  steps[1] = {
    ...steps[1],
    status: "done",
    detail: `已实算 ${groundedFacts.filter((f) => f.status === "computed").length} 项依据`,
  };

  return {
    plan,
    projection: {
      primaryChart,
      secondaryCharts,
      partnerChart,
      primaryKind: primaryChart?.kind || plan.primaryStageKind || "bazi",
      primaryMenuId: primaryRoute?.menu,
      primarySubtabId: primaryRoute?.subtab,
    },
    groundedFacts,
    steps,
    actions,
    computedAt: Date.now(),
    subjectSignature: primaryChart
      ? sourceSignature(primaryChart)
      : selfProfile
        ? `${selfProfile.id}:${selfProfile.date}:${selfProfile.time}`
        : "anonymous",
  };
}
