import type { SkeletonSpec } from "./techniqueSkeletonLayout";
import seedManifest from "./skeletonSeedBlueprints.json";

export type ViewportBucket = "desktop" | "tablet" | "mobile";
export type SkeletonNodeKind = "surface" | "wheel" | "heading" | "line" | "pill" | "block";
export type SkeletonRadiusHint = "sm" | "md" | "lg" | "full";
export type SkeletonPreviewMode = "blueprint" | "inplace" | null;

export interface AutoSkeletonNode {
  /** Percentage coordinates (0..100, 1 decimal) relative to root width & captured height. */
  x: number;
  y: number;
  w: number;
  h: number;
  k: SkeletonNodeKind;
  r?: SkeletonRadiusHint;
}

export interface AutoSkeletonBlueprint {
  v: 2;
  /** Captured container height in px (clamped 240..920) to preserve vertical rhythm. */
  h: number;
  /** Compact structural geometry signature used to detect layout drift. */
  sig: string;
  /** Timestamp (ms) for TTL expiration & LRU eviction in localStorage. */
  ts: number;
  /** Bundled seed signature present when captured; mismatches auto-evict stale runtime cache after releases. */
  seedSig?: string;
  nodes: AutoSkeletonNode[];
}

export interface ResolvedAutoSkeleton {
  key: string;
  bucket: ViewportBucket;
  source: "runtime" | "seed";
  blueprint: AutoSkeletonBlueprint;
}

const STORAGE_KEY = "xuanyu.auto_skeleton.v2";
const LEGACY_STORAGE_KEY = "xuanyu.auto_skeleton.v1";
const MAX_STORED_ENTRIES = 48;
const BLUEPRINT_VERSION = 2;
const RUNTIME_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const VALID_KINDS = new Set<SkeletonNodeKind>(["surface", "wheel", "heading", "line", "pill", "block"]);

type StoredRegistry = Record<string, AutoSkeletonBlueprint>;

let memoryRegistry: StoredRegistry | null = null;
let legacyCleaned = false;
const seedRegistry: StoredRegistry = (seedManifest ?? {}) as StoredRegistry;

/** Resolve viewport bucket using the project's canonical 768 / 1024 breakpoints. */
export function resolveViewportBucket(width?: number): ViewportBucket {
  const w = typeof width === "number" && Number.isFinite(width)
    ? width
    : typeof window !== "undefined" && typeof window.innerWidth === "number"
      ? window.innerWidth
      : 1280;
  if (w < 768) return "mobile";
  if (w < 1024) return "tablet";
  return "desktop";
}

/** Build a stable route/technique key from SkeletonSpec with zero per-page registration. */
export function resolveAutoSkeletonKey(spec?: SkeletonSpec): string | null {
  if (!spec) return null;
  if (spec.scope === "stage") return null;
  if (spec.page) return `page:${spec.page}`;
  if (spec.directionTab) return `dir:${spec.directionTab}`;
  if (spec.kind) {
    return spec.variant ? `kind:${spec.kind}:${spec.variant}` : `kind:${spec.kind}`;
  }
  return null;
}

function composeStorageSlot(key: string, bucket: ViewportBucket): string {
  return `${key}@${bucket}`;
}

function isValidBlueprint(candidate: unknown): candidate is AutoSkeletonBlueprint {
  if (!candidate || typeof candidate !== "object") return false;
  const bp = candidate as Partial<AutoSkeletonBlueprint>;
  if (bp.v !== BLUEPRINT_VERSION) return false;
  if (typeof bp.h !== "number" || !Number.isFinite(bp.h) || bp.h < 120 || bp.h > 1400) return false;
  if (typeof bp.sig !== "string" || !bp.sig) return false;
  if (!Array.isArray(bp.nodes) || bp.nodes.length < 3 || bp.nodes.length > 96) return false;
  return bp.nodes.every((node) =>
    node && typeof node === "object"
    && typeof node.x === "number" && typeof node.y === "number"
    && typeof node.w === "number" && typeof node.h === "number"
    && node.w > 0 && node.h > 0
    && VALID_KINDS.has(node.k),
  );
}

function isRuntimeExpired(bp: AutoSkeletonBlueprint, now = Date.now()): boolean {
  return typeof bp.ts === "number" && bp.ts > 0 && now - bp.ts > RUNTIME_TTL_MS;
}

function readRuntimeRegistry(): StoredRegistry {
  if (memoryRegistry) return memoryRegistry;
  if (typeof window === "undefined") return {};
  try {
    if (!legacyCleaned) {
      legacyCleaned = true;
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      memoryRegistry = {};
      return memoryRegistry;
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: StoredRegistry = {};
    const now = Date.now();
    if (parsed && typeof parsed === "object") {
      for (const [slot, bp] of Object.entries(parsed)) {
        if (isValidBlueprint(bp) && !isRuntimeExpired(bp, now)) {
          clean[slot] = bp;
        }
      }
    }
    memoryRegistry = clean;
    return clean;
  } catch {
    memoryRegistry = {};
    return memoryRegistry;
  }
}

function flushRuntimeRegistry(registry: StoredRegistry): void {
  memoryRegistry = registry;
  if (typeof window === "undefined") return;
  try {
    const entries = Object.entries(registry);
    if (entries.length > MAX_STORED_ENTRIES) {
      entries.sort((a, b) => (b[1].ts ?? 0) - (a[1].ts ?? 0));
      const trimmed: StoredRegistry = Object.fromEntries(entries.slice(0, MAX_STORED_ENTRIES));
      memoryRegistry = trimmed;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(registry));
  } catch {
    /* Ignore quota / private browsing errors cleanly */
  }
}

function resolveSlotWithFreshness(
  key: string,
  bucket: ViewportBucket,
  slot: string,
  now = Date.now(),
): ResolvedAutoSkeleton | null {
  const seed = isValidBlueprint(seedRegistry[slot]) ? seedRegistry[slot] : null;
  const registry = readRuntimeRegistry();
  const runtime = registry[slot];

  if (isValidBlueprint(runtime)) {
    const seedChanged = Boolean(seed && runtime.seedSig !== seed.sig);
    if (seedChanged || isRuntimeExpired(runtime, now)) {
      const next = { ...registry };
      delete next[slot];
      flushRuntimeRegistry(next);
    } else {
      return { key, bucket, source: "runtime", blueprint: runtime };
    }
  }

  if (seed) {
    return { key, bucket, source: "seed", blueprint: seed };
  }

  return null;
}

/** Save a newly captured blueprint only when layout geometry actually changed. */
export function saveRuntimeBlueprint(
  key: string,
  bucket: ViewportBucket,
  blueprint: AutoSkeletonBlueprint,
): boolean {
  if (!isValidBlueprint(blueprint)) return false;
  const registry = readRuntimeRegistry();
  const slot = composeStorageSlot(key, bucket);
  const seed = isValidBlueprint(seedRegistry[slot]) ? seedRegistry[slot] : null;
  const stamped: AutoSkeletonBlueprint = seed && !blueprint.seedSig
    ? { ...blueprint, seedSig: seed.sig }
    : blueprint;
  const existing = registry[slot];
  if (
    existing
    && existing.sig === stamped.sig
    && existing.seedSig === stamped.seedSig
    && Math.abs(existing.h - stamped.h) < 24
  ) {
    return false;
  }
  const next: StoredRegistry = { ...registry, [slot]: stamped };
  flushRuntimeRegistry(next);
  return true;
}

/** Look up freshest auto-learned blueprint: valid Runtime cache -> Bundled seed manifest -> null. */
export function loadAutoSkeletonBlueprint(
  spec?: SkeletonSpec,
  bucket: ViewportBucket = resolveViewportBucket(),
): ResolvedAutoSkeleton | null {
  const key = resolveAutoSkeletonKey(spec);
  if (!key) return null;

  const exact = resolveSlotWithFreshness(key, bucket, composeStorageSlot(key, bucket));
  if (exact) return exact;

  // Cross-bucket fallback: tablet gracefully reuses desktop blueprint when tablet slot is absent.
  if (bucket === "tablet") {
    return resolveSlotWithFreshness(key, bucket, composeStorageSlot(key, "desktop"));
  }

  return null;
}

/** Reset cached memory + localStorage registry (used in tests or manual cache reset). */
export function clearRuntimeBlueprints(): void {
  memoryRegistry = null;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    /* Ignore */
  }
}

/** Optional live QA/developer preview hook via `?skeletonPreview=blueprint|inplace`. */
export function readSkeletonPreviewMode(): SkeletonPreviewMode {
  if (typeof window === "undefined") return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const val = params.get("skeletonPreview");
    if (val === "blueprint" || val === "inplace") return val;
    const hashQuery = window.location.search.replace(/^\?/, "");
    if (hashQuery) {
      const hVal = new URLSearchParams(hashQuery).get("skeletonPreview");
      if (hVal === "blueprint" || hVal === "inplace") return hVal;
    }
  } catch {
    /* Ignore */
  }
  return null;
}
