import { publicApi } from "../../api";
import { safeZoneCurrentCivil } from "../../design/techniqueCapabilityParams";
import { invokeAstroPredictiveNative } from "../../direction/astroPredictiveNativeRpc";
import { buildContractChartCacheKey, getPersistentChart, getPersistentChartSync, setPersistentChart } from "../../platform/chartPersistentCache";
import { KIND_CAPABILITIES } from "../../platform/nativeCapabilities";
import type { UserProfile } from "../../profile/profileManager";
import type { Chart } from "../../types";
import { extractChartTechniqueContext } from "../../aiTechniqueContext";
import { toUserFriendlyError } from "../../utils/userFriendlyError";
import { resolveTechniqueRoute } from "../provenanceContracts";
import { formatRichFactSummary } from "./chartFactSignals";
import { getCachedOrComputeChart } from "./chartResultCache";
import { resolveTechniqueAnchor } from "./intentRouter";
import type { AgentPlanResponse, GroundedFact } from "./types";

export const DEFAULT_INSTANT_CASE_LOCATION = {
  longitude: 116.4,
  latitude: 39.9,
  zone: "+08:00",
  cityName: "北京（默认基准地）",
} as const;

export type ChartCalculatorFn = (
  kind: string,
  name: string,
  params: Record<string, unknown>,
  signal?: AbortSignal,
) => Promise<Chart>;

const PURE_OFFLINE_KINDS = new Set([
  "bazi",
  "ziwei",
  "qimen",
  "guazhan",
  "liureng-gods",
  "taiyi",
]);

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

export class AgentTechniqueWorkbenchOnlyError extends Error {
  readonly kind: string;

  constructor(kind: string, message: string) {
    super(message);
    this.name = "AgentTechniqueWorkbenchOnlyError";
    this.kind = kind;
  }
}

export type AgentCalculationMode =
  | "calculate-chart"
  | "client-offline"
  | "dedicated-synastry"
  | "workbench-only";

/**
 * 将任意技法键或旧别名归一到 `KIND_CAPABILITIES` / `/charts/calculate` 的规范 kind。
 * 杜绝 `qizheng` 等非建盘别名直发计算接口触发 400「请求参数不正确」。
 */
export function normalizeAgentChartKind(kindOrKey: string): string {
  const raw = String(kindOrKey || "").trim();
  if (!raw) return raw;
  const lower = raw.toLowerCase();
  if (CANONICAL_KIND_ALIASES[lower]) return CANONICAL_KIND_ALIASES[lower];
  // If already a first-class kind in KIND_CAPABILITIES (e.g., "solarreturn", "heluo",
  // "synastry"), preserve it instead of collapsing to a parent stage kind like "astrology".
  if (CAPABILITY_BY_KIND.has(raw)) return raw;
  if (CAPABILITY_BY_KIND.has(lower)) return lower;
  const routed = resolveTechniqueRoute(raw)?.kind;
  if (routed) {
    const routedLower = routed.toLowerCase();
    return CANONICAL_KIND_ALIASES[routedLower] || routed;
  }
  return raw;
}

/**
 * 对照仓库唯一真值表 `KIND_CAPABILITIES` 判定该技法在智能体/多维概览侧的真实算盘通道。
 */
export function resolveAgentCalculationSupport(kindOrKey: string): {
  canonicalKind: string;
  mode: AgentCalculationMode;
  reason?: string;
} {
  const canonicalKind = normalizeAgentChartKind(kindOrKey);
  if (canonicalKind === "synastry") {
    return { canonicalKind, mode: "dedicated-synastry" };
  }
  const cap = CAPABILITY_BY_KIND.get(canonicalKind);
  if (cap?.nativeEntry === "calculate-chart") {
    return { canonicalKind, mode: "calculate-chart" };
  }
  if (cap?.offline || PURE_OFFLINE_KINDS.has(canonicalKind)) {
    return { canonicalKind, mode: "client-offline" };
  }
  return {
    canonicalKind,
    mode: "workbench-only",
    reason: "该术数需在对应工作台完成专用排盘，你可点下方「进入工作台」查看完整盘面。",
  };
}

export function factAnchorFields(key: string) {
  const route = resolveTechniqueRoute(key);
  const anchor = resolveTechniqueAnchor(key);
  return {
    anchor,
    techniqueKey: key,
    kind: route?.kind ? normalizeAgentChartKind(route.kind) : undefined,
    menuId: route?.menu,
  };
}

export function buildMissingBirthFacts(plan: AgentPlanResponse): GroundedFact[] {
  return plan.recommendedTechniques.map((tech) => ({
    key: tech.key,
    label: tech.label,
    status: "missing",
    summary: "缺少有效出生日期或时间，尚未成盘，请先完善命主生辰档案。",
    sourceSignature: "",
    ...factAnchorFields(tech.key),
  }));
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

export function buildProfileChartParams(profile: UserProfile): Record<string, unknown> {
  const time = profile.time.length === 5 ? `${profile.time}:00` : profile.time;
  const lat = Number.isFinite(profile.latitude) ? profile.latitude : DEFAULT_INSTANT_CASE_LOCATION.latitude;
  const lon = Number.isFinite(profile.longitude) ? profile.longitude : DEFAULT_INSTANT_CASE_LOCATION.longitude;
  const zone = profile.zone || DEFAULT_INSTANT_CASE_LOCATION.zone;
  return {
    date: profile.date,
    time,
    zone,
    latitude: lat,
    longitude: lon,
    lat,
    lon,
    gender: profile.gender === "female" ? "female" : "male",
    cityName: profile.cityName || "未知地点",
    place: profile.cityName || "未知地点",
  };
}

export function resolveInstantCaseParams(
  selfProfile: UserProfile | null | undefined,
  overrides?: Partial<{
    date: string;
    time: string;
    zone: string;
    latitude: number;
    longitude: number;
    cityName: string;
  }>,
): {
  params: Record<string, unknown>;
  usedDefaultLocation: boolean;
  locationDisclosure: string;
} {
  const hasExplicitGeo =
    typeof overrides?.latitude === "number" &&
    Number.isFinite(overrides.latitude) &&
    typeof overrides?.longitude === "number" &&
    Number.isFinite(overrides.longitude);
  const hasProfileGeo =
    selfProfile &&
    typeof selfProfile.latitude === "number" &&
    Number.isFinite(selfProfile.latitude) &&
    typeof selfProfile.longitude === "number" &&
    Number.isFinite(selfProfile.longitude) &&
    Boolean(selfProfile.zone);

  const usedDefaultLocation = !hasExplicitGeo && !hasProfileGeo;
  const zone = overrides?.zone || (hasProfileGeo ? selfProfile.zone : DEFAULT_INSTANT_CASE_LOCATION.zone);
  const latitude = hasExplicitGeo
    ? overrides!.latitude!
    : hasProfileGeo
      ? selfProfile.latitude
      : DEFAULT_INSTANT_CASE_LOCATION.latitude;
  const longitude = hasExplicitGeo
    ? overrides!.longitude!
    : hasProfileGeo
      ? selfProfile.longitude
      : DEFAULT_INSTANT_CASE_LOCATION.longitude;
  const cityName =
    overrides?.cityName ||
    (hasProfileGeo ? selfProfile.cityName || "当前档案地" : DEFAULT_INSTANT_CASE_LOCATION.cityName);

  const now = safeZoneCurrentCivil(zone);
  const date = overrides?.date || now.date;
  const rawTime = overrides?.time || now.time;
  const time = rawTime.length === 5 ? `${rawTime}:00` : rawTime;

  const lonStr = `${Math.abs(longitude).toFixed(2)}°${longitude >= 0 ? "E" : "W"}`;
  const latStr = `${Math.abs(latitude).toFixed(2)}°${latitude >= 0 ? "N" : "S"}`;
  const locationDisclosure = usedDefaultLocation
    ? `起课基准地：${lonStr}, ${latStr}, ${zone}（标准基准地），起课时间：${date} ${time}`
    : `起课地点：${cityName}（${lonStr}, ${latStr}, ${zone}），起课时间：${date} ${time}`;

  return {
    params: {
      date,
      time,
      zone,
      latitude,
      longitude,
      lat: latitude,
      lon: longitude,
      gender: selfProfile?.gender === "female" ? "female" : "male",
      cityName,
      place: cityName,
    },
    usedDefaultLocation,
    locationDisclosure,
  };
}

function slashDate(value: unknown): string {
  return String(value ?? "").trim().replace(/-/g, "/");
}

async function calculateSynastryDedicated(
  name: string,
  params: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<Chart> {
  if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");
  const opts = (params.options && typeof params.options === "object"
    ? params.options
    : {}) as Record<string, unknown>;
  if (!opts.secondDate || !opts.secondTime) {
    throw new AgentTechniqueWorkbenchOnlyError(
      "synastry",
      "双人比较合盘需要双方完整生辰，请先选择合盘对象或前往合盘工作台排盘。",
    );
  }
  const hsys = typeof params.hsys === "number" ? params.hsys : 0;
  const zodiacal = typeof params.zodiacal === "number" ? params.zodiacal : 0;
  const inner = {
    date: slashDate(params.date),
    time: String(params.time || "12:00:00"),
    zone: String(params.zone || "+08:00"),
    lat: Number(params.lat ?? params.latitude ?? DEFAULT_INSTANT_CASE_LOCATION.latitude),
    lon: Number(params.lon ?? params.longitude ?? DEFAULT_INSTANT_CASE_LOCATION.longitude),
    hsys,
    zodiacal,
  };
  const outer = {
    date: slashDate(opts.secondDate),
    time: String(opts.secondTime),
    zone: String(opts.secondZone || "+08:00"),
    lat: Number(opts.secondLatitude ?? DEFAULT_INSTANT_CASE_LOCATION.latitude),
    lon: Number(opts.secondLongitude ?? DEFAULT_INSTANT_CASE_LOCATION.longitude),
    hsys,
    zodiacal,
  };
  const response = await invokeAstroPredictiveNative<Record<string, unknown>>("astro_predictive_native", {
    method: "relative_score_auto",
    params: { hsys, zodiacal, inner, outer },
  });
  if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");
  const data = (response?.result && typeof response.result === "object" ? response.result : response) as Record<string, unknown>;
  const raw = (data?.raw && typeof data.raw === "object" ? data.raw : data) as Record<string, unknown>;
  if (!raw || (!Array.isArray(raw.inToOutAsp) && !Array.isArray(raw.outToInAsp))) {
    throw new Error("比较盘暂未返回有效互摄相位，请稍后重试或前往合盘工作台查看。");
  }
  return {
    kind: "synastry",
    name,
    params: params as unknown as Chart["params"],
    result: raw,
    calculatedAt: new Date().toISOString(),
  } as Chart;
}

export async function calculateChartUnified(
  kind: string,
  name: string,
  params: Record<string, unknown>,
  signal?: AbortSignal,
  customCalc?: ChartCalculatorFn,
): Promise<Chart> {
  if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");
  const support = resolveAgentCalculationSupport(kind);
  const canonicalKind = support.canonicalKind;

  if (customCalc) {
    return customCalc(canonicalKind, name, params, signal);
  }

  if (support.mode === "workbench-only") {
    throw new AgentTechniqueWorkbenchOnlyError(
      canonicalKind,
      support.reason || "该术数需在对应工作台完成专用排盘，你可点下方「进入工作台」查看完整盘面。",
    );
  }

  const computeUncached = async (sharedSignal: AbortSignal): Promise<Chart> => {
    if (support.mode === "dedicated-synastry") {
      return calculateSynastryDedicated(name, params, sharedSignal);
    }
    const normalizedParams =
      canonicalKind === "qimen"
        ? { paiPanType: 3, qijuMethod: "zhirun", ...params }
        : canonicalKind === "guazhan"
          ? { castMode: "time", ...params }
          : params;

    if (support.mode === "client-offline" && canonicalKind === "guazhan") {
      const { calculateChartOffline } = await import("../../platform/offlineCalculationEngine");
      return calculateChartOffline({ kind: canonicalKind, name, params: normalizedParams }) as unknown as Chart;
    }
    const contractKey = buildContractChartCacheKey(canonicalKind, normalizedParams);
    if (contractKey) {
      const l2Hit = getPersistentChartSync<Chart>("contract", contractKey) ?? (await getPersistentChart<Chart>("contract", contractKey));
      if (l2Hit) return { ...l2Hit, name };
      if (sharedSignal.aborted) throw new DOMException("请求已取消", "AbortError");
    }
    try {
      const computed = await publicApi<Chart>("/charts/calculate", "POST", { kind: canonicalKind, name, params: normalizedParams }, sharedSignal);
      if (contractKey) setPersistentChart("contract", contractKey, computed);
      return computed;
    } catch (error) {
      if (sharedSignal.aborted) throw error;
      if (PURE_OFFLINE_KINDS.has(canonicalKind)) {
        const { calculateChartOffline } = await import("../../platform/offlineCalculationEngine");
        return calculateChartOffline({ kind: canonicalKind, name, params: normalizedParams }) as unknown as Chart;
      }
      throw error;
    }
  };

  return getCachedOrComputeChart(canonicalKind, name, params, signal, computeUncached);
}

export async function computeBirthChartSafe(
  kind: string,
  profile: UserProfile,
  signal?: AbortSignal,
  customCalc?: ChartCalculatorFn,
): Promise<{ chart: Chart | null; error?: string; workbenchOnly?: boolean }> {
  try {
    const params = buildProfileChartParams(profile);
    const chart = await calculateChartUnified(kind, profile.name || "命主", params, signal, customCalc);
    return { chart };
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error instanceof AgentTechniqueWorkbenchOnlyError) {
      return { chart: null, error: error.message, workbenchOnly: true };
    }
    return {
      chart: null,
      error: toUserFriendlyError(error, "该术数当前环境暂未成盘，可进入工作台查看。"),
    };
  }
}

function resolveContextKeyForTechnique(techniqueKey: string): string {
  if (techniqueKey === "liuyao") return "liuyao";
  if (techniqueKey === "liureng" || techniqueKey === "liuren") return "liureng-gods";
  if (techniqueKey === "astrology" || techniqueKey === "astrochart") return "natal";
  if (techniqueKey === "india" || techniqueKey === "indiachart") return "vedic";
  if (techniqueKey === "qizhengkin" || techniqueKey === "guolao") return "qizheng";
  if (techniqueKey === "dayun") return "bazi";
  if (techniqueKey === "sihua") return "ziwei";
  return techniqueKey;
}

/**
 * 提取与参考端一致的完整盘面快照文本，供灵枢中枢发送前预览与实际发送使用（严禁只传 49 字摘要）。
 */
export function extractChartFullSnapshotDetail(chart: Chart, techniqueKey: string): string {
  const ctxKey = resolveContextKeyForTechnique(techniqueKey);
  const extracted = extractChartTechniqueContext(chart, [ctxKey], { includeMountedSnapshots: false });
  if (extracted.techniquesUsed.length > 0 && extracted.fullText.trim()) {
    return extracted.fullText.trim();
  }
  return "";
}

export function extractChartFactSummary(chart: Chart, techniqueKey: string): string {
  const rich = formatRichFactSummary(chart, techniqueKey);
  if (rich) return rich;

  const ctxKey = resolveContextKeyForTechnique(techniqueKey);

  const extracted = extractChartTechniqueContext(chart, [ctxKey], { includeMountedSnapshots: false });
  if (extracted.techniquesUsed.length > 0) {
    const lines = extracted.fullText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) =>
        line.startsWith("·") &&
        !line.includes("类别：") &&
        !line.includes("命主/盘名") &&
        !line.includes("公历生辰") &&
        !line.includes("时区经纬") &&
        !line.includes("性别："),
      );
    if (lines.length > 0) {
      return lines.slice(0, 4).map((l) => l.replace(/^·\s*/, "")).join("；");
    }
  }

  return `${chart.name || chart.kind} 已完成实时排盘`;
}
