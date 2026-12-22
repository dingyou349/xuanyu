import { applicationApiBase } from "../api";
import type { AiAdmissionMode } from "./admissionMode";
import type { CommerceModelsPage, ServerCatalogResult } from "./serverCatalogQueries";

const CACHE_VERSION = 1;
const MAX_SNAPSHOT_AGE_MS = 24 * 60 * 60 * 1000;

export interface ServerCatalogCacheSnapshot {
  v: number;
  savedAt: number;
  admission?: AiAdmissionMode;
  commercePage?: CommerceModelsPage;
  legacyCatalog?: ServerCatalogResult;
}

function cacheKeyFor(userId: string | null): string {
  return `xuanyu.ai.server-catalog-swr.v${CACHE_VERSION}:${applicationApiBase}:${userId || "guest"}`;
}

function isValidAdmission(value: unknown): value is AiAdmissionMode {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const cand = value as Record<string, unknown>;
  return (cand.mode === "legacy" || cand.mode === "commerce") && typeof cand.paused === "boolean";
}

function isValidCommercePage(value: unknown): value is CommerceModelsPage {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const cand = value as Record<string, unknown>;
  return Array.isArray(cand.items);
}

function isValidLegacyCatalog(value: unknown): value is ServerCatalogResult {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const cand = value as Record<string, unknown>;
  return (cand.state === "ready" || cand.state === "error") && Array.isArray(cand.models);
}

/**
 * Reads the persisted SWR snapshot for instant zero-flash startup.
 * Callers always revalidate in the background via TanStack Query (`initialDataUpdatedAt: 0`).
 */
export function readServerCatalogSnapshot(userId: string | null): ServerCatalogCacheSnapshot | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(cacheKeyFor(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || parsed.v !== CACHE_VERSION) return null;
    const savedAt = typeof parsed.savedAt === "number" ? parsed.savedAt : 0;
    if (!Number.isFinite(savedAt) || Date.now() - savedAt > MAX_SNAPSHOT_AGE_MS) {
      localStorage.removeItem(cacheKeyFor(userId));
      return null;
    }
    return {
      v: CACHE_VERSION,
      savedAt,
      ...(isValidAdmission(parsed.admission) ? { admission: parsed.admission } : {}),
      ...(isValidCommercePage(parsed.commercePage) ? { commercePage: parsed.commercePage } : {}),
      ...(isValidLegacyCatalog(parsed.legacyCatalog) ? { legacyCatalog: parsed.legacyCatalog } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Merges a freshly fetched cloud admission/model snapshot into localStorage for instant next-load hydration.
 */
export function writeServerCatalogSnapshot(
  userId: string | null,
  patch: Partial<Pick<ServerCatalogCacheSnapshot, "admission" | "commercePage" | "legacyCatalog">>,
): void {
  try {
    if (typeof localStorage === "undefined") return;
    const existing = readServerCatalogSnapshot(userId);
    const next: ServerCatalogCacheSnapshot = {
      v: CACHE_VERSION,
      savedAt: Date.now(),
      ...(existing?.admission ? { admission: existing.admission } : {}),
      ...(existing?.commercePage ? { commercePage: existing.commercePage } : {}),
      ...(existing?.legacyCatalog ? { legacyCatalog: existing.legacyCatalog } : {}),
      ...patch,
    };
    localStorage.setItem(cacheKeyFor(userId), JSON.stringify(next));
  } catch {
    // Ignore quota or privacy-mode storage errors
  }
}

export function clearServerCatalogSnapshot(userId: string | null): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.removeItem(cacheKeyFor(userId));
  } catch {
    // Ignore storage errors
  }
}
