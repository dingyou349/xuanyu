import type { ModuleDefinition } from "../types";
import {
  TECHNIQUE_MENU,
  type TechniqueMenuItem,
  type TechniqueSubtab,
} from "./techniqueMenu";

export function requiresWorkbenchOptions(module: ModuleDefinition | undefined): boolean {
  return module?.optionFields.some(field => field.required && !field.hidden && field.default == null) ?? false;
}

export interface WorkbenchSelection {
  menu: TechniqueMenuItem;
  subtab?: TechniqueSubtab;
  /** Engine kind used for the calculation request. */
  kind: string;
  /** Label shown in the workbench header (subtab label when one is active). */
  label: string;
  /** Renderer variant passed down to the canonical family panel. */
  variant?: string;
}

/** First menu that claims this engine kind (the original 30-menu order is authoritative). */
export function menuForKind(kind: string): TechniqueMenuItem | undefined {
  const menuKind = kind === "nongli" ? "calendar" : kind;
  return TECHNIQUE_MENU.find(
    (item) => item.kind === menuKind || item.subtabs?.some((tab) => tab.kind === menuKind),
  );
}

export function menuById(menuId: string | null | undefined): TechniqueMenuItem | undefined {
  if (!menuId) return undefined;
  return TECHNIQUE_MENU.find((item) => item.id === menuId);
}

/** A raw engine kind can be the host of several tabs, or identify a single tab. */
export function techniqueLabelForKind(kind: string): string | undefined {
  return techniqueShortcutTarget(kind)?.label;
}

/** Resolve the saved shortcut through the same directory used by workbench routes. */
export function techniqueShortcutTarget(kind: string) {
  const menu = menuForKind(kind) ?? menuById(kind);
  if (!menu) return undefined;
  const matches = menu.subtabs?.filter((tab) => tab.kind === kind);
  const tab = matches?.length === 1 ? matches[0] : undefined;
  return { kind, menu, tab, label: tab?.label ?? menu.label };
}

/**
 * Resolve a menu/subtab pair into the canonical calculation kind and panel
 * variant. Tabs that share a host kind (the 12 auxiliary charts or the six
 * relative modes) stay on one calculation request and select a variant inside
 * the family panel instead of asking the core for an unknown kind.
 */
export function resolveWorkbench(
  menuId: string | null | undefined,
  subtabId: string | null | undefined,
  fallbackKind?: string | null,
): WorkbenchSelection | undefined {
  const menu = menuById(menuId) ?? (fallbackKind ? menuForKind(fallbackKind) : undefined);
  if (!menu) return undefined;
  const subtab = subtabId
    ? menu.subtabs?.find((tab) => tab.id === subtabId)
    : undefined;
  if (subtab?.page) {
    return { menu, subtab, kind: subtab.kind ?? menu.kind ?? "", label: subtab.label };
  }
  const kind = subtab?.kind ?? menu.kind ?? fallbackKind ?? "";
  return {
    menu,
    subtab,
    kind,
    label: subtab?.label ?? menu.label,
    variant: subtab?.variant,
  };
}

/**
 * Tabs to show for a workbench; parent-only menus (占星, 星运, 八字…) return an
 * empty list. Row order follows the reference workbench via TECHNIQUE_MENU.
 */
export function workbenchTabs(menu: TechniqueMenuItem | undefined): TechniqueSubtab[] {
  return menu?.subtabs ?? [];
}

/**
 * Which sub-tab is active for a workbench. Resolution order:
 *   1. an explicit sub-tab carried by the route (the subtab hash parameter)
 *   2. the tab that claims the current engine kind (deep link / saved chart /
 *      picker): entering cntradition with kind=auxiliary-gong12 must highlight
 *      the second tab, not silently mark the first one
 *   3. the last sub-tab the user worked in for this menu (subTabMemory)
 *   4. the first declared tab
 * Step 2 only applies when exactly one tab claims the kind, so shared host
 * kinds (germany/synastry, 12 and 6 tabs) never pick an arbitrary tab.
 */
export function activeSubtabFor(
  menu: TechniqueMenuItem | undefined,
  options: { tabId?: string | null; kind?: string | null; remembered?: string | null } = {},
): TechniqueSubtab | undefined {
  const tabs = workbenchTabs(menu);
  if (!tabs.length) return undefined;
  const { tabId, kind, remembered } = options;
  const byId = tabId ? tabs.find((tab) => tab.id === tabId) : undefined;
  if (byId) return byId;
  const kindTabs = kind ? tabs.filter((tab) => tab.kind === kind) : [];
  if (kindTabs.length === 1) return kindTabs[0];
  const byMemory = remembered ? tabs.find((tab) => tab.id === remembered) : undefined;
  if (byMemory) return byMemory;
  return tabs[0];
}

/**
 * Where a sub-tab click lands. Every remaining sub-tab is either a routed page or
 * a variant of the host kind — 星运 is no longer a sub-mode of 占星 (it is its own
 * top-level module), so there is no longer a direction special case here.
 */
export function subtabTarget(
  menu: TechniqueMenuItem,
  subtab: TechniqueSubtab,
): { kind?: string; page?: string } {
  if (subtab.page) return { page: subtab.page };
  return { kind: subtab.kind ?? menu.kind };
}
