import type { ThinkingLevel } from "../aiModelService";
import {
  AI_WORKSPACE_LIMITS,
  DEFAULT_ADVANCED_SETTINGS,
  type AiAdvancedSettings,
  type AiLocalMaterial,
  type AiMaterialFolder,
  type AiPromptTemplate,
  type AiWorkspaceBundle,
} from "./aiWorkspaceTypes";

export function createAiWorkspaceId(prefix: string): string {
  try {
    const uuid = globalThis.crypto?.randomUUID?.();
    if (uuid) return `${prefix}-${uuid}`;
  } catch {
    /* fall through */
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asTimestamp(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

export function sanitizeMaterial(raw: unknown): AiLocalMaterial | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const name = asString(record.name).trim().slice(0, AI_WORKSPACE_LIMITS.maxMaterialNameChars);
  const content = asString(record.content).slice(0, AI_WORKSPACE_LIMITS.maxMaterialChars);
  if (!name || !content.trim()) return null;
  const folderId = asString(record.folderId).trim();
  const now = Date.now();
  return {
    id: asString(record.id).trim() || createAiWorkspaceId("mat"),
    name,
    folderId: folderId || null,
    content,
    enabled: record.enabled !== false,
    createdAt: asTimestamp(record.createdAt, now),
    updatedAt: asTimestamp(record.updatedAt, now),
  };
}

export function sanitizeFolder(raw: unknown): AiMaterialFolder | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const name = asString(record.name).trim().slice(0, AI_WORKSPACE_LIMITS.maxFolderNameChars);
  if (!name) return null;
  return {
    id: asString(record.id).trim() || createAiWorkspaceId("folder"),
    name,
    createdAt: asTimestamp(record.createdAt, Date.now()),
  };
}

export function sanitizeTemplate(raw: unknown): AiPromptTemplate | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const name = asString(record.name).trim().slice(0, AI_WORKSPACE_LIMITS.maxTemplateNameChars);
  const content = asString(record.content).slice(0, AI_WORKSPACE_LIMITS.maxTemplateChars);
  if (!name || !content.trim()) return null;
  const now = Date.now();
  return {
    id: asString(record.id).trim() || createAiWorkspaceId("tpl"),
    name,
    content,
    createdAt: asTimestamp(record.createdAt, now),
    updatedAt: asTimestamp(record.updatedAt, now),
  };
}

export function sanitizeBundle(raw: unknown): AiWorkspaceBundle | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const id = asString(record.id).trim();
  const name = asString(record.name).trim().slice(0, AI_WORKSPACE_LIMITS.maxTemplateNameChars);
  if (!id || !name) return null;
  const ids = (value: unknown, limit: number) =>
    Array.isArray(value)
      ? Array.from(
          new Set(
            value
              .filter((item): item is string => typeof item === "string" && Boolean(item.trim()))
              .map((item) => item.trim()),
          ),
        ).slice(0, limit)
      : [];
  const mode = record.mode === "server" || record.mode === "custom" ? record.mode : "server";
  return {
    id,
    name,
    materialIds: ids(record.materialIds, AI_WORKSPACE_LIMITS.maxMaterials),
    templateId: asString(record.templateId).trim() || null,
    techniqueKeys: ids(record.techniqueKeys, 200),
    mode,
    systemPrompt: asString(record.systemPrompt).trim().slice(0, AI_WORKSPACE_LIMITS.maxBundlePromptChars),
    settings: sanitizeAdvancedSettings(record.settings),
    createdAt: asTimestamp(record.createdAt, Date.now()),
  };
}

export function sanitizeAdvancedSettings(raw: unknown): AiAdvancedSettings {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_ADVANCED_SETTINGS };
  const record = raw as Record<string, unknown>;
  const historyMinKeep = clampInt(record.historyMinKeep, 0, 200, DEFAULT_ADVANCED_SETTINGS.historyMinKeep);
  const historyMaxKeep = Math.max(
    historyMinKeep,
    clampInt(record.historyMaxKeep, 1, 400, DEFAULT_ADVANCED_SETTINGS.historyMaxKeep),
  );
  return {
    materialInjectionEnabled: record.materialInjectionEnabled !== false,
    materialBudgetChars: clampInt(
      record.materialBudgetChars,
      AI_WORKSPACE_LIMITS.materialBudgetChars.min,
      AI_WORKSPACE_LIMITS.materialBudgetChars.max,
      DEFAULT_ADVANCED_SETTINGS.materialBudgetChars,
    ),
    maxMaterialsPerSend: clampInt(
      record.maxMaterialsPerSend,
      AI_WORKSPACE_LIMITS.maxMaterialsPerSend.min,
      AI_WORKSPACE_LIMITS.maxMaterialsPerSend.max,
      DEFAULT_ADVANCED_SETTINGS.maxMaterialsPerSend,
    ),
    sourceContextInjectionEnabled: record.sourceContextInjectionEnabled !== false,
    readOnlyPlanEnabled: record.readOnlyPlanEnabled === true,
    reviewToolResults: record.reviewToolResults === true,
    autoOpeningExamples: record.autoOpeningExamples === true,
    historyMessageLimit: clampInt(
      record.historyMessageLimit,
      AI_WORKSPACE_LIMITS.historyMessageLimit.min,
      AI_WORKSPACE_LIMITS.historyMessageLimit.max,
      DEFAULT_ADVANCED_SETTINGS.historyMessageLimit,
    ),
    mountBudgetChars:
      typeof record.mountBudgetChars === "number" && Number.isFinite(record.mountBudgetChars) && record.mountBudgetChars > 0
        ? clampInt(record.mountBudgetChars, AI_WORKSPACE_LIMITS.mountBudgetChars.min, AI_WORKSPACE_LIMITS.mountBudgetChars.max, 24_000)
        : null,
    historyMode: record.historyMode === "window" || record.historyMode === "all" ? record.historyMode : "fixed",
    historyTokenBudget:
      typeof record.historyTokenBudget === "number" && Number.isFinite(record.historyTokenBudget)
        ? clampInt(record.historyTokenBudget, AI_WORKSPACE_LIMITS.historyTokenBudget.min, AI_WORKSPACE_LIMITS.historyTokenBudget.max, 6000)
        : null,
    historyMinKeep,
    historyMaxKeep,
    compactReminderTokens:
      typeof record.compactReminderTokens === "number" &&
      Number.isFinite(record.compactReminderTokens) &&
      record.compactReminderTokens > 0
        ? clampInt(
            record.compactReminderTokens,
            AI_WORKSPACE_LIMITS.compactReminderTokens.min,
            AI_WORKSPACE_LIMITS.compactReminderTokens.max,
            2000,
          )
        : null,
    autoCompactEnabled: record.autoCompactEnabled !== false,
    autoCompactThresholdPercent: clampInt(
      record.autoCompactThresholdPercent,
      AI_WORKSPACE_LIMITS.autoCompactThresholdPercent.min,
      AI_WORKSPACE_LIMITS.autoCompactThresholdPercent.max,
      DEFAULT_ADVANCED_SETTINGS.autoCompactThresholdPercent,
    ),
    thinkingLevel: (["off", "low", "medium", "high", "xhigh", "max"].includes(String(record.thinkingLevel))
      ? record.thinkingLevel
      : "default") as ThinkingLevel,
    temperature:
      typeof record.temperature === "number" && Number.isFinite(record.temperature) && record.temperature >= 0 && record.temperature <= 2
        ? record.temperature
        : null,
    topP:
      typeof record.topP === "number" && Number.isFinite(record.topP) && record.topP >= 0 && record.topP <= 1
        ? record.topP
        : null,
    stopSequences: typeof record.stopSequences === "string" ? record.stopSequences.slice(0, 400) : "",
    frequencyPenalty:
      typeof record.frequencyPenalty === "number" &&
      Number.isFinite(record.frequencyPenalty) &&
      record.frequencyPenalty >= -2 &&
      record.frequencyPenalty <= 2
        ? record.frequencyPenalty
        : null,
    presencePenalty:
      typeof record.presencePenalty === "number" &&
      Number.isFinite(record.presencePenalty) &&
      record.presencePenalty >= -2 &&
      record.presencePenalty <= 2
        ? record.presencePenalty
        : null,
    jsonOutput: record.jsonOutput === true,
    intentAdvisorMode:
      record.intentAdvisorMode === "auto" || record.intentAdvisorMode === "off" ? record.intentAdvisorMode : "suggest",
  };
}
