import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LiquidTabIndicator } from "@/components/ui/liquid-tab-indicator";
import { useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { TechniqueCardSubtabs } from "./components/TechniqueCardSubtabs";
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
import { useCatalogueSearchMotion } from "./pages/technique/useCatalogueSearchMotion";
import { WANXIANG_SCENE_FILTERS } from "./pages/technique/wanxiangPlainGuide";
import { getShellScrollContainer, scrollShellTo, subscribeShellScroll } from "./shell/shellScroll";
import type { ModuleDefinition } from "./types";
import "./mobile-techniques-page.css";

type SelectDirectoryTarget = (menu: string, subtab?: string, view?: string) => void;

const DIRECTORY_LOCATIONS = [
  { id: "all", label: "全部", icon: "grid" },
  ...TECHNIQUE_DIRECTORY_GROUPS,
] as const;

type DirectoryChapter = (typeof TECHNIQUE_DIRECTORY_GROUPS)[number]["id"];
type DirectoryLocation = "all" | DirectoryChapter;

function chapterOffset(nav: HTMLElement, desktop: boolean) {
  const style = getComputedStyle(nav);
  const stickyTop = Number.parseFloat(style.top) || 0;
  const gap = Number.parseFloat(style.getPropertyValue("--xy-space-2")) || 8;
  return stickyTop + gap + (desktop ? 0 : nav.offsetHeight);
}

function TechniqueCard({ entry, current, subtabId, query, onSelectTechnique, onSelectTarget }: {
  entry: TechniqueDirectoryEntry;
  current: boolean;
  subtabId?: string;
  query: string;
  onSelectTechnique: (kind: string) => void;
  onSelectTarget: SelectDirectoryTarget;
}) {
  const { kind, label, menu, description } = entry;
  const titleId = useId();
  return (
    <div className="catalog-tile-slot" data-catalog-entry={entry.id} data-catalog-family={!!menu?.subtabs?.length || undefined}>
      <article className="xy-ts-card is-directory mobile-technique-card xy-technique-card" data-active={current || undefined}>
        <div className="xy-wx-card-head">
          <Button unstyled
            type="button"
            className={`mobile-vertical-technique-tile ${current ? "selected" : ""}`}
            onClick={() => menu ? onSelectTarget(menu.id) : onSelectTechnique(kind)}
            aria-current={current ? "true" : undefined}
            aria-labelledby={titleId}
            aria-description={description}
          >
            <span className={`xy-ts-icon-badge xy-technique-card-icon${current ? " is-active" : ""}`}>
              <Icon name={entry.menu?.icon ?? "sparkle"} size={17} className="tile-glyph" />
            </span>
            <span className="tile-name-label min-w-0 flex-auto" id={titleId}>{label}</span>
          </Button>
          <span className="xy-wx-card-meta" aria-hidden="true">
            {menu?.subtabs?.length ? (
              <span className="xy-wx-family-count">{menu.subtabs.length} 项</span>
            ) : null}
            <Icon name="chevron" size={14} className="catalog-tile-chevron" />
          </span>
        </div>
        {entry.plainSummary ? <p className="xy-wx-card-summary">{entry.plainSummary}</p> : null}
        {menu?.subtabs ? (
          <TechniqueCardSubtabs
            label={label}
            tabs={menu.subtabs}
            query={query}
            isCurrent={tab => current && tab.id === subtabId}
            onSelect={(id, view) => view ? onSelectTarget(menu.id, id, view) : onSelectTarget(menu.id, id)}
          />
        ) : null}
      </article>
    </div>
  );
}

export interface TechniqueLibraryHandle {
  browse: (menuId?: string) => void;
}

/** 万象是桌面和手机共同的技法库。 */
export function MobileTechniquesPage({
  modules,
  kind,
  menuId = menuForKind(kind)?.id,
  subtabId,
  onSelectTechnique,
  onSelectTarget,
  theme: _theme = "ink",
  ref,
}: {
  modules: ModuleDefinition[];
  kind: string;
  menuId?: string;
  subtabId?: string;
  onSelectTechnique: (kind: string) => void;
  onSelectTarget: SelectDirectoryTarget;
  theme?: string;
  ref?: Ref<TechniqueLibraryHandle>;
}) {
  const [currentLocation, setCurrentLocation] = useState<DirectoryLocation>("all");
  const [navCondensed, setNavCondensed] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeScene, setActiveScene] = useState<string | null>(null);
  const libraryId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const chapterRefs = useRef<Partial<Record<DirectoryChapter, HTMLElement | null>>>({});
  const composing = useRef(false);
  const desktop = useMediaQuery(RESPONSIVE_QUERIES.shellDesktop);
  const needle = searchQuery.trim().normalize("NFKC");
  const searchMotion = useCatalogueSearchMotion(needle, desktop);
  const entries = useMemo(() => techniqueDirectory(modules), [modules]);
  const scrollToLocation = useCallback((location: DirectoryLocation, target: HTMLElement, offset: number) => {
    const container = getShellScrollContainer();
    const root = container ?? document.scrollingElement;
    if (root?.clientHeight) {
      const containerTop = container ? container.getBoundingClientRect().top : 0;
      const top = Math.max(0, Math.min(root.scrollHeight - root.clientHeight,
        root.scrollTop + (target.getBoundingClientRect().top - containerTop) - offset));
      const moving = Math.abs(top - root.scrollTop) > 1;
      scrollShellTo({ top, behavior: moving ? preferredScrollBehavior() : "instant" });
      if (moving) return;
    }
    setCurrentLocation(location);
  }, []);
  const openOverview = useCallback(() => {
    const library = sectionRef.current;
    if (!library) return;
    titleRef.current?.focus({ preventScroll: true });
    const offset = Number.parseFloat(getComputedStyle(library).scrollMarginBlockStart) || 0;
    scrollToLocation("all", library, offset);
  }, [scrollToLocation]);
  useImperativeHandle(ref, () => ({
    browse(menuId) {
      const entry = menuId ? entries.find(item => item.id === menuId) : undefined;
      searchMotion.cancel();
      setActiveScene(null);
      setSearchQuery(entry?.label ?? "");
      openOverview();
    },
  }), [entries, openOverview, searchMotion.cancel]);
  useEffect(() => {
    const handleShortcut = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
        return;
      }
      if (!searchRef.current) return;
      event.preventDefault();
      searchRef.current.focus();
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);
  const activeSceneFilter = useMemo(
    () => (activeScene ? WANXIANG_SCENE_FILTERS.find(item => item.id === activeScene) ?? null : null),
    [activeScene],
  );
  const matches = useMemo(() => entries.filter(entry => {
    if (activeSceneFilter && !activeSceneFilter.entryIds.includes(entry.id)) return false;
    return !needle || matchesUserQuery(`${entry.label} ${entry.keywords}`, needle)
      || entry.menu?.subtabs?.some(tab => matchesTechniqueSubtab(tab, needle) || matchingTechniqueViews(tab, needle).length > 0);
  }), [activeSceneFilter, entries, needle]);
  const chapters = useMemo(() => TECHNIQUE_DIRECTORY_GROUPS.map(group => ({
    ...group,
    entries: matches.filter(entry => entry.group === group.id),
  })), [matches]);

  useEffect(() => {
    const nav = navRef.current;
    const library = sectionRef.current;
    if (!nav || !library) return;
    const sections = chapters.flatMap(({ id }) => {
      const node = chapterRefs.current[id];
      return node ? [{ id, node }] : [];
    });
    let frame: number | undefined;
    const measure = () => {
      frame = undefined;
      const container = getShellScrollContainer();
      const root = container ?? document.scrollingElement;
      if (!root || !nav.offsetHeight) return;
      const containerTop = container ? container.getBoundingClientRect().top : 0;
      let location: DirectoryLocation = "all";
      if (root.scrollTop > 0) {
        const line = chapterOffset(nav, desktop);
        const atBottom = root.scrollHeight - root.clientHeight - root.scrollTop <= 1;
        for (const { id, node } of sections) {
          const top = node.getBoundingClientRect().top - containerTop;
          // A short final chapter can reach the viewport without reaching the reading line.
          if (top <= line + 1 || (atBottom && top < root.clientHeight)) location = id;
        }
      }
      setCurrentLocation(location);
      setNavCondensed((prev) => {
        const next = !desktop && root.scrollTop > 120;
        return prev === next ? prev : next;
      });
    };
    const schedule = () => {
      frame ??= requestAnimationFrame(measure);
    };
    const resize = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(schedule);
    resize?.observe(nav);
    resize?.observe(library);
    for (const { node } of sections) resize?.observe(node);
    const unsubscribeScroll = subscribeShellScroll(schedule, { passive: true });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      resize?.disconnect();
      unsubscribeScroll();
      window.removeEventListener("resize", schedule);
    };
  }, [chapters, desktop]);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav || desktop) return;
    const activePill = nav.querySelector<HTMLElement>('[aria-current="location"]');
    if (!activePill || nav.scrollWidth <= nav.clientWidth) return;
    const targetLeft = activePill.offsetLeft - (nav.clientWidth - activePill.offsetWidth) / 2;
    const maxLeft = nav.scrollWidth - nav.clientWidth;
    const clamped = Math.max(0, Math.min(maxLeft, targetLeft));
    if (Math.abs(nav.scrollLeft - clamped) > 2) {
      nav.scrollTo?.({ left: clamped, behavior: preferredScrollBehavior() });
    }
  }, [currentLocation, desktop, navCondensed, matches.length]);

  function jumpToChapter(id: DirectoryChapter) {
    const chapter = chapterRefs.current[id];
    const nav = navRef.current;
    if (!chapter || !nav) return;
    chapter.querySelector("h3")?.focus({ preventScroll: true });
    scrollToLocation(id, chapter, chapterOffset(nav, desktop));
  }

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
    if (!composing.current && value.trim().normalize("NFKC") !== needle) searchMotion.capture();
    setSearchQuery(value);
    setCurrentLocation("all");
  }

  function toggleScene(id: string) {
    searchMotion.capture();
    setActiveScene(prev => prev === id ? null : id);
    setCurrentLocation("all");
  }

  function renderCard(entry: TechniqueDirectoryEntry) {
    const current = entry.menu ? entry.id === menuId : entry.kind === kind;
    const selectedTab = current ? activeSubtabFor(entry.menu, { tabId: subtabId, kind })?.id : undefined;
    const childQuery = scriptTextEquals(entry.label, needle) ? "" : needle;
    return <TechniqueCard key={entry.id} entry={entry} current={current} subtabId={selectedTab} query={childQuery}
      onSelectTechnique={onSelectTechnique} onSelectTarget={onSelectTarget} />;
  }

  return (
    <section ref={sectionRef} id={libraryId} className="mobile-secondary-techniques-page" aria-labelledby={`${libraryId}-title`}>
      <header className="catalog-header">
        <h2 ref={titleRef} id={`${libraryId}-title`} tabIndex={-1}>技法库</h2>
        <div className="mobile-secondary-search-strip">
          <div className="mobile-search-input-wrap">
            <Icon name="search" size={16} className="search-icon" />
            <Input unstyled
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
              placeholder="搜索技法、子页或日常问题"
              aria-label="搜索排盘技法"
            />
            {searchQuery && (
              <Button unstyled type="button" className="clear-search-btn" aria-label="清空搜索"
                onClick={() => { updateSearch(""); searchRef.current?.focus(); }}>
                <Icon name="close" size={16} />
              </Button>
            )}
          </div>
        </div>
        <div className="xy-ts-scene-row xy-wx-scene-filters" role="group" aria-label="按生活场景快筛">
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
      </header>

      <div className="mobile-realm-directory">
        <nav ref={navRef} className="mobile-realms-tab-strip xy-shared-tab-list xy-has-tab-indicator"
          aria-label="术数境界分类" data-orientation={desktop ? "vertical" : "horizontal"}
          data-condensed={!desktop && navCondensed ? "true" : undefined}
          data-edge-swipe-ignore={!desktop ? "true" : undefined}
          onKeyDown={handleRealmKeyDown}>
          {DIRECTORY_LOCATIONS.map(({ id, label, icon }) => {
            const count = id === "all" ? matches.length : chapters.find(chapter => chapter.id === id)?.entries.length ?? 0;
            const disabled = id !== "all" && count === 0;
            return (
              <Button unstyled key={id} type="button" className="realm-tab-pill xy-shared-tab"
                disabled={disabled} aria-label={`${label} ${count}`}
                aria-controls={disabled ? undefined : id === "all" ? libraryId : `${libraryId}-${id}`}
                aria-current={currentLocation === id ? "location" : undefined}
                onClick={() => id === "all" ? openOverview() : jumpToChapter(id)}>
                <Icon name={icon} size={16} className="realm-tab-icon" />
                <span className="realm-tab-label">{label}</span>
                <span className="realm-tab-count">{count}</span>
              </Button>
            );
          })}
          <LiquidTabIndicator />
        </nav>

        <div className="mobile-realm-panel">
          {(needle || activeScene) ? <p className="catalog-search-summary" role="status">找到 {matches.length} 个入口</p> : null}
          <div ref={searchMotion.listRef} className="mobile-technique-cards-stream" role="group" aria-label="术数技法列表"
            onPointerDownCapture={(event) => searchMotion.holdCard(event.target, event.pointerId)}
            onFocusCapture={(event) => { if (event.target.matches(":focus-visible")) searchMotion.cancel(); }}>
            {chapters.map(group => {
              if (!group.entries.length) return null;
              const id = `${libraryId}-${group.id}`;
              const direct = group.entries.filter(entry => entry.menu && !entry.menu.subtabs?.length);
              const families = group.entries.filter(entry => entry.menu?.subtabs?.length);
              return (
                <section key={group.id} id={id} aria-labelledby={`${id}-title`}
                  ref={node => { chapterRefs.current[group.id] = node; }} className="mobile-page-realm-section">
                  <div className="mobile-realm-fixed-heading-bar">
                    <div className="heading-badge-wrap">
                      <span className="xy-wx-chapter-bar" aria-hidden="true" />
                      <h3 id={`${id}-title`} className="heading-name" tabIndex={-1}>{group.label}</h3>
                    </div>
                    <span className="xy-wx-chapter-line" aria-hidden="true" />
                    <span className="heading-count">{group.entries.length} 项</span>
                  </div>
                  {direct.length > 0 && <div className="mobile-realm-tiles-grid">{direct.map(renderCard)}</div>}
                  {families.length > 0 && <div className="mobile-realm-tiles-grid catalog-group-grid">{families.map(renderCard)}</div>}
                </section>
              );
            })}
            {!matches.length && (
              <div className="mobile-no-results">
                <p>未发现符合搜索条件的术数技法。</p>
                <Button variant="outline" type="button" onClick={() => {
                  setActiveScene(null);
                  updateSearch("");
                  searchRef.current?.focus();
                }}>清除筛选</Button>
              </div>
            )}
          </div>
          <div ref={searchMotion.layerRef} className="catalog-search-motion-layer" data-catalog-search-motion aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
