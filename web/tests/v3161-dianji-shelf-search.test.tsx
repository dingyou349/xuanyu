import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  __resetDianjiCacheForTests,
  __setDianjiTransportForTests,
} from "../src/dianji/dianjiClient";
import { loadDianjiState, type DianjiUiState } from "../src/dianji/dianjiState";
import { DianJiShelf } from "../src/dianji/DianJiShelf";
import { DianJiSearch } from "../src/dianji/DianJiSearch";
import {
  byLine,
  completenessTone,
  computeShelfFilterCounts,
  coverTitle,
  dynastyShort,
  hiddenTableCols,
  matchesTitleQuery,
  readingShort,
  sortShelfBooks,
  splitTitleHit,
  urlSegments,
} from "../src/dianji/shelf/shelfModel";
import {
  DianjiSearchCharts,
  earliestEra,
  withSelected,
} from "../src/dianji/search/DianjiSearchCharts";
import {
  DianjiGraphView,
  graphWhere,
  nodeLabel,
} from "../src/dianji/search/DianjiGraphView";
import {
  buildEntityMatcher,
  entitySurfaces,
  saveUserTerm,
} from "../src/dianji/dianjiEntities";
import { __resetEntitySourcesForTests } from "../src/dianji/useEntityIndex";
import { validateReadOnlyToolCalls } from "../src/ai/readOnlyTools";
import { readDianjiToolData } from "../src/ai/dianjiReadTools";
import { readOnlyToolDefinitions } from "../src/ai/readOnlyToolExecutor";
import { setRareGlyphProbe } from "../src/platform/rareChars";
import type {
  DianjiBookDetail,
  DianjiBookSummary,
  DianjiCatalogResponse,
  DianjiSearchResponse,
} from "../src/dianji/dianjiTypes";

const BOOKS: DianjiBookSummary[] = [
  {
    id: "book-dts",
    title: "滴天髓（任氏闡微本）",
    author: "舊題京圖撰",
    dynasty: "明清傳本；具体刊刻年代待据扉页核验",
    era: "清",
    category: "八字",
    completeness: "complete",
    completenessLabel: "足本",
    charCount: 16000,
    chapterCount: 2,
    provider: "kanripo",
    source: {
      provider: "kanripo",
      name: "漢籍リポジトリ",
      url: "https://www.kanripo.org/text/KR3g0099/abcdefghijklmnopqrstuvwxyz0123",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
      retrieved: "2026-10-01",
    },
    edition: "四庫全書本",
    editionNote: "據清末精校本排印",
    caveats: ["部分注文由後人增補"],
    readingStatus: "source-punctuation-reflowed",
    punctuationStatus: "source",
    figureCount: 0,
    missingFigureCount: 0,
    layout: "reflow",
    headCount: 8,
    scanPages: 0,
  },
  {
    id: "book-smth",
    title: "三命通會",
    author: "萬民英",
    dynasty: "明",
    era: "明",
    category: "八字",
    completeness: "partial",
    completenessLabel: "残本",
    charCount: 510000,
    chapterCount: 12,
    provider: "kanripo",
    source: {
      provider: "kanripo",
      name: "漢籍リポジトリ",
      url: "https://www.kanripo.org/text/KR3g0042",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
      retrieved: "2026-10-01",
    },
    edition: "文淵閣四庫全書本",
    editionNote: null,
    caveats: [],
    readingStatus: "machine-punctuated-initial",
    punctuationStatus: "machine",
    figureCount: 2,
    missingFigureCount: 1,
    layout: "reflow",
    headCount: 60,
    scanPages: 0,
  },
  {
    id: "book-bsqs",
    title: "卜筮全書",
    author: "",
    dynasty: "",
    era: "年代待考",
    category: "六爻",
    completeness: "scan-only",
    completenessLabel: "影印本",
    charCount: 0,
    chapterCount: 9,
    provider: "commons",
    source: {
      provider: "commons",
      name: "维基共享影印",
      url: "https://commons.wikimedia.org/wiki/File:BSQS.pdf",
      license: "Public Domain",
      licenseUrl: "",
      retrieved: "2026-10-01",
    },
    edition: "清刻影印本",
    editionNote: null,
    caveats: [],
    readingStatus: "scan-only",
    punctuationStatus: "none",
    figureCount: 0,
    missingFigureCount: 0,
    layout: "scan",
    headCount: 0,
    scanPages: 752,
    scans: [
      { file: "BSQS-1.pdf", pages: 120, title: "第一册" },
      { file: "BSQS-2.pdf", pages: 632, title: "第二册" },
    ],
  },
  {
    id: "book-bszz",
    title: "卜筮正宗",
    author: "王洪緒",
    dynasty: "清",
    era: "清",
    category: "六爻",
    completeness: "fragment",
    completenessLabel: "残卷",
    charCount: 3000,
    chapterCount: 1,
    provider: "wikisource",
    source: {
      provider: "wikisource",
      name: "中文维基文库",
      url: "https://zh.wikisource.org/wiki/卜筮正宗",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
      retrieved: "2026-10-01",
    },
    edition: null,
    editionNote: null,
    caveats: [],
    readingStatus: "source-unpunctuated",
    punctuationStatus: "none",
    figureCount: 0,
    missingFigureCount: 0,
    layout: "reflow",
    headCount: 2,
    scanPages: 0,
  },
];

const CATALOG: DianjiCatalogResponse = {
  categories: [
    { name: "八字", count: 2 },
    { name: "六爻", count: 2 },
  ],
  books: BOOKS,
  totals: { books: 4, chapters: 24, chars: 529000 },
  generated: "2026-10-01",
};

beforeEach(() => {
  localStorage.clear();
  __resetDianjiCacheForTests();
  __setDianjiTransportForTests(null);
  __resetEntitySourcesForTests();
  setRareGlyphProbe(null);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("shelfModel pure calculations (v3.16.1)", () => {
  it("splits parenthetical notes, shortens dynasty, and highlights surrogate-pair titles safely", () => {
    expect(coverTitle("滴天髓（任氏闡微本）")).toEqual({ main: "滴天髓", note: "任氏闡微本" });
    expect(coverTitle("三命通會(四庫本)")).toEqual({ main: "三命通會", note: "四庫本" });
    expect(dynastyShort(BOOKS[0].dynasty)).toBe("明清傳本");
    expect(byLine(BOOKS[0])).toBe("明清傳本 · 舊題京圖撰");
    expect(byLine(BOOKS[0], true)).toBe(`${BOOKS[0].dynasty} · 舊題京圖撰`);
    expect(byLine(BOOKS[2])).toBe("佚名");

    expect(matchesTitleQuery(BOOKS[1], "三命")).toBe(true);
    expect(matchesTitleQuery(BOOKS[1], "萬民")).toBe(true);
    expect(matchesTitleQuery(BOOKS[1], "通會萬")).toBe(false);
    expect(matchesTitleQuery(BOOKS[1], "  ")).toBe(true);

    expect(splitTitleHit("三命通會", "通會")).toEqual([
      { text: "三命", hit: false },
      { text: "通會", hit: true },
    ]);
    expect(splitTitleHit("\u{20000}命理", "命")).toEqual([
      { text: "\u{20000}", hit: false },
      { text: "命", hit: true },
      { text: "理", hit: false },
    ]);
  });

  it("sorts all 6 columns accurately with scan-only books always last on chars", () => {
    const ids = (list: DianjiBookSummary[]) => list.map((b) => b.id);
    expect(ids(sortShelfBooks(BOOKS, "cat", "asc"))).toEqual([
      "book-dts",
      "book-smth",
      "book-bsqs",
      "book-bszz",
    ]);
    expect(ids(sortShelfBooks(BOOKS, "cat", "desc"))).toEqual([
      "book-bszz",
      "book-bsqs",
      "book-smth",
      "book-dts",
    ]);
    // chars: scan-only stays last in BOTH asc and desc
    expect(ids(sortShelfBooks(BOOKS, "chars", "asc"))).toEqual([
      "book-bszz",
      "book-dts",
      "book-smth",
      "book-bsqs",
    ]);
    expect(ids(sortShelfBooks(BOOKS, "chars", "desc"))).toEqual([
      "book-smth",
      "book-dts",
      "book-bszz",
      "book-bsqs",
    ]);
    expect(ids(sortShelfBooks(BOOKS, "vol", "desc"))).toEqual([
      "book-smth",
      "book-bsqs",
      "book-dts",
      "book-bszz",
    ]);
    expect(ids(sortShelfBooks(BOOKS, "comp", "asc"))).toEqual([
      "book-dts",
      "book-smth",
      "book-bszz",
      "book-bsqs",
    ]);
    expect(ids(sortShelfBooks(BOOKS, "author", "asc"))).toEqual([
      "book-dts",
      "book-smth",
      "book-bszz",
      "book-bsqs",
    ]);
    expect(sortShelfBooks(BOOKS, "title", "asc")).not.toBe(BOOKS);
  });

  it("computes cross-counted filter tallies, reliability labels, URL segments, and narrow columns", () => {
    const counts = computeShelfFilterCounts(BOOKS, {
      completeness: "complete",
      era: "",
      provider: "",
    });
    // Completeness ignores itself -> counts all 4 books; era respects completeness=complete -> only 清 (1)
    expect(counts.completenessAll).toBe(4);
    expect(counts.era["清"]).toBe(1);
    expect(counts.era["明"]).toBeUndefined();

    expect(readingShort("source-punctuation-reflowed")).toEqual({ label: "来源自带", tone: "good" });
    expect(readingShort("machine-punctuated-initial")).toEqual({ label: "机器初步", tone: "warn" });
    expect(readingShort("scan-only")).toEqual({ label: "无文字", tone: "info" });
    expect(readingShort("")).toEqual({ label: "未登记", tone: "warn" });
    expect(completenessTone("partial")).toBe("warn");

    const segs = urlSegments(BOOKS[0].source.url);
    expect(segs.map((s) => s.text).join("")).toBe(BOOKS[0].source.url);
    expect(segs.at(-1)?.keep).toBe(false);

    expect(hiddenTableCols("tight", "vol")).toEqual(["cat"]);
    expect(hiddenTableCols("tighter", "chars")).toEqual(["cat", "vol", "comp"]);
  });
});

describe("DianJiShelf v3.16.1 UI upgrades", () => {
  it("renders 4-hole thread-bound covers, cross-counted filters, 6-col sortable table, reliability modal, and FullTextHint", async () => {
    const transport = vi.fn(async (action: string, payload: Record<string, unknown>) => {
      if (action === "book") {
        const b = BOOKS.find((x) => x.id === payload.id) ?? BOOKS[0];
        const detail: DianjiBookDetail = {
          ...b,
          chapters: [
            { idx: 0, title: "卷一", charCount: 4000 },
            { idx: 1, title: "卷二", charCount: 12000 },
          ],
        };
        return detail;
      }
      if (action === "search") {
        const res: DianjiSearchResponse = {
          queries: [String(payload.q || "")],
          totalHits: 14,
          totalParas: 9,
          bookHits: 2,
          offset: 0,
          hits: [],
          books: [],
          facets: {
            category: [{ name: "八字", count: 9 }],
            era: [{ name: "明", count: 9 }],
            book: [
              { id: "book-smth", title: "三命通會", count: 6 },
              { id: "book-dts", title: "滴天髓（任氏闡微本）", count: 3 },
            ],
          },
          titleHits: [],
          truncated: false,
          elapsedMs: 4,
        };
        return res;
      }
      return {};
    });
    __setDianjiTransportForTests(transport);

    const onOpenBook = vi.fn();
    const onTriggerFullSearch = vi.fn();

    function ShelfHarness({ query = "" }: { query?: string }) {
      const [st, setSt] = React.useState<DianjiUiState>(() => ({ ...loadDianjiState(), listMode: "spines" }));
      return (
        <DianJiShelf
          catalog={CATALOG}
          state={st}
          recent={[]}
          shelfQuery={query}
          onClearShelfQuery={() => {}}
          onTriggerFullSearch={onTriggerFullSearch}
          onPatchState={(patch) => setSt((prev) => ({ ...prev, ...patch }))}
          onOpenBook={onOpenBook}
        />
      );
    }

    const { rerender } = render(<ShelfHarness />);

    // 1. 4-hole thread-bound covers with parenthetical split + 1-click open
    expect(screen.getByText("任氏闡微本")).toBeTruthy();
    expect(document.querySelectorAll(".xy-dj-cover-binding i").length).toBeGreaterThanOrEqual(16);
    fireEvent.click(screen.getByRole("button", { name: "三命通會" }));
    expect(onOpenBook).toHaveBeenCalledWith("book-smth", 0);

    // 2. Cross-counted completeness chip + 已筛 active token bar
    fireEvent.click(screen.getByRole("button", { name: /足本，1 种/ }));
    expect(screen.getByTestId("dianji-shelf-active-filters").textContent).toContain("已筛");
    expect(screen.getByTestId("dianji-shelf-active-filters").textContent).toContain("筛出 1 种");
    fireEvent.click(screen.getByRole("button", { name: "清空筛选" }));
    expect(screen.queryByTestId("dianji-shelf-active-filters")).toBeNull();

    // 3. Book Reliability modal ("这本书可靠吗" + chapter length bars)
    fireEvent.click(screen.getByRole("button", { name: "查看《滴天髓（任氏闡微本）》详情" }));
    const rel = await screen.findByTestId("dianji-book-reliability");
    expect(rel.textContent).toContain("这本书可靠吗");
    expect(rel.textContent).toContain("来源自带");
    expect(rel.textContent).toContain("部分注文由後人增補");
    await waitFor(() => {
      expect(document.querySelectorAll(".xy-dj-book-bar i").length).toBe(2);
    });
    fireEvent.click(screen.getByRole("button", { name: "关闭书目详情" }));

    // 4. Switch to 6-column sortable table & verify sorting (chars -> desc, scans last)
    fireEvent.click(screen.getByRole("button", { name: /书目表/ }));
    expect(screen.getByTestId("dianji-shelf-table")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "字数" }));
    const rowsAfterSort = Array.from(
      document.querySelectorAll<HTMLTableRowElement>("tr[data-book]"),
    ).map((tr) => tr.getAttribute("data-book"));
    expect(rowsAfterSort).toEqual(["book-smth", "book-dts", "book-bszz", "book-bsqs"]);

    // 5. Inline FullTextHint ("正文里也有 N 本书 · N 段") with 1-click jump to Search
    rerender(<ShelfHarness query="三命" />);
    await waitFor(
      () => {
        const hint = screen.getByTestId("dianji-fulltext-hint");
        expect(hint.textContent).toContain("正文里也有 2 本书 · 9 段");
      },
      { timeout: 2500 },
    );
    fireEvent.click(screen.getByRole("button", { name: /去全文检索，只看《三命通會》里的 6 段/ }));
    expect(onTriggerFullSearch).toHaveBeenCalledWith("三命", "book-smth");
    fireEvent.click(screen.getByRole("button", { name: /去全文检索$/ }));
    expect(onTriggerFullSearch).toHaveBeenCalledWith("三命", undefined);
  });
});

describe("DianjiSearchCharts, DianjiGraphView, DianJiSearch & surrogate-pair snippets", () => {
  it("supports earliestEra, zero-count selected retention, and book filter input in DianjiSearchCharts", () => {
    expect(
      earliestEra([
        { name: "年代待考", count: 5 },
        { name: "清", count: 4 },
        { name: "宋辽金元", count: 2 },
      ]),
    ).toBe("宋辽金元");

    expect(
      withSelected([{ key: "a", label: "甲", count: 3 }], ["a", "b"], (k) => `书:${k}`),
    ).toEqual([
      { key: "a", label: "甲", count: 3 },
      { key: "b", label: "书:b", count: 0 },
    ]);

    const onToggleEra = vi.fn();
    const onToggleBook = vi.fn();
    render(
      <DianjiSearchCharts
        facets={{
          category: [{ name: "八字", count: 10 }],
          era: [
            { name: "宋辽金元", count: 3 },
            { name: "明", count: 7 },
          ],
          book: Array.from({ length: 10 }, (_, i) => ({
            id: `b${i}`,
            title: i === 0 ? "淵海子平" : `古籍${i}`,
            count: 10 - i,
          })),
        }}
        selectedCats={[]}
        selectedEras={["清"]}
        selectedBooks={["missing-book"]}
        bookTitle={(id) => (id === "missing-book" ? "已选零命中典籍" : id)}
        onToggleCategory={() => {}}
        onToggleEra={onToggleEra}
        onToggleBook={onToggleBook}
      />,
    );

    expect(screen.getByText("最早见于宋辽金元")).toBeTruthy();
    // Zero-count selected era & book remain clickable (expand book list beyond DIST_SHOW=8 to reveal zero-count selected book)
    const zeroEraBtn = screen.getByRole("button", { name: /清：0 段（已选/ });
    fireEvent.click(zeroEraBtn);
    expect(onToggleEra).toHaveBeenCalledWith("清");
    fireEvent.click(screen.getByRole("button", { name: "其余 3 本" }));
    expect(screen.getByRole("button", { name: /已选零命中典籍：0 段/ })).toBeTruthy();

    // Book filter input filters the book list
    const bookSearch = screen.getByLabelText("在按书里找");
    fireEvent.change(bookSearch, { target: { value: "淵海" } });
    expect(screen.getByText("淵海子平")).toBeTruthy();
    expect(screen.queryByText("古籍3")).toBeNull();
  });

  it("renders radial co-occurrence graph, appends also chips, shows entity dist mini-card, and slices Ext B+ snippets safely", async () => {
    const extB = "\u{20469}"; // 𠑩
    const longBefore = extB.repeat(45);
    const longAfter = extB.repeat(70);

    const searchPayloads: Array<Record<string, unknown>> = [];
    const makeSearchRes = (payload: Record<string, unknown>): DianjiSearchResponse => {
      const q = String(payload.q || "");
      const alsoArr = Array.isArray(payload.also) ? (payload.also as string[][]) : [];
      return {
        queries: [q],
        totalHits: alsoArr.length ? 3 : 12,
        totalParas: alsoArr.length ? 2 : 6,
        bookHits: 1,
        offset: 0,
        hits: [
          {
            bookId: "book-smth",
            bookTitle: "三命通會",
            category: "八字",
            era: "明",
            dynasty: "明",
            author: "萬民英",
            chapter: 0,
            chapterTitle: "卷一",
            paragraph: 2,
            head: "論羊刃",
            page: "1-003a",
            inNote: false,
            inHeading: false,
            before: longBefore,
            match: q,
            after: longAfter,
            count: 1,
          },
        ],
        books: [
          {
            id: "book-smth",
            title: "三命通會",
            category: "八字",
            era: "明",
            dynasty: "明",
            author: "萬民英",
            hits: alsoArr.length ? 3 : 12,
            items: [
              {
                chapter: 0,
                chapterTitle: "卷一",
                paragraph: 2,
                page: "1-003a",
                head: "論羊刃",
                inNote: false,
                before: longBefore,
                match: q,
                after: longAfter,
              },
            ],
          },
        ],
        facets: {
          category: [{ name: "八字", count: alsoArr.length ? 2 : 6 }],
          era: [{ name: "明", count: alsoArr.length ? 2 : 6 }],
          book: [{ id: "book-smth", title: "三命通會", count: alsoArr.length ? 2 : 6 }],
        },
        titleHits: [],
        also: alsoArr,
        paraTexts:
          Number(payload.texts || 0) > 0
            ? [
                {
                  bookId: "book-smth",
                  chapter: 0,
                  chapterTitle: "卷一",
                  paragraph: 2,
                  no: 2,
                  kind: "p",
                  head: "論羊刃",
                  text: "羊刃見七殺則剛柔相濟，此郭璞所重也。",
                },
                {
                  bookId: "book-smth",
                  chapter: 0,
                  chapterTitle: "卷一",
                  paragraph: 5,
                  no: 5,
                  kind: "p",
                  head: "論羊刃",
                  text: "凡羊刃遇七殺，多成大格。",
                },
              ]
            : undefined,
        textsTruncated: false,
        truncated: false,
        elapsedMs: 5,
      };
    };

    __setDianjiTransportForTests(async (action, payload) => {
      if (action === "search") {
        searchPayloads.push(payload);
        return makeSearchRes(payload);
      }
      if (action === "catalog") return CATALOG;
      return {};
    });

    // 1. Standalone DianjiGraphView test with prepared entity matcher
    const surfaces = entitySurfaces({
      figures: [{ slug: "guopu", name: "郭璞", dynasty: "晉", one_liner: "堪輿祖師" }],
      terms: [{ slug: "qisha", name: "七殺", group: "术数 · 八字", note: "十神之一" }],
      books: [{ id: "book-smth", title: "三命通會", dynasty: "明", author: "萬民英" }],
      user: [],
    });
    const matcher = buildEntityMatcher(surfaces, new Set());
    const onAlso = vi.fn();
    const graphRes = makeSearchRes({ q: "羊刃", texts: 600 });

    expect(graphWhere({ bookId: "book-smth", chapter: 0, chapterTitle: "卷一", paragraph: 2, no: 2, kind: "p", head: "論羊刃" }, "三命通會")).toBe(
      "《三命通會》 卷一 · 論羊刃 第 2 段",
    );
    expect(nodeLabel({ kind: "term", word: "七殺", paras: 2, clause: "羊刃見七殺" }, "羊刃")).toContain("原文「羊刃見七殺」");

    const { unmount } = render(
      <DianjiGraphView
        q="羊刃"
        res={graphRes}
        index={{ matcher, books: [{ id: "book-smth", title: "三命通會" }], user: [], ready: true }}
        also={[]}
        bookTitle={() => "三命通會"}
        onSearch={() => {}}
        onAlso={onAlso}
        onOnlyBook={() => {}}
        onOpenBook={() => {}}
        onOpenPara={() => {}}
      />,
    );

    const graphEl = screen.getByTestId("dianji-graph-view");
    expect(graphEl.querySelector("svg")).toBeTruthy();
    // Click 七殺 node -> opens entity card + shortest sharedClause + compact dist mini-card
    const qishaNode = screen.getByRole("button", { name: /术语「七殺」/ });
    fireEvent.click(qishaNode);
    const card = await screen.findByTestId("dianji-graph-entity-card");
    expect(card.textContent).toContain("羊刃遇七殺");
    const distToggle = await screen.findByRole("button", { name: "全库分布" });
    fireEvent.click(distToggle);
    expect(screen.getByTestId("dianji-entity-dist-mini").textContent).toContain("按书（段）");
    expect(screen.getByTestId("dianji-entity-dist-mini").textContent).toContain("按时代（段）");

    // Click to append also chip
    fireEvent.click(screen.getByRole("button", { name: "并进这次：同段还要有「七殺」" }));
    expect(onAlso).toHaveBeenCalledWith("七殺");
    unmount();

    // 2. Full DianJiSearch test: surrogate-pair-safe snippet rendering + charts + docked graph + also chip append/remove
    saveUserTerm({ word: "七殺", kind: "term", note: "十神之一" });
    searchPayloads.length = 0;
    Object.defineProperty(window, "innerWidth", { value: 1280, configurable: true });
    render(
      <DianJiSearch
        initialQuery="羊刃"
        catalog={CATALOG}
        onQueryChange={() => {}}
        onOpenHit={() => {}}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("dianji-search-books")).toBeTruthy();
      expect(screen.getByTestId("dianji-search-charts")).toBeTruthy();
      expect(screen.getByTestId("dianji-graph-view")).toBeTruthy();
    });

    // Verify rendered snippet has NO split surrogate pairs (no lone high/low surrogates)
    const snippetEl = document.querySelector(".xy-dianji-hit-snippet");
    expect(snippetEl).toBeTruthy();
    const snippetText = snippetEl?.textContent || "";
    const hasLoneSurrogate = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(
      snippetText,
    );
    expect(hasLoneSurrogate).toBe(false);
    // And verify texts: 600 was sent for the docked graph
    expect(searchPayloads.some((p) => Number(p.texts || 0) === 600)).toBe(true);

    // Click entity node in docked graph -> append also chip -> verify searchDianji called with also -> remove chip
    const liveQishaNode = await screen.findByRole("button", { name: /术语「七殺」/ });
    fireEvent.click(liveQishaNode);
    fireEvent.click(await screen.findByRole("button", { name: "并进这次：同段还要有「七殺」" }));
    await waitFor(() => {
      const chips = screen.getByTestId("dianji-search-chips");
      expect(chips.textContent).toContain("同段还要有「七殺」");
      expect(
        searchPayloads.some(
          (p) => Array.isArray(p.also) && (p.also as string[][]).some((g) => g[0] === "七殺"),
        ),
      ).toBe(true);
    });
    fireEvent.click(screen.getByRole("button", { name: "去掉：同段还要有「七殺」" }));
    await waitFor(() => {
      expect(screen.queryByTestId("dianji-search-chips")).toBeNull();
    });
  });
});

describe("AI Tool search_classics optional also pass-through", () => {
  it("validates also (max 4), exposes it in schema, and forwards it to searchDianji", async () => {
    const def = readOnlyToolDefinitions.find((d) => d.name === "search_classics");
    expect(def?.parameters.properties).toHaveProperty("also");

    // Reject > 4 co-occurring terms
    expect(() =>
      validateReadOnlyToolCalls([
        { id: "bad", name: "search_classics", args: { query: "羊刃", also: ["一", "二", "三", "四", "五"] } },
      ]),
    ).toThrow("典籍全文检索参数无效");

    const seenPayloads: Array<Record<string, unknown>> = [];
    __setDianjiTransportForTests(async (action, payload) => {
      if (action === "search") {
        seenPayloads.push(payload);
        return {
          queries: ["羊刃"],
          also: [["七殺"], ["日主"]],
          totalHits: 2,
          totalParas: 1,
          bookHits: 1,
          offset: 0,
          hits: [
            {
              bookId: "book-smth",
              bookTitle: "三命通會",
              category: "八字",
              era: "明",
              dynasty: "明",
              author: "萬民英",
              chapter: 0,
              chapterTitle: "卷一",
              paragraph: 2,
              head: "論羊刃",
              page: "1-003a",
              inNote: false,
              inHeading: false,
              before: "凡",
              match: "羊刃",
              after: "遇七殺，日主旺相。",
              count: 1,
            },
          ],
          books: [{ id: "book-smth", title: "三命通會", category: "八字", era: "明", dynasty: "明", author: "萬民英", hits: 2, items: [] }],
          facets: { category: [{ name: "八字", count: 1 }], era: [{ name: "明", count: 1 }], book: [{ id: "book-smth", title: "三命通會", count: 1 }] },
          titleHits: [],
          truncated: false,
          elapsedMs: 2,
        };
      }
      return {};
    });

    const calls = validateReadOnlyToolCalls([
      {
        id: "sc-also",
        name: "search_classics",
        args: { query: "羊刃", also: ["七殺", "日主"], limit: 10 },
      },
    ]);
    const [res] = await readDianjiToolData(calls as any);
    expect(seenPayloads).toHaveLength(1);
    expect(Array.isArray(seenPayloads[0].also)).toBe(true);
    expect((seenPayloads[0].also as string[][]).map((g) => g[0])).toEqual(["七殺", "日主"]);

    const parsed = JSON.parse(res.content);
    expect(parsed.also).toEqual(["七殺", "日主"]);
    expect(parsed.totalHits).toBe(2);
  });
});
