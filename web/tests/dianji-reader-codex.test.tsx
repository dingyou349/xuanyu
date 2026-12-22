import React, { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetDianjiCacheForTests,
  __setDianjiTransportForTests,
} from "../src/dianji/dianjiClient";
import type { DianjiEntityHit } from "../src/dianji/dianjiEntities";
import { DianjiParagraphRow } from "../src/dianji/DianjiParagraphRow";
import {
  DEFAULT_DIANJI_TYPOGRAPHY,
  DIANJI_READER_REV,
  isDianjiFavorite,
  type DianjiUiState,
} from "../src/dianji/dianjiState";
import { NOTE_CLOSE, NOTE_OPEN, sourceText } from "../src/dianji/dianjiBlocks";
import { DIANJI_FONT_STACK } from "../src/dianji/dianjiTypographySpec";
import type { DianjiBookDetail, DianjiChapterResponse } from "../src/dianji/dianjiTypes";
import { DianJiReader } from "../src/dianji/DianJiReader";
import { DianjiScanViewer } from "../src/dianji/reader/DianjiScanViewer";

const MOCK_BOOK: DianjiBookDetail = {
  id: "kr3g0010",
  title: "三命通会",
  author: "万民英",
  dynasty: "明",
  era: "明清",
  category: "命理",
  completeness: "complete",
  completenessLabel: "足本",
  charCount: 380000,
  chapterCount: 2,
  provider: "kanripo",
  source: {
    provider: "kanripo",
    name: "漢籍リポジトリ (Kanripo)",
    url: "https://www.kanripo.org/text/KR3g0010",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans",
    retrieved: "2026-10-01",
  },
  edition: "四库全书本",
  editionNote: "",
  caveats: [],
  readingStatus: "machine-punctuated-initial",
  punctuationStatus: "auto",
  figureCount: 0,
  missingFigureCount: 0,
  layout: "columns",
  headCount: 1,
  scanPages: 0,
  chapters: [
    { idx: 0, title: "提要", charCount: 420, heads: [] },
    { idx: 1, title: "卷一", charCount: 8600, heads: [] },
  ],
};

const MOCK_CHAPTER: DianjiChapterResponse = {
  bookId: "kr3g0010",
  idx: 0,
  title: "提要",
  charCount: 120,
  layer: "reading",
  firstPage: "001-1a",
  outline: [],
  blocks: [
    {
      k: "p",
      t: `${NOTE_OPEN}臣${NOTE_CLOSE}等谨案三命通会十二卷，明万民英撰，又著星学大成。`,
      pb: [[0, "001-1a"]],
    },
  ],
  reading: [`${NOTE_OPEN}臣${NOTE_CLOSE}等谨案三命通会十二卷，明万民英撰，又著星学大成。`],
  base: [],
};

function makeState(overrides: Partial<DianjiUiState> = {}): DianjiUiState {
  return {
    ...DEFAULT_DIANJI_TYPOGRAPHY,
    view: "reader",
    category: "",
    listMode: "spines",
    bookId: "kr3g0010",
    chapter: 0,
    layer: "reading",
    query: "",
    filterCompleteness: "",
    filterEra: "",
    filterProvider: "",
    shelfSort: "cat",
    shelfSortDir: "asc",
    showParaNo: true,
    showPages: true,
    zhupi: false,
    meipi: true,
    entities: true,
    citeFormat: "short",
    tocOpen: true,
    toolsOpen: false,
    inspectorTab: "entities",
    readerRev: DIANJI_READER_REV,
    ...overrides,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  __resetDianjiCacheForTests();
});

afterEach(() => {
  cleanup();
  __setDianjiTransportForTests(null);
});

describe("Dianji Reader Neo-Song Codex Refinements", () => {
  it("uses genuine classical serif/fangsong/kai font stacks without global sans var overrides", () => {
    for (const key of ["serif", "fangsong", "kai"] as const) {
      expect(DIANJI_FONT_STACK[key]).toContain("Noto Serif SC Variable");
      expect(DIANJI_FONT_STACK[key]).not.toContain("var(--xy-font-");
      expect(DIANJI_FONT_STACK[key]).toContain("HorosaRareCJK");
    }
  });

  it("aligns entity underlines accurately after interlinear note delimiters without 2-char left drift", () => {
    const raw = `${NOTE_OPEN}臣${NOTE_CLOSE}等谨案三命通会十二卷，明万民英撰，又著星学大成。`;
    const plain = sourceText({ k: "p", t: raw });
    const sanmingStart = plain.indexOf("三命通会");
    const wanStart = plain.indexOf("万民英");
    const xingxueStart = plain.indexOf("星学大成");

    const paraEntities: DianjiEntityHit[] = [
      {
        start: sanmingStart,
        end: sanmingStart + 4,
        ent: { kind: "book", id: "b:kr3g0010", label: "三命通会", sub: "明", note: "", surface: "三命通会" },
      },
      {
        start: wanStart,
        end: wanStart + 3,
        ent: { kind: "person", id: "p:wanminying", label: "万民英", sub: "明", note: "", surface: "万民英" },
      },
      {
        start: xingxueStart,
        end: xingxueStart + 4,
        ent: { kind: "book", id: "b:xingxuedacheng", label: "星学大成", sub: "明", note: "", surface: "星学大成" },
      },
    ];

    const { container } = render(
      <DianjiParagraphRow
        bookId="kr3g0010"
        idx={0}
        displayNo={1}
        convertedText={raw}
        convertedBlock={{ k: "p", t: raw }}
        paraEntities={paraEntities}
        combinedHighlights={[]}
        showParaNo={true}
        showPages={false}
        foldNotes={false}
        zhupi={false}
        isMarked={false}
        isTarget={false}
        isFocused={false}
        isDeferred={false}
        isCompactViewport={false}
        openInlineNoteIndex={null}
        editingDraft={null}
        hasAskAi={false}
        onFocusToggle={vi.fn()}
        onToggleInlineNote={vi.fn()}
        onOpenNoteInRail={vi.fn()}
        onOpenEntity={vi.fn()}
        onToggleMark={vi.fn()}
        onOpenNoteEditor={vi.fn()}
        onCopyCitation={vi.fn()}
        onAskAi={vi.fn()}
        onVerifyQuote={vi.fn()}
        onChangeEditingDraft={vi.fn()}
        onSaveNote={vi.fn()}
      />,
    );

    const entTexts = Array.from(container.querySelectorAll(".xy-dj-ent")).map((el) => el.textContent);
    expect(entTexts).toEqual(["三命通会", "万民英", "星学大成"]);
    expect(container.querySelector(".xy-dianji-inline-note")?.textContent).toBe("臣");
  });

  it("syncs in-reader favorite star with dianjiFavoritesStore and triggers ask-chapter callback", async () => {
    __setDianjiTransportForTests(async (action) => {
      if (action === "book") return MOCK_BOOK;
      if (action === "chapter") return MOCK_CHAPTER;
      if (action === "catalog") {
        return { categories: [], books: [MOCK_BOOK], totals: { books: 1, chapters: 2, chars: 380000 }, generated: "" };
      }
      return {};
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onAskAiQuote = vi.fn();

    render(
      <QueryClientProvider client={qc}>
        <DianJiReader
          bookId="kr3g0010"
          chapter={0}
          state={makeState()}
          onPatchState={vi.fn()}
          onBackToShelf={vi.fn()}
          onNavigateChapter={vi.fn()}
          onAskAiQuote={onAskAiQuote}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByRole("button", { name: "收藏本书到我的藏书" })).toBeTruthy());
    const favBtn = screen.getByRole("button", { name: "收藏本书到我的藏书" });
    expect(favBtn.getAttribute("aria-pressed")).toBe("false");
    expect(isDianjiFavorite("kr3g0010")).toBe(false);

    fireEvent.click(favBtn);
    await waitFor(() => expect(isDianjiFavorite("kr3g0010")).toBe(true));
    expect(screen.getByRole("button", { name: "取消收藏本书" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "灵枢伴读问本章" }));
    expect(onAskAiQuote).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "取消收藏本书" }));
    await waitFor(() => expect(isDianjiFavorite("kr3g0010")).toBe(false));
  });

  it("supports keyboard page navigation and fit-width zoom reset in DianjiScanViewer", async () => {
    __setDianjiTransportForTests(async (action) => {
      if (action === "scanPage") return { url: "https://example.test/scan-1.jpg" };
      return {};
    });

    const scanBook: DianjiBookDetail = {
      ...MOCK_BOOK,
      id: "scan-test-1",
      title: "卜筮全书",
      layout: "scan",
      scans: [{ title: "卷一", file: "TestScan.djvu", pages: 12 }],
    };

    function Harness() {
      const [page, setPage] = useState(1);
      return (
        <DianjiScanViewer
          book={scanBook}
          scanVolIdx={0}
          scanPage={page}
          onChangeScanVol={vi.fn()}
          onChangeScanPage={setPage}
        />
      );
    }

    render(<Harness />);
    expect(screen.getByText("第 1 / 12 页")).toBeTruthy();

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByText("第 2 / 12 页")).toBeTruthy();

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(screen.getByText("第 1 / 12 页")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "放大影印页" }));
    expect(screen.getByText("120%")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "恢复适宽" }));
    expect(screen.getByText("100%")).toBeTruthy();
  });
});
