import { useSyncExternalStore } from "react";
import { apiV2Anonymous } from "../../api";
import { hostedCloudAiEnabled, isOssEdition } from "../../cloudCapabilities";
import { estimateModelContextWindow } from "../aiHistoryWindow";
import type { ThinkingLevel } from "../../aiModelService";
import {
  MODEL_THINKING_STORAGE_KEY,
  PUBLIC_REGISTRY_META_PROVIDER_ID,
  readJsonRecord,
  SERVER_CATALOG_META_PROVIDER_ID,
  UPSTREAM_META_CHANGED_EVENT,
  UPSTREAM_META_STORAGE_KEY,
  type ProviderModelMetaCache,
  type UpstreamModelMetadata,
} from "./types";
import { extractUpstreamModelMetadata, parseReasoningEfforts, positiveInt } from "./upstreamModelParser";

export { extractUpstreamModelMetadata, parseReasoningEfforts };

const VALID_THINKING_LEVELS = new Set<ThinkingLevel>(["off", "default", "low", "medium", "high", "xhigh", "max"]);

let metaStoreVersion = 0;

function bumpMetaVersion(): void {
  metaStoreVersion += 1;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(UPSTREAM_META_CHANGED_EVENT));
  }
}

function subscribeMetaVersion(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => {
    metaStoreVersion += 1;
    onStoreChange();
  };
  window.addEventListener(UPSTREAM_META_CHANGED_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(UPSTREAM_META_CHANGED_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

/** Reactive hook so reasoning selectors re-render immediately when server/public capability sync finishes. */
export function useUpstreamModelMetaVersion(): number {
  return useSyncExternalStore(
    subscribeMetaVersion,
    () => metaStoreVersion,
    () => 0,
  );
}

export function loadUpstreamModelMetaMap(): Record<string, ProviderModelMetaCache> {
  return readJsonRecord<ProviderModelMetaCache>(UPSTREAM_META_STORAGE_KEY);
}

export function saveProviderUpstreamModelMeta(
  providerId: string,
  models: readonly UpstreamModelMetadata[],
  fetchedAt = Date.now(),
): void {
  if (!providerId) return;
  try {
    const current = loadUpstreamModelMetaMap();
    const record: Record<string, UpstreamModelMetadata> = {};
    for (const entry of models.slice(0, 600)) {
      if (!entry.id) continue;
      record[entry.id] = entry;
    }
    const prevModels = current[providerId]?.models;
    if (prevModels && JSON.stringify(prevModels) === JSON.stringify(record)) {
      return;
    }
    current[providerId] = { fetchedAt, models: record };
    localStorage.setItem(UPSTREAM_META_STORAGE_KEY, JSON.stringify(current));
    bumpMetaVersion();
  } catch {
    // Ignore storage quota errors — metadata cache is purely best-effort.
  }
}

export function mergePublicRegistryModelMeta(
  entries: readonly UpstreamModelMetadata[],
  fetchedAt = Date.now(),
): void {
  if (!entries.length) return;
  try {
    const current = loadUpstreamModelMetaMap();
    const existing = current[PUBLIC_REGISTRY_META_PROVIDER_ID]?.models ?? {};
    const merged: Record<string, UpstreamModelMetadata> = { ...existing };
    for (const entry of entries) {
      if (!entry.id) continue;
      merged[entry.id] = entry;
    }
    const trimmed = Object.entries(merged).slice(-600);
    current[PUBLIC_REGISTRY_META_PROVIDER_ID] = {
      fetchedAt,
      models: Object.fromEntries(trimmed),
    };
    localStorage.setItem(UPSTREAM_META_STORAGE_KEY, JSON.stringify(current));
    bumpMetaVersion();
  } catch {
    // Ignore storage quota errors.
  }
}

export function getProviderUpstreamModelMeta(providerId?: string): ProviderModelMetaCache | null {
  if (!providerId) return null;
  const map = loadUpstreamModelMetaMap();
  return map[providerId] ?? null;
}

export function lookupUpstreamModelMetadata(
  cache: ProviderModelMetaCache | null | undefined,
  modelId: string,
): UpstreamModelMetadata | undefined {
  const clean = modelId.trim();
  if (!cache || !clean) return undefined;
  const direct = cache.models[modelId] ?? cache.models[clean];
  if (direct) return direct;
  const lower = clean.toLowerCase();
  const slug = lower.split("/").pop() || lower;
  let slugMatch: UpstreamModelMetadata | undefined;
  for (const entry of Object.values(cache.models)) {
    const entryLower = entry.id.toLowerCase();
    if (entryLower === lower) return entry;
    if (!slugMatch && (entryLower.split("/").pop() || entryLower) === slug) {
      slugMatch = entry;
    }
  }
  return slugMatch;
}

function mergeFallbackMeta(
  primary: UpstreamModelMetadata | undefined,
  fallback: UpstreamModelMetadata | undefined,
): UpstreamModelMetadata | undefined {
  if (!primary) return fallback;
  if (!fallback) return primary;
  return {
    ...fallback,
    ...primary,
    supportsReasoning: primary.supportsReasoning ?? fallback.supportsReasoning,
    supportsOff: primary.supportsOff ?? fallback.supportsOff,
    reasoningEfforts: primary.reasoningEfforts?.length ? primary.reasoningEfforts : fallback.reasoningEfforts,
    contextLength: primary.contextLength ?? fallback.contextLength,
    maxOutputTokens: primary.maxOutputTokens ?? fallback.maxOutputTokens,
    capabilitySource: primary.reasoningEfforts?.length
      ? (primary.capabilitySource ?? "upstream")
      : (fallback.capabilitySource ?? primary.capabilitySource),
  };
}

export function getModelUpstreamMetadata(
  providerId: string | undefined,
  modelId: string,
): UpstreamModelMetadata | undefined {
  if (!modelId.trim()) return undefined;
  const map = loadUpstreamModelMetaMap();
  const primary = providerId ? lookupUpstreamModelMetadata(map[providerId], modelId) : undefined;
  if (primary?.reasoningEfforts?.length && primary.supportsReasoning !== undefined) {
    return primary;
  }
  const pub = lookupUpstreamModelMetadata(map[PUBLIC_REGISTRY_META_PROVIDER_ID], modelId);
  const srv =
    providerId !== SERVER_CATALOG_META_PROVIDER_ID
      ? lookupUpstreamModelMetadata(map[SERVER_CATALOG_META_PROVIDER_ID], modelId)
      : undefined;
  return mergeFallbackMeta(primary, mergeFallbackMeta(pub, srv));
}

interface ServerCapabilityPayload {
  items?: Record<
    string,
    {
      supported?: boolean;
      supportsOff?: boolean;
      efforts?: string[];
      contextLength?: number;
      maxOutputTokens?: number;
      source?: string;
    }
  >;
}

const inflightCapLookups = new Set<string>();
const attemptedCapLookups = new Set<string>();

export function isLocalOrPrivateEndpoint(endpoint?: string): boolean {
  const raw = (endpoint || "").trim();
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "[::1]" ||
      host.endsWith(".local") ||
      host.endsWith(".localhost") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Best-effort enrichment for custom/BYOK models whose upstream `/v1/models` omitted
 * reasoning effort levels, backed by the server's synced `models.dev` + OpenRouter catalog.
 */
export async function enrichModelsFromServerCapabilities(
  models: readonly (string | UpstreamModelMetadata)[],
  options?: { endpoint?: string; allowInTest?: boolean },
): Promise<void> {
  if (typeof window === "undefined") return;
  if (isOssEdition() || !hostedCloudAiEnabled()) return;
  if (isLocalOrPrivateEndpoint(options?.endpoint)) return;
  try {
    if (!options?.allowInTest && (import.meta as { env?: { MODE?: string } }).env?.MODE === "test") return;
  } catch {
    // ignore
  }
  const missingIds: string[] = [];
  const seen = new Set<string>();
  for (const item of models) {
    const id = typeof item === "string" ? item.trim() : item.id.trim();
    if (!id || seen.has(id) || inflightCapLookups.has(id) || attemptedCapLookups.has(id)) continue;
    if (typeof item !== "string" && item.reasoningEfforts?.length) continue;
    seen.add(id);
    missingIds.push(id);
    if (missingIds.length >= 50) break;
  }
  if (!missingIds.length) return;
  for (const id of missingIds) {
    inflightCapLookups.add(id);
    attemptedCapLookups.add(id);
  }
  try {
    const query = encodeURIComponent(missingIds.join(","));
    const res = await apiV2Anonymous<ServerCapabilityPayload>(`/ai/model-capabilities?models=${query}`, "GET");
    if (!res?.items || typeof res.items !== "object") return;
    const entries: UpstreamModelMetadata[] = [];
    for (const [id, cap] of Object.entries(res.items)) {
      if (!cap || typeof cap !== "object") continue;
      const efforts = parseReasoningEfforts(cap.efforts);
      entries.push({
        id,
        ...(typeof cap.supported === "boolean" ? { supportsReasoning: cap.supported } : {}),
        ...(typeof cap.supportsOff === "boolean" ? { supportsOff: cap.supportsOff } : {}),
        ...(efforts ? { reasoningEfforts: efforts } : {}),
        ...(positiveInt(cap.contextLength) ? { contextLength: positiveInt(cap.contextLength) } : {}),
        ...(positiveInt(cap.maxOutputTokens) ? { maxOutputTokens: positiveInt(cap.maxOutputTokens) } : {}),
        ...(typeof cap.source === "string" && cap.source ? { capabilitySource: cap.source } : {}),
      });
    }
    if (entries.length) {
      mergePublicRegistryModelMeta(entries);
    }
  } catch {
    // Purely best-effort — silently preserve local fallback rules if server is offline.
  } finally {
    for (const id of missingIds) inflightCapLookups.delete(id);
  }
}

function modelThinkingPreferenceKey(providerId: string | undefined, modelId: string): string | null {
  const cleanModel = modelId.trim();
  if (!cleanModel) return null;
  return `${providerId?.trim() || "custom"}::${cleanModel}`;
}

export function getRememberedModelThinkingLevel(
  providerId: string | undefined,
  modelId: string,
): ThinkingLevel | null {
  const key = modelThinkingPreferenceKey(providerId, modelId);
  if (!key) return null;
  try {
    const raw = localStorage.getItem(MODEL_THINKING_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const value = (parsed as Record<string, unknown>)[key];
    return typeof value === "string" && VALID_THINKING_LEVELS.has(value as ThinkingLevel)
      ? (value as ThinkingLevel)
      : null;
  } catch {
    return null;
  }
}

export function rememberModelThinkingLevel(
  providerId: string | undefined,
  modelId: string,
  level: ThinkingLevel,
): void {
  const key = modelThinkingPreferenceKey(providerId, modelId);
  if (!key || !VALID_THINKING_LEVELS.has(level)) return;
  try {
    const raw = localStorage.getItem(MODEL_THINKING_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const current: Record<string, ThinkingLevel> =
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, ThinkingLevel>)
        : {};
    delete current[key];
    current[key] = level;
    const entries = Object.entries(current);
    const trimmed = entries.length > 100 ? Object.fromEntries(entries.slice(-100)) : current;
    localStorage.setItem(MODEL_THINKING_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Strictly best-effort local storage.
  }
}

export function resolveModelContextWindow(
  modelId: string,
  meta?: UpstreamModelMetadata,
): { tokens: number; source: "upstream" | "estimated" } {
  const resolved = meta ?? getModelUpstreamMetadata(undefined, modelId);
  if (resolved?.contextLength && resolved.contextLength > 0) {
    return { tokens: resolved.contextLength, source: "upstream" };
  }
  return { tokens: estimateModelContextWindow(modelId), source: "estimated" };
}
