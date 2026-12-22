import React, { useRef, useState, type RefObject } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  BookMarked,
  BookOpen,
  Download,
  MoreHorizontal,
  Search,
  Sparkles,
  WifiOff,
} from "lucide-react";
import { MotionSharedPill } from "../components/motion/MotionPrimitives";
import { IosLargeTitleHeader } from "../components/shared/IosLargeTitleHeader";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { SearchField } from "../components/ui/search-field";
import { SegmentedControl } from "../components/ui/segmented-control";
import { RESPONSIVE_QUERIES } from "../design/breakpoints";
import { useMediaQuery } from "../hooks/useMediaQuery";
import type { DianjiOfflineProgress, DianjiOfflineStatus } from "./dianjiOffline";
import { DianjiDesktopMoreMenu, DianjiMobileMoreSheet } from "./DianjiMobileMoreSheet";
import type { DianjiScriptDisplay, DianjiUiState, DianjiViewMode } from "./dianjiState";
import { charCountText } from "./dianjiText";
import type { DianjiBookSummary, DianjiCatalogResponse } from "./dianjiTypes";
import { DIANJI_SCRIPT_OPTIONS } from "./reader/useDianjiScriptDisplay";

const identityText = (s: string) => s;

export function DianJiWorkspaceHeader({
  catalog,
  state,
  noteCount,
  compactOmnibar,
  embeddedCompact = false,
  offlineStatus,
  offlineReady,
  offlineBusy,
  offlineProgress,
  cloudSyncing = false,
  quickQuery,
  showOmnibarDrop,
  omnibarMatches,
  omnibarRef,
  displayText = identityText,
  onBackToLidian,
  onChangeScriptDisplay,
  onOpenOffline,
  onOpenAbout,
  onOpenCompanion,
  onSelectView,
  onChangeQuickQuery,
  onSetOmnibarOpen,
  onClearOmnibar,
  onLaunchFullSearch,
  onSelectOmnibarBook,
}: {
  catalog: DianjiCatalogResponse | null;
  state: DianjiUiState;
  noteCount: number;
  compactOmnibar: boolean;
  embeddedCompact?: boolean;
  offlineStatus: DianjiOfflineStatus | null;
  offlineReady: boolean;
  offlineBusy: boolean;
  offlineProgress: DianjiOfflineProgress | null;
  cloudSyncing?: boolean;
  quickQuery: string;
  showOmnibarDrop: boolean;
  omnibarMatches: DianjiBookSummary[];
  omnibarRef: RefObject<HTMLFormElement | null>;
  displayText?: (s: string) => string;
  onBackToLidian?: () => void;
  onChangeScriptDisplay?: (mode: DianjiScriptDisplay) => void;
  onOpenOffline: () => void;
  onOpenAbout: () => void;
  onOpenCompanion?: () => void;
  onSelectView: (view: DianjiViewMode) => void;
  onChangeQuickQuery: (value: string) => void;
  onSetOmnibarOpen: (open: boolean) => void;
  onClearOmnibar: () => void;
  onLaunchFullSearch: (query: string) => void;
  onSelectOmnibarBook: (bookId: string) => void;
}) {
  const isPhone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });
  const [moreOpen, setMoreOpen] = useState(false);
  const [desktopMenuOpen, setDesktopMenuOpen] = useState(false);
  const navListRef = useRef<HTMLDivElement | null>(null);

  const navItems: ReadonlyArray<{ value: DianjiViewMode; label: string; shortLabel?: string }> = [
    { value: "shelf", label: "书架" },
    { value: "cloud", label: "我的云典", shortLabel: "云典" },
    { value: "search", label: "全文检索", shortLabel: "检索" },
    { value: "reader", label: state.bookId ? "正在阅读" : "阅读", shortLabel: "阅读" },
    { value: "notebook", label: `笔记${noteCount > 0 ? ` (${noteCount})` : ""}`, shortLabel: noteCount > 0 ? `笔记 ${noteCount}` : "笔记" },
  ];

  const handleNavKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const idx = navItems.findIndex((i) => i.value === state.view);
    let next = -1;
    if (e.key === "ArrowRight") next = (idx + 1 + navItems.length) % navItems.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + navItems.length) % navItems.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = navItems.length - 1;
    if (next < 0) return;
    e.preventDefault();
    onSelectView(navItems[next].value);
    const tabs = navListRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabs?.[next]?.focus();
  };

  return (
    <>
      {!embeddedCompact && isPhone && <h1 className="sr-only">典籍书房</h1>}
      {!embeddedCompact && (
        <IosLargeTitleHeader
          title="典籍"
          subtitle={catalog ? `${catalog.totals.books} 部古籍` : undefined}
        />
      )}
      {!embeddedCompact && !isPhone && (
        <header className="xy-dianji-header xy-dj-ios-header">
          <div className="xy-dianji-brand">
            {onBackToLidian && (
              <Button
                variant="ghost"
                size="xs"
                className="xy-dianji-back-btn"
                onClick={onBackToLidian}
                aria-label="返回历典"
              >
                <ArrowLeft className="size-3.5" />
                <span>历典</span>
              </Button>
            )}
            <span className="xy-dianji-brand-seal" aria-hidden="true">
              <BookMarked className="size-[17px]" />
            </span>
            <div className="xy-dianji-brand-copy">
              <div className="xy-dianji-brand-row">
                <h1 className="xy-dianji-title shrink-0 whitespace-nowrap">典籍书房</h1>
                {catalog && (
                  <span className="xy-dj-header-meta xy-telemetry-num" aria-label="典籍库统计">
                    {catalog.totals.books} 种 · {catalog.totals.chapters.toLocaleString()} 卷 · {charCountText(catalog.totals.chars)} · {catalog.categories.length} 门类
                  </span>
                )}
                {offlineStatus && !offlineStatus.online && (
                  <Badge variant="warning" className="text-[11px]">
                    <WifiOff className="mr-1 inline size-3" /> 离线阅览中
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <div className="xy-dianji-stats xy-dj-header-actions">
            {(offlineBusy || cloudSyncing) && (
              <button
                type="button"
                className="xy-dj-offline-progress-pill xy-telemetry-num max-md:hidden"
                data-testid="dianji-offline-progress-pill"
                onClick={onOpenOffline}
              >
                <Download className="size-3 animate-pulse text-xy-accent" aria-hidden="true" />
                <span>
                  {offlineBusy
                    ? `缓存中 ${offlineProgress?.percent ?? 0}%`
                    : "云典同步中"}
                </span>
              </button>
            )}
            {onChangeScriptDisplay && (
              <div className="xy-dianji-script-switch max-md:hidden xuanyu-script-keep" data-testid="dianji-header-script-toggle">
                <SegmentedControl<DianjiScriptDisplay>
                  ariaLabel="典籍字形切换"
                  size="xs"
                  value={state.scriptDisplay}
                  onValueChange={onChangeScriptDisplay}
                  options={DIANJI_SCRIPT_OPTIONS}
                />
              </div>
            )}
            {onOpenCompanion && (
              <Button
                variant="outline"
                size="xs"
                motionPreset="press"
                className="xy-dj-companion-pill"
                onClick={onOpenCompanion}
                data-testid="dianji-companion-btn"
              >
                <Sparkles className="size-3.5 text-xy-accent" aria-hidden="true" />
                <span>灵枢伴读</span>
              </Button>
            )}

            <DianjiDesktopMoreMenu
              open={desktopMenuOpen}
              onOpenChange={setDesktopMenuOpen}
              offlineStatus={offlineStatus}
              offlineReady={offlineReady}
              offlineBusy={offlineBusy}
              offlineProgress={offlineProgress}
              onOpenOffline={onOpenOffline}
              onOpenAbout={onOpenAbout}
            />
          </div>
        </header>
      )}

      <DianjiMobileMoreSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        catalog={catalog}
        scriptDisplay={state.scriptDisplay}
        onChangeScriptDisplay={onChangeScriptDisplay}
        offlineStatus={offlineStatus}
        offlineReady={offlineReady}
        offlineBusy={offlineBusy}
        offlineProgress={offlineProgress}
        onOpenOffline={onOpenOffline}
        onOpenAbout={onOpenAbout}
      />

      <div className="xy-dianji-nav-bar xy-dj-ios-nav-bar">
        <div className="xy-dj-ios-nav-top-row">
          <div
            ref={navListRef}
            role="tablist"
            aria-label="典籍功能切换"
            className="xy-dj-ios-seg-track"
            onKeyDown={handleNavKeyDown}
          >
            {navItems.map((item) => {
              const active = state.view === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  className={`xy-dj-ios-seg-btn relative isolate${active ? " is-active" : ""}`}
                  onClick={() => onSelectView(item.value)}
                >
                  {active && (
                    <MotionSharedPill
                      layoutId="dianji-workspace-nav-pill"
                      layoutDependency={state.view}
                      className="xy-dj-ios-seg-thumb"
                    />
                  )}
                  <span>{isPhone && item.shortLabel ? item.shortLabel : item.label}</span>
                </button>
              );
            })}
          </div>

          {isPhone && !embeddedCompact && (
            <div className="xy-dj-mobile-nav-orbs">
              {(offlineBusy || cloudSyncing) && (
                <button
                  type="button"
                  className="xy-dj-offline-progress-pill xy-telemetry-num"
                  aria-label={offlineBusy ? `典籍离线缓存中 ${offlineProgress?.percent ?? 0}%` : "云典后台同步中"}
                  data-testid="dianji-mobile-offline-pill"
                  onClick={onOpenOffline}
                >
                  <Download className="size-3 animate-pulse text-xy-accent" aria-hidden="true" />
                  <span>{offlineBusy ? `${offlineProgress?.percent ?? 0}%` : "同步中"}</span>
                </button>
              )}
              {onOpenCompanion && (
                <button
                  type="button"
                  className="xy-dj-mobile-orb-btn xy-dj-mobile-orb-btn--accent"
                  aria-label="灵枢伴读"
                  data-testid="dianji-companion-btn"
                  onClick={onOpenCompanion}
                >
                  <Sparkles className="size-[16px]" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                className="xy-dj-mobile-orb-btn"
                aria-label="更多书房设置"
                data-testid="dianji-mobile-more-btn"
                onClick={() => setMoreOpen(true)}
              >
                <MoreHorizontal className="size-[17px]" aria-hidden="true" />
                {offlineReady && <span className="xy-dj-orb-status-dot" aria-hidden="true" />}
              </button>
            </div>
          )}
        </div>

        {state.view !== "search" && (
          <form
            ref={omnibarRef}
            className="xy-dianji-omnibar xy-dj-ios-spotlight"
            onSubmit={(e) => {
              e.preventDefault();
              onLaunchFullSearch(quickQuery);
            }}
          >
            <SearchField
              size="sm"
              wrapperClassName="xy-dianji-omnibar-input-wrap"
              aria-label="搜书名、作者或全文检索古籍"
              clearLabel="清空检索词"
              value={quickQuery}
              onFocus={() => onSetOmnibarOpen(true)}
              onValueChange={(nextValue) => {
                onChangeQuickQuery(nextValue);
                onSetOmnibarOpen(true);
              }}
              onClear={onClearOmnibar}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  onSetOmnibarOpen(false);
                }
              }}
              placeholder={
                compactOmnibar
                  ? "搜书名、作者或 662 万字正文…"
                  : state.view === "shelf"
                    ? "搜书名、作者，或回车搜 662 万字正文…"
                    : "搜书名直达，或回车搜 662 万字正文…"
              }
            />
            <Button
              type="submit"
              size="xs"
              variant={quickQuery.trim() ? "default" : "ghost"}
              motionPreset="press"
              className="xy-dj-spotlight-go rounded-full"
              disabled={!quickQuery.trim()}
            >
              搜正文
            </Button>

            {showOmnibarDrop && (
              <div
                className="xy-dianji-omnibar-drop absolute inset-x-0 top-[calc(100%+8px)] z-[var(--xy-z-modal-menu)]"
                role="listbox"
                aria-label="典籍直达建议"
              >
                {omnibarMatches.length > 0 && (
                  <div className="xy-dianji-omnibar-group">
                    <div className="xy-dianji-omnibar-group-label">直达典籍</div>
                    {omnibarMatches.map((book) => (
                      <button
                        key={book.id}
                        type="button"
                        className="xy-dianji-omnibar-item"
                        onClick={() => onSelectOmnibarBook(book.id)}
                      >
                        <BookOpen className="size-3.5 shrink-0 text-xy-accent" />
                        <span className="xy-dianji-omnibar-book-title xuanyu-script-keep">
                          《{displayText(book.title)}》
                        </span>
                        <span className="xy-dianji-omnibar-book-meta xuanyu-script-keep">
                          {[book.dynasty || book.era, book.author ? displayText(book.author) : ""].filter(Boolean).join("·") || book.category}
                        </span>
                        <Badge variant="outline" className="ml-auto shrink-0 text-[10px]">
                          {book.category}
                        </Badge>
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  className="xy-dianji-omnibar-fullsearch"
                  onClick={() => onLaunchFullSearch(quickQuery)}
                >
                  <Search className="size-3.5 shrink-0 text-xy-accent" />
                  <span className="truncate">
                    在全库 662 万字正文中检索「{quickQuery.trim()}」
                  </span>
                  <span className="xy-dianji-omnibar-kbd">
                    回车 <ArrowUpRight className="size-3" />
                  </span>
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </>
  );
}
