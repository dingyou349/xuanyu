import { menuById } from "../design/workbench";

interface TechniqueVisit {
  menuId: string;
  subtabId?: string;
}

const STORAGE_KEY = "xuanyu.technique.recent.v1";
const MAX_VISITS = 4;

function sameVisit(a: TechniqueVisit, b: TechniqueVisit) {
  return a.menuId === b.menuId && a.subtabId === b.subtabId;
}

/** Store only catalogue destinations. A visit carries no case data or account identifier. */
export function loadRecentTechniqueVisits(): TechniqueVisit[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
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
      if (visits.length === MAX_VISITS) break;
    }
    return visits;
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
  } catch { /* History is optional when browser storage is unavailable. */ }
}
