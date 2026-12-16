import { techniquePlainGuide } from "../../design/techniqueDirectory";
import {
  TECHNIQUE_MENU,
  matchesTechniqueSubtab,
  matchingTechniqueViews,
  type QuantifiedView,
  type TechniqueMenuItem,
  type TechniqueSubtab,
} from "../../design/techniqueMenu";
import { techniqueShortcutTarget } from "../../design/workbench";

export interface TechniqueSearchHit {
  menu: TechniqueMenuItem;
  tab?: TechniqueSubtab;
  view?: QuantifiedView;
  viewLabel?: string;
}

export interface TechniqueSubtabGroup {
  group: string;
  tabs: TechniqueSubtab[];
}

export interface InlineSubtabsResult {
  visible: TechniqueSubtab[];
  hiddenCount: number;
  total: number;
}

/** Max inline capsules on a Launchpad card before collapsing behind "+N 全部". */
export const LAUNCHPAD_INLINE_LIMIT = 4;
/** Families at or below this count display every subtab directly inline. */
export const LAUNCHPAD_DIRECT_ALL_MAX = 5;

/** Curated top-4 flagship inline subtabs for large families (>= 6 subtabs). */
const FEATURED_INLINE_SUBTABS: Readonly<Record<string, readonly string[]>> = {
  auxchart: ["germanytech", "hellenastro", "harmonic", "draconic"],
  relativechart: ["Comp", "Composite", "TimeSpace", "Score"],
  shusuan: ["shaozi", "tieban", "heluo", "zhengchuan"],
  cnyibu: ["jinkou", "xiaoliuren", "huangji", "lingqi"],
  zeri: ["tianxing", "huanglizeri", "qimenzeri", "bazizeri"],
};

export function shortcutKeyForMenu(menu: TechniqueMenuItem): string {
  if (menu.kind && techniqueShortcutTarget(menu.kind)?.menu.id === menu.id) {
    return menu.kind;
  }
  return menu.id;
}

export function menuPlainSummary(menu: TechniqueMenuItem): string | undefined {
  return techniquePlainGuide(menu.id)?.summary;
}

export function subtabPreviewTooltip(menu: TechniqueMenuItem): string {
  const tabs = menu.subtabs ?? [];
  if (!tabs.length) return menuPlainSummary(menu) ?? menu.entryHint ?? menu.label;
  const preview = tabs.slice(0, 4).map((tab) => tab.label).join(" · ");
  return tabs.length > 4 ? `${preview} 等 ${tabs.length} 项` : preview;
}

/**
 * Group a family's subtabs by `subGroup` while preserving canonical order.
 */
export function groupTechniqueSubtabs(tabs: readonly TechniqueSubtab[]): TechniqueSubtabGroup[] {
  if (!tabs.length) return [];
  const groups: TechniqueSubtabGroup[] = [];
  const indexByName = new Map<string, number>();
  for (const tab of tabs) {
    const name = tab.subGroup || "全部子技法";
    const existingIdx = indexByName.get(name);
    if (existingIdx !== undefined) {
      groups[existingIdx].tabs.push(tab);
    } else {
      indexByName.set(name, groups.length);
      groups.push({ group: name, tabs: [tab] });
    }
  }
  return groups;
}

/**
 * Pick inline featured subtabs for a Launchpad card.
 * - Families with <= 5 subtabs show all of them directly (zero secondary click).
 * - Larger families show up to 4 pills, guaranteeing the active subtab is visible.
 */
export function pickInlineSubtabs(
  menu: TechniqueMenuItem,
  currentSubtabId?: string,
  limit = LAUNCHPAD_INLINE_LIMIT,
): InlineSubtabsResult {
  const tabs = menu.subtabs ?? [];
  const total = tabs.length;
  if (total === 0) return { visible: [], hiddenCount: 0, total: 0 };
  if (total <= LAUNCHPAD_DIRECT_ALL_MAX) {
    return { visible: [...tabs], hiddenCount: 0, total };
  }

  const featuredIds = FEATURED_INLINE_SUBTABS[menu.id];
  const visible = featuredIds
    ? featuredIds
        .map((id) => tabs.find((tab) => tab.id === id))
        .filter((tab): tab is TechniqueSubtab => Boolean(tab))
        .slice(0, limit)
    : tabs.slice(0, limit);
  if (visible.length < limit) {
    for (const tab of tabs) {
      if (visible.length >= limit) break;
      if (!visible.some((item) => item.id === tab.id)) visible.push(tab);
    }
  }
  if (currentSubtabId) {
    const activeTab = tabs.find((tab) => tab.id === currentSubtabId);
    if (activeTab && !visible.some((tab) => tab.id === currentSubtabId)) {
      visible[visible.length - 1] = activeTab;
    }
  }
  return {
    visible,
    hiddenCount: Math.max(0, total - visible.length),
    total,
  };
}

/**
 * Unified ranked search across all 29 technique menus, 66 subtabs, QuantifiedView
 * sub-views, aliases, and everyday plain-Chinese guide keywords.
 */
export function searchTechniqueTargets(rawQuery: string): TechniqueSearchHit[] {
  const needle = rawQuery.trim().toLowerCase();
  if (!needle) return [];

  const targets = TECHNIQUE_MENU.flatMap<TechniqueSearchHit>((menu) => {
    const matches: TechniqueSearchHit[] = [];
    for (const tab of menu.subtabs ?? []) {
      const views = matchingTechniqueViews(tab, needle);
      if (views.length) {
        for (const view of views) {
          matches.push({ menu, tab, view: view.id, viewLabel: view.label });
        }
      } else if (matchesTechniqueSubtab(tab, needle)) {
        matches.push({ menu, tab });
      }
    }

    const guide = techniquePlainGuide(menu.id);
    const labelHit = menu.label.toLowerCase().includes(needle);
    const metaHit =
      !matches.length &&
      Boolean(
        menu.keywords?.toLowerCase().includes(needle) ||
          guide?.summary.toLowerCase().includes(needle) ||
          guide?.dailyKeywords.toLowerCase().includes(needle),
      );
    if (labelHit || metaHit) {
      matches.push({ menu });
    }
    return matches;
  });

  const rank = ({ menu, tab, viewLabel }: TechniqueSearchHit): number => {
    const title = (viewLabel ?? tab?.label ?? menu.label).toLowerCase();
    if (title === needle) return 3;
    if (title.startsWith(needle)) return 2;
    if (title.includes(needle)) return 1;
    return 0;
  };

  return targets.sort((a, b) => rank(b) - rank(a));
}

export type SpatialDirection = "up" | "down" | "left" | "right";

/**
 * Geometry-based 2D spatial focus candidate selector following Modern Web Guidance
 * `spatial-navigation`: edge-based direction filter, perpendicular overlap priority,
 * weighted fallback, returning null at boundaries so native viewport scrolling survives.
 */
export function findSpatialCandidate(
  current: HTMLElement,
  candidates: readonly HTMLElement[],
  direction: SpatialDirection,
): HTMLElement | null {
  const origin = current.getBoundingClientRect();
  if (origin.width === 0 && origin.height === 0) return null;

  const originCx = origin.left + origin.width / 2;
  const originCy = origin.top + origin.height / 2;
  const tolerance = 4;

  let bestAligned: { el: HTMLElement; gap: number; perp: number } | null = null;
  let bestFallback: { el: HTMLElement; score: number } | null = null;

  for (const candidate of candidates) {
    if (candidate === current) continue;
    const rect = candidate.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;

    let gap = -1;
    let overlaps = false;
    let perp = 0;

    if (direction === "right") {
      if (rect.left < origin.right - tolerance) continue;
      gap = Math.max(0, rect.left - origin.right);
      overlaps = rect.bottom > origin.top + tolerance && rect.top < origin.bottom - tolerance;
      perp = Math.abs(rect.top + rect.height / 2 - originCy);
    } else if (direction === "left") {
      if (rect.right > origin.left + tolerance) continue;
      gap = Math.max(0, origin.left - rect.right);
      overlaps = rect.bottom > origin.top + tolerance && rect.top < origin.bottom - tolerance;
      perp = Math.abs(rect.top + rect.height / 2 - originCy);
    } else if (direction === "down") {
      if (rect.top < origin.bottom - tolerance) continue;
      gap = Math.max(0, rect.top - origin.bottom);
      overlaps = rect.right > origin.left + tolerance && rect.left < origin.right - tolerance;
      perp = Math.abs(rect.left + rect.width / 2 - originCx);
    } else {
      if (rect.bottom > origin.top + tolerance) continue;
      gap = Math.max(0, origin.top - rect.bottom);
      overlaps = rect.right > origin.left + tolerance && rect.left < origin.right - tolerance;
      perp = Math.abs(rect.left + rect.width / 2 - originCx);
    }

    if (overlaps) {
      if (
        !bestAligned ||
        gap < bestAligned.gap - 2 ||
        (Math.abs(gap - bestAligned.gap) <= 2 && perp < bestAligned.perp)
      ) {
        bestAligned = { el: candidate, gap, perp };
      }
    } else {
      const score = gap + 2.5 * perp;
      if (!bestFallback || score < bestFallback.score) {
        bestFallback = { el: candidate, score };
      }
    }
  }

  return bestAligned?.el ?? bestFallback?.el ?? null;
}
