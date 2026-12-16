import React, { useEffect, useMemo, useRef, useState } from "react";
import { LayoutGrid, List, Search } from "lucide-react";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent } from "../components/ui/dialog";
import { SegmentedControl } from "../components/ui/segmented-control";
import { fetchDianjiBook } from "./dianjiClient";
import { exportDianjiOfflineFile, type DianjiExportFormat } from "./dianjiExport";
import type { DianjiOfflineStatus } from "./dianjiOffline";
import type { DianjiListMode, DianjiRecentEntry, DianjiUiState } from "./dianjiState";
import {
  charCountText,
  filterBooks,
  pickCuratedClassics,
} from "./dianjiText";
import type {
  DianjiBookDetail,
  DianjiBookSummary,
  DianjiCatalogResponse,
  DianjiShelfSort,
  DianjiShelfSortDir,
} from "./dianjiTypes";
import { DianjiBookReliability } from "./shelf/DianjiBookReliability";
import { DianjiFullTextHint } from "./shelf/DianjiFullTextHint";
import { DianjiShelfFilters } from "./shelf/DianjiShelfFilters";
import {
  DianjiShelfCategorySidebar,
  DianjiShelfShowcase,
  DianjiShelfSpineGrid,
} from "./shelf/DianjiShelfSections";
import { DianjiShelfTable, type DianjiShelfGroup } from "./shelf/DianjiShelfTable";
import { PROVIDER_LABELS, matchesTitleQuery, sortShelfBooks } from "./shelf/shelfModel";
import "./shelf/dianji-shelf-filters.css";
import "./shelf/dianji-shelf-detail.css";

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
  const [catsExpanded, setCatsExpanded] = useState(false);
  const [visibleCount, setVisibleCount] = useState(SHELF_PAGE_SIZE);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const [drawerBook, setDrawerBook] = useState<DianjiBookDetail | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [exportBusy, setExportBusy] = useState<string>("");
  const [exportNotice, setExportNotice] = useState<string>("");

  const cachedBookIdSet = useMemo(
    () => new Set(offlineStatus?.cachedBookIds ?? []),
    [offlineStatus?.cachedBookIds],
  );

  const bookMap = useMemo(() => {
    const map = new Map<string, DianjiBookSummary>();
    for (const b of catalog.books) map.set(b.id, b);
    return map;
  }, [catalog.books]);

  const curated = useMemo(() => pickCuratedClassics(catalog.books), [catalog.books]);
  const trimmedQuery = shelfQuery.trim();
  const sortKey: DianjiShelfSort = state.shelfSort || "cat";
  const sortDir: DianjiShelfSortDir = state.shelfSortDir === "desc" ? "desc" : "asc";

  const inCategoryBooks = useMemo(
    () => (state.category ? catalog.books.filter((b) => b.category === state.category) : catalog.books),
    [catalog.books, state.category],
  );

  const queryPool = useMemo(
    () => (trimmedQuery ? inCategoryBooks.filter((b) => matchesTitleQuery(b, trimmedQuery)) : inCategoryBooks),
    [inCategoryBooks, trimmedQuery],
  );

  const filt = useMemo(
    () => ({
      completeness: state.filterCompleteness || "",
      era: state.filterEra || "",
      provider: state.filterProvider || "",
    }),
    [state.filterCompleteness, state.filterEra, state.filterProvider],
  );

  const filteredBooks = useMemo(() => filterBooks(queryPool, filt), [queryPool, filt]);

  const sortedBooks = useMemo(
    () => sortShelfBooks(filteredBooks, sortKey, sortDir),
    [filteredBooks, sortKey, sortDir],
  );

  const extraFilterCount = [filt.era, filt.completeness, filt.provider].filter(Boolean).length;
  const hasFilters = Boolean(state.category || extraFilterCount > 0 || trimmedQuery);

  useEffect(() => {
    setVisibleCount(SHELF_PAGE_SIZE);
  }, [
    state.category,
    state.filterCompleteness,
    state.filterEra,
    state.filterProvider,
    trimmedQuery,
    state.listMode,
    sortKey,
    sortDir,
  ]);

  const visibleBooks = useMemo(
    () => sortedBooks.slice(0, visibleCount),
    [sortedBooks, visibleCount],
  );
  const hasMoreBooks = visibleBooks.length < sortedBooks.length;
  const remainingBooks = Math.max(0, sortedBooks.length - visibleBooks.length);

  const tableGrouped = sortKey === "cat" && !state.category;
  const tableGroups = useMemo<DianjiShelfGroup[]>(() => {
    if (!tableGrouped) return [];
    const baseCats = sortDir === "desc" ? catalog.categories.slice().reverse() : catalog.categories;
    const byCat = new Map<string, DianjiBookSummary[]>();
    for (const b of visibleBooks) {
      const list = byCat.get(b.category);
      if (list) list.push(b);
      else byCat.set(b.category, [b]);
    }
    const ordered: DianjiShelfGroup[] = [];
    const seen = new Set<string>();
    for (const c of baseCats) {
      const items = byCat.get(c.name);
      if (items?.length) {
        ordered.push({ name: c.name, books: items });
        seen.add(c.name);
      }
    }
    for (const [name, items] of byCat.entries()) {
      if (!seen.has(name) && items.length) ordered.push({ name, books: items });
    }
    return ordered;
  }, [tableGrouped, sortDir, catalog.categories, visibleBooks]);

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

  const resetAllFilters = () => {
    onClearShelfQuery?.();
    onPatchState({
      category: "",
      filterCompleteness: "",
      filterEra: "",
      filterProvider: "",
    });
  };

  const clearShelfFiltersOnly = () => {
    onClearShelfQuery?.();
    onPatchState({
      filterCompleteness: "",
      filterEra: "",
      filterProvider: "",
    });
  };

  const handleSort = (nextKey: DianjiShelfSort) => {
    if (nextKey === sortKey) {
      onPatchState({ shelfSortDir: sortDir === "desc" ? "asc" : "desc" });
    } else {
      onPatchState({
        shelfSort: nextKey,
        shelfSortDir: nextKey === "chars" || nextKey === "vol" ? "desc" : "asc",
      });
    }
  };

  const openBookDrawer = async (book: DianjiBookSummary) => {
    setDrawerLoading(true);
    setExportNotice("");
    setDrawerBook({
      ...book,
      caveats: Array.isArray(book.caveats) ? book.caveats : [],
      source: book.source ?? {
        provider: book.provider ?? null,
        name: PROVIDER_LABELS[book.provider || ""] || book.provider || "玄语典籍库",
        url: null,
        license: null,
        licenseUrl: "",
        retrieved: null,
      },
      chapters: [],
    });
    try {
      const detail = await fetchDianjiBook(book.id);
      setDrawerBook({
        ...detail,
        caveats: Array.isArray(detail.caveats) ? detail.caveats : [],
      });
    } catch {
      // Keep summary data visible if chapter list fails.
    } finally {
      setDrawerLoading(false);
    }
  };

  const handleExportDrawerBook = async (format: DianjiExportFormat) => {
    if (!drawerBook || drawerBook.layout === "scan" || exportBusy) return;
    setExportNotice("");
    setExportBusy("准备打包…");
    try {
      const detail = drawerBook.chapters.length > 0 ? drawerBook : await fetchDianjiBook(drawerBook.id);
      const res = await exportDianjiOfflineFile({
        book: detail,
        scope: "book",
        format,
        layer: state.layer,
        onProgress: (done, total) => setExportBusy(`正在整理 ${done}/${total} 卷…`),
      });
      setExportNotice(
        `已导出《${displayText(detail.title)}》共 ${res.chapterCount} 卷（${res.filename}），已附完整来源与许可牌记。`,
      );
    } catch {
      setExportNotice("导出失败：请确认网络或本机离线书库可用后重试。");
    } finally {
      setExportBusy("");
    }
  };

  const totalChars = useMemo(
    () => filteredBooks.reduce((sum, b) => sum + (b.charCount || 0), 0),
    [filteredBooks],
  );
  const scanCount = useMemo(
    () => filteredBooks.filter((b) => b.layout === "scan").length,
    [filteredBooks],
  );
  const drawerRecent = useMemo(
    () => (drawerBook ? recent.find((r) => r.book === drawerBook.id) ?? null : null),
    [drawerBook, recent],
  );

  return (
    <div className="xy-dianji-shelf" data-testid="dianji-shelf">
      {!hasFilters && (
        <DianjiShelfShowcase recent={recent} curated={curated} bookMap={bookMap} displayText={displayText} onOpenBook={onOpenBook} />
      )}

      <div className="xy-dianji-shelf-layout">
        <DianjiShelfCategorySidebar
          categories={catalog.categories}
          totalBooks={catalog.books.length}
          activeCategory={state.category}
          catsExpanded={catsExpanded}
          onToggleExpanded={() => setCatsExpanded((v) => !v)}
          onSelectCategory={(category) => onPatchState({ category })}
        />

        <section className="xy-dianji-shelf-main" aria-label="典籍书目">
          <div className="xy-dianji-shelf-toolbar">
            <div className="xy-dianji-shelf-scope">
              <h2 className="xy-dianji-scope-title">{state.category || "全部典籍"}</h2>
              <span className="xy-telemetry-num text-xs text-xy-text-muted">
                {filteredBooks.length} / {catalog.books.length} 种 · {charCountText(totalChars)}
                {scanCount > 0 ? ` · 影印 ${scanCount} 种` : ""}
              </span>
            </div>

            <div className="xy-dianji-shelf-controls">
              <SegmentedControl<DianjiListMode>
                ariaLabel="书架视图模式"
                value={state.listMode}
                onValueChange={(listMode) => onPatchState({ listMode })}
                options={[
                  {
                    value: "spines",
                    label: (
                      <span className="inline-flex items-center gap-1">
                        <LayoutGrid className="size-3" />
                        书函
                      </span>
                    ),
                  },
                  {
                    value: "table",
                    label: (
                      <span className="inline-flex items-center gap-1">
                        <List className="size-3" />
                        书目表
                      </span>
                    ),
                  },
                ]}
              />
            </div>
          </div>

          <DianjiShelfFilters
            pool={queryPool}
            inCategoryCount={inCategoryBooks.length}
            matchedCount={filteredBooks.length}
            filt={filt}
            query={trimmedQuery}
            onPatchState={onPatchState}
            onClearQuery={onClearShelfQuery}
            onClearAll={clearShelfFiltersOnly}
          />

          {filteredBooks.length === 0 ? (
            <div className="xy-dianji-empty-shelf">
              <p className="text-sm font-medium text-xy-text">没有符合当前条件的典籍</p>
              <p className="mt-1 text-xs text-xy-text-muted">
                {trimmedQuery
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
                  清空筛选
                </Button>
              </div>
            </div>
          ) : state.listMode === "spines" ? (
            <DianjiShelfSpineGrid
              books={visibleBooks}
              trimmedQuery={trimmedQuery}
              offlineStatus={offlineStatus}
              cachedBookIdSet={cachedBookIdSet}
              displayText={displayText}
              onOpenBook={onOpenBook}
              onOpenDetail={(b) => void openBookDrawer(b)}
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
              onOpenDetail={(b) => void openBookDrawer(b)}
            />
          )}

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
            <DianjiFullTextHint query={trimmedQuery} titleHits={queryPool.length > 0} category={state.category} displayText={displayText} onSearchAll={onTriggerFullSearch} />
          )}
        </section>
      </div>

      <Dialog
        open={Boolean(drawerBook)}
        onOpenChange={(open) => {
          if (!open) setDrawerBook(null);
        }}
      >
        <DialogContent showCloseButton={false} className="sm:max-w-2xl p-0">
          {drawerBook && (
            <DianjiBookReliability
              book={drawerBook}
              loading={drawerLoading}
              recentEntry={drawerRecent}
              offlineStatus={offlineStatus}
              isCached={cachedBookIdSet.has(drawerBook.id)}
              exportBusy={exportBusy}
              exportNotice={exportNotice}
              displayText={displayText}
              onExport={(fmt) => void handleExportDrawerBook(fmt)}
              onOpenChapter={(bid, ch) => {
                setDrawerBook(null);
                onOpenBook(bid, ch);
              }}
              onClose={() => setDrawerBook(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
