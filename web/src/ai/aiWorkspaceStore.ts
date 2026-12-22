/**
 * AI 工作区本机数据（资料 / 文件夹 / 提示词模版 / 进阶设置）。
 *
 * 设计边界：
 * - 只写本机 localStorage，不新增任何服务端 schema，也不参与云端同步。
 * - 键名沿用 AI 模块现有的 `xuanyu.ai.*` 命名空间（aiModelService 亦为直接 localStorage）。
 */

import { AI_WORKSPACE_STORE_EVENT } from "../settings/settingsEvents";
import {
  AI_WORKSPACE_LIMITS,
  AI_WORKSPACE_STORAGE_KEYS,
  DEFAULT_ADVANCED_SETTINGS,
  type AiAdvancedSettings,
  type AiLocalMaterial,
  type AiMaterialFolder,
  type AiMaterialView,
  type AiPromptTemplate,
  type AiWorkspaceBundle,
} from "./aiWorkspaceTypes";
import {
  asString,
  createAiWorkspaceId,
  sanitizeAdvancedSettings,
  sanitizeBundle,
  sanitizeFolder,
  sanitizeMaterial,
  sanitizeTemplate,
} from "./aiWorkspaceSanitizers";

export {
  AI_WORKSPACE_LIMITS,
  AI_WORKSPACE_STORAGE_KEYS,
  DEFAULT_ADVANCED_SETTINGS,
  createAiWorkspaceId,
  sanitizeAdvancedSettings,
};
export type {
  AiAdvancedSettings,
  AiLocalMaterial,
  AiMaterialFolder,
  AiMaterialView,
  AiPromptTemplate,
  AiWorkspaceBundle,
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
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(AI_WORKSPACE_STORE_EVENT, { detail: { key } }));
    }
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
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(AI_WORKSPACE_STORE_EVENT, { detail: { key } }));
    }
    return true;
  } catch {
    return false;
  }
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
  return dedupeById(raw.map(sanitizeMaterial).filter((item): item is AiLocalMaterial => Boolean(item))).slice(
    0,
    AI_WORKSPACE_LIMITS.maxMaterials,
  );
}

export function saveMaterials(list: AiLocalMaterial[]): boolean {
  const safe = dedupeById(
    (Array.isArray(list) ? list : []).map(sanitizeMaterial).filter((item): item is AiLocalMaterial => Boolean(item)),
  ).slice(0, AI_WORKSPACE_LIMITS.maxMaterials);
  const totalChars = safe.reduce((sum, item) => sum + item.content.length, 0);
  if (totalChars > AI_WORKSPACE_LIMITS.maxTotalMaterialChars) return false;
  return writeJson(AI_WORKSPACE_STORAGE_KEYS.materials, safe);
}

export function loadMaterialView(): AiMaterialView {
  const preferences = readJson(AI_WORKSPACE_STORAGE_KEYS.materialView);
  return preferences &&
    typeof preferences === "object" &&
    !Array.isArray(preferences) &&
    (preferences as Record<string, unknown>).materialView === "list"
    ? "list"
    : "grid";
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
  return dedupeById(raw.map(sanitizeFolder).filter((item): item is AiMaterialFolder => Boolean(item))).slice(
    0,
    AI_WORKSPACE_LIMITS.maxFolders,
  );
}

export function saveMaterialFolders(list: AiMaterialFolder[]): boolean {
  const safe = dedupeById(
    (Array.isArray(list) ? list : []).map(sanitizeFolder).filter((item): item is AiMaterialFolder => Boolean(item)),
  ).slice(0, AI_WORKSPACE_LIMITS.maxFolders);
  return writeJson(AI_WORKSPACE_STORAGE_KEYS.materialFolders, safe);
}

export function loadTemplates(): AiPromptTemplate[] {
  const raw = readJson(AI_WORKSPACE_STORAGE_KEYS.templates);
  if (!Array.isArray(raw)) return [];
  return dedupeById(raw.map(sanitizeTemplate).filter((item): item is AiPromptTemplate => Boolean(item))).slice(
    0,
    AI_WORKSPACE_LIMITS.maxTemplates,
  );
}

export function saveTemplates(list: AiPromptTemplate[]): boolean {
  const safe = dedupeById(
    (Array.isArray(list) ? list : []).map(sanitizeTemplate).filter((item): item is AiPromptTemplate => Boolean(item)),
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
  return dedupeById(raw.map(sanitizeBundle).filter((item): item is AiWorkspaceBundle => Boolean(item))).slice(
    0,
    AI_WORKSPACE_LIMITS.maxBundles,
  );
}

export function saveBundles(bundles: AiWorkspaceBundle[]): boolean {
  if (bundles.length > AI_WORKSPACE_LIMITS.maxBundles) return false;
  const safe = dedupeById(bundles.map(sanitizeBundle).filter((item): item is AiWorkspaceBundle => Boolean(item)));
  return writeJson(AI_WORKSPACE_STORAGE_KEYS.bundles, safe);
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

export function formatAiTimestamp(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function createTemplateRecord(input: { name: string; content: string }): AiPromptTemplate {
  const now = Date.now();
  return {
    id: createAiWorkspaceId("tpl"),
    name: input.name.trim().slice(0, AI_WORKSPACE_LIMITS.maxTemplateNameChars),
    content: input.content.slice(0, AI_WORKSPACE_LIMITS.maxTemplateChars),
    createdAt: now,
    updatedAt: now,
  };
}
