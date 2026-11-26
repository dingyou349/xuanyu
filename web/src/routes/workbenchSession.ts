import { validateCalculation } from "../archive/types";
import type { Chart, ResultProvenance } from "../types";

export interface WorkbenchView {
  chart: Chart;
  provenance: ResultProvenance;
  profileKey?: string | null;
  /** Owner at the time an explicit, unsaved natal calculation was made. */
  temporaryOwnerKey?: string;
}

const VIEW_PREFIX = "horosa.workbench.view.v1.";
const VIEW_INDEX = "horosa.workbench.views.v1";
const DRAFT_KEY = "horosa.workbench.draft.v1";
const RELATIVE_RETURN_KEY = "horosa.workbench.relative-return.v1";
const MAX_VIEWS = 4;
const MAX_DRAFTS = 8;
const SOURCE_PREFIX = "horosa.workbench.source.v1.";

export type WorkbenchSource = "profile" | "temporary";
export function workbenchDraftIdentity(profile: string, source: WorkbenchSource): string {
  return source === "temporary" ? JSON.stringify([profile, "temporary"]) : profile;
}
export function loadWorkbenchSource(kind: string, profile: string): WorkbenchSource {
  try { return storage()?.getItem(SOURCE_PREFIX + JSON.stringify([kind, profile])) === "temporary" ? "temporary" : "profile"; }
  catch { return "profile"; }
}
export function saveWorkbenchSource(kind: string, profile: string, source: WorkbenchSource): void {
  try { storage()?.setItem(SOURCE_PREFIX + JSON.stringify([kind, profile]), source); } catch { /* input still works in memory */ }
}

function storage(): Storage | null {
  try { return typeof window === "undefined" ? null : window.sessionStorage; }
  catch { return null; }
}

function viewIndex(store: Storage): string[] {
  try {
    const parsed = JSON.parse(store.getItem(VIEW_INDEX) || "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch { return []; }
}

/** The result stays in this browser tab, while the history entry holds only its id. */
export function saveWorkbenchView(id: string, view: WorkbenchView): boolean {
  // Local records already have a durable, authoritative archive id.
  if (view.provenance.origin === "local") return true;
  const store = storage();
  if (!store) return false;
  try {
    const serialized = JSON.stringify(view);
    let ids = viewIndex(store).filter((item) => item !== id);
    // Storage can be unavailable or full. Evict only old workbench views;
    // unrelated application data must never be removed to make room.
    while (true) {
      try { store.setItem(VIEW_PREFIX + id, serialized); break; }
      catch {
        const oldest = ids.shift();
        if (!oldest) return false;
        store.removeItem(VIEW_PREFIX + oldest);
      }
    }
    ids.push(id);
    while (ids.length > MAX_VIEWS) store.removeItem(VIEW_PREFIX + ids.shift());
    store.setItem(VIEW_INDEX, JSON.stringify(ids));
    return true;
  } catch { return false; }
}

export function loadWorkbenchView(
  id: string,
  userId: string | undefined,
  generation: number,
): WorkbenchView | null {
  const store = storage();
  if (!store) return null;
  try {
    const view = JSON.parse(store.getItem(VIEW_PREFIX + id) || "null");
    if (!view || typeof view !== "object") return null;
    validateCalculation(view.chart);
    if (view.chart.calculationFormat === "pc-v1") return null;
    const source = view.provenance;
    // Older views have no identity. Never infer one from the current profile:
    // the direction controller must verify that its parameter seed belongs to it.
    const identity = typeof view.profileKey === "string" && view.profileKey ? { profileKey: view.profileKey } : {};
    if (source?.origin === "anonymous") {
      const temporary = typeof view.temporaryOwnerKey === "string" && view.temporaryOwnerKey
        ? { temporaryOwnerKey: view.temporaryOwnerKey } : {};
      return { chart: view.chart, ...identity, ...temporary, provenance: { origin: "anonymous" } };
    }
    if (source?.origin === "cloud" && typeof source.id === "string" && source.userId === userId && userId) {
      // Generation is a runtime counter and is deliberately rebound only after
      // the persisted account identity has been checked.
      return { chart: view.chart, ...identity, provenance: { origin: "cloud", id: source.id, userId, generation } };
    }
  } catch { /* Corrupt or obsolete session data is ignored. */ }
  return null;
}

export type RelativeReturnTarget = ({ localId: string } | { viewId: string }) & { pairIdentity?: string };

/** Remember the selected pair by reference; do not duplicate its chart data. */
export function saveRelativeReturnTarget(target: RelativeReturnTarget | null): void {
  try {
    const store = storage();
    if (target) store?.setItem(RELATIVE_RETURN_KEY, JSON.stringify(target));
    else store?.removeItem(RELATIVE_RETURN_KEY);
  } catch { /* In-memory navigation still works without session storage. */ }
}

export function loadRelativeReturnTarget(): RelativeReturnTarget | null {
  try {
    const target = JSON.parse(storage()?.getItem(RELATIVE_RETURN_KEY) || "null");
    const pairIdentity = typeof target?.pairIdentity === "string" && target.pairIdentity ? target.pairIdentity : undefined;
    if (typeof target?.localId === "string" && target.localId) return { localId: target.localId, pairIdentity };
    if (typeof target?.viewId === "string" && target.viewId) return { viewId: target.viewId, pairIdentity };
  } catch { /* Ignore unavailable or corrupt storage. */ }
  return null;
}

/** Find the most recent usable result of this kind in the current tab. */
export function loadLatestWorkbenchView(kind: string, userId: string | undefined, generation: number): { id: string; view: WorkbenchView } | null {
  const store = storage();
  if (!store) return null;
  try {
    for (const id of viewIndex(store).reverse()) {
      const view = loadWorkbenchView(id, userId, generation);
      if (view?.chart.kind === kind) return { id, view };
    }
  } catch { /* Unavailable storage leaves the normal input flow available. */ }
  return null;
}

/** Most recent readable session result, independent of the selected technique. */
export function loadMostRecentWorkbenchView(userId: string | undefined, generation: number): { id: string; view: WorkbenchView } | null {
  const store = storage();
  if (!store) return null;
  for (const id of viewIndex(store).reverse()) {
    const view = loadWorkbenchView(id, userId, generation);
    if (view) return { id, view };
  }
  return null;
}

/** A logout or account change invalidates cloud snapshots even during a remount. */
export function clearCloudWorkbenchViews(): void {
  const store = storage();
  if (!store) return;
  try {
    const keys = Array.from({ length: store.length }, (_, index) => store.key(index))
      .filter((key): key is string => Boolean(key?.startsWith(VIEW_PREFIX)));
    for (const key of keys) {
      try {
        const value = JSON.parse(store.getItem(key) || "null");
        if (!value || value.provenance?.origin !== "anonymous") store.removeItem(key);
      } catch { store.removeItem(key); }
    }
    store.setItem(VIEW_INDEX, JSON.stringify(viewIndex(store).filter((id) => store.getItem(VIEW_PREFIX + id))));
  } catch { /* Storage may be blocked; normal in-memory cleanup still applies. */ }
}

interface WorkbenchDraft { kind: string; profile: string; values: Record<string, string> }

function readDrafts(store: Storage): WorkbenchDraft[] {
  try {
    const saved = JSON.parse(store.getItem(DRAFT_KEY) || "null");
    // Version 1 held a single draft; retain it when the user starts a second one.
    const entries: unknown[] = Array.isArray(saved?.drafts) ? saved.drafts : saved ? [saved] : [];
    return entries.flatMap((entry) => {
      if (!entry || typeof entry !== "object") return [];
      const value = entry as Record<string, unknown>;
      if (typeof value.kind !== "string" || typeof value.profile !== "string" || !value.values ||
          typeof value.values !== "object" || Array.isArray(value.values)) return [];
      return [{ kind: value.kind, profile: value.profile,
        values: Object.fromEntries(Object.entries(value.values).filter((item): item is [string, string] => typeof item[1] === "string")) }];
    });
  } catch { return []; }
}

export function saveWorkbenchDraft(kind: string, profile: string, values: Record<string, string>): void {
  const store = storage();
  if (!store) return;
  try {
    const drafts = readDrafts(store).filter((item) => item.kind !== kind || item.profile !== profile);
    drafts.push({ kind, profile, values });
    if (drafts.length > MAX_DRAFTS) drafts.splice(0, drafts.length - MAX_DRAFTS);
    while (drafts.length) {
      try { store.setItem(DRAFT_KEY, JSON.stringify({ drafts })); return; }
      catch { if (drafts.length === 1) return; drafts.shift(); }
    }
  } catch { /* Input remains usable when session storage is unavailable. */ }
}

export function loadWorkbenchDraft(kind: string, profile: string): Record<string, string> {
  try {
    const store = storage();
    if (!store) return {};
    return readDrafts(store).find((item) => item.kind === kind && item.profile === profile)?.values ?? {};
  } catch { return {}; }
}

export function clearWorkbenchDraft(): void {
  try { storage()?.removeItem(DRAFT_KEY); } catch { /* unavailable storage */ }
}
