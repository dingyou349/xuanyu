import { menuById } from "../design/workbench";

export interface TechniqueVisit {
  menuId: string;
  subtabId?: string;
}

export interface QuickAccessTechniqueItem extends TechniqueVisit {
  label: string;
  pinned: boolean;
  source: "pinned" | "recent" | "starter";
}

const STORAGE_KEY = "xuanyu.technique.recent.v1";
const PINNED_STORAGE_KEY = "xuanyu.technique.pinned.v1";
export const PINNED_TECHNIQUES_EVENT = "xuanyu:pinned-techniques-changed";
const MAX_VISITS = 4;
const MAX_PINNED = 4;

const STARTER_TECHNIQUES: readonly TechniqueVisit[] = [
  { menuId: "bazi" },
  { menuId: "ziwei" },
  { menuId: "astrochart" },
  { menuId: "tarot" },
];

function sameVisit(a: TechniqueVisit, b: TechniqueVisit) {
  return a.menuId === b.menuId && a.subtabId === b.subtabId;
}

function parseVisitList(raw: string | null, limit: number): TechniqueVisit[] {
  try {
    const saved: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(saved)) return [];
    const visits: TechniqueVisit[] = [];
    for (const entry of saved) {
      if (typeof entry?.menuId !== "string") continue;
      const menu = menuById(entry.menuId);
      if (!menu) continue;
      const subtabId: unknown = entry.subtabId;
      if (subtabId !== undefined && !menu.subtabs?.some(tab => tab.id === subtabId)) continue;
      const visit = typeof subtabId === "string" ? { menuId: menu.id, subtabId } : { menuId: menu.id };
      if (visits.some(previous => sameVisit(previous, visit))) continue;
      visits.push(visit);
      if (visits.length === limit) break;
    }
    return visits;
  } catch {
    return [];
  }
}

/** Store only catalogue destinations. A visit carries no case data or account identifier. */
export function loadRecentTechniqueVisits(): TechniqueVisit[] {
  if (typeof window === "undefined") return [];
  try {
    return parseVisitList(window.localStorage.getItem(STORAGE_KEY), MAX_VISITS);
  } catch {
    return [];
  }
}

export function recordTechniqueVisit(menuId: string, subtabId?: string) {
  const visit = { menuId, subtabId };
  const previous = loadRecentTechniqueVisits();
  if (previous[0] && sameVisit(previous[0], visit)) return;
  const visits = [visit, ...previous.filter(entry => !sameVisit(entry, visit))].slice(0, MAX_VISITS);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(visits));
    window.dispatchEvent(new CustomEvent(PINNED_TECHNIQUES_EVENT));
  } catch { /* History is optional when browser storage is unavailable. */ }
}

export function loadPinnedTechniques(): TechniqueVisit[] {
  if (typeof window === "undefined") return [];
  try {
    return parseVisitList(window.localStorage.getItem(PINNED_STORAGE_KEY), MAX_PINNED);
  } catch {
    return [];
  }
}

export function isTechniquePinned(menuId: string, subtabId?: string): boolean {
  const target: TechniqueVisit = subtabId ? { menuId, subtabId } : { menuId };
  return loadPinnedTechniques().some((item) => sameVisit(item, target));
}

export function togglePinnedTechnique(menuId: string, subtabId?: string): boolean {
  const menu = menuById(menuId);
  if (!menu) return false;
  const target: TechniqueVisit = subtabId ? { menuId: menu.id, subtabId } : { menuId: menu.id };
  const prev = loadPinnedTechniques();
  const exists = prev.some((item) => sameVisit(item, target));
  const next = exists
    ? prev.filter((item) => !sameVisit(item, target))
    : [target, ...prev].slice(0, MAX_PINNED);
  try {
    window.localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(PINNED_TECHNIQUES_EVENT));
  } catch {
    /* ignore storage errors */
  }
  return !exists;
}

export function getQuickAccessTechniques(limit = 4): QuickAccessTechniqueItem[] {
  const pinned = loadPinnedTechniques();
  const recent = loadRecentTechniqueVisits();
  const items: QuickAccessTechniqueItem[] = [];

  const pushIfUnique = (visit: TechniqueVisit, source: QuickAccessTechniqueItem["source"]) => {
    if (items.length >= limit) return;
    if (items.some((existing) => sameVisit(existing, visit))) return;
    const menu = menuById(visit.menuId);
    if (!menu) return;
    const subLabel = visit.subtabId
      ? menu.subtabs?.find((tab) => tab.id === visit.subtabId)?.label
      : undefined;
    items.push({
      ...visit,
      label: subLabel ? `${menu.label} · ${subLabel}` : menu.label,
      pinned: source === "pinned",
      source,
    });
  };

  pinned.forEach((v) => pushIfUnique(v, "pinned"));
  recent.forEach((v) => pushIfUnique(v, "recent"));
  STARTER_TECHNIQUES.forEach((v) => pushIfUnique(v, "starter"));
  return items;
}
