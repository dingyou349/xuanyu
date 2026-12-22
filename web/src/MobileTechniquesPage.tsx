import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LiquidTabIndicator } from "@/components/ui/liquid-tab-indicator";
import { useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type Ref } from "react";
import "./components/technique-switcher/technique-switcher-shared.css";
import "./components/technique-switcher/technique-switcher-sheet.css";
import { RESPONSIVE_QUERIES } from "./design/breakpoints";
import { Icon } from "./design/icons";
import { preferredScrollBehavior } from "./design/motion";
import { TECHNIQUE_DIRECTORY_GROUPS, techniqueDirectory, type TechniqueDirectoryEntry } from "./design/techniqueDirectory";
import { matchesTechniqueSubtab, matchingTechniqueViews } from "./design/techniqueMenu";
import { activeSubtabFor, menuForKind } from "./design/workbench";
import { useMediaQuery } from "./hooks/useMediaQuery";
import { matchesUserQuery, scriptTextEquals } from "./locale/scriptMode.js";
import { haptic } from "./mobile/mobileHaptics";
import { TechniqueDirectoryCard, type SelectDirectoryTarget } from "./pages/technique/TechniqueDirectoryCard";
import { useCatalogueSearchMotion } from "./pages/technique/useCatalogueSearchMotion";
import { WANXIANG_SCENE_FILTERS } from "./pages/technique/wanxiangPlainGuide";
import { isTechniquePinned, PINNED_TECHNIQUES_EVENT, togglePinnedTechnique } from "./routes/recentTechniques";
import { getShellScrollContainer, scrollShellTo, subscribeShellScroll } from "./shell/shellScroll";
import type { ModuleDefinition } from "./types";
import "./mobile-techniques-page.css";

const DIRECTORY_LOCATIONS = [
  { id: "all", label: "全部", icon: "grid" },
  ...TECHNIQUE_DIRECTORY_GROUPS,
] as const;

type DirectoryChapter = (typeof TECHNIQUE_DIRECTORY_GROUPS)[number]["id"];
type DirectoryLocation = "all" | DirectoryChapter;

export interface TechniqueLibraryHandle {
  browse: (menuId?: string) => void;
}

/** 万象是桌面和手机共同的技法库：默认平铺全部 29 门术数，支持单搜索框与分类/场景严格筛选。 */
export function MobileTechniquesPage({
  modules,
  kind,
  menuId = menuForKind(kind)?.id,
  subtabId,
  onSelectTechnique,
  onSelectTarget,
  theme: _theme = "ink",
  externalQuery,
  onExternalQueryClear,
  ref,
}: {
  modules: ModuleDefinition[];
  kind: string;
  menuId?: string;
  subtabId?: string;
  onSelectTechnique: (kind: string) => void;
  onSelectTarget: SelectDirectoryTarget;
  theme?: string;
  externalQuery?: string;
  onExternalQueryClear?: () => void;
  ref?: Ref<TechniqueLibraryHandle>;
}) {
  const [activeGroup, setActiveGroup] = useState<DirectoryLocation>("all");
  const [searchQuery, setSearchQuery] = useState(externalQuery ?? "");
  const [activeScene, setActiveScene] = useState<string | null>(null);
  const [pinEpoch, setPinEpoch] = useState(0);

  useEffect(() => {
    if (externalQuery !== undefined && externalQuery !== searchQuery) setSearchQuery(externalQuery);
  }, [externalQuery, searchQuery]);

  useEffect(() => {
    const sync = () => setPinEpoch((v) => v + 1);
    window.addEventListener(PINNED_TECHNIQUES_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(PINNED_TECHNIQUES_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const libraryId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const chapterRefs = useRef<Partial<Record<DirectoryChapter, HTMLElement | null>>>({});
  const composing = useRef(false);
  const slashFocusedAt = useRef(0);
  const desktop = useMediaQuery(RESPONSIVE_QUERIES.shellDesktop);

  const needle = searchQuery.trim().normalize("NFKC");
  const searchMotion = useCatalogueSearchMotion(needle, desktop);
  const entries = useMemo(() => techniqueDirectory(modules), [modules]);

  const scrollToLibraryTop = useCallback(() => {
    const library = sectionRef.current;
    if (!library) return;
    const container = getShellScrollContainer();
    const root = container ?? document.scrollingElement;
    if (!root?.clientHeight) return;
    const containerTop = container ? container.getBoundingClientRect().top : 0;
    const offset = Number.parseFloat(getComputedStyle(library).scrollMarginBlockStart) || 0;
    const currentTop = library.getBoundingClientRect().top - containerTop;
    if (currentTop < offset - 2) {
      const targetTop = Math.max(0, root.scrollTop + currentTop - offset);
      scrollShellTo({ top: targetTop, behavior: preferredScrollBehavior() });
    }
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      browse(targetMenuId) {
        const entry = targetMenuId ? entries.find((item) => item.id === targetMenuId) : undefined;
        searchMotion.cancel();
        setActiveScene(null);
        setActiveGroup("all");
        setSearchQuery(entry?.label ?? "");
        titleRef.current?.focus({ preventScroll: true });
        scrollToLibraryTop();
      },
    }),
    [entries, scrollToLibraryTop, searchMotion],
  );

  useEffect(() => {
    const syncStuck = () => {
      const el = stickyRef.current;
      if (!el) return;
      const container = getShellScrollContainer();
      const baseTop = container ? container.getBoundingClientRect().top : 0;
      const stickyTop = Number.parseFloat(getComputedStyle(el).top) || 0;
      const next = el.getBoundingClientRect().top - baseTop <= stickyTop + 2 && (container ? container.scrollTop : window.scrollY) > 12;
      if (next) el.dataset.stuck = "true"; else delete el.dataset.stuck;
    };
    const unsubscribe = subscribeShellScroll(syncStuck, { passive: true });
    window.addEventListener("resize", syncStuck, { passive: true });
    syncStuck();
    return () => { unsubscribe(); window.removeEventListener("resize", syncStuck); };
  }, []);

  useEffect(() => {
    const handleShortcut = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)
      ) {
        return;
      }
      const input = searchRef.current;
      if (!input || input.closest("[hidden]")) return;
      event.preventDefault();
      event.stopPropagation();
      slashFocusedAt.current = Date.now();
      input.focus();
    };
    window.addEventListener("keydown", handleShortcut, { capture: true });
    return () => window.removeEventListener("keydown", handleShortcut, { capture: true });
  }, []);

  const activeSceneFilter = useMemo(
    () => (activeScene ? WANXIANG_SCENE_FILTERS.find((item) => item.id === activeScene) ?? null : null),
    [activeScene],
  );

  const matchesByQueryAndScene = useMemo(
    () =>
      entries.filter((entry) => {
        if (activeSceneFilter && !activeSceneFilter.entryIds.includes(entry.id)) return false;
        return (
          !needle ||
          matchesUserQuery(`${entry.label} ${entry.keywords}`, needle) ||
          entry.menu?.subtabs?.some(
            (tab) => matchesTechniqueSubtab(tab, needle) || matchingTechniqueViews(tab, needle).length > 0,
          )
        );
      }),
    [activeSceneFilter, entries, needle],
  );

  const countByGroup = useMemo(() => {
    const map: Record<DirectoryChapter, number> = { 命: 0, 卜: 0, 工具: 0 };
    for (const entry of matchesByQueryAndScene) {
      if (entry.group in map) map[entry.group as DirectoryChapter] += 1;
    }
    return map;
  }, [matchesByQueryAndScene]);

  const effectiveGroup: DirectoryLocation =
    activeGroup !== "all" && countByGroup[activeGroup] === 0 && matchesByQueryAndScene.length > 0
      ? "all"
      : activeGroup;

  const visibleMatches = useMemo(
    () =>
      effectiveGroup === "all"
        ? matchesByQueryAndScene
        : matchesByQueryAndScene.filter((entry) => entry.group === effectiveGroup),
    [effectiveGroup, matchesByQueryAndScene],
  );

  const chapters = useMemo(
    () =>
      TECHNIQUE_DIRECTORY_GROUPS.filter((group) => effectiveGroup === "all" || group.id === effectiveGroup).map(
        (group) => ({
          ...group,
          entries: visibleMatches.filter((entry) => entry.group === group.id),
        }),
      ),
    [effectiveGroup, visibleMatches],
  );

  const selectGroup = (id: DirectoryLocation) => {
    haptic("selection");
    searchMotion.capture();
    setActiveGroup(id);
    scrollToLibraryTop();
    if (id === "all") titleRef.current?.focus({ preventScroll: true });
    else window.requestAnimationFrame(() => chapterRefs.current[id]?.querySelector("h3")?.focus({ preventScroll: true }));
  };

  const handleRealmKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const { key } = event;
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(key)) return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    if (index < 0) return;
    let next = 0;
    if (key === "End") next = buttons.length - 1;
    else if (key !== "Home") {
      const step = key === "ArrowDown" || key === "ArrowRight" ? 1 : -1;
      next = (index + step + buttons.length) % buttons.length;
    }
    event.preventDefault();
    buttons[next].focus({ preventScroll: true });
  };

  function updateSearch(value: string) {
    if (slashFocusedAt.current && Date.now() - slashFocusedAt.current < 100 && value === "/") {
      slashFocusedAt.current = 0;
      return;
    }
    slashFocusedAt.current = 0;
    if (!composing.current && value.trim().normalize("NFKC") !== needle) searchMotion.capture();
    setSearchQuery(value);
    if (!value) onExternalQueryClear?.();
  }

  function toggleScene(id: string) {
    haptic("selection");
    searchMotion.capture();
    setActiveScene((prev) => (prev === id ? null : id));
    setActiveGroup("all");
  }

  function resetAllFilters(focusSearch = false) {
    searchMotion.capture();
    setActiveScene(null);
    setActiveGroup("all");
    updateSearch("");
    if (focusSearch) searchRef.current?.focus();
  }

  function renderCard(entry: TechniqueDirectoryEntry) {
    void pinEpoch;
    const current = entry.menu ? entry.id === menuId : entry.kind === kind;
    const selectedTab = current ? activeSubtabFor(entry.menu, { tabId: subtabId, kind })?.id : undefined;
    const childQuery = scriptTextEquals(entry.label, needle) ? "" : needle;
    const pinned = entry.menu ? isTechniquePinned(entry.menu.id) : false;
    return (
      <TechniqueDirectoryCard
        key={entry.id}
        entry={entry}
        current={current}
        subtabId={selectedTab}
        query={childQuery}
        searching={Boolean(needle)}
        pinned={pinned}
        onTogglePin={entry.menu ? () => { togglePinnedTechnique(entry.menu!.id); setPinEpoch((v) => v + 1); } : undefined}
        onSelectTechnique={onSelectTechnique}
        onSelectTarget={onSelectTarget}
      />
    );
  }

  const hasActiveFilter = Boolean(needle || activeScene || effectiveGroup !== "all");

  return (
    <section
      ref={sectionRef}
      id={libraryId}
      className="mobile-secondary-techniques-page"
      aria-labelledby={`${libraryId}-title`}
    >
      <div ref={stickyRef} className="xy-wx-sticky-bar">
        <div className="xy-wx-bar-top">
          <div className="xy-wx-bar-heading">
            <h2 ref={titleRef} id={`${libraryId}-title`} tabIndex={-1}>技法库</h2>
            <span className="xy-wx-bar-total">{entries.length} 门</span>
          </div>
          <div className="mobile-search-input-wrap xy-wx-search-wrap">
            <Icon name="search" size={16} className="search-icon" />
            <Input
              unstyled
              type="search"
              ref={searchRef}
              value={searchQuery}
              onChange={(event) => updateSearch(event.target.value)}
              onCompositionStart={() => {
                composing.current = true;
                searchMotion.cancel();
              }}
              onCompositionEnd={(event) => {
                composing.current = false;
                if (event.currentTarget.value !== searchQuery) updateSearch(event.currentTarget.value);
              }}
              placeholder="搜技法、子项或问题，如 桃花、搬家…"
              aria-label="搜索排盘技法"
            />
            {searchQuery ? (
              <Button unstyled type="button" className="clear-search-btn" aria-label="清空搜索" onClick={() => { updateSearch(""); searchRef.current?.focus(); }}>
                <Icon name="close" size={16} />
              </Button>
            ) : (desktop && <kbd className="xy-wx-search-kbd" aria-hidden="true">/</kbd>)}
          </div>
        </div>

        <nav
          className="mobile-realms-tab-strip xy-shared-tab-list xy-has-tab-indicator xy-wx-realm-nav"
          aria-label="术数境界分类"
          data-orientation="horizontal"
          data-edge-swipe-ignore={!desktop ? "true" : undefined}
          onKeyDown={handleRealmKeyDown}
        >
          {DIRECTORY_LOCATIONS.map(({ id, label, icon }) => {
            const count = id === "all" ? matchesByQueryAndScene.length : countByGroup[id];
            const disabled = id !== "all" && count === 0;
            const active = effectiveGroup === id;
            return (
              <Button
                unstyled
                key={id}
                type="button"
                className="realm-tab-pill xy-shared-tab"
                disabled={disabled}
                aria-label={`${label} ${count}`}
                aria-controls={disabled ? undefined : id === "all" ? libraryId : `${libraryId}-${id}`}
                aria-current={active ? "location" : undefined}
                onClick={() => selectGroup(id)}
              >
                <Icon name={icon} size={15} className="realm-tab-icon" />
                <span className="realm-tab-label">{label}</span>
                <span className="realm-tab-count">{count}</span>
              </Button>
            );
          })}
          <LiquidTabIndicator />
        </nav>
      </div>

      <div className="xy-wx-scene-bar">
        <div
          className="xy-ts-scene-row xy-wx-scene-filters"
          role="group"
          aria-label="按生活场景快筛"
          data-edge-swipe-ignore={!desktop ? "true" : undefined}
        >
          {WANXIANG_SCENE_FILTERS.map((scene) => {
            const pressed = activeScene === scene.id;
            return (
              <button
                key={scene.id}
                type="button"
                className="xy-ts-scene-pill xy-wx-scene-pill"
                aria-pressed={pressed}
                onClick={() => toggleScene(scene.id)}
              >
                <Icon name={scene.icon} size={13} aria-hidden="true" />
                <span>{scene.label}</span>
              </button>
            );
          })}
        </div>
        {hasActiveFilter && visibleMatches.length > 0 && (
          <div className="xy-wx-filter-status" role="status">
            <span>找到 {visibleMatches.length} 项</span>
            <button type="button" className="xy-wx-filter-reset" onClick={() => resetAllFilters(false)}>重置筛选</button>
          </div>
        )}
      </div>

      <div className="mobile-realm-panel">
        <div
          ref={searchMotion.listRef}
          className="mobile-technique-cards-stream"
          role="group"
          aria-label="术数技法列表"
          onPointerDownCapture={(event) => searchMotion.holdCard(event.target, event.pointerId)}
          onFocusCapture={(event) => {
            if (event.target.matches(":focus-visible")) searchMotion.cancel();
          }}
        >
          {chapters.map((group) => {
            if (!group.entries.length) return null;
            const id = `${libraryId}-${group.id}`;
            const direct = group.entries.filter((entry) => entry.menu && !entry.menu.subtabs?.length);
            const families = group.entries.filter((entry) => entry.menu?.subtabs?.length);
            return (
              <section
                key={group.id}
                id={id}
                aria-labelledby={`${id}-title`}
                ref={(node) => {
                  chapterRefs.current[group.id] = node;
                }}
                className="mobile-page-realm-section"
              >
                <div className="mobile-realm-fixed-heading-bar">
                  <div className="heading-badge-wrap">
                    <span className="xy-wx-chapter-bar" aria-hidden="true" />
                    <h3 id={`${id}-title`} className="heading-name" tabIndex={-1}>{group.label}</h3>
                  </div>
                  <span className="xy-wx-chapter-line" aria-hidden="true" />
                  <span className="heading-count">{group.entries.length} 项</span>
                </div>
                {direct.length > 0 && <div className="mobile-realm-tiles-grid">{direct.map(renderCard)}</div>}
                {families.length > 0 && (
                  <div className="mobile-realm-tiles-grid catalog-group-grid">{families.map(renderCard)}</div>
                )}
              </section>
            );
          })}
          {!visibleMatches.length && (
            <div className="mobile-no-results">
              <p>未发现符合搜索条件的术数技法。</p>
              <Button variant="outline" type="button" onClick={() => resetAllFilters(true)}>
                清除筛选
              </Button>
            </div>
          )}
        </div>
        <div ref={searchMotion.layerRef} className="catalog-search-motion-layer" data-catalog-search-motion aria-hidden="true" />
      </div>
    </section>
  );
}
