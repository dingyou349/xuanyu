import { resolveTechniqueCapabilities } from "../design/techniqueCapabilities";
import type { Chart } from "../types";
import { caseDefaultTechnique } from "./caseMount";
import { resolveTechniqueRoute } from "./provenanceContracts";
import type { collectAiSnapshots } from "./snapshotRegistry";
import { sourceSignature as computeSourceSignature } from "./sourceIdentity";

export type QuickAskContextKind = "chart" | "profile" | "term";

const CHART_CHIPS = [
  "核心格局如何看？",
  "近期流年重点提示",
  "事业与人际怎么把握？",
] as const;

const EVENT_CHIPS = [
  "这件事的吉凶与主线如何？",
  "关键应期与方位提示",
  "当下最稳妥的行动建议",
] as const;

const DATE_CHIPS = [
  "今日宜忌与重点提示",
  "适合安排哪些关键事项？",
  "有哪些时段需要避开？",
] as const;

const PROFILE_CHIPS = [
  "近期整体运势如何？",
  "当令节气调适建议",
  "今天适合聚焦什么事？",
] as const;

const TERM_CHIPS = [
  "当前节气作息与养生重点",
  "近期适合推进哪些计划？",
  "日常心境如何安顿？",
] as const;

export function contextPrefix(kind: QuickAskContextKind): string {
  if (kind === "chart") return "当前盘";
  if (kind === "profile") return "当前档案";
  return "当令节气";
}

export function quickChipsForKind(kind: QuickAskContextKind, currentChart?: Chart | null): readonly string[] {
  if (kind === "chart") {
    if (currentChart) {
      const caps = resolveTechniqueCapabilities({ kind: currentChart.kind });
      if (caps.timeKind === "date") return DATE_CHIPS;
      if (currentChart.recordType === "case" || caps.aiMode === "single-technique") return EVENT_CHIPS;
    }
    return CHART_CHIPS;
  }
  if (kind === "profile") return PROFILE_CHIPS;
  return TERM_CHIPS;
}

export function filterQuickAskSnapshots(
  snapshots: ReturnType<typeof collectAiSnapshots>,
  chart: Chart | null | undefined,
  allowedKeys: readonly string[],
): ReturnType<typeof collectAiSnapshots> {
  if (!chart || allowedKeys.length === 0) return snapshots;
  const chartSig = computeSourceSignature(chart);
  const allowed = new Set<string>(allowedKeys.map((k) => k.toLowerCase()));
  if (chart.kind) allowed.add(chart.kind.toLowerCase());
  return snapshots.filter((snap) => {
    if (snap.sourceSignature && chartSig && snap.sourceSignature !== chartSig) return false;
    const prefix = snap.id.split(".")[0]?.toLowerCase() ?? "";
    const routeKey = (resolveTechniqueRoute(snap.id) || resolveTechniqueRoute(snap.title))?.key?.toLowerCase() ?? "";
    if (prefix === "zeri") {
      const sub = snap.id.split(".")[1]?.toLowerCase() ?? "";
      return allowed.has(snap.id.toLowerCase()) || allowed.has(`${sub}zeri`) || allowed.has("zeri");
    }
    return (
      allowed.has(snap.id.toLowerCase()) ||
      allowed.has(prefix) ||
      (routeKey !== "" && allowed.has(routeKey))
    );
  });
}

export function resolveQuickAskTechniques(
  chart: Chart | null | undefined,
  partnerChart: Chart | null | undefined,
  explicitTechnique?: string,
  snapshots: ReturnType<typeof collectAiSnapshots> = [],
): string[] {
  const keys: string[] = [];
  const addKey = (raw: string | undefined | null) => {
    const clean = (raw || "").trim();
    if (!clean) return;
    const route = resolveTechniqueRoute(clean);
    const resolved = route?.key || clean;
    if (!keys.includes(resolved)) keys.push(resolved);
  };

  addKey(explicitTechnique);

  if (chart) {
    const caps = resolveTechniqueCapabilities({ kind: chart.kind });
    const caseTech = caseDefaultTechnique(chart.kind, chart.settings);
    const kindRoute = resolveTechniqueRoute(chart.kind);
    if (chart.recordType === "case" || caps.aiMode === "single-technique") {
      addKey(caseTech || kindRoute?.key || chart.kind);
    } else {
      switch (kindRoute?.key || chart.kind) {
        case "astrology":
        case "natal":
          addKey("natal");
          addKey("aspects");
          break;
        case "bazi":
          addKey("bazi");
          addKey("dayun");
          break;
        case "ziwei":
          addKey("ziwei");
          addKey("sihua");
          break;
        case "india":
        case "vedic":
          addKey("vedic");
          addKey("dasha");
          break;
        case "relative":
        case "synastry":
          addKey("relative");
          addKey("natal");
          break;
        default:
          addKey(caseTech || kindRoute?.key || chart.kind);
          break;
      }
    }
  } else {
    for (const snap of snapshots) {
      const route = resolveTechniqueRoute(snap.id) || resolveTechniqueRoute(snap.title);
      if (route?.key) addKey(route.key);
    }
  }

  if (partnerChart) addKey("relative");
  return keys;
}
