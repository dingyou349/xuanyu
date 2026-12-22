import { MotionDockedRail, MotionSharedPill, MotionSideDrawer } from "@/components/motion/MotionPrimitives";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { PanelLeftClose, PanelLeftOpen, ScrollText, Sparkles, X } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { Button } from "../components/ui/button";
import { IosLargeTitleHeader } from "../components/shared/IosLargeTitleHeader";
import { LidianScriptToggle } from "../pages/lidian/LidianScriptToggle";
import { preferredScrollBehavior } from "../design/motion";
import { getShellScrollContainer, getShellScrollTop, scrollShellTo, subscribeShellScroll } from "../shell/shellScroll";
import { XuanShiMobileSubpageBar } from "./XuanShiMobileSubpageBar";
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
  onHome?: () => void;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onSubmitSearch: (kw: string) => void;
  onOpenCompanion?: () => void;
}> = ({ onNavigateBack, onHome, searchQuery, onSearchQueryChange, onSubmitSearch, onOpenCompanion }) => (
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
      {onHome ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          motionPreset="press"
          className="xuanshi-brand-btn h-auto gap-2.5 px-1.5 py-1"
          aria-label="返回玄学史总览"
          title="返回玄学史总览"
          onClick={onHome}
        >
          <span className="xuanshi-module-seal" aria-hidden="true">
            <ScrollText className="size-4" />
          </span>
          <h1 className="xuanshi-title">玄学史</h1>
        </Button>
      ) : (
        <>
          <span className="xuanshi-module-seal" aria-hidden="true">
            <ScrollText className="size-4" />
          </span>
          <div className="xuanshi-title-wrap">
            <h1 className="xuanshi-title">玄学史</h1>
          </div>
        </>
      )}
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
    {onOpenCompanion && (
      <Button variant="outline" size="xs" type="button" onClick={onOpenCompanion} data-testid="xuanshi-companion-btn">
        <Sparkles className="size-3.5 text-xy-accent" aria-hidden="true" />
        <span>灵枢伴读</span>
      </Button>
    )}
  </div>
);

export const XuanShiMobileNav: React.FC<{
  subpage: SubpageKey;
  readingImmersive: boolean;
  readingProgress: number;
  onSelectSubpage: (key: SubpageKey) => void;
  onOpenCompanion?: () => void;
}> = (props) => (
  <>
    <IosLargeTitleHeader title="中国玄学史" subtitle="二十四史天象与方术" className="px-3.5 pt-1" />
    <XuanShiMobileSubpageBar {...props} />
  </>
);

export const XuanShiDesktopSideNav: React.FC<{
  subpage: SubpageKey;
  embedded: boolean;
  collapsed?: boolean;
  overlayOpen?: boolean;
  navListRef: React.RefObject<HTMLDivElement | null>;
  onToggleCollapsed?: () => void;
  onCloseOverlay?: () => void;
  onSelectSubpage: (key: SubpageKey) => void;
  onOpenCompanion?: () => void;
}> = ({
  subpage,
  embedded,
  collapsed = false,
  overlayOpen = false,
  navListRef,
  onToggleCollapsed,
  onCloseOverlay,
  onSelectSubpage,
  onOpenCompanion,
}) => {
  const renderNavItem = (item: SubpageItem, isOverlay: boolean) => {
    const { key, label, icon: Icon } = item;
    const active = subpage === key;
    return (
      <Button
        type="button"
        key={key}
        size="sm"
        variant="ghost"
        className={`xuanshi-nav-item w-full justify-start px-2.5 text-left${active ? " is-active" : ""}`}
        aria-current={active ? "page" : undefined}
        onClick={() => {
          onSelectSubpage(key);
          if (isOverlay) onCloseOverlay?.();
        }}
      >
        {active && (
          <MotionSharedPill
            layoutId={isOverlay ? "xuanshi-side-overlay-pill" : "xuanshi-side-active-pill"}
            variant="nav"
            className="xuanshi-nav-active-pill"
          />
        )}
        <span className="xuanshi-nav-icon" aria-hidden="true">
          <Icon />
        </span>
        <span className="xuanshi-nav-text">{label}</span>
      </Button>
    );
  };

  const renderPanelBody = (isOverlay: boolean) => (
    <div className="xuanshi-nav-panel">
      <div className="xuanshi-brand">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          motionPreset="press"
          className="xuanshi-brand-btn h-auto min-w-0 justify-start gap-2.5 px-1.5 py-1"
          aria-label="返回玄学史总览"
          title="返回玄学史总览"
          onClick={() => {
            onSelectSubpage("overview");
            if (isOverlay) onCloseOverlay?.();
          }}
        >
          <span className="xuanshi-module-seal" aria-hidden="true">
            <ScrollText className="size-4" />
          </span>
          <span className="xuanshi-brand-name">玄学史</span>
        </Button>
        {isOverlay ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="xuanshi-side-collapse-btn"
            aria-label="关闭分馆目录"
            onClick={onCloseOverlay}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        ) : (
          onToggleCollapsed && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="xuanshi-side-collapse-btn"
              aria-label="收起分馆目录"
              title="收起分馆目录，释放宽幅阅读与图谱画布"
              onClick={onToggleCollapsed}
            >
              <PanelLeftClose className="size-4" aria-hidden="true" />
            </Button>
          )
        )}
      </div>
      {embedded && onOpenCompanion && (
        <div className="xuanshi-side-companion-wrap">
          <Button
            variant="outline"
            size="xs"
            type="button"
            className="xuanshi-side-companion-btn w-full justify-center"
            data-testid={isOverlay ? "xuanshi-overlay-companion-btn" : "xuanshi-companion-btn"}
            onClick={() => {
              if (isOverlay) onCloseOverlay?.();
              onOpenCompanion();
            }}
          >
            <Sparkles className="size-3.5 text-xy-accent" aria-hidden="true" />
            <span>灵枢伴读</span>
          </Button>
        </div>
      )}
      <div ref={isOverlay ? undefined : navListRef} className="xuanshi-nav-list">
        {renderNavItem(SUBPAGES[0], isOverlay)}
        {NAV_SECTIONS.map(({ group, items }) => (
          <div className="xuanshi-nav-group" key={group} role="group" aria-label={group}>
            <div className="xuanshi-nav-label" aria-hidden="true">
              {group}
            </div>
            {items.map((item) => renderNavItem(item, isOverlay))}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <>
      <MotionDockedRail open={!collapsed} width={220} side="left">
        <nav className="xuanshi-side" aria-label="玄学史分馆">
          {renderPanelBody(false)}
        </nav>
      </MotionDockedRail>
      {onCloseOverlay && (
        <MotionSideDrawer
          open={overlayOpen}
          side="left"
          width="min(82vw, 256px)"
          ariaLabel="玄学史分馆目录"
          testId="xuanshi-side-overlay-drawer"
          className="xy-xs-side-drawer"
          onClose={onCloseOverlay}
        >
          <nav className="xuanshi-side xuanshi-side--drawer" aria-label="玄学史分馆浮层">
            {renderPanelBody(true)}
          </nav>
        </MotionSideDrawer>
      )}
    </>
  );
};

export const XuanShiSideReopenBar: React.FC<{
  subpage: SubpageKey;
  autoYielded?: boolean;
  onExpand: () => void;
  onOpenCompanion?: () => void;
}> = ({ subpage, autoYielded = false, onExpand, onOpenCompanion }) => {
  const current = SUBPAGES.find((s) => s.key === subpage) ?? SUBPAGES[0];
  return (
    <div
      className={`xuanshi-side-reopen-bar${autoYielded ? " is-auto-yielded" : ""}`}
      data-testid="xuanshi-side-reopen"
    >
      <Button
        type="button"
        variant="ghost"
        size="xs"
        className="xuanshi-side-reopen-pill"
        aria-label={autoYielded ? "浮层展开分馆目录" : "展开分馆目录"}
        onClick={onExpand}
      >
        <PanelLeftOpen className="size-3.5 text-xy-accent" aria-hidden="true" />
        <span>分馆目录</span>
        <span className="xuanshi-side-reopen-cur" aria-hidden="true">· {current.label}</span>
      </Button>
      {onOpenCompanion && (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="xuanshi-side-reopen-pill"
          data-testid="xuanshi-companion-btn"
          onClick={onOpenCompanion}
        >
          <Sparkles className="size-3.5 text-xy-accent" aria-hidden="true" />
          <span>灵枢伴读</span>
        </Button>
      )}
    </div>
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
