import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as dianjiClient from "../src/dianji/dianjiClient";
import {
  addItemToSourceSheet,
  buildSourceSheetMarkdown,
  createSourceSheet,
  listSourceSheets,
  updateSheetItemNote,
} from "../src/dianji/dianjiSheetStore";
import { DianjiSourceSheetModal } from "../src/dianji/DianjiSourceSheetModal";
import { DianjiConnectionsPanel } from "../src/dianji/reader/DianjiConnectionsPanel";
import { extractParagraphKeywords } from "../src/dianji/reader/dianjiConnectionsQuery";
import type { DianjiBookDetail } from "../src/dianji/dianjiTypes";
import {
  buildPlainVerdictTranslation,
  VerifyPlainVerdictCard,
} from "../src/verify/VerifyPlainVerdictCard";
import { VerifyStarterGallery } from "../src/verify/VerifyStarterGallery";
import type { VerifyRunRecord } from "../src/verify/certMatch";

const MOCK_BOOK: DianjiBookDetail = {
  id: "ditiansui",
  title: "滴天髓阐微",
  author: "任铁樵",
  dynasty: "清",
  era: "清",
  category: "命理",
  completeness: "complete",
  completenessLabel: "完整",
  charCount: 120000,
  chapterCount: 2,
  provider: "ctext",
  source: { provider: "ctext", name: "玄语典籍", url: null, license: "CC0", licenseUrl: "", retrieved: null },
  edition: null,
  editionNote: null,
  caveats: [],
  readingStatus: "punctuated",
  punctuationStatus: "punctuated",
  figureCount: 0,
  missingFigureCount: 0,
  layout: "text",
  headCount: 2,
  scanPages: 0,
  chapters: [
    { idx: 0, title: "天干论", charCount: 4000 },
    { idx: 1, title: "伤官论", charCount: 4000 },
  ],
};

describe("P3 benchmark upgrades: Dianji Sefaria connections/source sheets & Verify presets/plain verdict", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("extracts classical terms and loads cross-book parallel passages into DianjiConnectionsPanel", async () => {
    const terms = extractParagraphKeywords("伤官见官，为祸百端；若得正印调候，反成奇格。");
    expect(terms).toContain("伤官见官");
    expect(terms).toContain("调候");

    vi.spyOn(dianjiClient, "searchDianji").mockResolvedValue({
      queries: ["伤官见官"],
      totalHits: 2,
      bookHits: 2,
      offset: 0,
      truncated: false,
      elapsedMs: 12,
      facets: { category: [], era: [], book: [] },
      titleHits: [],
      books: [],
      hits: [
        {
          bookId: "ditiansui",
          bookTitle: "滴天髓阐微",
          category: "命理",
          era: "清",
          dynasty: "清",
          author: "任铁樵",
          chapter: 1,
          chapterTitle: "伤官论",
          paragraph: 0,
          head: "",
          page: "",
          inNote: false,
          inHeading: false,
          before: "论曰：",
          match: "伤官见官",
          after: "，其理甚微。",
          count: 1,
        },
        {
          bookId: "sanmingtonghui",
          bookTitle: "三命通会",
          category: "命理",
          era: "明",
          dynasty: "明",
          author: "万民英",
          chapter: 4,
          chapterTitle: "论伤官",
          paragraph: 3,
          head: "伤官格",
          page: "",
          inNote: false,
          inHeading: false,
          before: "凡格逢",
          match: "伤官见官",
          after: "，须察金水木火之宜忌。",
          count: 1,
        },
      ],
    });

    const onOpenExternalHit = vi.fn();
    const onToast = vi.fn();
    render(
      <DianjiConnectionsPanel
        book={MOCK_BOOK}
        chapter={1}
        focusedPara={0}
        focusedParaText="伤官见官，为祸百端；若得正印调候，反成奇格。"
        onOpenExternalHit={onOpenExternalHit}
        onToast={onToast}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("《三命通会》")).toBeTruthy();
    });
    // Excludes current book from cross-book connections
    expect(screen.queryByText("《滴天髓阐微》")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "跳转对照" }));
    expect(onOpenExternalHit).toHaveBeenCalledWith("sanmingtonghui", 4, 3, "伤官见官");

    fireEvent.click(screen.getByRole("button", { name: "加入研习单" }));
    expect(listSourceSheets()[0]?.items).toHaveLength(1);
    expect(onToast).toHaveBeenCalled();
  });

  it("compiles, annotates, and exports Markdown in DianjiSourceSheetModal", () => {
    const sheet = createSourceSheet("伤官见官历代论断汇编");
    const added = addItemToSourceSheet(sheet.id, {
      bookId: "sanmingtonghui",
      bookTitle: "三命通会",
      chapter: 4,
      chapterTitle: "论伤官",
      paragraph: 3,
      excerpt: "凡格逢伤官见官，须察金水木火之宜忌。",
    });
    updateSheetItemNote(sheet.id, added.sheet.items[0].id, "强调五行寒暖调候不可一概而论");
    const updated = listSourceSheets()[0];
    const md = buildSourceSheetMarkdown(updated);
    expect(md).toContain("# 伤官见官历代论断汇编");
    expect(md).toContain("三命通会");
    expect(md).toContain("强调五行寒暖调候不可一概而论");

    render(<DianjiSourceSheetModal open onClose={vi.fn()} />);
    expect(screen.getByTestId("dianji-source-sheet-modal")).toBeTruthy();
    expect(screen.getByText(/三命通会/)).toBeTruthy();
  });

  it("triggers 1-click trial in VerifyStarterGallery and translates statistical outputs in VerifyPlainVerdictCard", () => {
    const onQuickTry = vi.fn();
    render(<VerifyStarterGallery busy={false} onQuickTry={onQuickTry} />);
    expect(screen.getByTestId("verify-starter-gallery")).toBeTruthy();
    const runButtons = screen.getAllByRole("button", { name: "一键试跑" });
    expect(runButtons.length).toBeGreaterThanOrEqual(4);
    fireEvent.click(runButtons[0]);
    expect(onQuickTry).toHaveBeenCalledTimes(1);

    const holdsRun: VerifyRunRecord = {
      at: 1797448400000,
      mode: "app",
      trial: false,
      claimFp: "fp-test",
      correction: "bonferroni",
      cases: 300,
      statements: [
        {
          id: "s1",
          kind: "association",
          title: "太阳狮子座与演艺职业关联",
          verdict: "holds",
          n: 300,
          population: 300,
          unknown: 0,
          whereUnknown: 0,
          significant: true,
          liftOk: true,
          lift: "1.65",
          oddsRatio: "1.82",
          p: "0.0021",
          threshold: "0.01",
          rateWithFeature: "24/60",
          rateWithoutFeature: "58/240",
          table: { featureAndLabel: 24, featureOnly: 36, labelOnly: 58, neither: 182 },
          params: { alpha: "0.01", alternative: "greater" },
        } as VerifyRunRecord["statements"][number],
      ],
      definitions: [],
    };

    const translated = buildPlainVerdictTranslation(holdsRun);
    expect(translated.tone).toBe("positive");
    expect(translated.headline).toContain("显著正向关联");

    render(<VerifyPlainVerdictCard run={holdsRun} />);
    expect(screen.getByTestId("verify-plain-verdict")).toBeTruthy();
    expect(screen.getByText(/通过多重检验防巧合校正/)).toBeTruthy();
  });
});
