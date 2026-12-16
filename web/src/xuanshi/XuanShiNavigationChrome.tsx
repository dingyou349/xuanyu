import { BrandMark } from "@/components/shared/BrandMark";
import { FieldSelect } from "@/components/shared/FieldSelect";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Compass, Search } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { Button } from "../components/ui/button";
import { LidianScriptToggle } from "../pages/lidian/LidianScriptToggle";
import { preferredScrollBehavior } from "../design/motion";
import { getShellScrollContainer, getShellScrollTop, scrollShellTo, subscribeShellScroll } from "../shell/shellScroll";
import {
  NAV_SECTIONS,
  SUBPAGES,
  type SubpageItem,
  type SubpageKey,
} from "./xuanshiNavConfig";

export function useXuanShiReadingChrome({
  subpage,
  embedded,
  desktop,
  compactNavigation,
  stageRef,
  navListRef,
}: {
  subpage: SubpageKey;
  embedded: boolean;
  desktop: boolean;
  compactNavigation: boolean;
  stageRef: React.RefObject<HTMLDivElement | null>;
  navListRef: React.RefObject<HTMLDivElement | null>;
}) {
  const lastSubpageRef = useRef(subpage);
  const [readingImmersive, setReadingImmersive] = useState(false);
  const [showReadingPill, setShowReadingPill] = useState(false);
  const [readingPillHidden, setReadingPillHidden] = useState(false);
  const [readingProgress, setReadingProgress] = useState(0);
  const readingImmersiveRef = useRef(false);
  const lastScrollYRef = useRef(0);

  useEffect(() => {
    if (lastSubpageRef.current === subpage) return;
    lastSubpageRef.current = subpage;
    readingImmersiveRef.current = false;
    setReadingImmersive(false);
    setReadingPillHidden(false);
    setReadingProgress(0);
    lastScrollYRef.current = 0;
    const stage = stageRef.current;
    if (!stage) return;
    stage.scrollTop = 0;
    if (embedded && !desktop) stage.parentElement?.scrollIntoView?.({ block: "start", behavior: "instant" });
  }, [subpage, embedded, desktop, stageRef]);

  useEffect(() => {
    if (!compactNavigation) {
      readingImmersiveRef.current = false;
      setReadingImmersive(false);
      setShowReadingPill(false);
      setReadingPillHidden(false);
      setReadingProgress(0);
      return;
    }
    const onScroll = () => {
      const container = getShellScrollContainer();
      const y = getShellScrollTop();
      const doc = container ?? document.scrollingElement ?? document.documentElement;
      const viewportH = container ? container.clientHeight : (window.innerHeight || doc?.clientHeight || 0);
      const maxScroll = Math.max(0, (doc?.scrollHeight ?? 0) - viewportH);
      const progress = maxScroll > 0 ? Math.max(0, Math.min(1, y / maxScroll)) : 0;
      const atBottom = maxScroll > 0 && y >= maxScroll - 32;
      const delta = y - lastScrollYRef.current;
      lastScrollYRef.current = y;
      setReadingProgress(progress);
      setShowReadingPill(y > 220);
      let nextImmersive = readingImmersiveRef.current;
      if (y <= 140 || atBottom) nextImmersive = false;
      else if (delta > 12 && y > 180) nextImmersive = true;
      else if (delta < -10) nextImmersive = false;
      readingImmersiveRef.current = nextImmersive;
      setReadingImmersive(nextImmersive);
      setReadingPillHidden(nextImmersive && y > 260 && !atBottom);
    };
    const unsubscribeScroll = subscribeShellScroll(onScroll, { passive: true });
    return () => unsubscribeScroll();
  }, [compactNavigation]);

  useEffect(() => {
    const list = navListRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !active) return;

    const revealCurrent = () => {
      const inset = 4;
      const top = active.offsetTop - inset;
      const bottom = active.offsetTop + active.offsetHeight + inset;
      if (top < list.scrollTop) list.scrollTop = top;
      else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
    };
    revealCurrent();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(revealCurrent);
    observer.observe(list);
    observer.observe(active);
    return () => observer.disconnect();
  }, [compactNavigation, subpage, navListRef]);

  return { readingImmersive, showReadingPill, readingPillHidden, readingProgress };
}

export const XuanShiTopbar: React.FC<{
  onNavigateBack?: () => void;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onSubmitSearch: (kw: string) => void;
}> = ({ onNavigateBack, searchQuery, onSearchQueryChange, onSubmitSearch }) => (
  <div className="xuanshi-topbar">
    <div className="xuanshi-brand-group">
      {onNavigateBack && (
        <ShadcnButton
          unstyled
          type="button"
          className="xuanshi-btn"
          onClick={onNavigateBack}
          style={{ padding: "4px 8px", marginRight: 4 }}
        >
          ← 返回
        </ShadcnButton>
      )}
      <span className="xuanshi-seal xuanshi-seal--brand">
        <BrandMark />
      </span>
      <div className="xuanshi-title-wrap">
        <h1 className="xuanshi-title">玄学史</h1>
      </div>
    </div>
    <div className="xuanshi-topbar-search-wrap" style={{ flex: 1, maxWidth: 360, marginLeft: "auto" }}>
      <ShadcnInput
        unstyled
        type="text"
        className="input"
        placeholder="考索史实、天象、宗师…"
        aria-label="搜索玄学史"
        value={searchQuery}
        onChange={(e) => onSearchQueryChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === "Enter") {
            onSubmitSearch(searchQuery);
          }
        }}
      />
    </div>
    <LidianScriptToggle />
  </div>
);

export const XuanShiMobileNav: React.FC<{
  subpage: SubpageKey;
  readingImmersive: boolean;
  readingProgress: number;
  onSelectSubpage: (key: SubpageKey) => void;
}> = ({ subpage, readingImmersive, readingProgress, onSelectSubpage }) => {
  const CurrentSubpageIcon = SUBPAGES.find((item) => item.key === subpage)?.icon ?? Compass;
  return (
    <nav
      className="xuanshi-mobile-navigation"
      data-immersive={readingImmersive ? "true" : undefined}
      aria-label="玄学史分馆导航"
    >
      <div className="xuanshi-mobile-bar-row">
        <div className="xuanshi-mobile-picker">
          <span className="xuanshi-nav-icon" aria-hidden="true">
            <CurrentSubpageIcon />
          </span>
          <FieldSelect
            className="w-full"
            ariaLabel="玄学史分馆"
            density="compact"
            value={subpage}
            onChange={(next) => onSelectSubpage(next as SubpageKey)}
            groups={[
              { header: "总览", options: [{ value: "overview", label: "总览" }] },
              ...NAV_SECTIONS.map(({ group, items }) => ({
                header: group,
                options: items.map((item) => ({ value: item.key, label: item.label })),
              })),
            ]}
          />
        </div>
        <Button
          variant="outline"
          size="icon"
          type="button"
          className="xuanshi-mobile-search"
          aria-label="打开统一搜索"
          aria-current={subpage === "search" ? "page" : undefined}
          onClick={() => onSelectSubpage("search")}
        >
          <Search aria-hidden="true" />
        </Button>
      </div>
      <div className="xuanshi-reading-progress" aria-hidden="true">
        <span className="xuanshi-reading-progress-fill" style={{ transform: `scaleX(${readingProgress})` }} />
      </div>
    </nav>
  );
};

export const XuanShiDesktopSideNav: React.FC<{
  subpage: SubpageKey;
  embedded: boolean;
  searchQuery: string;
  navListRef: React.RefObject<HTMLDivElement | null>;
  onSearchQueryChange: (value: string) => void;
  onSubmitSearch: (kw: string) => void;
  onSelectSubpage: (key: SubpageKey) => void;
}> = ({
  subpage,
  embedded,
  searchQuery,
  navListRef,
  onSearchQueryChange,
  onSubmitSearch,
  onSelectSubpage,
}) => {
  const renderNavItem = ({ key, label, icon: Icon }: SubpageItem) => (
    <Button
      type="button"
      key={key}
      size="sm"
      variant="ghost"
      className={`xuanshi-nav-item${subpage === key ? " is-active" : ""}`}
      aria-current={subpage === key ? "page" : undefined}
      onClick={() => onSelectSubpage(key)}
    >
      <span className="xuanshi-nav-icon" aria-hidden="true">
        <Icon />
      </span>
      {label}
    </Button>
  );

  return (
    <nav className="xuanshi-side" aria-label="玄学史分馆">
      <div className="xuanshi-nav-panel">
        <div className="xuanshi-brand">
          <span className="xuanshi-seal xuanshi-seal--brand" aria-hidden="true">
            <BrandMark />
          </span>
          <span className="xuanshi-brand-name">玄学史</span>
        </div>
        {embedded && (
          <div className="px-2 pb-2">
            <ShadcnInput
              type="search"
              className="h-8 text-xs"
              placeholder="搜史实、天象、宗师…"
              aria-label="桌面内嵌搜索玄学史"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (e.key === "Enter") onSubmitSearch(searchQuery);
              }}
            />
          </div>
        )}
        <div ref={navListRef} className="xuanshi-nav-list">
          {renderNavItem(SUBPAGES[0])}
          {NAV_SECTIONS.map(({ group, items }) => (
            <div className="xuanshi-nav-group" key={group} role="group" aria-label={group}>
              <div className="xuanshi-nav-label" aria-hidden="true">
                {group}
              </div>
              {items.map(renderNavItem)}
            </div>
          ))}
        </div>
      </div>
    </nav>
  );
};

export const XuanShiReadingPill: React.FC<{
  subpage: SubpageKey;
  readingPillHidden: boolean;
  onSelectSubpage: (key: SubpageKey) => void;
}> = ({ subpage, readingPillHidden, onSelectSubpage }) => {
  const currentIdx = SUBPAGES.findIndex((item) => item.key === subpage);
  const prevItem = currentIdx > 0 ? SUBPAGES[currentIdx - 1] : null;
  const nextItem = currentIdx >= 0 && currentIdx < SUBPAGES.length - 1 ? SUBPAGES[currentIdx + 1] : null;
  const hiddenTab = readingPillHidden ? -1 : undefined;
  return (
    <div
      className="xuanshi-reading-pill"
      role="toolbar"
      aria-label="长文阅读导航"
      data-hidden={readingPillHidden ? "true" : undefined}
      aria-hidden={readingPillHidden || undefined}
    >
      <Button
        variant="ghost"
        size="sm"
        type="button"
        disabled={!prevItem}
        tabIndex={hiddenTab}
        onClick={() => prevItem && onSelectSubpage(prevItem.key)}
      >
        ‹ {prevItem ? prevItem.label : "首馆"}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        type="button"
        tabIndex={hiddenTab}
        onClick={() => scrollShellTo({ top: 0, behavior: preferredScrollBehavior() })}
      >
        回顶
      </Button>
      <Button
        variant="ghost"
        size="sm"
        type="button"
        disabled={!nextItem}
        tabIndex={hiddenTab}
        onClick={() => nextItem && onSelectSubpage(nextItem.key)}
      >
        {nextItem ? nextItem.label : "末馆"} ›
      </Button>
    </div>
  );
};
