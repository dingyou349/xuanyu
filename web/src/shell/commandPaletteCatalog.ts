import type { IconName } from "../design/icons";
import {
  MENU_GROUP_META,
  TECHNIQUE_MENU,
  matchesTechniqueSubtab,
  matchingTechniqueViews,
  techniqueSubtabSearchLabel,
  type QuantifiedView,
} from "../design/techniqueMenu";
import { menuById, techniqueShortcutTarget } from "../design/workbench";
import { matchesUserQuery } from "../locale/scriptMode.js";
import { haptic } from "../mobile/mobileHaptics";
import type { UserProfile } from "../profile/profileManager";
import { searchCoreTerms, type CoreTermEntry } from "../../../shared/glossary/coreTerms";
import type { AppearanceMode } from "./PrecisionTopRail";
import {
  FLAGSHIP_TECHNIQUES,
  SCOPE_OPTIONS,
  SPATIAL_PAGES,
  buildQuickActionItems,
} from "./commandPaletteQuickActions";

export { FLAGSHIP_TECHNIQUES, SCOPE_OPTIONS, SPATIAL_PAGES };

export interface RecentTechniqueVisit {
  menuId: string;
  subtabId?: string;
}

export type CommandCategory = "all" | "technique" | "profile" | "page" | "action" | "glossary";

export interface PaletteItem {
  id: string;
  category: Exclude<CommandCategory, "all">;
  section: string;
  title: string;
  subtitle: string;
  icon: IconName;
  badge?: string;
  badgeActive?: boolean;
  telemetry?: string;
  searchText: string;
  scoreBoost?: number;
  glossaryEntry?: CoreTermEntry;
  pinMeta?: { key: string; menuId: string; pinned: boolean };
  run: () => void;
}

export interface LingShuCommandPaletteProps {
  open: boolean;
  onClose: () => void;
  activeProfileId?: string;
  currentPage?: string;
  currentMenuId?: string;
  currentSubtabId?: string;
  showChineseMeta?: boolean;
  shortcuts?: readonly string[];
  onToggleShortcut?: (shortcutKey: string, menuId: string) => void;
  activeAppearance?: AppearanceMode;
  onSelectTechnique: (kind: string, menuId?: string, subtabId?: string, view?: QuantifiedView) => void;
  onOpenTarget?: (menuId: string, subtabId?: string, view?: QuantifiedView) => void;
  onSelectProfile: (profile: UserProfile) => void;
  onNavigatePage: (page: string) => void;
  onSelectAppearance: (mode: AppearanceMode) => void;
  onQuickCastQimen: () => void;
  onOpenTools: () => void;
  onNewChart: () => void;
  onOpenTechniquePicker?: () => void;
}

function subsequenceMatch(text: string, needle: string): boolean {
  if (!needle) return true;
  const hay = text.toLowerCase();
  const q = needle.toLowerCase();
  if (hay.includes(q)) return true;
  let qi = 0;
  for (let i = 0; i < hay.length && qi < q.length; i++) {
    if (hay[i] === q[qi]) qi++;
  }
  return qi === q.length;
}

export function matchesCommand(item: PaletteItem, query: string): number {
  const needle = query.trim().normalize("NFKC");
  if (!needle) return 1;
  const lower = needle.toLowerCase();
  const titleLower = item.title.toLowerCase();
  if (titleLower === lower) return 120 + (item.scoreBoost ?? 0);
  if (titleLower.startsWith(lower)) return 100 + (item.scoreBoost ?? 0);
  if (matchesUserQuery(item.title, needle)) return 85 + (item.scoreBoost ?? 0);
  if (matchesUserQuery(item.searchText, needle)) return 65 + (item.scoreBoost ?? 0);
  if (needle.length >= 2 && subsequenceMatch(`${item.title} ${item.searchText}`, lower)) {
    return 35 + (item.scoreBoost ?? 0);
  }
  return 0;
}

export interface BuildPaletteCatalogParams {
  profiles: UserProfile[];
  activeProfileId?: string;
  currentPage?: string;
  currentMenuId?: string;
  currentSubtabId?: string;
  showChineseMeta: boolean;
  shortcuts: readonly string[];
  onToggleShortcut?: (shortcutKey: string, menuId: string) => void;
  activeAppearance?: AppearanceMode;
  query: string;
  commandShortcutLabel: string;
  isApplePlatform: boolean;
  defaultViewMode: "plain" | "pro";
  setDefaultViewModeAll: (mode: "plain" | "pro") => void;
  setPinnedTerm: (updater: (prev: CoreTermEntry | null) => CoreTermEntry | null) => void;
  execute: (fn: () => void) => void;
  launchTechnique: (menuId: string, subtabId?: string, kind?: string, page?: string, view?: QuantifiedView) => void;
  onSelectProfile: (profile: UserProfile) => void;
  onNavigatePage: (page: string) => void;
  onSelectAppearance: (mode: AppearanceMode) => void;
  onQuickCastQimen: () => void;
  onOpenTools: () => void;
  onNewChart: () => void;
  onOpenTechniquePicker?: () => void;
}

export function buildPaletteCatalog(params: BuildPaletteCatalogParams): PaletteItem[] {
  const {
    profiles,
    activeProfileId,
    currentPage,
    currentMenuId,
    currentSubtabId,
    showChineseMeta,
    shortcuts,
    onToggleShortcut,
    activeAppearance,
    query,
    commandShortcutLabel,
    isApplePlatform,
    defaultViewMode,
    setDefaultViewModeAll,
    setPinnedTerm,
    execute,
    launchTechnique,
    onSelectProfile,
    onNavigatePage,
    onSelectAppearance,
    onQuickCastQimen,
    onOpenTools,
    onNewChart,
    onOpenTechniquePicker,
  } = params;

  const items: PaletteItem[] = [];
  const needle = query.trim();

  for (const profile of profiles) {
    const isCurrent = profile.id === activeProfileId;
    const genderLabel = profile.gender === "female" ? "坤造" : "乾造";
    const telemetry = `${profile.date} ${profile.time.slice(0, 5)}`;
    items.push({
      id: `profile:${profile.id}`,
      category: "profile",
      section: "生辰档案 · 一键切换",
      title: profile.name,
      subtitle: [showChineseMeta ? genderLabel : "", profile.cityName || "默认坐标", profile.category].filter(Boolean).join(" · "),
      icon: "user",
      badge: isCurrent ? "当前档案" : "切换",
      badgeActive: isCurrent,
      telemetry,
      searchText: `${profile.name} ${profile.cityName ?? ""} ${profile.date} ${profile.category ?? ""} ${profile.notes ?? ""} ${showChineseMeta ? genderLabel : ""} 档案 profile`,
      scoreBoost: isCurrent ? 2 : 6,
      run: () => execute(() => onSelectProfile(profile)),
    });
  }

  for (const entry of SPATIAL_PAGES) {
    const isCurrent = currentPage === entry.page;
    items.push({
      id: `page:${entry.page}`,
      category: "page",
      section: "空间页面",
      title: entry.title,
      subtitle: entry.subtitle,
      icon: entry.icon,
      badge: isCurrent ? "当前" : "页面",
      badgeActive: isCurrent,
      searchText: `${entry.title} ${entry.subtitle} ${entry.keywords}`,
      scoreBoost: 4,
      run: () => execute(() => onNavigatePage(entry.page)),
    });
  }

  items.push(
    ...buildQuickActionItems({
      commandShortcutLabel,
      isApplePlatform,
      activeAppearance,
      defaultViewMode,
      setDefaultViewModeAll,
      execute,
      onNavigatePage,
      onSelectAppearance,
      onQuickCastQimen,
      onOpenTools,
      onNewChart,
      onOpenTechniquePicker,
    }),
  );

  const termNeedle = needle.replace(/^[?？]+/, "").trim();
  for (const entry of searchCoreTerms(termNeedle, 12)) {
    items.push({
      id: `glossary:${entry.id}`,
      category: "glossary",
      section: "术语白话释义",
      title: entry.term,
      subtitle: `${entry.categoryLabel} · ${entry.plainSummary}`,
      icon: "book",
      badge: entry.categoryLabel,
      searchText: `${entry.term} ${entry.aliases.join(" ")} ${entry.categoryLabel} ${entry.plainSummary}`,
      scoreBoost: /^\s*[?？]/.test(needle) ? 40 : 6,
      glossaryEntry: entry,
      run: () => {
        haptic("selection");
        setPinnedTerm((prev) => (prev?.id === entry.id ? null : entry));
      },
    });
  }

  for (const menu of TECHNIQUE_MENU) {
    const groupMeta = MENU_GROUP_META[menu.group];
    const isCurrentMenu = currentPage === "chart" && currentMenuId === menu.id && !menu.subtabs?.length;
    items.push({
      id: `tech:${menu.id}`,
      category: "technique",
      section: `技法 · ${menu.group}（${groupMeta.tagline}）`,
      title: menu.label,
      subtitle: menu.subtabs?.length
        ? `${menu.group} · 含 ${menu.subtabs.length} 项子技法`
        : menu.entryHint ?? `${menu.group} · ${groupMeta.tagline}`,
      icon: menu.icon,
      badge: isCurrentMenu ? "当前" : menu.group,
      badgeActive: isCurrentMenu,
      searchText: `${menu.label} ${menu.keywords ?? ""} ${menu.group} ${groupMeta.tagline} ${menu.id} ${menu.kind ?? ""}`,
      scoreBoost: 5,
      pinMeta: onToggleShortcut ? { key: menu.id, menuId: menu.id, pinned: shortcuts.includes(menu.id) } : undefined,
      run: () => execute(() => launchTechnique(menu.id, undefined, menu.kind, menu.page)),
    });

    if (menu.subtabs?.length) {
      for (const tab of menu.subtabs) {
        const isCurrentTab = currentPage === "chart" && currentMenuId === menu.id && currentSubtabId === tab.id;
        const displayLabel = needle ? techniqueSubtabSearchLabel(tab, needle) : tab.label;
        items.push({
          id: `tech:${menu.id}/${tab.id}`,
          category: "technique",
          section: `技法 · ${menu.group}（${groupMeta.tagline}）`,
          title: displayLabel,
          subtitle: `${menu.group} / ${menu.label}${tab.searchHint ? ` · ${tab.searchHint}` : ""}`,
          icon: menu.icon,
          badge: isCurrentTab ? "当前" : menu.label,
          badgeActive: isCurrentTab,
          searchText: `${tab.label} ${tab.searchAliases ?? ""} ${menu.label} ${menu.group} ${tab.id} ${tab.kind ?? ""}`,
          scoreBoost: matchesTechniqueSubtab(tab, needle) ? 10 : 2,
          run: () => execute(() => launchTechnique(menu.id, tab.id, tab.kind ?? menu.kind, tab.page)),
        });

        if (needle && tab.views) {
          for (const view of matchingTechniqueViews(tab, needle)) {
            items.push({
              id: `tech:${menu.id}/${tab.id}/${view.id}`,
              category: "technique",
              section: `技法 · ${menu.group}（${groupMeta.tagline}）`,
              title: view.label,
              subtitle: `${menu.label} / ${tab.label}`,
              icon: menu.icon,
              badge: tab.label,
              searchText: `${view.label} ${view.searchAliases}`,
              scoreBoost: 14,
              run: () => execute(() => launchTechnique(menu.id, tab.id, tab.kind ?? menu.kind, undefined, view.id)),
            });
          }
        }
      }
    }
  }

  return items;
}

export function buildEmptyViewItems(params: {
  scope: CommandCategory;
  catalog: PaletteItem[];
  recentVisits: RecentTechniqueVisit[];
  shortcuts: readonly string[];
  onToggleShortcut?: (shortcutKey: string, menuId: string) => void;
  execute: (fn: () => void) => void;
  launchTechnique: (menuId: string, subtabId?: string, kind?: string, page?: string, view?: QuantifiedView) => void;
}): PaletteItem[] {
  const { scope, catalog, recentVisits, shortcuts, onToggleShortcut, execute, launchTechnique } = params;
  if (scope !== "all") {
    return catalog.filter((item) => item.category === scope);
  }
  const pinnedAndRecent: PaletteItem[] = [];
  const seenIds = new Set<string>();
  for (const visit of recentVisits) {
    const menu = menuById(visit.menuId);
    if (!menu) continue;
    const tab = visit.subtabId ? menu.subtabs?.find((t) => t.id === visit.subtabId) : undefined;
    const itemId = `recent:${menu.id}/${tab?.id ?? ""}`;
    if (seenIds.has(itemId)) continue;
    seenIds.add(itemId);
    pinnedAndRecent.push({
      id: itemId,
      category: "technique",
      section: "最近与常用",
      title: tab ? `${menu.label} · ${tab.label}` : menu.label,
      subtitle: `最近研习 · ${MENU_GROUP_META[menu.group].tagline}`,
      icon: menu.icon,
      badge: "最近",
      searchText: "",
      run: () => execute(() => launchTechnique(menu.id, tab?.id, tab?.kind ?? menu.kind, tab?.page ?? menu.page)),
    });
  }
  for (const key of shortcuts) {
    if (pinnedAndRecent.length >= 6) break;
    const target = techniqueShortcutTarget(key);
    if (!target) continue;
    const dupKey = `recent:${target.menu.id}/${target.tab?.id ?? ""}`;
    if (seenIds.has(dupKey)) continue;
    seenIds.add(dupKey);
    pinnedAndRecent.push({
      id: `pinned:${target.menu.id}/${target.tab?.id ?? ""}`,
      category: "technique",
      section: "最近与常用",
      title: target.label,
      subtitle: `常用固定 · ${target.menu.group}`,
      icon: target.menu.icon,
      badge: "常用",
      searchText: "",
      pinMeta: onToggleShortcut ? { key, menuId: target.menu.id, pinned: true } : undefined,
      run: () =>
        execute(() =>
          launchTechnique(target.menu.id, target.tab?.id, target.tab?.kind ?? target.menu.kind, target.tab?.page ?? target.menu.page),
        ),
    });
  }
  const flagshipItems: PaletteItem[] = FLAGSHIP_TECHNIQUES.map((tech) => ({
    id: `flagship:${tech.menuId}`,
    category: "technique",
    section: "主力技法直达",
    title: tech.title,
    subtitle: tech.subtitle,
    icon: tech.icon,
    badge: "主力",
    searchText: `${tech.title} ${tech.subtitle}`,
    pinMeta: onToggleShortcut ? { key: tech.menuId, menuId: tech.menuId, pinned: shortcuts.includes(tech.menuId) } : undefined,
    run: () => execute(() => launchTechnique(tech.menuId, undefined, tech.kind)),
  }));
  const profileItems = catalog.filter((item) => item.category === "profile").slice(0, 4);
  const actionItems = catalog.filter((item) => item.category === "action");
  const pageItems = catalog.filter((item) => item.category === "page");
  return [...pinnedAndRecent, ...flagshipItems, ...profileItems, ...actionItems, ...pageItems];
}
