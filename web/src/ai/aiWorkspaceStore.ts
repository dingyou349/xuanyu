/**
 * AI 工作区本机数据（资料 / 文件夹 / 提示词模版 / 进阶设置）。
 *
 * 设计边界：
 * - 只写本机 localStorage，不新增任何服务端 schema，也不参与云端同步。
 * - 键名沿用 AI 模块现有的 `horosa.ai.*` 命名空间（aiModelService 亦为直接 localStorage）。
 * - 共享存储注册表（platform/storage/storageKeyRegistry）不允许在本次改造中变更，
 *   因此这里不调用 safeStorage 的“写入前置登记”包装，只做本模块内的读写兜底。
 */

import type { ThinkingLevel } from "../aiModelService";

export interface AiLocalMaterial {
  id: string;
  name: string;
  /** 所属文件夹；null 表示未分组。 */
  folderId: string | null;
  /** 纯文本 / Markdown 原文。 */
  content: string;
  /** 是否在流式对话中启用。 */
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AiMaterialFolder {
  id: string;
  name: string;
  createdAt: number;
}

export interface AiPromptTemplate {
  id: string;
  name: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}

export interface AiAdvancedSettings {
  /** 进阶：总开关。关闭后即使资料勾选启用也不注入。 */
  materialInjectionEnabled: boolean;
  /** 本轮所有本机资料合计可进入提示词的最大字符数。 */
  materialBudgetChars: number;
  /** 本轮最多注入多少份资料。 */
  maxMaterialsPerSend: number;
  /** 是否把命盘 / 技法上下文注入 system prompt。 */
  sourceContextInjectionEnabled: boolean;
  /** 挂载预算，null 表示按模型窗口估算。 */
  mountBudgetChars: number | null;
  /** 只读计划默认关闭；每次执行仍需逐次批准。 */
  readOnlyPlanEnabled: boolean;
  /** 启用时逐项审核只读工具结果。旧配置默认自动发送。 */
  reviewToolResults: boolean;
  /** 请求中最多携带的非 system 消息条数（含本轮用户问题）。 */
  historyMessageLimit: number;
  /** 旧配置继续按固定条数；窗口按估算 token 裁剪，all 不裁历史。 */
  historyMode: "fixed" | "window" | "all";
  /** 窗口历史预算，null 表示按模型估算。 */
  historyTokenBudget: number | null;
  /** 窗口中至少 / 最多保留的消息数，均包含本轮问题。 */
  historyMinKeep: number;
  historyMaxKeep: number;
  /** 达到历史估算 token 后提示压缩；null 表示不提醒。 */
  compactReminderTokens: number | null;
  /** 未指定时沿用接口的模型默认值。 */
  thinkingLevel: ThinkingLevel;
  /** 留空时沿用接口默认值。 */
  temperature: number | null;
  topP: number | null;
  stopSequences: string;
  frequencyPenalty: number | null;
  presencePenalty: number | null;
  jsonOutput: boolean;
}

/** A saved selection; credentials and material contents remain in their own stores. */
export interface AiWorkspaceBundle {
  id: string;
  name: string;
  materialIds: string[];
  templateId: string | null;
  techniqueKeys: string[];
  mode: "platform" | "server" | "custom";
  systemPrompt: string;
  settings: AiAdvancedSettings;
  createdAt: number;
}

export const AI_WORKSPACE_STORAGE_KEYS = {
  materials: "horosa.ai.materials.v1",
  materialFolders: "horosa.ai.material_folders.v1",
  materialView: "horosa.ai.analysis.ui.v3",
  templates: "horosa.ai.templates.v1",
  activeTemplate: "horosa.ai.active_template.v1",
  bundles: "horosa.ai.bundles.v1",
  bundlePrompt: "horosa.ai.bundle_prompt.v1",
  advanced: "horosa.ai.advanced.v1",
} as const;

export const AI_WORKSPACE_LIMITS = {
  maxMaterials: 200,
  maxMaterialChars: 100_000,
  /** 全部资料正文合计上限，避免 localStorage 配额满后静默写失败。 */
  maxTotalMaterialChars: 1_000_000,
  maxMaterialNameChars: 120,
  maxFolders: 50,
  maxFolderNameChars: 60,
  maxTemplates: 100,
  maxTemplateChars: 20_000,
  /** 全部模版正文合计上限。 */
  maxTotalTemplateChars: 200_000,
  maxTemplateNameChars: 120,
  maxBundles: 50,
  maxBundlePromptChars: 6000,
  /** 输入框（AiPromptComposer）的既有上限。 */
  maxComposerChars: 2000,
  materialBudgetChars: { min: 100, max: 20_000, default: 2000 },
  mountBudgetChars: { min: 2000, max: 1_000_000 },
  maxMaterialsPerSend: { min: 1, max: 50, default: 8 },
  historyMessageLimit: { min: 1, max: 30, default: 8 },
  historyTokenBudget: { min: 500, max: 200_000 },
  historyMinKeep: { min: 0, max: 200, default: 4 },
  historyMaxKeep: { min: 1, max: 400, default: 40 },
  compactReminderTokens: { min: 2000, max: 400_000 },
} as const;

export const DEFAULT_ADVANCED_SETTINGS: AiAdvancedSettings = {
  materialInjectionEnabled: true,
  materialBudgetChars: AI_WORKSPACE_LIMITS.materialBudgetChars.default,
  maxMaterialsPerSend: AI_WORKSPACE_LIMITS.maxMaterialsPerSend.default,
  sourceContextInjectionEnabled: true,
  mountBudgetChars: null,
  readOnlyPlanEnabled: false,
  reviewToolResults: false,
  historyMessageLimit: AI_WORKSPACE_LIMITS.historyMessageLimit.default,
  historyMode: "fixed",
  historyTokenBudget: null,
  historyMinKeep: AI_WORKSPACE_LIMITS.historyMinKeep.default,
  historyMaxKeep: AI_WORKSPACE_LIMITS.historyMaxKeep.default,
  compactReminderTokens: null,
  thinkingLevel: "default",
  temperature: null,
  topP: null,
  stopSequences: "",
  frequencyPenalty: null,
  presencePenalty: null,
  jsonOutput: false,
};

function storage(): Storage | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function readJson(key: string): unknown {
  try {
    const raw = storage()?.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): boolean {
  try {
    const store = storage();
    if (!store) return false;
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function readString(key: string): string | null {
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeString(key: string, value: string | null): boolean {
  try {
    const store = storage();
    if (!store) return false;
    if (value == null) store.removeItem(key);
    else store.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function createAiWorkspaceId(prefix: string): string {
  try {
    const uuid = globalThis.crypto?.randomUUID?.();
    if (uuid) return `${prefix}-${uuid}`;
  } catch {
    /* fall through */
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function asString(value: unknown): string {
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

function dedupeById<T extends { id: string }>(list: T[]): T[] {
  const seen = new Set<string>();
  return list.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

export function loadMaterials(): AiLocalMaterial[] {
  const raw = readJson(AI_WORKSPACE_STORAGE_KEYS.materials);
  if (!Array.isArray(raw)) return [];
  return dedupeById(
    raw
      .map(sanitizeMaterial)
      .filter((item): item is AiLocalMaterial => Boolean(item)),
  ).slice(0, AI_WORKSPACE_LIMITS.maxMaterials);
}

export function saveMaterials(list: AiLocalMaterial[]): boolean {
  const safe = dedupeById(
    (Array.isArray(list) ? list : [])
      .map(sanitizeMaterial)
      .filter((item): item is AiLocalMaterial => Boolean(item)),
  ).slice(0, AI_WORKSPACE_LIMITS.maxMaterials);
  const totalChars = safe.reduce((sum, item) => sum + item.content.length, 0);
  if (totalChars > AI_WORKSPACE_LIMITS.maxTotalMaterialChars) return false;
  return writeJson(AI_WORKSPACE_STORAGE_KEYS.materials, safe);
}

export type AiMaterialView = "grid" | "list";

export function loadMaterialView(): AiMaterialView {
  const preferences = readJson(AI_WORKSPACE_STORAGE_KEYS.materialView);
  return preferences && typeof preferences === "object" && !Array.isArray(preferences)
    && (preferences as Record<string, unknown>).materialView === "list" ? "list" : "grid";
}

export function saveMaterialView(view: AiMaterialView): boolean {
  try {
    const store = storage();
    if (!store) return false;
    const raw = store.getItem(AI_WORKSPACE_STORAGE_KEYS.materialView);
    const preferences: unknown = raw === null ? {} : JSON.parse(raw);
    if (!preferences || typeof preferences !== "object" || Array.isArray(preferences)) return false;
    store.setItem(AI_WORKSPACE_STORAGE_KEYS.materialView, JSON.stringify({ ...preferences, materialView: view }));
    return true;
  } catch {
    return false;
  }
}

export function loadMaterialFolders(): AiMaterialFolder[] {
  const raw = readJson(AI_WORKSPACE_STORAGE_KEYS.materialFolders);
  if (!Array.isArray(raw)) return [];
  return dedupeById(
    raw
      .map(sanitizeFolder)
      .filter((item): item is AiMaterialFolder => Boolean(item)),
  ).slice(0, AI_WORKSPACE_LIMITS.maxFolders);
}

export function saveMaterialFolders(list: AiMaterialFolder[]): boolean {
  const safe = dedupeById(
    (Array.isArray(list) ? list : [])
      .map(sanitizeFolder)
      .filter((item): item is AiMaterialFolder => Boolean(item)),
  ).slice(0, AI_WORKSPACE_LIMITS.maxFolders);
  return writeJson(AI_WORKSPACE_STORAGE_KEYS.materialFolders, safe);
}

export function loadTemplates(): AiPromptTemplate[] {
  const raw = readJson(AI_WORKSPACE_STORAGE_KEYS.templates);
  if (!Array.isArray(raw)) return [];
  return dedupeById(
    raw
      .map(sanitizeTemplate)
      .filter((item): item is AiPromptTemplate => Boolean(item)),
  ).slice(0, AI_WORKSPACE_LIMITS.maxTemplates);
}

export function saveTemplates(list: AiPromptTemplate[]): boolean {
  const safe = dedupeById(
    (Array.isArray(list) ? list : [])
      .map(sanitizeTemplate)
      .filter((item): item is AiPromptTemplate => Boolean(item)),
  ).slice(0, AI_WORKSPACE_LIMITS.maxTemplates);
  const totalChars = safe.reduce((sum, item) => sum + item.content.length, 0);
  if (totalChars > AI_WORKSPACE_LIMITS.maxTotalTemplateChars) return false;
  return writeJson(AI_WORKSPACE_STORAGE_KEYS.templates, safe);
}

export function loadActiveTemplateId(): string | null {
  const raw = readString(AI_WORKSPACE_STORAGE_KEYS.activeTemplate);
  return raw && raw.trim() ? raw.trim() : null;
}

export function saveActiveTemplateId(id: string | null): boolean {
  return writeString(AI_WORKSPACE_STORAGE_KEYS.activeTemplate, id && id.trim() ? id.trim() : null);
}

function sanitizeBundle(raw: unknown): AiWorkspaceBundle | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const id = asString(record.id).trim();
  const name = asString(record.name).trim().slice(0, AI_WORKSPACE_LIMITS.maxTemplateNameChars);
  if (!id || !name) return null;
  const ids = (value: unknown, limit: number) => Array.isArray(value)
    ? Array.from(new Set(value.filter((item): item is string => typeof item === "string" && Boolean(item.trim())).map((item) => item.trim()))).slice(0, limit)
    : [];
  const mode = record.mode === "server" || record.mode === "custom" ? record.mode : "platform";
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

export function loadBundlePrompt(): { name: string; text: string } | null {
  const raw = readJson(AI_WORKSPACE_STORAGE_KEYS.bundlePrompt);
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const text = asString(record.text).trim().slice(0, AI_WORKSPACE_LIMITS.maxBundlePromptChars);
  const name = asString(record.name).trim().slice(0, AI_WORKSPACE_LIMITS.maxTemplateNameChars);
  return text && name ? { name, text } : null;
}

export function saveBundlePrompt(prompt: { name: string; text: string } | null): boolean {
  return writeJson(AI_WORKSPACE_STORAGE_KEYS.bundlePrompt, prompt);
}

export function loadBundles(): AiWorkspaceBundle[] {
  const raw = readJson(AI_WORKSPACE_STORAGE_KEYS.bundles);
  if (!Array.isArray(raw)) return [];
  return dedupeById(raw.map(sanitizeBundle).filter((item): item is AiWorkspaceBundle => Boolean(item)))
    .slice(0, AI_WORKSPACE_LIMITS.maxBundles);
}

export function saveBundles(bundles: AiWorkspaceBundle[]): boolean {
  if (bundles.length > AI_WORKSPACE_LIMITS.maxBundles) return false;
  const safe = dedupeById(bundles.map(sanitizeBundle).filter((item): item is AiWorkspaceBundle => Boolean(item)));
  return writeJson(AI_WORKSPACE_STORAGE_KEYS.bundles, safe);
}

export function sanitizeAdvancedSettings(raw: unknown): AiAdvancedSettings {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_ADVANCED_SETTINGS };
  const record = raw as Record<string, unknown>;
  const historyMinKeep = clampInt(record.historyMinKeep, 0, 200, DEFAULT_ADVANCED_SETTINGS.historyMinKeep);
  const historyMaxKeep = Math.max(historyMinKeep, clampInt(record.historyMaxKeep, 1, 400, DEFAULT_ADVANCED_SETTINGS.historyMaxKeep));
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
    historyMessageLimit: clampInt(
      record.historyMessageLimit,
      AI_WORKSPACE_LIMITS.historyMessageLimit.min,
      AI_WORKSPACE_LIMITS.historyMessageLimit.max,
      DEFAULT_ADVANCED_SETTINGS.historyMessageLimit,
    ),
    mountBudgetChars: typeof record.mountBudgetChars === 'number' && Number.isFinite(record.mountBudgetChars) && record.mountBudgetChars > 0
      ? clampInt(record.mountBudgetChars, AI_WORKSPACE_LIMITS.mountBudgetChars.min, AI_WORKSPACE_LIMITS.mountBudgetChars.max, 24_000) : null,
    historyMode: record.historyMode === "window" || record.historyMode === "all" ? record.historyMode : "fixed",
    historyTokenBudget: typeof record.historyTokenBudget === "number" && Number.isFinite(record.historyTokenBudget)
      ? clampInt(record.historyTokenBudget, AI_WORKSPACE_LIMITS.historyTokenBudget.min, AI_WORKSPACE_LIMITS.historyTokenBudget.max, 6000)
      : null,
    historyMinKeep,
    historyMaxKeep,
    compactReminderTokens: typeof record.compactReminderTokens === "number" && Number.isFinite(record.compactReminderTokens) && record.compactReminderTokens > 0
      ? clampInt(record.compactReminderTokens, AI_WORKSPACE_LIMITS.compactReminderTokens.min, AI_WORKSPACE_LIMITS.compactReminderTokens.max, 2000)
      : null,
    thinkingLevel: (["low", "medium", "high", "xhigh", "max"].includes(String(record.thinkingLevel)) ? record.thinkingLevel : "default") as ThinkingLevel,
    temperature: typeof record.temperature === "number" && Number.isFinite(record.temperature) && record.temperature >= 0 && record.temperature <= 2 ? record.temperature : null,
    topP: typeof record.topP === "number" && Number.isFinite(record.topP) && record.topP >= 0 && record.topP <= 1 ? record.topP : null,
    stopSequences: typeof record.stopSequences === "string" ? record.stopSequences.slice(0, 400) : "",
    frequencyPenalty: typeof record.frequencyPenalty === "number" && Number.isFinite(record.frequencyPenalty) && record.frequencyPenalty >= -2 && record.frequencyPenalty <= 2 ? record.frequencyPenalty : null,
    presencePenalty: typeof record.presencePenalty === "number" && Number.isFinite(record.presencePenalty) && record.presencePenalty >= -2 && record.presencePenalty <= 2 ? record.presencePenalty : null,
    jsonOutput: record.jsonOutput === true,
  };
}

export function loadAdvancedSettings(): AiAdvancedSettings {
  return sanitizeAdvancedSettings(readJson(AI_WORKSPACE_STORAGE_KEYS.advanced));
}

export function saveAdvancedSettings(settings: AiAdvancedSettings): boolean {
  return writeJson(AI_WORKSPACE_STORAGE_KEYS.advanced, sanitizeAdvancedSettings(settings));
}

export function createMaterialRecord(input: {
  name: string;
  content: string;
  folderId?: string | null;
  enabled?: boolean;
}): AiLocalMaterial {
  const now = Date.now();
  return {
    id: createAiWorkspaceId("mat"),
    name: input.name.trim().slice(0, AI_WORKSPACE_LIMITS.maxMaterialNameChars),
    folderId: input.folderId || null,
    content: input.content.slice(0, AI_WORKSPACE_LIMITS.maxMaterialChars),
    enabled: input.enabled !== false,
    createdAt: now,
    updatedAt: now,
  };
}

export function createFolderRecord(name: string): AiMaterialFolder {
  return {
    id: createAiWorkspaceId("folder"),
    name: name.trim().slice(0, AI_WORKSPACE_LIMITS.maxFolderNameChars),
    createdAt: Date.now(),
  };
}

export function createTemplateRecord(input: {
  name: string;
  content: string;
}): AiPromptTemplate {
  const now = Date.now();
  return {
    id: createAiWorkspaceId("tpl"),
    name: input.name.trim().slice(0, AI_WORKSPACE_LIMITS.maxTemplateNameChars),
    content: input.content.slice(0, AI_WORKSPACE_LIMITS.maxTemplateChars),
    createdAt: now,
    updatedAt: now,
  };
}
