import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setRareGlyphProbe } from "../src/platform/rareChars";
import {
  __resetDianjiCacheForTests,
  __setDianjiTransportForTests,
} from "../src/dianji/dianjiClient";
import { __resetNoteStudyAnswers, nextAskNonce } from "../src/dianji/dianjiAskInPlace";
import { displayNumbers, uniquePageKeys } from "../src/dianji/dianjiBlocks";
import { citeToAiAnalysis } from "../src/dianji/dianjiCite";
import { listUserTerms } from "../src/dianji/dianjiEntities";
import { DEFAULT_DIANJI_TYPOGRAPHY, DIANJI_READER_REV, makeAnchor, saveDianjiNote, type DianjiNoteEntry, type DianjiUiState } from "../src/dianji/dianjiState";
import type { DianjiBookDetail, DianjiChapterResponse } from "../src/dianji/dianjiTypes";
import { DianjiParagraphRow } from "../src/dianji/DianjiParagraphRow";
import { DIANJI_FONT_STACK, DianjiTypographyPopover } from "../src/dianji/DianjiTypographyPopover";
import { DianJiReader } from "../src/dianji/DianJiReader";
import { DianjiBookFind } from "../src/dianji/reader/DianjiBookFind";
import { chapterCitationList, DianjiCitePanel } from "../src/dianji/reader/DianjiCitePanel";
import { DianjiEntityCard } from "../src/dianji/reader/DianjiEntityCard";
import { chapterEntityList, DianjiEntityPanel } from "../src/dianji/reader/DianjiEntityPanel";
import { DianjiFolios, folioRuns, GoldNote } from "../src/dianji/reader/DianjiFolio";
import { DianjiMeipi } from "../src/dianji/reader/DianjiMeipi";
import { DianjiNotesPanel, notesExportNaming } from "../src/dianji/reader/DianjiNotesPanel";
import { NoteAskPanel, NoteClaimForm, NoteStudyBar } from "../src/dianji/reader/DianjiNoteStudy";
import { DianjiStatusBar, readingLayoutOf } from "../src/dianji/reader/DianjiStatusBar";
import { DianjiTabBar } from "../src/dianji/reader/DianjiTabBar";
import { locateInFolios, locateInParagraphs } from "../src/dianji/reader/folioMark";
import { createNoteStudyController, type NoteStudyController } from "../src/dianji/reader/useNoteStudy";
import { listClaims, saveClaim } from "../src/verify/verifyStore";

const MOCK_BOOK: DianjiBookDetail = {
  id: "kr5c0001",
  title: "渊海子平",
  author: "徐升",
  dynasty: "宋",
  era: "宋辽金元",
  category: "八字",
  completeness: "complete",
  completenessLabel: "足本",
  charCount: 82000,
  chapterCount: 2,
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
  editionNote: "依文渊阁四库全书本整理",
  caveats: ["卷末偶有异文"],
  readingStatus: "machine-punctuated-initial",
  punctuationStatus: "auto",
  figureCount: 0,
  missingFigureCount: 0,
  layout: "columns",
  headCount: 2,
  scanPages: 0,
  chapters: [
    { idx: 0, title: "卷一", charCount: 4000, heads: [{ t: "论五行生成", para: 0, lv: 1 }] },
    { idx: 1, title: "卷二", charCount: 4200, heads: [] },
  ],
};

const MOCK_CHAPTER: DianjiChapterResponse = {
  bookId: "kr5c0001",
  idx: 0,
  title: "卷一",
  charCount: 320,
  layer: "both",
  firstPage: "001-1a",
  outline: [{ t: "论五行生成", para: 0, lv: 1 }],
  blocks: [
    { k: "h", lv: 1, t: "论五行生成", pb: [[0, "001-1a"]] },
    { k: "by", t: "宋徐升编次" },
    { k: "p", t: "凡看命以日干为主，次看月令提纲。𡻕运并临，灾殃立至。" },
    { k: "p", t: "七杀有制化为权，无制反成祸患。", pb: [[0, "001-1b"]] },
  ],
  reading: [
    "### 论五行生成",
    "宋徐升编次",
    "凡看命以日干为主，次看月令提纲。𡻕运并临，灾殃立至。",
    "七杀有制化为权，无制反成祸患。",
  ],
  base: [
    "### 论五行生成",
    "凡看命以日干为主次看月令提纲",
    "![五行生克图](images/abcdef123456.png)",
  ],
  basePages: [
    { id: "001-1a", lines: ["* 欽定四庫全書", "論五行生成", "凡看命以日干為主(右注/左注)次看月令提綱"] },
    { id: "001-1b", lines: ["七殺有制化為權無制反成禍患"] },
    { id: "001-1b", lines: ["補遺一則"] },
  ],
};

function makeUiState(overrides: Partial<DianjiUiState> = {}): DianjiUiState {
  return {
    ...DEFAULT_DIANJI_TYPOGRAPHY,
    view: "reader",
    category: "",
    listMode: "spines",
    bookId: "kr5c0001",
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
    toolsOpen: true,
    inspectorTab: "entities",
    readerRev: DIANJI_READER_REV,
    ...overrides,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  __resetDianjiCacheForTests();
  __resetNoteStudyAnswers();
  setRareGlyphProbe(null);
});

afterEach(() => {
  cleanup();
  setRareGlyphProbe(null);
  __setDianjiTransportForTests(null);
});

describe("DianjiTabBar & DianjiStatusBar", () => {
  it("supports WAI-ARIA tablist keyboard navigation and 99+ count badges", () => {
    const onChange = vi.fn();
    render(
      <DianjiTabBar
        idBase="dj-test"
        ariaLabel="右侧栏"
        value="entities"
        onChange={onChange}
        tabs={[
          { key: "entities", label: "实体", count: 120 },
          { key: "notes", label: "笔记", count: 3 },
          { key: "cite", label: "引用", count: 0 },
          { key: "find", label: "书内检索" },
          { key: "book", label: "本书" },
        ]}
      />,
    );

    const tablist = screen.getByRole("tablist", { name: "右侧栏" });
    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(5);
    expect(tabs[0].textContent).toContain("99+");
    expect(tabs[0].textContent).toContain("120 条");
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    expect(tabs[1].getAttribute("tabindex")).toBe("-1");

    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("notes");
    fireEvent.keyDown(tablist, { key: "End" });
    expect(onChange).toHaveBeenLastCalledWith("book");
    fireEvent.keyDown(tablist, { key: "Home" });
    expect(onChange).toHaveBeenLastCalledWith("entities");
  });

  it("renders bottom status bar telemetry and clickable inspector counters", () => {
    const onNotes = vi.fn();
    const onClaims = vi.fn();
    const onCites = vi.fn();
    render(
      <DianjiStatusBar
        where="《渊海子平》 · 卷一 · 论五行生成 · 第 1 段"
        page="叶 1a"
        punct={readingLayoutOf(MOCK_BOOK)}
        source="四库全书本 · CC BY-SA 4.0"
        notes={4}
        claims={2}
        cites={3}
        onNotes={onNotes}
        onClaims={onClaims}
        onCites={onCites}
      />,
    );

    expect(screen.getByText("《渊海子平》 · 卷一 · 论五行生成 · 第 1 段")).toBeTruthy();
    expect(screen.getByText("叶 1a")).toBeTruthy();
    expect(screen.getByText("句读：机器初步")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /本书笔记 4/ }));
    fireEvent.click(screen.getByRole("button", { name: /本书断语 2/ }));
    fireEvent.click(screen.getByRole("button", { name: /本卷被引 3 处/ }));
    expect(onNotes).toHaveBeenCalledTimes(1);
    expect(onClaims).toHaveBeenCalledTimes(1);
    expect(onCites).toHaveBeenCalledTimes(1);
  });
});

describe("DianjiEntityPanel & DianjiEntityCard", () => {
  it("groups entities, cycles occurrences on click, adds custom terms, and mutes via card", async () => {
    __setDianjiTransportForTests(async (action) => {
      if (action === "search") {
        return {
          queries: ["徐升"],
          totalHits: 5,
          bookHits: 2,
          offset: 0,
          hits: [],
          books: [],
          facets: {
            category: [],
            era: [{ name: "宋辽金元", count: 5 }],
            book: [{ id: "kr5c0001", title: "渊海子平", count: 5 }],
          },
          titleHits: [],
          truncated: false,
          elapsedMs: 1,
        };
      }
      return {};
    });

    const rows = chapterEntityList([
      [
        { start: 1, end: 3, ent: { kind: "person", id: "p:xusheng", label: "徐升", sub: "宋 · 玄学史人物", note: "编次渊海子平", surface: "徐升" } },
        { start: 6, end: 8, ent: { kind: "term", id: "t:qisha", label: "七杀", sub: "术数 · 八字", note: "十神之一", surface: "七杀" } },
      ],
      [
        { start: 0, end: 2, ent: { kind: "person", id: "p:xusheng", label: "徐升", sub: "宋 · 玄学史人物", note: "编次渊海子平", surface: "徐升" } },
      ],
    ]);

    const onOpen = vi.fn();
    const onToast = vi.fn();
    const { rerender } = render(
      <DianjiEntityPanel
        rows={rows}
        userTerms={[]}
        enabled={true}
        ready={true}
        activeKey=""
        onOpen={onOpen}
        onEnable={vi.fn()}
        onToast={onToast}
      />,
    );

    const xuBtn = screen.getByRole("button", { name: /徐升/ });
    fireEvent.click(xuBtn);
    expect(onOpen).toHaveBeenLastCalledWith("0:1");

    rerender(
      <DianjiEntityPanel
        rows={rows}
        userTerms={[]}
        enabled={true}
        ready={true}
        activeKey="0:1"
        onOpen={onOpen}
        onEnable={vi.fn()}
        onToast={onToast}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /徐升/ }));
    expect(onOpen).toHaveBeenLastCalledWith("1:0");

    // Add custom user term
    fireEvent.click(screen.getByRole("button", { name: /添加词条/ }));
    fireEvent.change(screen.getByLabelText("词条文字"), { target: { value: "月令提纲" } });
    fireEvent.click(screen.getByRole("button", { name: "保存词条" }));
    expect(listUserTerms().some((t) => t.word === "月令提纲")).toBe(true);

    // Mute entity from DianjiEntityCard
    const onClose = vi.fn();
    render(
      <DianjiEntityCard
        hit={{
          start: 1,
          end: 3,
          ent: { kind: "person", id: "p:xusheng", label: "徐升", sub: "宋", note: "编次者", surface: "徐升" },
        }}
        onClose={onClose}
        onSearchAll={vi.fn()}
        onToast={onToast}
      />,
    );
    await waitFor(() => expect(screen.getByText(/全库出现 5 处/)).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "标错了 · 不要标" }));
    expect(onClose).toHaveBeenCalled();
    expect(listUserTerms().some((t) => t.word === "徐升" && t.kind === "mute")).toBe(true);
  });
});

describe("DianjiCitePanel & DianjiBookFind", () => {
  it("merges paragraph ranges, toggles whole-chapter cite, switches formats, and uncites", () => {
    const merged = chapterCitationList(
      {
        2: [{ materialId: "m1", name: "《渊海子平》 卷一", citeNo: 7, active: true, key: "dianji:kr5c0001:0:2-3", single: false, retired: false }],
        3: [{ materialId: "m1", name: "《渊海子平》 卷一", citeNo: 7, active: true, key: "dianji:kr5c0001:0:2-3", single: false, retired: false }],
      },
      [0, 0, 1, 2],
    );
    expect(merged).toHaveLength(1);
    expect(merged[0].fromNo).toBe(1);
    expect(merged[0].toNo).toBe(2);

    const onCiteWhole = vi.fn();
    const onUncite = vi.fn();
    const onCiteFormat = vi.fn();
    render(
      <DianjiCitePanel
        whole={true}
        wholeCited={false}
        onCiteWhole={onCiteWhole}
        citations={merged}
        onOpenPara={vi.fn()}
        onUncite={onUncite}
        citeFormat="short"
        onCiteFormat={onCiteFormat}
        preview="「凡看命以日干为主」\n—— 《渊海子平》卷一,叶1a"
      />,
    );

    expect(screen.getByText("第 1–2 段")).toBeTruthy();
    expect(screen.getByText(/〔典7〕/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /整卷加入 AI 分析的参考/ }));
    expect(onCiteWhole).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: /移出引文/ }));
    expect(onUncite).toHaveBeenCalledWith("dianji:kr5c0001:0:2-3");
    fireEvent.click(screen.getByText("GB/T 7714"));
    expect(onCiteFormat).toHaveBeenCalledWith("gbt");
  });

  it("queries across chapters in DianjiBookFind and jumps to selected hit", async () => {
    __setDianjiTransportForTests(async (action, payload) => {
      expect(action).toBe("search");
      expect(payload.books).toEqual(["kr5c0001"]);
      expect(payload.sort).toBe("book");
      return {
        queries: ["七杀"],
        totalHits: 2,
        totalParas: 2,
        bookHits: 1,
        offset: 0,
        hits: [
          {
            bookId: "kr5c0001", bookTitle: "渊海子平", category: "八字", era: "宋辽金元", dynasty: "宋", author: "徐升",
            chapter: 1, chapterTitle: "卷二", paragraph: 4, head: "论偏官", page: "002-3a",
            inNote: false, inHeading: false, before: "凡", match: "七杀", after: "有制化为权", count: 1,
          },
        ],
        books: [],
        facets: { category: [], era: [], book: [] },
        titleHits: [],
        truncated: false,
        elapsedMs: 2,
      };
    });

    const onOpenHit = vi.fn();
    render(<DianjiBookFind book={MOCK_BOOK} onOpenHit={onOpenHit} />);
    fireEvent.change(screen.getByLabelText("书内检索关键词"), { target: { value: "七杀" } });
    fireEvent.click(screen.getByRole("button", { name: "查找" }));

    const hitBtn = await screen.findByRole("button", { name: /七杀/ });
    expect(screen.getByText("卷二")).toBeTruthy();
    fireEvent.click(hitBtn);
    expect(onOpenHit).toHaveBeenCalledWith(expect.objectContaining({ chapter: 1, paragraph: 4 }), ["七杀"]);
  });
});

describe("DianjiNoteStudy, NoteClaimForm & DianjiNotesPanel", () => {
  const sampleNote: DianjiNoteEntry = {
    id: "n-study-1",
    book: "kr5c0001",
    chapter: 0,
    title: "渊海子平",
    chapterTitle: "卷一",
    page: "001-1b",
    anchor: makeAnchor("七杀有制化为权，无制反成祸患。", 3, 0, 7),
    color: "yellow",
    note: "论七杀格核心要义",
    tags: ["格局"],
    paraNo: 2,
    createdAt: 1000,
    updatedAt: 2000,
  };

  it("renders in-place Ask AI answer with verbatim quote audit, save back with undo, and AI handoff", async () => {
    saveDianjiNote(sampleNote);
    const onOpenPara = vi.fn();
    const askElsewhere = vi.fn(async () => {});
    const onToast = vi.fn();
    const study: NoteStudyController = {
      category: "八字",
      here: () => true,
      claimFor: () => null,
      chapterClaims: () => [],
      claimNote: () => ({ ok: true }),
      openClaim: vi.fn(),
      ask: vi.fn(async () => ({
        ok: true,
        answer: "此处「七杀有制化为权」讲制化之道，另「子虚乌有之句」并未见于原文，而「权」太短。",
        model: "utility-test-model",
        slot: "utility" as const,
        error: null,
        question: "请解释这段原文",
        label: "第 2 段",
        labels: ["篇名", "题署", "第 1 段", "第 2 段"],
        checks: [
          { text: "七杀有制化为权", ok: true, para: 3 },
          { text: "子虚乌有之句", ok: false, para: -1 },
          { text: "权", ok: null, para: -1 },
        ],
      })),
      locate: (_n, _t, para) => para,
      saveAnswer: vi.fn(async () => true),
      askElsewhere,
      copy: vi.fn(async () => {}),
      openAiSettings: vi.fn(),
    };

    render(
      <NoteAskPanel
        note={sampleNote}
        study={study}
        qkey="explain"
        autoAsk={nextAskNonce()}
        onClose={vi.fn()}
        onOpenPara={onOpenPara}
        onToast={onToast}
      />,
    );

    await waitFor(() => expect(screen.getByText("逐字一致")).toBeTruthy());
    expect(screen.getByText("原文里没找到")).toBeTruthy();
    expect(screen.getByText("太短，未核")).toBeTruthy();
    expect(screen.getByText(/utility-test-model/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "第 2 段" }));
    expect(onOpenPara).toHaveBeenCalledWith(3);

    fireEvent.click(screen.getByRole("button", { name: "存回书上" }));
    await waitFor(() => expect(study.saveAnswer).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: /到 AI 分析接着问/ }));
    expect(askElsewhere).toHaveBeenCalledWith(
      sampleNote,
      "explain",
      expect.objectContaining({ answer: expect.stringContaining("七杀有制化为权") }),
    );
  });

  it("creates claims from NoteClaimForm and detects existing claims in NoteStudyBar + scoped export naming", () => {
    const onToast = vi.fn();
    const onJumpToVerify = vi.fn();
    const study = createNoteStudyController({
      book: MOCK_BOOK,
      chapter: 0,
      ready: true,
      chapterTitle: "卷一",
      sourceTexts: MOCK_CHAPTER.reading!,
      blocks: MOCK_CHAPTER.blocks,
      plainTexts: MOCK_CHAPTER.reading!,
      verifyClaims: [],
      citeFormat: "short",
      citeSrcAt: () => ({ title: "渊海子平", chapterTitle: "卷一" }),
      onJumpToVerify,
      onToast,
    });

    const onClose = vi.fn();
    render(
      <NoteClaimForm
        note={sampleNote}
        study={study}
        where="《渊海子平》 卷一 · 第 2 段"
        onClose={onClose}
        onAskSplit={vi.fn()}
      />,
    );

    expect((screen.getByLabelText("条件看哪个技法的盘面") as HTMLSelectElement).value).toBe("bazi");
    fireEvent.change(screen.getByLabelText("条件：盘面里含的词"), { target: { value: "七杀" } });
    fireEvent.click(screen.getByRole("button", { name: "先存着" }));

    const saved = listClaims();
    expect(saved).toHaveLength(1);
    expect(saved[0].claim.define["条件"].contains).toBe("七杀");

    // Re-create study with existing claim so NoteStudyBar shows "断语 · 尚未验证 ↗"
    const studyWithClaim = createNoteStudyController({
      book: MOCK_BOOK,
      chapter: 0,
      ready: true,
      chapterTitle: "卷一",
      sourceTexts: MOCK_CHAPTER.reading!,
      blocks: MOCK_CHAPTER.blocks,
      plainTexts: MOCK_CHAPTER.reading!,
      verifyClaims: saved,
      citeFormat: "short",
      citeSrcAt: () => ({ title: "渊海子平", chapterTitle: "卷一" }),
      onJumpToVerify,
      onToast,
    });

    render(<NoteStudyBar note={sampleNote} study={studyWithClaim} open={null} onOpen={vi.fn()} />);
    expect(screen.getByRole("button", { name: /断语 · 尚未验证 ↗/ })).toBeTruthy();

    // Scoped export naming
    expect(notesExportNaming(MOCK_BOOK, 0, "卷一", "chapter")).toEqual({
      name: "渊海子平-卷一-笔记.md",
      title: "《渊海子平》卷一 笔记",
    });
    expect(notesExportNaming(MOCK_BOOK, 0, "卷一", "filtered").name).toBe("渊海子平-笔记（筛出的）.md");

    // Notes panel 本卷/本书 scope + script-neutral search + 本书起过的断语
    render(
      <DianjiNotesPanel
        book={MOCK_BOOK}
        chapter={0}
        notes={[sampleNote]}
        marks={[]}
        claims={saved}
        lostIds={new Set()}
        movedIds={new Set()}
        study={studyWithClaim}
        paraNoOf={() => 2}
        onOpenNote={vi.fn()}
        onSaveNote={() => true}
        onRemoveNote={vi.fn()}
        onOpenPara={vi.fn()}
        onOpenMark={vi.fn()}
        onDropMark={vi.fn()}
        onSendToAi={vi.fn()}
        onExport={vi.fn()}
        onToast={onToast}
      />,
    );
    expect(screen.getByText(/本卷起过的断语/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("在笔记里找（简繁互通）"), { target: { value: "不存在的词" } });
    expect(screen.getByText(/没有找到「不存在的词」/)).toBeTruthy();
  });
});

describe("DianjiMeipi, DianjiFolio, displayNumbers & Rare CJK", () => {
  it("renders vertical Meipi top-band notes, emits hover onHot, and exposes meipi + HorosaRareCJK in TypographyPopover", () => {
    expect(DIANJI_FONT_STACK.serif).toContain("HorosaRareCJK");
    expect(DIANJI_FONT_STACK.fangsong).toContain("HorosaRareCJK");
    expect(DIANJI_FONT_STACK.kai).toContain("HorosaRareCJK");
    expect(DIANJI_FONT_STACK.sans).toContain("HorosaRareCJK");

    const onPatch = vi.fn();
    render(
      <DianjiTypographyPopover
        open={true}
        onOpenChange={vi.fn()}
        state={makeUiState()}
        onPatchState={onPatch}
        onLivePreviewCssVar={vi.fn()}
        onToast={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByText("版面 · 细节"));
    const meipiBtn = screen.getByRole("button", { name: "竖排眉批" });
    expect(meipiBtn.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(meipiBtn);
    expect(onPatch).toHaveBeenCalledWith({ meipi: false });

    const box = document.createElement("div");
    const boxRef = { current: box };
    const onOpen = vi.fn();
    const onHot = vi.fn();
    render(
      <DianjiMeipi
        boxRef={boxRef}
        items={[{ id: "n1", note: "此乃子平要诀", text: "七杀有制" }]}
        fs={18}
        bandPx={140}
        onOpen={onOpen}
        onHot={onHot}
      />,
    );
    const meiEl = screen.getByTestId("dianji-meipi-layer").querySelector<HTMLButtonElement>('[data-mei="n1"]');
    expect(meiEl).toBeTruthy();
    expect(meiEl?.getAttribute("data-skip")).toBe("1");
    fireEvent.mouseEnter(meiEl!);
    expect(onHot).toHaveBeenCalledWith("n1");
    fireEvent.mouseLeave(meiEl!);
    expect(onHot).toHaveBeenLastCalledWith("");
    fireEvent.click(meiEl!);
    expect(onOpen).toHaveBeenCalledWith("n1");
  });

  it("renders vertical basePages Folios with double-line wari notes, uniquePageKeys, baseFigBlock, and gold-line sync", () => {
    const keyed = uniquePageKeys(MOCK_CHAPTER);
    expect(keyed.basePages?.map((p) => p.id)).toEqual(["001-1a", "001-1b", "001-1b~2"]);

    const runs = folioRuns("凡看命(右注/左注)提綱");
    expect(runs).toHaveLength(3);
    expect("note" in runs[1] && runs[1].note).toEqual(["右注", "左注"]);

    const gold = locateInFolios(keyed.basePages, "001-1a", "以日干为主");
    expect(gold?.page).toBe("001-1a");

    const { container } = render(
      <>
        <GoldNote gold={gold} viewId="001-1a" onBack={vi.fn()} />
        <DianjiFolios data={keyed} activePage="001-1a" folioGold={gold} />
      </>,
    );
    expect(screen.getByTestId("dianji-folio-001-1a")).toBeTruthy();
    expect(screen.getByTestId("dianji-folio-001-1b~2")).toBeTruthy();
    expect(container.querySelector(".xy-dj-wari")?.textContent).toBe("右注左注");
    expect(container.querySelector(".xy-dj-folio-mark")).toBeTruthy();

    // Base paragraph flow with baseFigBlock & locateInParagraphs
    const paraGold = locateInParagraphs(MOCK_CHAPTER.base, 1, "日干为主");
    expect(paraGold?.para).toBe(1);
    render(<DianjiFolios data={{ title: "卷一", base: MOCK_CHAPTER.base }} paraGold={paraGold} />);
    expect(screen.getByText(/原书此处有图：五行生克图/)).toBeTruthy();
  });

  it("uses displayNumbers (skipping h/by/f) and renders Ext B+ rare CJK fallback overlay with data-skip='1'", () => {
    const nums = displayNumbers(MOCK_CHAPTER.blocks);
    expect(nums).toEqual([0, 0, 1, 2]);

    setRareGlyphProbe(() => false);
    const { container } = render(
      <>
        <DianjiParagraphRow
          bookId="kr5c0001"
          idx={0}
          displayNo={nums[0]}
          convertedText="论五行生成"
          convertedBlock={MOCK_CHAPTER.blocks![0]}
          combinedHighlights={[]}
          showParaNo={true}
          showPages={true}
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
          onToggleMark={vi.fn()}
          onOpenNoteEditor={vi.fn()}
          onCopyCitation={vi.fn()}
          onAskAi={vi.fn()}
          onVerifyQuote={vi.fn()}
          onChangeEditingDraft={vi.fn()}
          onSaveNote={vi.fn()}
        />
        <DianjiParagraphRow
          bookId="kr5c0001"
          idx={2}
          displayNo={nums[2]}
          convertedText="凡看命以日干为主，𡻕运并临。"
          convertedBlock={MOCK_CHAPTER.blocks![2]}
          combinedHighlights={[]}
          showParaNo={true}
          showPages={true}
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
          onToggleMark={vi.fn()}
          onOpenNoteEditor={vi.fn()}
          onCopyCitation={vi.fn()}
          onAskAi={vi.fn()}
          onVerifyQuote={vi.fn()}
          onChangeEditingDraft={vi.fn()}
          onSaveNote={vi.fn()}
        />
      </>,
    );

    const headingRow = container.querySelector('[data-dj-para="0"]');
    expect(headingRow?.getAttribute("aria-label")).toBe("篇名");
    expect(headingRow?.querySelector(".xy-dianji-para-gutter")?.textContent?.trim()).toBe("");

    const bodyRow = container.querySelector('[data-dj-para="2"]');
    expect(bodyRow?.getAttribute("aria-label")).toBe("第 1 段");
    expect(bodyRow?.querySelector(".xy-dianji-para-gutter")?.textContent).toContain("1");
    const sub = bodyRow?.querySelector('.xy-dj-rare-sub[data-skip="1"]');
    const orig = bodyRow?.querySelector(".xy-dj-rare-orig");
    expect(sub?.textContent).toBe("歲");
    expect(orig?.textContent).toBe("𡻕");
  });
});

describe("DianJiReader Workbench Integration", () => {
  it("renders 5-tab Inspector, StatusBar, preserves paged mode, and suppresses zhupi when vertical meipi is active", async () => {
    __setDianjiTransportForTests(async (action) => {
      if (action === "book") return MOCK_BOOK;
      if (action === "chapter") return MOCK_CHAPTER;
      if (action === "catalog") {
        return { categories: [], books: [MOCK_BOOK], totals: { books: 1, chapters: 2, chars: 82000 }, generated: "" };
      }
      return {};
    });

    await citeToAiAnalysis({ key: "dianji:kr5c0001:0:2-2", name: "《渊海子平》 卷一", text: "凡看命以日干为主" });
    saveDianjiNote({
      id: "n-vert-1",
      book: "kr5c0001",
      chapter: 0,
      title: "渊海子平",
      chapterTitle: "卷一",
      page: "001-1a",
      paraNo: 1,
      anchor: makeAnchor("凡看命以日干为主，次看月令提纲。𡻕运并临，灾殃立至。", 2, 0, 8),
      color: "red",
      note: "提纲最重",
      tags: [],
    });
    saveClaim({
      title: "七杀有制",
      claim: { title: "七杀有制", define: {}, statements: [] },
      source: { sourceBookId: "kr5c0001", sourceBookTitle: "渊海子平", sourceChapter: 0, sourceQuote: "七杀有制" },
      quote: "七杀有制",
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onPatchState = vi.fn();
    const { rerender, container } = render(
      <QueryClientProvider client={qc}>
        <DianJiReader
          bookId="kr5c0001"
          chapter={0}
          state={makeUiState({ readingFlow: "paged", toolsOpen: true, inspectorTab: "entities" })}
          onPatchState={onPatchState}
          onBackToShelf={vi.fn()}
          onNavigateChapter={vi.fn()}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("dianji-paged-shell")).toBeTruthy());
    expect(screen.getByTestId("dianji-inspector")).toBeTruthy();
    expect(screen.getByTestId("dianji-status-bar")).toBeTruthy();
    const scriptToggle = screen.getByTestId("dianji-reader-script-toggle");
    expect(scriptToggle.textContent).toContain("简体");
    expect(scriptToggle.textContent).toContain("繁体");
    expect(scriptToggle.textContent).toContain("原字");
    fireEvent.click(screen.getByRole("button", { name: "繁体" }));
    expect(onPatchState).toHaveBeenCalledWith({ scriptDisplay: "hant" });
    fireEvent.click(screen.getByRole("button", { name: "原字" }));
    expect(onPatchState).toHaveBeenCalledWith({ scriptDisplay: "original" });
    expect(screen.getAllByRole("tab").map((el) => el.textContent?.replace(/\d+.*$/, "").trim())).toEqual([
      "实体", "互证", "笔记", "引用", "书内检索", "本书",
    ]);

    // Vertical reading with meipi ON + zhupi ON => Meipi renders and auto-suppresses inline zhupi
    rerender(
      <QueryClientProvider client={qc}>
        <DianJiReader
          bookId="kr5c0001"
          chapter={0}
          state={makeUiState({ writingMode: "vertical", readingFlow: "scroll", meipi: true, zhupi: true })}
          onPatchState={vi.fn()}
          onBackToShelf={vi.fn()}
          onNavigateChapter={vi.fn()}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("dianji-meipi-layer")).toBeTruthy());
    expect(container.querySelector(".xy-dianji-zhupi")).toBeNull();

    // Base-layer comparison renders vertical basePages folios with uniquePageKeys
    rerender(
      <QueryClientProvider client={qc}>
        <DianJiReader
          bookId="kr5c0001"
          chapter={0}
          state={makeUiState({ layer: "both", writingMode: "horizontal", readingFlow: "scroll" })}
          onPatchState={vi.fn()}
          onBackToShelf={vi.fn()}
          onNavigateChapter={vi.fn()}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("dianji-comparison-view")).toBeTruthy());
    expect(screen.getByTestId("dianji-folio-001-1a")).toBeTruthy();
    expect(screen.getByTestId("dianji-folio-001-1b~2")).toBeTruthy();
  });
});
