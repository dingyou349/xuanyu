import { buildBaziHehunText, buildZiweiPairText } from "../pairChineseData";
import { sourceSignature } from "../sourceIdentity";
import type { UserProfile } from "../../profile/profileManager";
import type { Chart } from "../../types";
import {
  buildMissingBirthFacts,
  buildProfileChartParams,
  calculateChartUnified,
  computeBirthChartSafe,
  extractChartFactSummary,
  factAnchorFields,
  hasValidBirthProfile,
  type ChartCalculatorFn,
} from "./dimensionCalculators";
import type { AgentPlanResponse, GroundedFact, OrchestrationActionFlags } from "./types";

export async function runRelationshipOrchestration(input: {
  plan: AgentPlanResponse;
  selfProfile?: UserProfile | null;
  partnerProfile?: UserProfile | null;
  secondaryCharts: Record<string, Chart>;
  groundedFacts: GroundedFact[];
  actions: OrchestrationActionFlags;
  signal?: AbortSignal;
  calculateChart?: ChartCalculatorFn;
}): Promise<Chart | null> {
  const { plan, selfProfile, partnerProfile, secondaryCharts, groundedFacts, actions, signal, calculateChart } = input;
  if (!hasValidBirthProfile(selfProfile)) {
    actions.missingSelfProfile = true;
    groundedFacts.push(...buildMissingBirthFacts(plan));
    return null;
  }

  const [selfBaziRes, selfZiweiRes, selfAstroRes] = await Promise.all([
    computeBirthChartSafe("bazi", selfProfile, signal, calculateChart),
    computeBirthChartSafe("ziwei", selfProfile, signal, calculateChart),
    computeBirthChartSafe("astrology", selfProfile, signal, calculateChart),
  ]);
  if (selfBaziRes.chart) secondaryCharts.bazi = selfBaziRes.chart;
  if (selfZiweiRes.chart) secondaryCharts.ziwei = selfZiweiRes.chart;
  if (selfAstroRes.chart) secondaryCharts.astrology = selfAstroRes.chart;

  const hasPartner = hasValidBirthProfile(partnerProfile) && partnerProfile.id !== selfProfile.id;
  if (!hasPartner) {
    actions.missingPartnerProfile = true;
    if (selfBaziRes.chart) {
      groundedFacts.push({
        key: "bazi",
        label: "四柱八字（感情单盘）",
        status: "computed",
        summary: extractChartFactSummary(selfBaziRes.chart, "bazi"),
        sourceSignature: sourceSignature(selfBaziRes.chart),
        ...factAnchorFields("bazi"),
      });
    }
    if (selfZiweiRes.chart) {
      groundedFacts.push({
        key: "ziwei",
        label: "紫微斗数（夫妻宫）",
        status: "computed",
        summary: extractChartFactSummary(selfZiweiRes.chart, "ziwei"),
        sourceSignature: sourceSignature(selfZiweiRes.chart),
        ...factAnchorFields("ziwei"),
      });
    }
    groundedFacts.push(
      selfAstroRes.chart
        ? {
            key: "natal",
            label: "西洋本命（金星/七宫）",
            status: "computed",
            summary: extractChartFactSummary(selfAstroRes.chart, "natal"),
            sourceSignature: sourceSignature(selfAstroRes.chart),
            ...factAnchorFields("natal"),
          }
        : {
            key: "natal",
            label: "西洋占星",
            status: "missing",
            summary: "当前环境暂未生成西洋占星盘面，已先行采用八字与紫微实算。",
            sourceSignature: "",
            ...factAnchorFields("natal"),
          },
    );
    groundedFacts.push({
      key: "relative",
      label: "双人合盘对象",
      status: "missing",
      summary: "尚未选择对方档案，已先完成本人单盘感情与夫妻宫实算；选定合盘对象后可立即重算双人合盘。",
      sourceSignature: "",
      ...factAnchorFields("relative"),
    });
    return null;
  }

  const [partnerBaziRes, partnerZiweiRes] = await Promise.all([
    computeBirthChartSafe("bazi", partnerProfile, signal, calculateChart),
    computeBirthChartSafe("ziwei", partnerProfile, signal, calculateChart),
  ]);
  const partnerChart = partnerBaziRes.chart ?? partnerZiweiRes.chart ?? null;

  try {
    const hehunText = buildBaziHehunText(
      buildProfileChartParams(selfProfile),
      buildProfileChartParams(partnerProfile),
      { selfName: selfProfile.name || "本人", otherName: partnerProfile.name || "对方" },
    );
    groundedFacts.push({
      key: "bazi",
      label: "八字合婚对照",
      status: "computed",
      summary: hehunText.split(/\r?\n/).slice(1, 5).join("；"),
      detail: hehunText,
      sourceSignature: selfBaziRes.chart ? sourceSignature(selfBaziRes.chart) : "",
      ...factAnchorFields("bazi"),
    });
  } catch {
    groundedFacts.push({
      key: "bazi",
      label: "八字合婚对照",
      status: "missing",
      summary: "八字合婚对照尚未完成计算。",
      sourceSignature: "",
      ...factAnchorFields("bazi"),
    });
  }

  try {
    const zwPairText = buildZiweiPairText(
      { birth: buildProfileChartParams(selfProfile), chart: selfZiweiRes.chart?.result },
      { birth: buildProfileChartParams(partnerProfile), chart: partnerZiweiRes.chart?.result },
      { selfName: selfProfile.name || "本人", otherName: partnerProfile.name || "对方" },
    );
    groundedFacts.push({
      key: "ziwei",
      label: "紫微双盘互参",
      status: "computed",
      summary: zwPairText.split(/\r?\n/).filter((l) => l && !l.startsWith("[")).slice(0, 3).join("；"),
      detail: zwPairText,
      sourceSignature: selfZiweiRes.chart ? sourceSignature(selfZiweiRes.chart) : "",
      ...factAnchorFields("ziwei"),
    });
  } catch {
    groundedFacts.push({
      key: "ziwei",
      label: "紫微双盘互参",
      status: "missing",
      summary: "紫微双盘互参尚未完成计算。",
      sourceSignature: "",
      ...factAnchorFields("ziwei"),
    });
  }

  try {
    const selfP = buildProfileChartParams(selfProfile);
    const partP = buildProfileChartParams(partnerProfile);
    const synChart = await calculateChartUnified(
      "synastry",
      `${selfProfile.name || "本人"} × ${partnerProfile.name || "对方"}`,
      {
        ...selfP,
        options: {
          secondDate: partP.date,
          secondTime: partP.time,
          secondZone: partP.zone,
          secondLatitude: partP.latitude,
          secondLongitude: partP.longitude,
        },
      },
      signal,
      calculateChart,
    );
    secondaryCharts.synastry = synChart;
    groundedFacts.push({
      key: "relative",
      label: "西洋比较合盘",
      status: "computed",
      summary: extractChartFactSummary(synChart, "relative"),
      sourceSignature: sourceSignature(synChart),
      ...factAnchorFields("relative"),
    });
  } catch {
    groundedFacts.push({
      key: "relative",
      label: "西洋比较合盘",
      status: "missing",
      summary: "西洋比较合盘需在线计算核心支持，当前已完成八字合婚与紫微双盘实算。",
      sourceSignature: "",
      ...factAnchorFields("relative"),
    });
  }

  return partnerChart;
}
