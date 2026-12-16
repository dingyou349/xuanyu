import React, { type RefObject } from "react";
import { ArrowLeft, ArrowUpRight, BookMarked, BookOpen, CheckCircle2, Download, Scale, Search, WifiOff } from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { SearchField } from "../components/ui/search-field";
import { SegmentedControl } from "../components/ui/segmented-control";
import { TabNavigation } from "../components/ui/tab-navigation";
import type { DianjiOfflineProgress, DianjiOfflineStatus } from "./dianjiOffline";
import { DianjiFigurePackButton } from "./DianjiFigures";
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
  offlineStatus,
  offlineReady,
  offlineBusy,
  offlineProgress,
  quickQuery,
  showOmnibarDrop,
  omnibarMatches,
  omnibarRef,
  displayText = identityText,
  onBackToLidian,
  onChangeScriptDisplay,
  onOpenOffline,
  onOpenAbout,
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
  offlineStatus: DianjiOfflineStatus | null;
  offlineReady: boolean;
  offlineBusy: boolean;
  offlineProgress: DianjiOfflineProgress | null;
  quickQuery: string;
  showOmnibarDrop: boolean;
  omnibarMatches: DianjiBookSummary[];
  omnibarRef: RefObject<HTMLFormElement | null>;
  displayText?: (s: string) => string;
  onBackToLidian?: () => void;
  onChangeScriptDisplay?: (mode: DianjiScriptDisplay) => void;
  onOpenOffline: () => void;
  onOpenAbout: () => void;
  onSelectView: (view: DianjiViewMode) => void;
  onChangeQuickQuery: (value: string) => void;
  onSetOmnibarOpen: (open: boolean) => void;
  onClearOmnibar: () => void;
  onLaunchFullSearch: (query: string) => void;
  onSelectOmnibarBook: (bookId: string) => void;
}) {
  return (
    <>
      <header className="xy-dianji-header">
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
            <BookMarked className="size-4" />
          </span>
          <div className="xy-dianji-brand-copy">
            <div className="xy-dianji-brand-row">
              <h1 className="xy-dianji-title">典籍书房</h1>
              {offlineStatus && !offlineStatus.online && (
                <Badge variant="warning" className="text-[11px]">
                  <WifiOff className="mr-1 inline size-3" /> 离线阅览中
                </Badge>
              )}
            </div>
          </div>
        </div>

        <div className="xy-dianji-stats">
          {catalog && (
            <div className="xy-dianji-stat-strip" aria-label="典籍库统计">
              <span>{catalog.totals.books} 种</span>
              <span className="xy-dianji-stat-dot" aria-hidden="true">·</span>
              <span>{catalog.totals.chapters.toLocaleString()} 卷</span>
              <span className="xy-dianji-stat-dot" aria-hidden="true">·</span>
              <span>{charCountText(catalog.totals.chars)}</span>
              <span className="xy-dianji-stat-dot" aria-hidden="true">·</span>
              <span>{catalog.categories.length} 门类</span>
            </div>
          )}
          {onChangeScriptDisplay && (
            <div className="xy-dianji-script-switch xuanyu-script-keep" data-testid="dianji-header-script-toggle">
              <SegmentedControl<DianjiScriptDisplay>
                ariaLabel="典籍字形切换"
                size="xs"
                value={state.scriptDisplay}
                onValueChange={onChangeScriptDisplay}
                options={DIANJI_SCRIPT_OPTIONS}
              />
            </div>
          )}
          <Button
            variant={offlineReady ? "ghost" : "outline"}
            size="xs"
            onClick={onOpenOffline}
            data-testid="dianji-offline-btn"
          >
            {offlineBusy ? (
              <>
                <Download className="size-3.5 animate-pulse" />
                <span>缓存中 {offlineProgress?.percent ?? 0}%</span>
              </>
            ) : offlineReady ? (
              <>
                <CheckCircle2 className="size-3.5 text-xy-success" />
                <span>{offlineStatus?.mode === "bundled" ? "离线就绪" : "已离线就绪"}</span>
              </>
            ) : (
              <>
                <Download className="size-3.5" />
                <span>
                  离线阅读
                  {offlineStatus && offlineStatus.cachedBookCount > 0
                    ? ` (${offlineStatus.cachedBookCount} 部)`
                    : ""}
                </span>
              </>
            )}
          </Button>
          <DianjiFigurePackButton />
          <Button variant="ghost" size="xs" onClick={onOpenAbout}>
            <Scale className="size-3.5" /> 来源与许可
          </Button>
        </div>
      </header>

      <div className="xy-dianji-nav-bar">
        <TabNavigation<DianjiViewMode>
          aria-label="典籍功能切换"
          value={state.view}
          onValueChange={onSelectView}
          items={[
            { value: "shelf", label: "书架" },
            { value: "cloud", label: "我的云典" },
            { value: "search", label: "全文检索" },
            { value: "reader", label: state.bookId ? "正在阅读" : "阅读" },
            { value: "notebook", label: `笔记${noteCount > 0 ? ` (${noteCount})` : ""}` },
          ]}
        />

        {state.view !== "search" && (
          <form
            ref={omnibarRef}
            className="xy-dianji-omnibar"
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
                  ? "搜书名或全文…"
                  : state.view === "shelf"
                    ? "搜书名、作者，或回车搜 662 万字正文…"
                    : "搜书名直达，或回车搜 662 万字正文…"
              }
            />
            <Button type="submit" size="sm" variant="outline" disabled={!quickQuery.trim()}>
              搜正文
            </Button>

            {showOmnibarDrop && (
              <div
                className="xy-dianji-omnibar-drop absolute inset-x-0 top-[calc(100%+6px)] z-[var(--xy-z-modal-menu)]"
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
