import React, { useEffect, useMemo, useRef, useState } from "react";
import { SegmentedControl } from "../components/ui/segmented-control";
import { dianjiErrorText, searchDianji } from "./dianjiClient";
import {
  clearDianjiSearchHistory,
  listDianjiSearchHistory,
  pushDianjiSearchHistory,
} from "./dianjiState";
import type { CiteFormatKey } from "./dianjiText";
import type { DianjiCatalogResponse, DianjiSearchResponse } from "./dianjiTypes";
import type { DianjiAskAiPayload } from "./DianJiWorkspace";
import { useEntityIndex } from "./useEntityIndex";
import {
  ALSO_MAX,
  DianjiGraphView,
  GRAPH_DOCK_MIN,
  GRAPH_TEXTS,
} from "./search/DianjiGraphView";
import { DianjiSearchBar, DianjiSearchFilterChips, type SearchSort } from "./search/DianjiSearchBar";
import { DianjiSearchCharts } from "./search/DianjiSearchCharts";
import { DianjiSearchLanding } from "./search/DianjiSearchLanding";
import {
  DianjiSearchPeekDialog,
  type SearchPeekTarget,
} from "./search/DianjiSearchPeekDialog";
import { DianjiSearchResultList, type SearchViewMode } from "./search/DianjiSearchResultList";
import { consumePendingSearchCarry } from "./search/searchCarry";
import "./search/dianji-search-charts.css";

export interface DianJiSearchProps {
  initialQuery: string;
  catalog?: DianjiCatalogResponse | null;
  citeFormat?: CiteFormatKey;
  displayText?: (s: string) => string;
  onQueryChange: (q: string) => void;
  onOpenHit: (bookId: string, chapter: number, paragraph: number, highlightQueries: string[]) => void;
  onAskAiQuote?: (payload: DianjiAskAiPayload) => void;
}

const PAGE_SIZE = 60;
const identityText = (s: string) => s;

export function DianJiSearch({
  initialQuery,
  catalog = null,
  citeFormat = "short",
  displayText = identityText,
  onQueryChange,
  onOpenHit,
  onAskAiQuote,
}: DianJiSearchProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [rootWidth, setRootWidth] = useState<number>(() =>
    typeof window !== "undefined" && typeof window.innerWidth === "number" ? window.innerWidth : 0,
  );
  const [input, setInput] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [sort, setSort] = useState<SearchSort>("relevance");
  const [viewMode, setViewMode] = useState<SearchViewMode>("books");
  const [bodyOnly, setBodyOnly] = useState(false);
  const [exact, setExact] = useState(false);
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [selectedEras, setSelectedEras] = useState<string[]>([]);
  const [selectedBooks, setSelectedBooks] = useState<string[]>(() => {
    const carry = consumePendingSearchCarry(initialQuery);
    return carry?.books ? carry.books.slice(0, 20) : [];
  });
  const [also, setAlso] = useState<string[]>([]);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [textsError, setTextsError] = useState("");
  const [result, setResult] = useState<DianjiSearchResponse | null>(null);
  const [history, setHistory] = useState<string[]>(() => listDianjiSearchHistory());
  const [expandedBooks, setExpandedBooks] = useState<Record<string, boolean>>({});
  const [graphOpen, setGraphOpen] = useState(false);
  const [peekTarget, setPeekTarget] = useState<SearchPeekTarget | null>(null);

  const entityIndex = useEntityIndex(true);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver((entries) => {
      const cw = entries[0]?.contentRect?.width ?? 0;
      if (cw > 0) setRootWidth(Math.round(cw));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (initialQuery && initialQuery !== activeQuery) {
      const carry = consumePendingSearchCarry(initialQuery);
      setInput(initialQuery);
      setActiveQuery(initialQuery);
      setSelectedCats([]);
      setSelectedEras([]);
      setSelectedBooks(carry?.books ? carry.books.slice(0, 20) : []);
      setAlso([]);
      setOffset(0);
      setHistory(pushDianjiSearchHistory(initialQuery));
    }
  }, [initialQuery]);

  const dockGraph = rootWidth >= GRAPH_DOCK_MIN;
  const wantTexts = offset === 0 && (dockGraph || graphOpen);
  const wantTextsRef = useRef(wantTexts);
  wantTextsRef.current = wantTexts;

  useEffect(() => {
    const q = activeQuery.trim();
    if (!q) {
      setResult(null);
      setError("");
      setTextsError("");
      return undefined;
    }
    const ctrl = new AbortController();
    setLoading(true);
    setError("");
    setTextsError("");
    searchDianji(
      {
        q,
        categories: selectedCats,
        eras: selectedEras,
        books: selectedBooks,
        also,
        sort,
        bodyOnly,
        exact,
        offset,
        limit: PAGE_SIZE,
        texts: wantTextsRef.current ? GRAPH_TEXTS : 0,
      },
      ctrl.signal,
    )
      .then((res) => {
        if (!ctrl.signal.aborted) {
          setResult(res);
          setExpandedBooks({});
        }
      })
      .catch((err) => {
        if (!ctrl.signal.aborted) setError(dianjiErrorText(err));
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [activeQuery, selectedCats, selectedEras, selectedBooks, also, sort, bodyOnly, exact, offset]);

  const needTexts =
    Boolean(activeQuery.trim()) &&
    (dockGraph || graphOpen) &&
    Boolean(result && result.totalHits > 0) &&
    !Array.isArray(result?.paraTexts) &&
    !loading &&
    !textsError;

  useEffect(() => {
    if (!needTexts || !result) return undefined;
    const ctrl = new AbortController();
    const targetRes = result;
    searchDianji(
      {
        q: activeQuery.trim(),
        categories: selectedCats,
        eras: selectedEras,
        books: selectedBooks,
        also,
        sort,
        bodyOnly,
        exact,
        offset: 0,
        limit: 1,
        texts: GRAPH_TEXTS,
      },
      ctrl.signal,
    )
      .then((r) => {
        if (ctrl.signal.aborted) return;
        setResult((cur) =>
          cur === targetRes
            ? { ...cur, paraTexts: r.paraTexts || [], textsTruncated: Boolean(r.textsTruncated) }
            : cur,
        );
      })
      .catch((err) => {
        if (!ctrl.signal.aborted) setTextsError(dianjiErrorText(err));
      });
    return () => ctrl.abort();
  }, [needTexts, result, activeQuery, selectedCats, selectedEras, selectedBooks, also, sort, bodyOnly, exact]);

  const runSearch = (rawQuery: string) => {
    const q = rawQuery.trim();
    setSelectedCats([]);
    setSelectedEras([]);
    setSelectedBooks([]);
    setAlso([]);
    setOffset(0);
    setInput(q);
    setActiveQuery(q);
    onQueryChange(q);
    if (q) setHistory(pushDianjiSearchHistory(q));
  };

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    runSearch(input);
  };

  const toggleIn = (list: string[], val: string, setter: (next: string[]) => void) => {
    setOffset(0);
    setter(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  const addAlso = (word: string) => {
    const clean = word.trim();
    if (!clean) return;
    setOffset(0);
    setAlso((prev) => (prev.includes(clean) || prev.length >= ALSO_MAX ? prev : [...prev, clean]));
  };

  const highlightTerms = useMemo(() => {
    if (!result) return [];
    const alsoFlat = (result.also || []).flat();
    return [...(result.queries || []), ...alsoFlat, ...also].filter(Boolean);
  }, [result, also]);

  const bookTitleOf = (bookId: string): string => {
    const inFacet = result?.facets?.book?.find((b) => b.id === bookId);
    if (inFacet) return displayText(inFacet.title);
    const inCatalog = catalog?.books?.find((b) => b.id === bookId);
    if (inCatalog) return displayText(inCatalog.title);
    const inIndex = entityIndex.books.find((b) => b.id === bookId);
    return displayText(inIndex?.title || bookId);
  };

  const totalParas = result?.totalParas ?? result?.hits.length ?? 0;
  const hasBookGroups = Boolean(result && result.books && result.books.length > 0);
  const effectiveViewMode: SearchViewMode = viewMode === "books" && hasBookGroups ? "books" : "hits";
  const showGraph = Boolean(result && result.totalHits > 0 && (dockGraph || graphOpen));
  const filterChips = [
    ...selectedCats.map((k) => ({
      key: `c:${k}`,
      text: `门类 · ${k}`,
      isAlso: false,
      keepScript: false,
      drop: () => toggleIn(selectedCats, k, setSelectedCats),
    })),
    ...selectedEras.map((k) => ({
      key: `e:${k}`,
      text: `时代 · ${k}`,
      isAlso: false,
      keepScript: false,
      drop: () => toggleIn(selectedEras, k, setSelectedEras),
    })),
    ...selectedBooks.map((k) => ({
      key: `b:${k}`,
      text: `《${bookTitleOf(k)}》`,
      isAlso: false,
      keepScript: true,
      drop: () => toggleIn(selectedBooks, k, setSelectedBooks),
    })),
    ...also.map((w) => ({
      key: `a:${w}`,
      text: `同段还要有「${w}」`,
      isAlso: true,
      keepScript: true,
      drop: () => {
        setOffset(0);
        setAlso((prev) => prev.filter((x) => x !== w));
      },
    })),
  ];

  return (
    <div ref={rootRef} data-testid="dianji-search" className="xy-dianji-search">
      <DianjiSearchBar
        input={input}
        loading={loading}
        bodyOnly={bodyOnly}
        exact={exact}
        sort={sort}
        showGraphToggle={Boolean(!dockGraph && result && result.totalHits > 0)}
        graphOpen={graphOpen}
        onChangeInput={setInput}
        onSubmit={submit}
        onClearInput={() => runSearch("")}
        onChangeBodyOnly={(checked) => {
          setOffset(0);
          setBodyOnly(checked);
        }}
        onChangeExact={(checked) => {
          setOffset(0);
          setExact(checked);
        }}
        onChangeSort={(v) => {
          setOffset(0);
          setSort(v);
        }}
        onToggleGraph={() => setGraphOpen((v) => !v)}
      />

      {error && (
        <div className="mb-4 rounded-lg border border-xy-danger bg-xy-surface p-3 text-sm text-xy-danger">
          {error}
        </div>
      )}

      {!activeQuery.trim() && (
        <DianjiSearchLanding
          history={history}
          onRunSearch={runSearch}
          onClearHistory={() => {
            clearDianjiSearchHistory();
            setHistory([]);
          }}
        />
      )}

      {result && activeQuery.trim() && (
        <div className="xy-dj-search-workbench">
          <div className="xy-dj-search-main">
            <DianjiSearchFilterChips
              chips={filterChips}
              onClearAll={() => {
                setSelectedCats([]);
                setSelectedEras([]);
                setSelectedBooks([]);
                setAlso([]);
                setOffset(0);
              }}
            />

            {(result.totalHits > 0 ||
              selectedCats.length > 0 ||
              selectedEras.length > 0 ||
              selectedBooks.length > 0) && (
              <DianjiSearchCharts
                facets={result.facets}
                selectedCats={selectedCats}
                selectedEras={selectedEras}
                selectedBooks={selectedBooks}
                bookTitle={bookTitleOf}
                displayText={displayText}
                onToggleCategory={(name) => toggleIn(selectedCats, name, setSelectedCats)}
                onToggleEra={(name) => toggleIn(selectedEras, name, setSelectedEras)}
                onToggleBook={(id) => toggleIn(selectedBooks, id, setSelectedBooks)}
              />
            )}

            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-xy-text-muted">
              <div className="xy-telemetry-num flex flex-wrap items-center gap-1.5">
                <span>
                  共命中 <strong className="text-xy-text">{result.bookHits}</strong> 本书 ·{" "}
                  <strong className="text-xy-text">{totalParas}</strong> 段（{result.totalHits} 处）
                </span>
                {result.queries.length > 1 && (
                  <span className="text-xy-text-muted">· 词形：{result.queries.join(" / ")}</span>
                )}
                <span className="opacity-70">· {result.elapsedMs} ms</span>
              </div>

              {hasBookGroups && (
                <SegmentedControl<SearchViewMode>
                  ariaLabel="检索结果展示视图"
                  value={effectiveViewMode}
                  onValueChange={setViewMode}
                  options={[
                    { value: "books", label: `按书聚合 (${result.books.length})` },
                    { value: "hits", label: "逐段精览" },
                  ]}
                />
              )}
            </div>

            <DianjiSearchResultList
              result={result}
              effectiveViewMode={effectiveViewMode}
              highlightTerms={highlightTerms}
              expandedBooks={expandedBooks}
              offset={offset}
              pageSize={PAGE_SIZE}
              totalParas={totalParas}
              displayText={displayText}
              onToggleExpandBook={(bookId) => setExpandedBooks((prev) => ({ ...prev, [bookId]: !prev[bookId] }))}
              onChangeOffset={setOffset}
              onPeek={setPeekTarget}
              onOpenHit={onOpenHit}
            />
          </div>

          {showGraph && (
            <div
              className={`xy-dj-graph-wrap${dockGraph ? "" : " is-float"}`}
              onKeyDown={(e) => {
                if (!dockGraph && e.key === "Escape") {
                  e.stopPropagation();
                  setGraphOpen(false);
                }
              }}
            >
              <DianjiGraphView
                q={activeQuery.trim()}
                res={result}
                index={entityIndex}
                also={also}
                alsoMax={ALSO_MAX}
                onlyBooks={selectedBooks}
                bookTitle={bookTitleOf}
                textsErr={textsError}
                onRetryTexts={() => setTextsError("")}
                onSearch={(w) => runSearch(w)}
                onAlso={addAlso}
                onOnlyBook={(bookId) => {
                  setOffset(0);
                  setSelectedBooks([bookId]);
                }}
                onOpenBook={(bookId) => onOpenHit(bookId, 0, 0, highlightTerms)}
                onOpenPara={(at) => onOpenHit(at.bookId, at.chapter, at.paragraph, highlightTerms)}
                onClose={dockGraph ? null : () => setGraphOpen(false)}
              />
            </div>
          )}
        </div>
      )}

      <DianjiSearchPeekDialog
        target={peekTarget}
        highlightQueries={highlightTerms}
        citeFormat={citeFormat}
        displayText={displayText}
        onClose={() => setPeekTarget(null)}
        onOpenHit={onOpenHit}
        onAskAiQuote={onAskAiQuote}
      />
    </div>
  );
}
