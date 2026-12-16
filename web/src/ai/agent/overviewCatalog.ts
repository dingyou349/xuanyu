import { KIND_CAPABILITIES } from "../../platform/nativeCapabilities";
import type { UserProfile } from "../../profile/profileManager";
import type { Chart } from "../../types";
import { resolveTechniqueRoute } from "../provenanceContracts";
import type { OrchestrationResult } from "./types";

export interface OverviewExtensionDef {
  key: string;
  kind: string;
  label: string;
  subtitle: string;
  mode: "birth" | "instant";
  askPrompt: string;
}

export const OVERVIEW_EXTENSION_CATALOG: readonly OverviewExtensionDef[] = [
  {
    key: "natal",
    kind: "astrology",
    label: "西洋占星",
    subtitle: "太阳·月亮·上升与相位",
    mode: "birth",
    askPrompt: "请结合我的西洋本命盘太阳、月亮、上升与核心紧相位，解读我的内在驱动与外在表现。",
  },
  {
    key: "qimen",
    kind: "qimen",
    label: "奇门遁甲",
    subtitle: "当下时家转盘起局",
    mode: "instant",
    askPrompt: "请结合刚才起出的奇门遁甲盘，解析值符值使、用神宫位与近期事务推进建议。",
  },
  {
    key: "liuyao",
    kind: "guazhan",
    label: "周易六爻",
    subtitle: "当下立卦·世应动爻",
    mode: "instant",
    askPrompt: "请结合刚起出的六爻本卦、动爻与变卦，直断眼下关注之事的成败节奏与关键留意点。",
  },
  {
    key: "liureng",
    kind: "liureng-gods",
    label: "大六壬",
    subtitle: "四课三传·事势推演",
    mode: "instant",
    askPrompt: "请结合大六壬四课三传与贵人神将，拆解当前局面走势与应对策略。",
  },
  {
    key: "qizheng",
    kind: "qizhengkin",
    label: "七政四余",
    subtitle: "中国古典星命宿度",
    mode: "birth",
    askPrompt: "请结合七政四余命宫、宿度与恩用仇难，补充解读我的格局亮点与运限节奏。",
  },
  {
    key: "vedic",
    kind: "india",
    label: "印度占星",
    subtitle: "恒星黄道与月亮星宿",
    mode: "birth",
    askPrompt: "请结合印度占星恒星上升、月亮星宿与大运周期，给出跨体系补充视角。",
  },
  {
    key: "taiyi",
    kind: "taiyi",
    label: "太乙神数",
    subtitle: "太乙十六宫·主客算",
    mode: "instant",
    askPrompt: "请结合太乙神数当刻局数与主客算格局，解析宏观趋势与进退时机。",
  },
];

const CANONICAL_KIND_ALIASES: Record<string, string> = {
  natal: "astrology",
  astrochart: "astrology",
  aspects: "astrology",
  dignities: "astrology",
  dayun: "bazi",
  sihua: "ziwei",
  qizheng: "qizhengkin",
  guolao: "qizhengkin",
  vedic: "india",
  indiachart: "india",
  nakshatra: "india",
  dasha: "india",
  liuyao: "guazhan",
  sixyao: "guazhan",
  liureng: "liureng-gods",
  liuren: "liureng-gods",
  relative: "synastry",
  shusuan: "shaozi",
  huangji: "wangji",
};

const CAPABILITY_BY_KIND = new Map(KIND_CAPABILITIES.map((cap) => [cap.kind, cap]));

export function normalizeAgentChartKind(kindOrKey: string): string {
  const raw = String(kindOrKey || "").trim();
  if (!raw) return raw;
  const lower = raw.toLowerCase();
  if (CANONICAL_KIND_ALIASES[lower]) return CANONICAL_KIND_ALIASES[lower];
  if (CAPABILITY_BY_KIND.has(raw)) return raw;
  if (CAPABILITY_BY_KIND.has(lower)) return lower;
  const routed = resolveTechniqueRoute(raw)?.kind;
  if (routed) {
    const routedLower = routed.toLowerCase();
    return CANONICAL_KIND_ALIASES[routedLower] || routed;
  }
  return raw;
}

export function hasValidBirthProfile(profile: UserProfile | null | undefined): profile is UserProfile {
  return Boolean(
    profile &&
      typeof profile.date === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(profile.date) &&
      typeof profile.time === "string" &&
      profile.time.trim().length >= 5,
  );
}

export function resolveExtensionDef(key: string): OverviewExtensionDef | undefined {
  const normalized = normalizeAgentChartKind(key);
  return OVERVIEW_EXTENSION_CATALOG.find(
    (item) => item.key === key || item.kind === key || item.kind === normalized,
  );
}

/**
 * 纯函数原子移除器：从多维概览中取消已勾选的扩展术数，并清理对应缓存盘面。
 */
export function removeOverviewTechnique(
  current: OrchestrationResult | null,
  techniqueKey: string,
): OrchestrationResult | null {
  if (!current) return null;
  const def = resolveExtensionDef(techniqueKey);
  const targetKey = def?.key ?? techniqueKey;
  const targetKind = def?.kind;

  const nextFacts = current.groundedFacts.filter((f) => {
    if (f.key === targetKey) return false;
    if (targetKind && f.kind === targetKind && f.key !== "dayun" && f.key !== "bazi" && f.key !== "ziwei") {
      return false;
    }
    return true;
  });

  const nextSecondary: Record<string, Chart> = { ...current.projection.secondaryCharts };
  const kindStillUsed = targetKind ? nextFacts.some((f) => f.kind === targetKind) : true;
  if (targetKind && !kindStillUsed) {
    delete nextSecondary[targetKind];
  }

  let nextPrimaryChart = current.projection.primaryChart;
  let nextPrimaryKind = current.projection.primaryKind;
  if (targetKind && !kindStillUsed && nextPrimaryChart?.kind === targetKind) {
    nextPrimaryChart = nextSecondary.bazi ?? nextSecondary.ziwei ?? Object.values(nextSecondary)[0] ?? null;
    nextPrimaryKind = nextPrimaryChart?.kind ?? "bazi";
  }

  return {
    ...current,
    groundedFacts: nextFacts,
    projection: {
      ...current.projection,
      primaryKind: nextPrimaryKind,
      primaryChart: nextPrimaryChart,
      secondaryCharts: nextSecondary,
    },
  };
}

/**
 * 冷启动预排盘完成时与已先到达的扩展术数实算结果做无损合并，避免竞态覆盖。
 */
export function mergePrecomputeOrchestration(
  existing: OrchestrationResult | null,
  incoming: OrchestrationResult,
): OrchestrationResult {
  if (!existing || existing.groundedFacts.length === 0) return incoming;
  const incomingKeys = new Set(incoming.groundedFacts.map((f) => f.key));
  const extraFacts = existing.groundedFacts.filter(
    (f) => !incomingKeys.has(f.key) && f.status === "computed",
  );
  const mergedFacts = incoming.groundedFacts.map((f) => {
    const existingComputed = existing.groundedFacts.find(
      (ef) => ef.key === f.key && ef.status === "computed",
    );
    return f.status !== "computed" && existingComputed ? existingComputed : f;
  });
  return {
    ...incoming,
    groundedFacts: [...mergedFacts, ...extraFacts],
    projection: {
      ...incoming.projection,
      secondaryCharts: {
        ...incoming.projection.secondaryCharts,
        ...existing.projection.secondaryCharts,
      },
    },
  };
}

/**
 * 冷启动预排盘完成后，清理未被用户勾选入「多维概览」且尚未实算的扩展术数占位卡。
 */
export function pruneUnselectedOverviewPlaceholders(
  current: OrchestrationResult | null,
  selectedExtensionKeys: readonly string[],
): OrchestrationResult | null {
  if (!current) return null;
  const selectedSet = new Set(selectedExtensionKeys);
  let next: OrchestrationResult | null = current;
  for (const item of OVERVIEW_EXTENSION_CATALOG) {
    if (selectedSet.has(item.key)) continue;
    const hasUncomputedPlaceholder = next?.groundedFacts.some(
      (f) => f.status !== "computed" && (f.key === item.key || f.kind === item.kind),
    );
    if (hasUncomputedPlaceholder) {
      next = removeOverviewTechnique(next, item.key);
    }
  }
  return next;
}
