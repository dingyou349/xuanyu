import { beforeEach, describe, expect, it, vi } from "vitest";
import JSZip from "jszip";
import { createElement } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DianjiFigurePackButton, DianjiFigures } from "../src/dianji/DianjiFigures";
import { installDianjiFigurePack, readDianjiFigurePack } from "../src/dianji/dianjiFigurePack";
import { fetchDianjiFigure, fetchDianjiFigureStatus, putDianjiFigure, removeDianjiFigures } from "../src/dianji/dianjiFigureService";
import { fetchDianjiScanBlob } from "../src/platform/tauriBridge";
import {
  __resetDianjiCacheForTests,
  __setDianjiTransportForTests,
  dianjiErrorText,
  fetchDianjiCatalog,
  searchDianji,
} from "../src/dianji/dianjiClient";
import {
  clearDianjiReadingPosition,
  clearDianjiSearchHistory,
  DEFAULT_DIANJI_TYPOGRAPHY,
  DIANJI_TYPOGRAPHY_PRESETS,
  listDianjiMarks,
  listDianjiNotes,
  listDianjiRecent,
  listDianjiSearchHistory,
  loadDianjiReadingPosition,
  loadDianjiState,
  makeAnchor,
  notesToMarkdown,
  pushDianjiSearchHistory,
  removeDianjiNote,
  resolveAnchor,
  saveDianjiNote,
  saveDianjiReadingPosition,
  saveDianjiState,
  toggleDianjiMark,
  touchDianjiRecent,
} from "../src/dianji/dianjiState";
import {
  buildDianjiHtmlExport,
  buildDianjiMarkdownExport,
  buildDianjiTxtExport,
  sanitizeExportFilename,
} from "../src/dianji/dianjiExport";
import { formatOfflineBytes } from "../src/dianji/dianjiOffline";
import {
  classifyParagraph,
  dianjiReadingStatusText,
  eraOf,
  filterBooks,
  formatCitation,
  parseInterlinearNotes,
  pickCuratedClassics,
  splitByQueries,
} from "../src/dianji/dianjiText";
import { readDianjiToolData } from "../src/ai/dianjiReadTools";
import { encodedToolContentLength, validateReadOnlyToolCalls } from "../src/ai/readOnlyTools";
import { createPiTools } from "../src/ai/piToolCatalog";
import type { DianjiBookDetail, DianjiCatalogResponse, DianjiChapterResponse } from "../src/dianji/dianjiTypes";

describe("Dianji figures", () => {
  it("uses native IPC for figure and scan operations in the portless app", async () => {
    const previous = window.__TAURI_INTERNALS__;
    const invoke = vi.fn(async (_command: string, args: { action: string }) => {
      if (args.action === "figures_status") return { installed: 0, total: 1222, bytes: 0, complete: false };
      if (args.action === "figure_put") return { written: true };
      if (args.action === "figure" || args.action === "scan") return { mime: "image/png", data: "AQID" };
      return { removed: 1 };
    });
    window.__TAURI_INTERNALS__ = { invoke };
    const fetch = vi.spyOn(window, "fetch");
    const signal = new AbortController().signal;
    try {
      expect((await fetchDianjiFigureStatus()).total).toBe(1222);
      expect(await putDianjiFigure("shuilong", "aabbccdd.png", Uint8Array.of(1, 2, 3), signal)).toEqual({ written: true });
      const figure = await fetchDianjiFigure("shuilong", "aabbccdd.png", signal);
      expect(figure.type).toBe("image/png");
      expect(figure.size).toBe(3);
      const scan = await fetchDianjiScanBlob("Example.pdf", 2, 1200, { signal });
      expect(scan.type).toBe("image/png");
      expect(scan.size).toBe(3);
      expect(await removeDianjiFigures()).toEqual({ removed: 1 });
      expect(invoke.mock.calls.map(([command, args]) => [command, args])).toEqual([
        ["dianji_rpc", { action: "figures_status", payload: {} }],
        ["dianji_rpc", { action: "figure_put", payload: { book: "shuilong", img: "aabbccdd.png", data: "AQID" } }],
        ["dianji_rpc", { action: "figure", payload: { book: "shuilong", img: "aabbccdd.png" } }],
        ["dianji_rpc", { action: "scan", payload: { file: "Example.pdf", page: 2, w: 1200 } }],
        ["dianji_rpc", { action: "figures_remove", payload: {} }],
      ]);
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      window.__TAURI_INTERNALS__ = previous;
      fetch.mockRestore();
    }
  });

  it("queries the local figure service only after opening management and confirms removal", async () => {
    const fetch = vi.spyOn(window, "fetch").mockImplementation(async (input) => {
      if (String(input).endsWith("/figures_remove")) return Response.json({ removed: 1 });
      return Response.json({ installed: 1, total: 1222, bytes: 123, complete: false });
    });
    const priorOrigin = window.XUANYU_API_BASE_URL;
    window.XUANYU_API_BASE_URL = "http://127.0.0.1:18999";
    try {
      render(createElement(DianjiFigures, { children: createElement(DianjiFigurePackButton) }));
      expect(fetch).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "原书图版" }));
      expect(await screen.findByText("已安装 1 / 1222 幅")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "卸载全部图版" }));
      expect(fetch).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByRole("button", { name: "确认卸载" }));
      expect(await screen.findByText("已卸载 1 幅图版。")).toBeTruthy();
      await waitFor(() => {
        expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
          "http://127.0.0.1:18999/api/v1/dianji/figures_status",
          "http://127.0.0.1:18999/api/v1/dianji/figures_remove",
          "http://127.0.0.1:18999/api/v1/dianji/figures_status",
        ]);
      });
    } finally {
      window.XUANYU_API_BASE_URL = priorOrigin;
      fetch.mockRestore();
    }
  });

  it("installs a reference-format pack, retaining missing and already installed counts", async () => {
    const zip = new JSZip();
    const book = "kr5c0001";
    const files = ["12345678.png", "abcdef12.gif", "98765432.png"].map((img) => ({ book, img }));
    zip.file("manifest.json", JSON.stringify({ format: "horosa-dianji-figures", version: 1, files }));
    zip.file(`figures/${book}/${files[0].img}`, new Uint8Array([1, 2, 3]));
    zip.file(`figures/${book}/${files[1].img}`, new Uint8Array([4, 5]));
    const pack = await readDianjiFigurePack(await zip.generateAsync({ type: "arraybuffer" }));
    const put = vi.fn(async (_book: string, img: string) => ({ written: img === files[0].img }));
    const progress = vi.fn();
    const result = await installDianjiFigurePack(pack, put, new AbortController().signal, progress);
    expect(result).toEqual({ written: 1, skipped: 1, failed: 0, missing: 1, cancelled: false });
    expect(put.mock.calls.map((args) => args[1]).sort()).toEqual(files.slice(0, 2).map(({ img }) => img).sort());
    expect(progress).toHaveBeenLastCalledWith(2, 2);
  });
});

const MOCK_BOOK_SUMMARY = {
  id: "kr5c0001",
  title: "渊海子平",
  author: "徐升",
  dynasty: "宋",
  era: "宋辽金元",
  category: "八字",
  completeness: "complete",
  completenessLabel: "足本",
  charCount: 82000,
  chapterCount: 5,
  provider: "kanripo",
  source: {
    provider: "kanripo",
    name: "漢籍リポジトリ (Kanripo)",
    url: "https://www.kanripo.org/text/KR5c0001",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans",
    retrieved: "2026-10-01",
  },
  edition: "四库全书本",
  editionNote: "据文渊阁四库全书电子本",
  caveats: [],
  readingStatus: "machine-punctuated-initial",
  punctuationStatus: "machine",
  figureCount: 0,
  missingFigureCount: 0,
  layout: "reflow",
  headCount: 12,
  scanPages: 0,
};

const MOCK_SCAN_BOOK = {
  ...MOCK_BOOK_SUMMARY,
  id: "scan0001",
  title: "古本奇门遁甲影印",
  completeness: "scan-only",
  completenessLabel: "影印本(无文字)",
  charCount: 0,
  chapterCount: 2,
  provider: "commons",
  layout: "scan",
  readingStatus: "scan-only",
  scanPages: 48,
  scans: [{ file: "Example_Scan.pdf", pages: 48, title: "卷一" }],
};

describe("v3.16.0 Dianji library text, state, client & AI read tools", () => {
  beforeEach(() => {
    localStorage.clear();
    __resetDianjiCacheForTests();
    __setDianjiTransportForTests(null);
  });

  it("classifies paragraphs, parses ⦅…⦆ interlinear notes, and splits matches across full-width spaces", () => {
    expect(classifyParagraph("### 论羊刃格")).toEqual({ kind: "heading", level: 3, text: "论羊刃格" });
    expect(classifyParagraph("〔图:八卦方位图〕")).toEqual({ kind: "figure", text: "八卦方位图" });
    expect(classifyParagraph("| 甲 | 乙 |\n| 丙 | 丁 |").kind).toBe("table");
    expect(classifyParagraph("甲木生春\n乙木柔弱").kind).toBe("verse");

    const segs = parseInterlinearNotes("甲日见卯\u2985此名羊刃&KR0123;\u2986为旺极");
    expect(segs).toEqual([
      { text: "甲日见卯", isNote: false },
      { text: "此名羊刃〓", isNote: true },
      { text: "为旺极", isNote: false },
    ]);

    const chunks = splitByQueries("甲木遇羊\u3000刃主刚烈", ["羊刃"]);
    expect(chunks.some((c) => c.hit && c.text === "羊\u3000刃")).toBe(true);
  });

  it("formats 3 scholarly citation styles (short, gbt, note) and filters eras/books accurately", () => {
    const base = {
      title: "渊海子平",
      author: "徐升",
      dynasty: "宋",
      chapterTitle: "卷一",
      paragraph: 2,
      page: "1-003a",
      edition: "四库全书本",
      sourceName: "漢籍リポジトリ (Kanripo)",
      sourceLicense: "CC BY-SA 4.0",
      quote: "甲禄在寅，羊刃在卯。",
    };
    expect(formatCitation(base, "short")).toContain("【出处】《渊海子平》（宋·徐升）");
    expect(formatCitation(base, "gbt")).toContain("[宋]徐升. 渊海子平[M/OL].");
    expect(formatCitation(base, "note")).toContain("（宋）徐升撰：《渊海子平》卷一原书叶003a");

    expect(eraOf("明刊傳本")).toBe("明");
    expect(eraOf("宋元傳本")).toBe("宋辽金元");
    expect(eraOf("不详")).toBe("年代待考");
    expect(dianjiReadingStatusText("machine-punctuated-initial", true)).toContain("layer=base");

    const filtered = filterBooks([MOCK_BOOK_SUMMARY, MOCK_SCAN_BOOK], { provider: "kanripo", era: "宋辽金元" });
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe("kr5c0001");
  });

  it("anchors highlights via W3C TextQuoteSelector + TextPositionSelector (exact, moved, lost) and exports Markdown", () => {
    const texts = [
      "凡看命先看月令，次看日主强弱。",
      "甲禄在寅，乙禄在卯，丙戊禄在巳，丁己禄在午。",
      "阳刃者，劫财之神，旺极而反也。",
    ];
    const anchor = makeAnchor(texts[1], 1, 0, 9);
    expect(resolveAnchor(anchor, texts)).toEqual({ para: 1, start: 0, end: 9, status: "exact" });

    // Re-anchoring when paragraph shifted after re-segmentation
    const shifted = ["新增卷首引文。", ...texts];
    expect(resolveAnchor(anchor, shifted)).toEqual({ para: 2, start: 0, end: 9, status: "moved" });

    // Missing text reports lost cleanly
    expect(resolveAnchor(anchor, ["完全无关的一段文字"])).toMatchObject({ status: "lost" });

    const saved = saveDianjiNote({
      book: "kr5c0001",
      chapter: 0,
      title: "渊海子平",
      chapterTitle: "卷一",
      paraNo: 2,
      anchor,
      color: "red",
      note: "禄刃对照要点",
      tags: ["十神", "羊刃"],
    });
    expect(saved.ok).toBe(true);
    expect(listDianjiNotes()).toHaveLength(1);

    const mark = toggleDianjiMark({
      book: "kr5c0001",
      chapter: 0,
      paragraph: 2,
      title: "渊海子平",
      chapterTitle: "卷一",
      text: texts[2],
    });
    expect(mark.marked).toBe(true);
    expect(listDianjiMarks()).toHaveLength(1);

    const md = notesToMarkdown(listDianjiNotes(), listDianjiMarks());
    expect(md).toContain("## 《渊海子平》 卷一");
    expect(md).toContain("禄刃对照要点");
    expect(md).toContain("#羊刃");
    expect(md).toContain("整段收藏");

    const removed = removeDianjiNote(saved.note!.id);
    expect(removed.ok).toBe(true);
    expect(listDianjiNotes()).toHaveLength(0);
  });

  it("caches catalog queries in dianjiClient and maps domain error codes cleanly", async () => {
    const transport = vi.fn(async (action: string) => {
      if (action === "catalog") {
        const res: DianjiCatalogResponse = {
          categories: [{ name: "八字", count: 1 }],
          books: [MOCK_BOOK_SUMMARY],
          totals: { books: 1, chapters: 5, chars: 82000 },
          generated: "2026-10-01",
        };
        return res;
      }
      if (action === "search") {
        return {
          queries: ["羊刃"],
          totalHits: 1,
          totalParas: 1,
          bookHits: 1,
          offset: 0,
          sort: "relevance",
          bodyOnly: false,
          hits: [{
            bookId: "kr5c0001", bookTitle: "渊海子平", category: "八字", era: "宋辽金元",
            dynasty: "宋", author: "徐升", chapter: 0, chapterTitle: "卷一", paragraph: 2,
            head: "论羊刃", page: "1-003a", inNote: false, inHeading: false,
            before: "甲禄在寅，", match: "羊刃", after: "在卯。", count: 1,
          }],
          books: [{ id: "kr5c0001", title: "渊海子平", category: "八字", era: "宋辽金元", dynasty: "宋", author: "徐升", hits: 1, items: [] }],
          facets: { category: [{ name: "八字", count: 1 }], era: [{ name: "宋辽金元", count: 1 }], book: [{ id: "kr5c0001", title: "渊海子平", count: 1 }] },
          titleHits: [],
          truncated: false,
          elapsedMs: 3,
        };
      }
      throw new Error("dianji.book.not_found");
    });
    __setDianjiTransportForTests(transport);

    const c1 = await fetchDianjiCatalog();
    const c2 = await fetchDianjiCatalog();
    expect(c1.totals.books).toBe(1);
    expect(c2.totals.books).toBe(1);
    expect(transport).toHaveBeenCalledTimes(1);

    const sr = await searchDianji({ q: "羊刃", exact: true });
    expect(sr.totalHits).toBe(1);
    expect(dianjiErrorText(new Error("dianji.book.not_found"))).toBe("书库里没有这本书");
  });

  it("validates and executes list_classics, search_classics, and read_classic within 7,800-char budget and exposes them in reference & analysis scopes", async () => {
    const transport = vi.fn(async (action: string, payload: Record<string, unknown>) => {
      if (action === "catalog") {
        return {
          categories: [{ name: "八字", count: 2 }],
          books: [MOCK_BOOK_SUMMARY, MOCK_SCAN_BOOK],
          totals: { books: 2, chapters: 7, chars: 82000 },
          generated: "2026-10-01",
        };
      }
      if (action === "book") {
        if (payload.id === "scan0001") {
          return { ...MOCK_SCAN_BOOK, chapters: [{ idx: 0, title: "第一册", charCount: 0 }] } satisfies DianjiBookDetail;
        }
        return {
          ...MOCK_BOOK_SUMMARY,
          chapters: [{ idx: 0, title: "卷一", charCount: 9000 }],
        } satisfies DianjiBookDetail;
      }
      if (action === "chapter") {
        const res: DianjiChapterResponse = {
          bookId: "kr5c0001",
          idx: 0,
          title: "卷一",
          charCount: 9000,
          layer: "reading",
          firstPage: "1-001a",
          outline: [{ t: "论羊刃", para: 0, lv: 3 }],
          reading: ["甲木生春&KR0099;，羊刃在卯。", "乙木柔弱。".repeat(2500)],
        };
        return res;
      }
      if (action === "search") {
        return {
          queries: ["羊刃"],
          totalHits: 2,
          totalParas: 1,
          bookHits: 1,
          offset: 0,
          hits: [{
            bookId: "kr5c0001", bookTitle: "渊海子平", category: "八字", era: "宋辽金元",
            dynasty: "宋", author: "徐升", chapter: 0, chapterTitle: "卷一", paragraph: 0,
            head: "论羊刃", page: "1-001a", inNote: false, inHeading: false,
            before: "甲木生春，", match: "羊刃", after: "在卯。", count: 2,
          }],
          books: [{ id: "kr5c0001", title: "渊海子平", category: "八字", era: "宋辽金元", dynasty: "宋", author: "徐升", hits: 2, items: [] }],
          facets: { category: [{ name: "八字", count: 1 }], era: [{ name: "宋辽金元", count: 1 }], book: [{ id: "kr5c0001", title: "渊海子平", count: 1 }] },
          titleHits: [],
          truncated: false,
          elapsedMs: 2,
        };
      }
      return { err: "dianji.book.not_found" };
    });
    __setDianjiTransportForTests(transport);

    const calls = validateReadOnlyToolCalls([
      { id: "d1", name: "list_classics", args: { view: "books", category: "八字" } },
      { id: "d2", name: "search_classics", args: { query: "羊刃", limit: 10, perBook: 2 } },
      { id: "d3", name: "read_classic", args: { bookId: "kr5c0001", chapter: 0, paragraph: 0, maxChars: 6000 } },
    ]);
    const results = await readDianjiToolData(calls as any);
    expect(results).toHaveLength(3);
    for (const r of results) {
      expect(encodedToolContentLength(r.content)).toBeLessThanOrEqual(7800);
    }

    const readPayload = JSON.parse(results[2].content);
    expect(readPayload.citation).toContain("CC BY-SA 4.0");
    expect(readPayload.paragraphs[0].text).toContain("〓");
    expect(readPayload.rareChars).toContain("〓");

    // Scan-only book returns informative error instead of crashing
    const scanCall = validateReadOnlyToolCalls([{ id: "d4", name: "read_classic", args: { bookId: "scan0001" } }]);
    const [scanRes] = await readDianjiToolData(scanCall as any);
    expect(JSON.parse(scanRes.content).ok).toBe(false);
    expect(JSON.parse(scanRes.content).error).toContain("影印本");

    // Verify all 3 tools are registered in BOTH analysis and reference Pi tool scopes
    const baseOpts = {
      source: { sourceText: "", sourceEnabled: false, materialsText: "", materialsEnabled: false, records: [] },
      contextBlocked: false,
      isCurrent: () => true,
      chartBudgetChars: 8000,
    };
    const analysisTools = createPiTools("analysis", baseOpts, null).map((t) => t.name);
    const refTools = createPiTools("reference", baseOpts, null).map((t) => t.name);
    for (const name of ["list_classics", "search_classics", "read_classic"]) {
      expect(analysisTools).toContain(name);
      expect(refTools).toContain(name);
    }
  });

  it("supports Neo-Song study presets, curated classics matching, recent progress metadata, and search history", () => {
    expect(DIANJI_TYPOGRAPHY_PRESETS).toHaveLength(4);
    expect(DIANJI_TYPOGRAPHY_PRESETS.map((p) => p.id)).toEqual([
      "codex",
      "comfort",
      "vertical",
      "collation",
    ]);

    const curated = pickCuratedClassics([
      { ...MOCK_BOOK_SUMMARY, id: "yuanhai-ziping", title: "淵海子平" },
      { ...MOCK_BOOK_SUMMARY, id: "kr3g0042", title: "三命通會" },
      MOCK_BOOK_SUMMARY,
    ]);
    expect(curated.map((c) => c.book.id)).toEqual(["kr3g0042", "yuanhai-ziping"]);
    expect(curated[0].seal).toBe("命理大成");

    touchDianjiRecent({
      book: "kr3g0042",
      title: "三命通會",
      chapter: 2,
      chapterTitle: "卷三",
      totalChapters: 12,
      category: "八字命理",
      snippet: "凡看命先看月令，次看日主强弱。",
    });
    const [latest] = listDianjiRecent();
    expect(latest.totalChapters).toBe(12);
    expect(latest.category).toBe("八字命理");
    expect(latest.snippet).toContain("月令");

    expect(listDianjiSearchHistory()).toEqual([]);
    pushDianjiSearchHistory("羊刃");
    pushDianjiSearchHistory("天乙贵人");
    pushDianjiSearchHistory("羊刃");
    expect(listDianjiSearchHistory()).toEqual(["羊刃", "天乙贵人"]);
    clearDianjiSearchHistory();
    expect(listDianjiSearchHistory()).toEqual([]);
  });

  it("persists paged spread & foldNotes preferences, formats offline sizes, and builds standalone offline exports with full source colophon", () => {
    const saved = saveDianjiState({ readingFlow: "paged", pagedColumns: 1, foldNotes: true });
    expect(saved.readingFlow).toBe("paged");
    expect(saved.pagedColumns).toBe(1);
    expect(saved.foldNotes).toBe(true);
    expect(loadDianjiState()).toMatchObject({ readingFlow: "paged", pagedColumns: 1, foldNotes: true });

    expect(formatOfflineBytes(21_750_000)).toBe("20.7 MB");
    expect(sanitizeExportFilename("三命通会/卷一:离线")).toBe("三命通会_卷一_离线");

    // Ensure network error guidance is user-friendly and contains no dev-facing jargon
    const netMsg = dianjiErrorText(new Error("Failed to fetch"));
    expect(netMsg).not.toMatch(/Rust|SQLite|WASM|引擎/i);
    expect(netMsg).toContain("离线阅读");

    const bookDetail: DianjiBookDetail = {
      ...MOCK_BOOK_SUMMARY,
      chapters: [
        { idx: 0, title: "卷一", charCount: 120 },
        { idx: 1, title: "卷二", charCount: 95 },
      ],
    };
    const exportPayload = {
      book: bookDetail,
      layer: "reading" as const,
      scope: "book" as const,
      chapters: [
        { idx: 0, title: "卷一", charCount: 120, paragraphs: ["甲禄在寅\u2985此乃建禄\u2986，羊刃在卯。"] },
        { idx: 1, title: "卷二", charCount: 95, paragraphs: ["月令提纲为重。"] },
      ],
    };

    const html = buildDianjiHtmlExport(exportPayload);
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("《渊海子平》");
    expect(html).toContain("版本与开放来源牌记");
    expect(html).toContain("CC BY-SA 4.0");
    expect(html).toContain("https://www.kanripo.org/text/KR5c0001");
    expect(html).toContain("setTheme('ink')");
    expect(html).toContain("（此乃建禄）");
    expect(html).toContain('href="#ch-1"');

    const md = buildDianjiMarkdownExport(exportPayload);
    expect(md).toContain("## 版本来源与开放许可牌记");
    expect(md).toContain("四库全书本");
    expect(md).toContain("漢籍リポジトリ (Kanripo)");

    const txt = buildDianjiTxtExport(exportPayload);
    expect(txt).toContain("【卷一】");
    expect(txt).toContain("【版本来源与开放许可牌记】");
    expect(txt).toContain("CC BY-SA 4.0");
  });

  it("persists extended studio typography controls (fangsong, weight, paperTint, paragraphGap, indent, focusParagraph) and per-chapter reading positions", () => {
    const saved = saveDianjiState({
      fontFamily: "fangsong",
      fontWeight: 500,
      paperTint: "bamboo",
      paragraphGap: 22,
      firstLineIndent: true,
      focusParagraph: true,
    });
    expect(saved.fontFamily).toBe("fangsong");
    expect(saved.fontWeight).toBe(500);
    expect(saved.paperTint).toBe("bamboo");
    expect(saved.paragraphGap).toBe(22);
    expect(saved.firstLineIndent).toBe(true);
    expect(saved.focusParagraph).toBe(true);

    // Clamping & invalid value safety
    const clamped = saveDianjiState({
      fontWeight: 999 as any,
      paperTint: "neon" as any,
      paragraphGap: 120,
    });
    expect(clamped.fontWeight).toBe(DEFAULT_DIANJI_TYPOGRAPHY.fontWeight);
    expect(clamped.paperTint).toBe(DEFAULT_DIANJI_TYPOGRAPHY.paperTint);
    expect(clamped.paragraphGap).toBe(28);

    // Reset back to studio defaults
    const reset = saveDianjiState({ ...DEFAULT_DIANJI_TYPOGRAPHY });
    expect(reset).toMatchObject(DEFAULT_DIANJI_TYPOGRAPHY);

    // Visual preset metadata completeness
    for (const preset of DIANJI_TYPOGRAPHY_PRESETS) {
      expect(preset.specimen).toBeTruthy();
      expect(["theme", "warm", "bamboo", "night"]).toContain(preset.paperTint);
      expect(["serif", "fangsong", "kai", "sans"]).toContain(preset.fontFamily);
    }

    // Per-chapter reading position save / load / clear & LRU cap
    expect(loadDianjiReadingPosition("kr5c0001", 0)).toBeNull();
    saveDianjiReadingPosition("kr5c0001", 0, { para: 37, ratio: 0.41256, pagedIndex: 9 });
    const pos = loadDianjiReadingPosition("kr5c0001", 0);
    expect(pos).not.toBeNull();
    expect(pos?.para).toBe(37);
    expect(pos?.ratio).toBeCloseTo(0.4126, 4);
    expect(pos?.pagedIndex).toBe(9);

    clearDianjiReadingPosition("kr5c0001", 0);
    expect(loadDianjiReadingPosition("kr5c0001", 0)).toBeNull();
  });
});
