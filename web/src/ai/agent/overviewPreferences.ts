import { OVERVIEW_EXTENSION_CATALOG } from "./overviewCatalog";
import type { AgentTechniquePolicy } from "./types";

export const OVERVIEW_EXTENSIONS_STORAGE_KEY = "xuanyu.ai.overview-extensions.v1";
export const AGENT_TECHNIQUE_POLICY_STORAGE_KEY = "xuanyu.ai.technique-policy.v1";

export const DEFAULT_OVERVIEW_EXTENSION_KEYS: readonly string[] = ["natal", "qizheng", "vedic"];

const VALID_EXTENSION_KEYS = new Set(OVERVIEW_EXTENSION_CATALOG.map((item) => item.key));
const EXTENSION_KEY_BY_KIND = new Map(OVERVIEW_EXTENSION_CATALOG.map((item) => [item.kind, item.key]));

function getLocalStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    return null;
  }
  return null;
}

export function canonicalizeOverviewExtensionKey(rawKey: string): string | null {
  const trimmed = String(rawKey || "").trim();
  if (!trimmed) return null;
  if (VALID_EXTENSION_KEYS.has(trimmed)) return trimmed;
  return EXTENSION_KEY_BY_KIND.get(trimmed) ?? null;
}

export function sanitizeOverviewExtensionKeys(keys: readonly unknown[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of keys) {
    if (typeof raw !== "string") continue;
    const canonical = canonicalizeOverviewExtensionKey(raw);
    if (!canonical || seen.has(canonical)) continue;
    seen.add(canonical);
    result.push(canonical);
  }
  return result;
}

export function loadOverviewExtensionKeys(): string[] {
  const storage = getLocalStorage();
  if (!storage) return [...DEFAULT_OVERVIEW_EXTENSION_KEYS];
  try {
    const raw = storage.getItem(OVERVIEW_EXTENSIONS_STORAGE_KEY);
    if (raw === null) return [...DEFAULT_OVERVIEW_EXTENSION_KEYS];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_OVERVIEW_EXTENSION_KEYS];
    return sanitizeOverviewExtensionKeys(parsed);
  } catch {
    return [...DEFAULT_OVERVIEW_EXTENSION_KEYS];
  }
}

export function saveOverviewExtensionKeys(keys: readonly string[]): string[] {
  const sanitized = sanitizeOverviewExtensionKeys(keys);
  const storage = getLocalStorage();
  if (storage) {
    try {
      storage.setItem(OVERVIEW_EXTENSIONS_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      /* ignore quota or restricted storage errors */
    }
  }
  return sanitized;
}

export function sanitizeAgentTechniquePolicy(policy: unknown): AgentTechniquePolicy {
  if (!policy || typeof policy !== "object") {
    return { mode: "auto", customKeys: [] };
  }
  const record = policy as { mode?: unknown; customKeys?: unknown };
  const rawKeys = Array.isArray(record.customKeys) ? record.customKeys : [];
  const customKeys = [
    ...new Set(
      rawKeys
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
  const mode = record.mode === "custom" && customKeys.length > 0 ? "custom" : "auto";
  return { mode, customKeys: mode === "custom" ? customKeys : [] };
}

export function loadAgentTechniquePolicy(): AgentTechniquePolicy {
  const storage = getLocalStorage();
  if (!storage) return { mode: "auto", customKeys: [] };
  try {
    const raw = storage.getItem(AGENT_TECHNIQUE_POLICY_STORAGE_KEY);
    if (!raw) return { mode: "auto", customKeys: [] };
    return sanitizeAgentTechniquePolicy(JSON.parse(raw));
  } catch {
    return { mode: "auto", customKeys: [] };
  }
}

export function saveAgentTechniquePolicy(policy: AgentTechniquePolicy): AgentTechniquePolicy {
  const sanitized = sanitizeAgentTechniquePolicy(policy);
  const storage = getLocalStorage();
  if (storage) {
    try {
      storage.setItem(AGENT_TECHNIQUE_POLICY_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      /* ignore quota or restricted storage errors */
    }
  }
  return sanitized;
}
