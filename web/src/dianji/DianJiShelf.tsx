import React, { useEffect, useMemo, useRef, useState } from "react";
import { BookOpenCheck, LayoutGrid, Library, List, Search, Star } from "lucide-react";
import { MotionContentSwap, MotionSharedPill } from "../components/motion/MotionPrimitives";
import { Button } from "../components/ui/button";
import { SegmentedControl } from "../components/ui/segmented-control";
import { RESPONSIVE_QUERIES } from "../design/breakpoints";
import { useMediaQuery } from "../hooks/useMediaQuery";
import type { DianjiOfflineStatus } from "./dianjiOffline";
import {
  listDianjiFavorites,
  listDianjiMarks,
  listDianjiNotes,
  subscribeDianjiFavorites,
  subscribeDianjiNotes,
  toggleDianjiFavorite,
  type DianjiListMode,
  type DianjiRecentEntry,
  type DianjiUiState,
} from "./dianjiState";
import { charCountText, filterBooks, pickCuratedClassics } from "./dianjiText";
import type {
  DianjiBookSummary,
  DianjiCatalogResponse,
  DianjiShelfSort,
  DianjiShelfSortDir,
} from "./dianjiTypes";
import { DianjiFullTextHint } from "./shelf/DianjiFullTextHint";
import { DianjiShelfSpineGrid } from "./shelf/DianjiShelfBookCard";
import { DianjiShelfCategoryBar } from "./shelf/DianjiShelfCategoryBar";
import { DianjiShelfDetailDialog } from "./shelf/DianjiShelfDetailDialog";
import { DianjiShelfFilters, type DianjiShelfScope } from "./shelf/DianjiShelfFilters";
import { DianjiShelfMobileSheet } from "./shelf/DianjiShelfMobileSheet";
import { DianjiShelfShowcase } from "./shelf/DianjiShelfSections";
import { DianjiShelfTable, type DianjiShelfGroup } from "./shelf/DianjiShelfTable";
import { buildShelfTableGroups, matchesTitleQuery, sortShelfBooks } from "./shelf/shelfModel";
import "./shelf/dianji-cover-tokens.css";
import "./shelf/dianji-shelf-filters.css";
import "./shelf/dianji-shelf-detail.css";
import "./shelf/dianji-shelf-controls.css";
import "./shelf/dianji-shelf-bookshelf.css";
import "./shelf/dianji-shelf-bookshelf-adaptive.css";

export interface DianJiShelfProps {
  catalog: DianjiCatalogResponse;
  state: DianjiUiState;
  recent: DianjiRecentEntry[];
  offlineStatus?: DianjiOfflineStatus | null;
  shelfQuery?: string;
  displayText?: (s: string) => string;
  onClearShelfQuery?: () => void;
  onTriggerFullSearch?: (query: string, bookId?: string) => void;
  onPatchState: (patch: Partial<DianjiUiState>) => void;
  onOpenBook: (bookId: string, chapter?: number, paragraph?: number) => void;
}

const SHELF_PAGE_SIZE = 24;
const identityText = (s: string) => s;

function computeNotesCountByBook(): Map<string, number> {
  const counts = new Map<string, number>();
  for (const n of listDianjiNotes()) counts.set(n.book, (counts.get(n.book) || 0) + 1);
  for (const m of listDianjiMarks()) counts.set(m.book, (counts.get(m.book) || 0) + 1);
  return counts;
}

export function DianJiShelf({
  catalog,
  state,
  recent,
  offlineStatus = null,
  shelfQuery = "",
  displayText = identityText,
  onClearShelfQuery,
  onTriggerFullSearch,
  onPatchState,
  onOpenBook,
}: DianJiShelfProps) {
  const isPhone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });
  const [catsExpanded, setCatsExpanded] = useState(false);
  const [shelfScope, setShelfScope] = useState<DianjiShelfScope>("all");
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => listDianjiFavorites());
  const [notesCountByBook, setNotesCountByBook] = useState<Map<string, number>>(() => computeNotesCountByBook());
  const [visibleCount, setVisibleCount] = useState(SHELF_PAGE_SIZE);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const [detailTarget, setDetailTarget] = useState<DianjiBookSummary | null>(null);

  useEffect(() => subscribeDianjiFavorites(() => setFavoriteIds(listDianjiFavorites())), []);
  useEffect(() => subscribeDianjiNotes(() => setNotesCountByBook(computeNotesCountByBook())), []);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const cachedBookIdSet = useMemo(() => new Set(offlineStatus?.cachedBookIds ?? []), [offlineStatus?.cachedBookIds]);

  const bookMap = useMemo(() => {
    const map = new Map<string, DianjiBookSummary>();
    for (const b of catalog.books) map.set(b.id, b);
    return map;
  }, [catalog.books]);

  const recentByBook = useMemo(() => {
    const map = new Map<string, DianjiRecentEntry>();
    for (const r of recent) {
      if (!map.has(r.book)) map.set(r.book, r);
    }
    return map;
  }, [recent]);

  const recentTsByBook = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of recent) map.set(r.book, r.ts || 1);
    return map;
  }, [recent]);

  const readingCount = useMemo(() => catalog.books.filter((b) => recentByBook.has(b.id)).length, [catalog.books, recentByBook]);
  const favoritesCount = useMemo(() => catalog.books.filter((b) => favoriteSet.has(b.id)).length, [catalog.books, favoriteSet]);
  const curated = useMemo(() => pickCuratedClassics(catalog.books), [catalog.books]);
  const trimmedQuery = shelfQuery.trim();
  const sortKey: DianjiShelfSort = state.shelfSort || "cat";
  const sortDir: DianjiShelfSortDir = state.shelfSortDir === "desc" ? "desc" : "asc";

  const scopedBooks = useMemo(() => {
    if (shelfScope === "favorites") return catalog.books.filter((b) => favoriteSet.has(b.id));
    if (shelfScope === "reading") return catalog.books.filter((b) => recentByBook.has(b.id));
    return catalog.books;
  }, [catalog.books, shelfScope, favoriteSet, recentByBook]);
  const inCategoryBooks = useMemo(
    () => (state.category ? scopedBooks.filter((b) => b.category === state.category) : scopedBooks),
    [scopedBooks, state.category],
  );
  const queryPool = useMemo(
    () => (trimmedQuery ? inCategoryBooks.filter((b) => matchesTitleQuery(b, trimmedQuery)) : inCategoryBooks),
    [inCategoryBooks, trimmedQuery],
  );
  const filt = useMemo(
    () => ({ completeness: state.filterCompleteness || "", era: state.filterEra || "", provider: state.filterProvider || "" }),
    [state.filterCompleteness, state.filterEra, state.filterProvider],
  );
  const filteredBooks = useMemo(() => filterBooks(queryPool, filt), [queryPool, filt]);
  const sortedBooks = useMemo(
    () => sortShelfBooks(filteredBooks, sortKey, sortDir, recentTsByBook),
    [filteredBooks, sortKey, sortDir, recentTsByBook],
  );
  const extraFilterCount = [filt.era, filt.completeness, filt.provider].filter(Boolean).length;
  const hasFilters = Boolean(shelfScope !== "all" || state.category || extraFilterCount > 0 || trimmedQuery);

  useEffect(() => {
    setVisibleCount(SHELF_PAGE_SIZE);
  }, [shelfScope, state.category, state.filterCompleteness, state.filterEra, state.filterProvider, trimmedQuery, state.listMode, sortKey, sortDir]);

  const visibleBooks = useMemo(() => sortedBooks.slice(0, visibleCount), [sortedBooks, visibleCount]);
  const hasMoreBooks = visibleBooks.length < sortedBooks.length;
  const remainingBooks = Math.max(0, sortedBooks.length - visibleBooks.length);

  const tableGrouped = sortKey === "cat" && !state.category && shelfScope === "all";
  const tableGroups = useMemo<DianjiShelfGroup[]>(
    () => (tableGrouped ? buildShelfTableGroups(visibleBooks, catalog.categories, sortDir) : []),
    [tableGrouped, visibleBooks, catalog.categories, sortDir],
  );

  useEffect(() => {
    if (!hasMoreBooks) return undefined;
    const target = loadMoreSentinelRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) => Math.min(sortedBooks.length, prev + SHELF_PAGE_SIZE));
        }
      },
      { rootMargin: "240px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMoreBooks, sortedBooks.length]);

  const handleToggleFavorite = (bookId: string) => setFavoriteIds(toggleDianjiFavorite(bookId));
  const resetAllFilters = () => {
    setShelfScope("all");
    onClearShelfQuery?.();
    onPatchState({ category: "", filterCompleteness: "", filterEra: "", filterProvider: "" });
  };
  const clearShelfFiltersOnly = () => {
    setShelfScope("all");
    onClearShelfQuery?.();
    onPatchState({ filterCompleteness: "", filterEra: "", filterProvider: "" });
  };
  const handleSort = (nextKey: DianjiShelfSort) => {
    if (nextKey === sortKey) {
      onPatchState({ shelfSortDir: sortDir === "desc" ? "asc" : "desc" });
    } else {
      onPatchState({
        shelfSort: nextKey,
        shelfSortDir: nextKey === "chars" || nextKey === "vol" || nextKey === "recent" ? "desc" : "asc",
      });
    }
  };
  const handleSelectSort = (nextKey: DianjiShelfSort, nextDir: DianjiShelfSortDir) =>
    onPatchState({ shelfSort: nextKey, shelfSortDir: nextDir });

  const totalChars = useMemo(() => filteredBooks.reduce((sum, b) => sum + (b.charCount || 0), 0), [filteredBooks]);
  const scanCount = useMemo(() => filteredBooks.filter((b) => b.layout === "scan").length, [filteredBooks]);
  const drawerRecent = useMemo(
    () => (detailTarget ? recent.find((r) => r.book === detailTarget.id) ?? null : null),
    [detailTarget, recent],
  );

  const scopeHeading =
    shelfScope === "favorites"
      ? state.category
        ? `我的藏书 · ${state.category}`
        : "我的藏书"
      : shelfScope === "reading"
        ? state.category
          ? `在读典籍 · ${state.category}`
          : "在读典籍"
        : state.category || "全部典籍";

  const scopeTabs: ReadonlyArray<{ id: DianjiShelfScope; label: string; count: number; icon: React.ReactNode }> = [
    { id: "all", label: "全部", count: catalog.books.length, icon: <Library className="size-3" /> },
    { id: "reading", label: "在读", count: readingCount, icon: <BookOpenCheck className="size-3" /> },
    { id: "favorites", label: "我的藏书", count: favoritesCount, icon: <Star className="size-3" /> },
  ];

  return (
    <div className="xy-dianji-shelf" data-testid="dianji-shelf">
      {!hasFilters && (
        <DianjiShelfShowcase
          recent={recent}
          curated={curated}
          bookMap={bookMap}
          favoriteSet={favoriteSet}
          displayText={displayText}
          onToggleFavorite={handleToggleFavorite}
          onOpenBook={onOpenBook}
        />
      )}

      <div className="xy-dianji-shelf-layout xy-dj-shelf-single-col">
        <section className="xy-dianji-shelf-main" aria-label="典籍书目">
          {isPhone ? (
            <DianjiShelfMobileSheet
              categories={catalog.categories}
              totalBooks={catalog.books.length}
              readingCount={readingCount}
              favoritesCount={favoritesCount}
              shelfScope={shelfScope}
              pool={queryPool}
              matchedCount={filteredBooks.length}
              activeCategory={state.category}
              listMode={state.listMode}
              sortKey={sortKey}
              filt={filt}
              onChangeScope={setShelfScope}
              onSelectSort={handleSelectSort}
              onPatchState={onPatchState}
              onResetAll={resetAllFilters}
            />
          ) : (
            <div className="xy-dj-shelf-control-deck">
              <div className="xy-dianji-shelf-toolbar">
                <div className="xy-dianji-shelf-scope">
                  <h2 className="xy-dianji-scope-title">{scopeHeading}</h2>
                  <span className="xy-telemetry-num text-xs text-xy-text-muted">
                    {filteredBooks.length} / {catalog.books.length} 种 · {charCountText(totalChars)}
                    {scanCount > 0 ? ` · 影印 ${scanCount} 种` : ""}
                  </span>
                </div>

                <div className="xy-dianji-shelf-controls">
                  <div className="xy-dj-scope-pills" role="group" aria-label="书房藏书范围">
                    {scopeTabs.map((tab) => {
                      const active = shelfScope === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          className={`xy-dj-scope-pill relative isolate${active ? " is-active" : ""}`}
                          aria-pressed={active}
                          onClick={() => setShelfScope(tab.id)}
                        >
                          {active && (
                            <MotionSharedPill
                              layoutId="dianji-shelf-scope-pill"
                              layoutDependency={shelfScope}
                              className="xy-dj-scope-pill-bg"
                            />
                          )}
                          {tab.icon}
                          <span>{tab.label}</span>
                          <span className="xy-dj-scope-pill-num xy-telemetry-num">{tab.count}</span>
                        </button>
                      );
                    })}
                  </div>

                  <SegmentedControl<DianjiListMode>
                    ariaLabel="书架视图模式"
                    value={state.listMode}
                    onValueChange={(listMode) => onPatchState({ listMode })}
                    options={[
                      { value: "spines", label: <span className="inline-flex items-center gap-1"><LayoutGrid className="size-3" />书函</span> },
                      { value: "table", label: <span className="inline-flex items-center gap-1"><List className="size-3" />书目表</span> },
                    ]}
                  />
                </div>
              </div>

              <DianjiShelfCategoryBar
                categories={catalog.categories}
                totalBooks={catalog.books.length}
                activeCategory={state.category}
                expanded={catsExpanded}
                onToggleExpanded={() => setCatsExpanded((v) => !v)}
                onSelectCategory={(category) => onPatchState({ category })}
              />

              <DianjiShelfFilters
                pool={queryPool}
                inCategoryCount={inCategoryBooks.length}
                matchedCount={filteredBooks.length}
                filt={filt}
                query={trimmedQuery}
                sortKey={sortKey}
                sortDir={sortDir}
                shelfScope={shelfScope}
                onSelectSort={handleSelectSort}
                onPatchState={onPatchState}
                onResetScope={() => setShelfScope("all")}
                onClearQuery={onClearShelfQuery}
                onClearAll={clearShelfFiltersOnly}
              />
            </div>
          )}

          <MotionContentSwap contentKey={`${state.listMode}:${shelfScope}:${state.category || "all"}`}>
            {filteredBooks.length === 0 ? (
              <div className="xy-dianji-empty-shelf">
                <p className="text-sm font-medium text-xy-text">
                  {shelfScope === "favorites" && favoritesCount === 0
                    ? "你的藏书架还是空的"
                    : shelfScope === "reading" && readingCount === 0
                      ? "还没有正在研读的典籍"
                      : "没有符合当前条件的典籍"}
                </p>
                <p className="mt-1 text-xs text-xy-text-muted">
                  {shelfScope === "favorites" && favoritesCount === 0
                    ? "点任意书封右上角的星标，即可把常读经典收入「我的藏书」。"
                    : shelfScope === "reading" && readingCount === 0
                      ? "任选一部典籍开卷研读，系统会自动记住你读到的卷目与段落。"
                      : trimmedQuery
                        ? `书目中未找到「${trimmedQuery}」，你可以直接到全库正文中检索此词。`
                        : "请尝试放宽时代、完残或门类筛选条件。"}
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  {trimmedQuery && onTriggerFullSearch && (
                    <Button size="sm" onClick={() => onTriggerFullSearch(trimmedQuery)}>
                      <Search className="size-3.5" /> 在全库正文中检索「{trimmedQuery}」
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={resetAllFilters}>
                    {shelfScope !== "all" ? "返回全部典籍" : "清空筛选"}
                  </Button>
                </div>
              </div>
            ) : state.listMode === "spines" ? (
              <DianjiShelfSpineGrid
                books={visibleBooks}
                trimmedQuery={trimmedQuery}
                offlineStatus={offlineStatus}
                cachedBookIdSet={cachedBookIdSet}
                favoriteSet={favoriteSet}
                recentByBook={recentByBook}
                notesCountByBook={notesCountByBook}
                displayText={displayText}
                onToggleFavorite={handleToggleFavorite}
                onOpenBook={onOpenBook}
                onOpenDetail={(b) => setDetailTarget(b)}
              />
            ) : (
              <DianjiShelfTable
                books={visibleBooks}
                groups={tableGroups}
                grouped={tableGrouped}
                sortKey={sortKey}
                sortDir={sortDir}
                query={trimmedQuery}
                displayText={displayText}
                onSort={handleSort}
                onOpenBook={onOpenBook}
                onOpenDetail={(b) => setDetailTarget(b)}
              />
            )}
          </MotionContentSwap>

          {hasMoreBooks && sortedBooks.length > 0 && (
            <div className="xy-dianji-shelf-pagination" ref={loadMoreSentinelRef}>
              <span className="xy-telemetry-num text-xs text-xy-text-muted">
                已展示 {visibleBooks.length} / {sortedBooks.length} 种典籍
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setVisibleCount((prev) => Math.min(sortedBooks.length, prev + SHELF_PAGE_SIZE))}
              >
                加载更多（余 {remainingBooks} 种）
              </Button>
            </div>
          )}

          {trimmedQuery && onTriggerFullSearch && (
            <DianjiFullTextHint
              query={trimmedQuery}
              titleHits={queryPool.length > 0}
              category={state.category}
              displayText={displayText}
              onSearchAll={onTriggerFullSearch}
            />
          )}
        </section>
      </div>

      <DianjiShelfDetailDialog
        bookSummary={detailTarget}
        recentEntry={drawerRecent}
        offlineStatus={offlineStatus}
        isCached={Boolean(detailTarget && cachedBookIdSet.has(detailTarget.id))}
        layer={state.layer}
        displayText={displayText}
        onOpenChapter={(bid, ch) => onOpenBook(bid, ch)}
        onClose={() => setDetailTarget(null)}
      />
    </div>
  );
}
