import type { ObservationDimensionId } from "./observationTrace";

export type ObservationFocusTopic =
  | "career"
  | "love"
  | "fortune"
  | "timing"
  | "self";

export type ObservationReadingTone = "plain" | "classical" | "action";

export interface ObservationPreferences {
  version: 1;
  focusTopics: ObservationFocusTopic[];
  readingTone: ObservationReadingTone;
  preferredMenus: string[];
  updatedAt: number;
}

export interface ObservationAiEvidenceSummary {
  techniqueLabel: string;
  menuId: string;
  subtabId?: string;
  anchor: string;
  detail: string;
}

/**
 * 观象 -> 问策 标准化交接信封：
 * 既可立即驱动当前问策预填，也作为共享契约预留给后续问策个性化开场、自动挂载与解读策略。
 */
export interface ObservationAiHandoff {
  version: 1;
  createdAt: number;
  profileId: string;
  profileName: string;
  referenceDate: string;
  zone: string;
  dimensionId?: ObservationDimensionId;
  dimensionTitle?: string;
  prompt: string;
  preferences: ObservationPreferences;
  evidences: ObservationAiEvidenceSummary[];
}

export const OBSERVATION_PREFS_KEY = "xuanyu.observation.prefs.v1";
export const OBSERVATION_PREFS_EVENT = "xuanyu:observation-prefs-changed";
export const OBSERVATION_AI_HANDOFF_KEY = "xuanyu.observation.ai-handoff.v1";
export const OBSERVATION_AI_HANDOFF_EVENT = "xuanyu:observation-ai-handoff";

export const OBSERVATION_FOCUS_TOPICS: ReadonlyArray<{
  id: ObservationFocusTopic;
  label: string;
  description: string;
}> = [
  { id: "career", label: "事业财运", description: "工作走势、正偏财结构与职业重心" },
  { id: "love", label: "感情关系", description: "恋爱契合、配偶宫象与人际协作" },
  { id: "fortune", label: "流年运势", description: "大运切换、年运起伏与阶段节奏" },
  { id: "timing", label: "择吉出行", description: "黄历宜忌、生肖合参、吉时与出行方位" },
  { id: "self", label: "性格与成长", description: "先天禀赋、行为习惯与长期发展方向" },
];

export const OBSERVATION_READING_TONES: ReadonlyArray<{
  id: ObservationReadingTone;
  label: string;
  hint: string;
}> = [
  { id: "plain", label: "清晰直读", hint: "少用术语，直接讲清生活里的影响" },
  { id: "classical", label: "经典引据", hint: "保留格局、宫位与原文依据方便核对" },
  { id: "action", label: "行动建议", hint: "侧重近期该做什么、避开什么" },
];

export const OBSERVATION_PREFERRED_MENUS: ReadonlyArray<{
  id: string;
  label: string;
}> = [
  { id: "bazi", label: "八字" },
  { id: "ziwei", label: "紫微" },
  { id: "astrochart", label: "占星" },
  { id: "direction", label: "星运" },
  { id: "mingother", label: "一掌经" },
  { id: "zeri", label: "择日" },
  { id: "relativechart", label: "合盘" },
  { id: "tarot", label: "塔罗" },
];

const DEFAULT_OBSERVATION_PREFERENCES: ObservationPreferences = {
  version: 1,
  focusTopics: ["fortune", "career"],
  readingTone: "plain",
  preferredMenus: ["bazi", "ziwei", "zeri"],
  updatedAt: 0,
};

const VALID_TOPICS = new Set<ObservationFocusTopic>(OBSERVATION_FOCUS_TOPICS.map((t) => t.id));
const VALID_TONES = new Set<ObservationReadingTone>(OBSERVATION_READING_TONES.map((t) => t.id));
const VALID_MENUS = new Set<string>(OBSERVATION_PREFERRED_MENUS.map((m) => m.id));

function normalizePreferences(input: unknown): ObservationPreferences {
  if (!input || typeof input !== "object") {
    return { ...DEFAULT_OBSERVATION_PREFERENCES };
  }
  const raw = input as Partial<ObservationPreferences>;
  const focusTopics = Array.isArray(raw.focusTopics)
    ? [...new Set(raw.focusTopics.filter((id): id is ObservationFocusTopic => VALID_TOPICS.has(id as ObservationFocusTopic)))]
    : DEFAULT_OBSERVATION_PREFERENCES.focusTopics;
  const readingTone = VALID_TONES.has(raw.readingTone as ObservationReadingTone)
    ? (raw.readingTone as ObservationReadingTone)
    : DEFAULT_OBSERVATION_PREFERENCES.readingTone;
  const preferredMenus = Array.isArray(raw.preferredMenus)
    ? [...new Set(raw.preferredMenus.filter((id): id is string => typeof id === "string" && VALID_MENUS.has(id)))]
    : DEFAULT_OBSERVATION_PREFERENCES.preferredMenus;
  return {
    version: 1,
    focusTopics: focusTopics.length ? focusTopics : [...DEFAULT_OBSERVATION_PREFERENCES.focusTopics],
    readingTone,
    preferredMenus: preferredMenus.length ? preferredMenus : [...DEFAULT_OBSERVATION_PREFERENCES.preferredMenus],
    updatedAt: typeof raw.updatedAt === "number" && Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0,
  };
}

export function loadObservationPreferences(): ObservationPreferences {
  try {
    const raw = localStorage.getItem(OBSERVATION_PREFS_KEY);
    if (!raw) return { ...DEFAULT_OBSERVATION_PREFERENCES };
    return normalizePreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_OBSERVATION_PREFERENCES };
  }
}

export function saveObservationPreferences(prefs: ObservationPreferences): ObservationPreferences {
  const next = normalizePreferences({ ...prefs, updatedAt: Date.now() });
  try {
    localStorage.setItem(OBSERVATION_PREFS_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent<ObservationPreferences>(OBSERVATION_PREFS_EVENT, { detail: next }));
  } catch {
    // 忽略受限环境存储异常
  }
  return next;
}

function formatFocusSummary(prefs: ObservationPreferences): string {
  const topicLabels = prefs.focusTopics
    .map((id) => OBSERVATION_FOCUS_TOPICS.find((item) => item.id === id)?.label)
    .filter((label): label is string => Boolean(label));
  const toneLabel = OBSERVATION_READING_TONES.find((item) => item.id === prefs.readingTone)?.label ?? "清晰直读";
  const topicText = topicLabels.length ? topicLabels.join(" · ") : "流年运势";
  return `关注：${topicText}｜风格：${toneLabel}`;
}

export function saveObservationAiHandoff(handoff: ObservationAiHandoff): void {
  try {
    sessionStorage.setItem(OBSERVATION_AI_HANDOFF_KEY, JSON.stringify(handoff));
    window.dispatchEvent(new CustomEvent<ObservationAiHandoff>(OBSERVATION_AI_HANDOFF_EVENT, { detail: handoff }));
  } catch {
    // 忽略存储异常
  }
}

export function loadObservationAiHandoff(): ObservationAiHandoff | null {
  try {
    const raw = sessionStorage.getItem(OBSERVATION_AI_HANDOFF_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const candidate = parsed as Partial<ObservationAiHandoff>;
    if (candidate.version !== 1 || typeof candidate.prompt !== "string") return null;
    return {
      version: 1,
      createdAt: typeof candidate.createdAt === "number" ? candidate.createdAt : 0,
      profileId: String(candidate.profileId ?? ""),
      profileName: String(candidate.profileName ?? ""),
      referenceDate: String(candidate.referenceDate ?? ""),
      zone: String(candidate.zone ?? "+08:00"),
      dimensionId: candidate.dimensionId,
      dimensionTitle: candidate.dimensionTitle,
      prompt: candidate.prompt,
      preferences: normalizePreferences(candidate.preferences),
      evidences: Array.isArray(candidate.evidences) ? candidate.evidences : [],
    };
  } catch {
    return null;
  }
}

export function consumeObservationAiHandoff(): ObservationAiHandoff | null {
  const handoff = loadObservationAiHandoff();
  try {
    sessionStorage.removeItem(OBSERVATION_AI_HANDOFF_KEY);
  } catch {
    // 忽略清理异常
  }
  return handoff;
}

function buildObservationAiPrompt(handoff: ObservationAiHandoff): string {
  const toneInstruction = handoff.preferences.readingTone === "classical"
    ? "请保留格局、宫位与命理依据展开解析。"
    : handoff.preferences.readingTone === "action"
      ? "请重点给出具体可落地的日常安排与避忌建议。"
      : "请用通俗易懂的语言直接讲清现实影响。";
  const focusLabels = handoff.preferences.focusTopics
    .map((id) => OBSERVATION_FOCUS_TOPICS.find((t) => t.id === id)?.label)
    .filter(Boolean)
    .join("、");
  const evidenceLines = handoff.evidences
    .slice(0, 4)
    .map((item) => `${item.techniqueLabel}（${item.anchor}）：${item.detail}`)
    .join("；");
  const focusPrefix = focusLabels ? `（关注方向：${focusLabels}）` : "";
  const contextLine = evidenceLines ? `\n参考命象依据：${evidenceLines}。` : "";
  return `${handoff.prompt}${focusPrefix}查看日期 ${handoff.referenceDate}。${toneInstruction}${contextLine}`;
}
