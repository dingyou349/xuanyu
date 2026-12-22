import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetDianjiCacheForTests,
  __setDianjiTransportForTests,
  fetchDianjiCatalog,
  searchDianji,
} from "../src/dianji/dianjiClient";
import {
  defaultToolsOpenForViewport,
  DIANJI_READER_REV,
  listDianjiNotes,
  loadDianjiState,
  makeAnchor,
  notesToMarkdown,
  removeDianjiNote,
  restoreDianjiNoteAi,
  saveDianjiNote,
  saveDianjiState,
  updateDianjiNoteById,
} from "../src/dianji/dianjiState";
import {
  bookCoreTitle,
  buildEntityMatcher,
  chapterEntities,
  DIANJI_TERMS_LEGACY_KEY,
  entitySurfaces,
  figureAliases,
  findEntities,
  listUserTerms,
  PERSON_COMMON_WORDS,
  removeUserTerm,
  saveUserTerm,
} from "../src/dianji/dianjiEntities";
import {
  citeKeyOf,
  citeToAiAnalysis,
  formatDianjiCitation,
  getDianjiAiAnswerText,
  leafText,
  listActiveCites,
  listChapterCiteRecs,
  quoteWithCitation,
  reanchorRange,
  restoreAiAnswerLink,
  saveAiAnswerToNote,
  unciteFromAiAnalysis,
} from "../src/dianji/dianjiCite";
import {
  checkQuote,
  citeMarksIn,
  inPlaceAnswerParas,
  inPlaceQuoteChecks,
  normQuote,
} from "../src/dianji/dianjiQuoteCheck";
import {
  __resetNoteStudyAnswers,
  askInPlace,
  getCachedInPlaceAnswer,
  inPlaceErrorText,
  inPlaceQuestion,
  inPlaceTimeoutMs,
  inPlaceUserText,
  nextAskNonce,
  resolveInPlaceModel,
  type ResolvedInPlaceModel,
} from "../src/dianji/dianjiAskInPlace";
import {
  cooccurringEntities,
  entityCap,
  graphHeight,
  radialLayout,
  sameAsQuery,
  sharedClause,
  shortWord,
  sourceBooks,
} from "../src/dianji/dianjiGraph";
import {
  baseFigBlock,
  blockLabel,
  displayNumbers,
  inlineBounds,
  laneOf,
  meiBandPx,
  meiPerCol,
  meiText,
  packMeipi,
  pageIdOf,
  pageLabel,
  sourceText,
  uniquePageKeys,
} from "../src/dianji/dianjiBlocks";
import {
  CUSTOM_PROFILES_STORAGE_KEY,
  setStoredAiMode,
  type CustomApiProfiles,
} from "../src/aiModelService";
import { clearModelRoutes, updateModelRoute } from "../src/ai/modelRouting";
import type { DianjiBlock, DianjiCatalogResponse, DianjiParaText } from "../src/dianji/dianjiTypes";

describe("v3.16.1 Dianji core modules", () => {
  beforeEach(() => {
    localStorage.clear();
    __resetDianjiCacheForTests();
    __setDianjiTransportForTests(null);
    __resetNoteStudyAnswers();
  });

  describe("dianjiEntities", () => {
    it("extracts aliases, strips core titles, skips common-word figures, and respects bounds & mutes", () => {
      expect(figureAliases("字子云；鬼谷先生；后改名王诩；无")).toEqual(["鬼谷先生"]);
      expect(bookCoreTitle("《管氏地理指蒙》（附青烏先生葬經）")).toBe("管氏地理指蒙");
      expect(PERSON_COMMON_WORDS).toContain("一行");

      // Legacy horosa.dianji.terms.v1 fallback works until user writes to xuanyu key
      localStorage.setItem(
        DIANJI_TERMS_LEGACY_KEY,
        JSON.stringify([{ id: "leg1", word: "建禄格", kind: "term", note: "月令建禄", updatedAt: 100 }]),
      );
      expect(listUserTerms().map((t) => t.word)).toEqual(["建禄格"]);

      const saved = saveUserTerm({ word: "徐子平", kind: "person", note: "子平法鼻祖" });
      expect(saved.ok).toBe(true);
      const muted = saveUserTerm({ word: "太岁", kind: "mute", note: "" });
      expect(muted.ok).toBe(true);

      const books = [{ id: "b1", title: "三命通會（四庫本）", dynasty: "明", author: "萬民英" }];
      const figures = [
        { slug: "yixing", name: "一行", dynasty: "唐", one_liner: "僧一行" },
        { slug: "wanminying", name: "万民英", dynasty: "明", one_liner: "三命通会作者" },
      ];
      const terms = [
        { slug: "yangren", name: "羊刃", alt: "阳刃", group: "术数 · 八字", note: "旺极之煞" },
        { slug: "taisui", name: "太岁", group: "天象", note: "岁星" },
      ];
      const user = listUserTerms();
      const surfaces = entitySurfaces({
        figures,
        terms,
        books,
        user,
        variantsOf: (w) => (w === "万民英" ? ["萬民英"] : [w]),
      });
      const matcher = buildEntityMatcher(surfaces, new Set(["太岁"]));

      // Muted "太岁" and common word "一行" must not match; 《...》 matches catalog book
      const hits = findEntities("一行言《三命通會》載萬民英論羊刃與太岁，兼及徐子平。", matcher, books);
      expect(hits.map((h) => h.ent.label)).toEqual(["三命通會（四庫本）", "万民英", "羊刃", "徐子平"]);
      expect(hits[0].ent.bookId).toBe("b1");

      // Bounds prevent matching across main-text / interlinear-note boundaries
      const blocked = findEntities("論羊刃之法", matcher, books, [2]);
      expect(blocked).toHaveLength(0);

      // Section deduplication resets on heading blocks
      const sec = chapterEntities(
        ["论羊刃", "甲日见羊刃，万民英所重。", "再言羊刃与万民英。", "次篇", "又论羊刃。"],
        [true, false, false, true, false],
        matcher,
        books,
      );
      expect(sec[0]).toEqual([]);
      expect(sec[1].map((h) => h.ent.label)).toEqual(["羊刃", "万民英"]);
      expect(sec[2]).toEqual([]);
      expect(sec[4].map((h) => h.ent.label)).toEqual(["羊刃"]);

      const removed = removeUserTerm(saved.entry!.id);
      expect(removed.ok).toBe(true);
      expect(listUserTerms().some((t) => t.word === "徐子平")).toBe(false);
    });
  });

  describe("dianjiCite & dianjiQuoteCheck", () => {
    it("formats citations, manages AI material backlinks, and guards noteId races on AI answer save", async () => {
      const src = {
        title: "三命通會",
        author: "萬民英",
        dynasty: "明",
        chapterTitle: "卷三",
        head: "論羊刃",
        edition: "WYG · 欽定四庫全書本",
        page: "001-055b",
        sourceName: "Kanripo",
        license: "CC BY-SA 4.0",
      };
      expect(leafText("001-055b")).toBe("叶55b");
      expect(formatDianjiCitation(src, "short")).toBe("《三命通會》卷三〈論羊刃〉,叶55b");
      expect(formatDianjiCitation(src, "gbt")).toContain("萬民英. 三命通會: 卷三[M]. 欽定四庫全書本.");
      expect(formatDianjiCitation(src, "note")).toBe("〔明〕萬民英:《三命通會》卷三〈論羊刃〉,欽定四庫全書本,叶55b。");
      expect(quoteWithCitation("甲祿在寅", src, "short")).toBe("「甲祿在寅」\n—— 《三命通會》卷三〈論羊刃〉,叶55b");

      const key = citeKeyOf({ book: "kr3g0042", chapter: 2, from: 1, to: 1 });
      expect(key).toBe("dianji:kr3g0042:2:1-1");
      const text1 = "【出处】《三命通會》卷三\n\n甲祿在寅，羊刃在卯，旺極而反。";
      const c1 = await citeToAiAnalysis({ key, name: "三命通會 卷三", text: text1 });
      expect(c1.created).toBe(true);
      expect(c1.citeNo).toBe(1);
      expect((await listActiveCites())[key]).toBe(c1.materialId);

      // Re-citing identical text reuses citeNo
      const c1Again = await citeToAiAnalysis({ key, name: "三命通會 卷三", text: text1 });
      expect(c1Again.created).toBe(false);
      expect(c1Again.citeNo).toBe(1);

      // Re-anchoring chapter backlinks when paragraph shifted
      const shiftedTexts = ["新加前序一段文字。", "甲祿在寅，羊刃在卯，旺極而反。"];
      const recs = await listChapterCiteRecs({ book: "kr3g0042", chapter: 2, texts: shiftedTexts });
      expect(recs.byPara[1]?.[0]?.citeNo).toBe(1);

      const moved = reanchorRange(["前序一段文字超过八字", "另一段", "甲祿在寅，羊刃在卯，旺極而反。"], 0, 0, text1);
      expect(moved).toEqual({ from: 2, to: 2, status: "moved" });

      // Unciting disables active status without losing monotonic citeNo
      const unc = await unciteFromAiAnalysis(key);
      expect(unc.removed).toBe(true);
      expect((await listActiveCites())[key]).toBeUndefined();

      // Race-safe AI answer save + undo + deleted-note refusal
      const para = "甲祿在寅，羊刃在卯，旺極而反。";
      const anchor = makeAnchor(para, 1, 0, 9);
      const createdNote = saveDianjiNote({
        book: "kr3g0042",
        chapter: 2,
        title: "三命通會",
        chapterTitle: "卷三",
        anchor,
        note: "我的初批",
      });
      const noteId = createdNote.note!.id;

      const s1 = await saveAiAnswerToNote({
        noteId,
        question: "这句怎么理解",
        answer: "此处讲甲木建禄与羊刃之位。",
        cite: { name: "三命通會 卷三", noteAnchor: { book: "kr3g0042", chapter: 2, title: "三命通會", anchor } },
      });
      expect(s1.duplicate).toBe(false);
      expect(s1.replaced).toBeNull();
      expect(getDianjiAiAnswerText(s1.materialId)).toContain("此处讲甲木建禄与羊刃之位。");

      // Duplicate save does not create a second answer
      const s1Dup = await saveAiAnswerToNote({
        noteId,
        question: "这句怎么理解",
        answer: "此处讲甲木建禄与羊刃之位。",
        cite: { name: "三命通會 卷三", noteAnchor: { book: "kr3g0042", chapter: 2, title: "三命通會", anchor } },
      });
      expect(s1Dup.duplicate).toBe(true);

      // Replacing returns previous AI link and restoreAiAnswerLink undoes it
      const s2 = await saveAiAnswerToNote({
        noteId,
        question: "转成命题",
        answer: "若日主为甲且月支见卯，则入羊刃格。",
        cite: { name: "三命通會 卷三", noteAnchor: { book: "kr3g0042", chapter: 2, title: "三命通會", anchor } },
      });
      expect(s2.replaced?.materialId).toBe(s1.materialId);
      const restored = restoreAiAnswerLink(noteId, s2.replaced);
      expect(restored.ok).toBe(true);
      expect(listDianjiNotes().find((n) => n.id === noteId)?.ai?.materialId).toBe(s1.materialId);

      // Markdown export includes saved AI excerpt
      expect(notesToMarkdown(listDianjiNotes())).toContain("AI 解释");

      // Deleted note MUST throw dianji.note.gone instead of resurrecting
      removeDianjiNote(noteId);
      await expect(
        saveAiAnswerToNote({
          noteId,
          question: "再问",
          answer: "新的解释",
          cite: { name: "三命通會 卷三", noteAnchor: { book: "kr3g0042", chapter: 2, title: "三命通會", anchor } },
        }),
      ).rejects.toThrow("dianji.note.gone");
      expect(listDianjiNotes()).toHaveLength(0);
    });

    it("verifies verbatim quotes with ellipsis/folding and strips Markdown in inPlaceAnswerParas", () => {
      expect(normQuote("「甲祿在寅&KR0012;」，羊刃在卯。")).toBe("甲祿在寅〓羊刃在卯");
      const fold = (s: string) => s.replace(/祿/g, "禄").replace(/極/g, "极");
      expect(checkQuote("甲禄在寅…旺极", "甲祿在寅，羊刃在卯，旺極而反。", fold)).toEqual({ ok: true, missing: [] });
      expect(checkQuote("旺极…甲禄在寅", "甲祿在寅，羊刃在卯，旺極而反。", fold).ok).toBe(false);
      expect(checkQuote("甲", "甲祿在寅", fold)).toEqual({ ok: null, missing: [] });

      expect(citeMarksIn("见「甲祿在寅」〔典3〕与「羊刃在卯」〔典12〕。")).toEqual([
        { n: 3, quote: "甲祿在寅" },
        { n: 12, quote: "羊刃在卯" },
      ]);

      const checks = inPlaceQuoteChecks(
        "原文「甲禄在寅」指建禄，「乙禄在卯」见下段，「杜撰之语」无据，「甲」太短。",
        {
          paragraph: "甲祿在寅，羊刃在卯。",
          para: 0,
          texts: ["甲祿在寅，羊刃在卯。", "乙祿在卯，辰为财库。"],
          fold,
        },
      );
      expect(checks).toEqual([
        { text: "甲禄在寅", ok: true, para: 0 },
        { text: "乙禄在卯", ok: true, para: 1 },
        { text: "杜撰之语", ok: false, para: -1 },
        { text: "甲", ok: null, para: -1 },
      ]);

      const paras = inPlaceAnswerParas("### 解释\n**羊刃**主刚烈。\n---\n- 喜七杀制合\n2. 忌刑冲破害");
      expect(paras).toEqual(["解释", "羊刃主刚烈。", "· 喜七杀制合", "2. 忌刑冲破害"]);
    });
  });

  describe("dianjiGraph", () => {
    it("extracts co-occurring entities with shortest sharedClause, sourceBooks, and collision-free radialLayout", () => {
      const books = [{ id: "b1", title: "三命通會（四庫本）" }];
      const surfaces = entitySurfaces({
        books,
        terms: [
          { slug: "qisha", name: "七杀", alt: "七殺", group: "十神" },
          { slug: "shishen", name: "食神", group: "十神" },
          { slug: "zhengguan", name: "正官", group: "十神" },
        ],
      });
      const matcher = buildEntityMatcher(surfaces);
      const paraTexts: DianjiParaText[] = [
        { bookId: "b1", chapter: 0, chapterTitle: "卷一", paragraph: 1, no: 1, kind: "p", head: "论羊刃", text: "羊刃喜七杀，亦见食神。" },
        { bookId: "b1", chapter: 0, chapterTitle: "卷一", paragraph: 2, no: 2, kind: "p", head: "论羊刃", text: "凡甲日羊刃逢七杀驾驭，最贵；若遇正官亦佳。" },
      ];

      expect(sameAsQuery("羊刃格", ["羊刃"])).toBe(true);
      expect(sharedClause("羊刃喜七杀，此处极长不可用作短句标签。", ["羊刃"], "七杀")).toBe("羊刃喜七杀");

      const ents = cooccurringEntities(paraTexts, {
        matcher,
        books,
        queries: ["羊刃"],
        clauseQueries: ["羊刃"],
      });
      expect(ents[0].word).toBe("七杀");
      expect(ents[0].paras).toBe(2);
      expect(ents[0].clause).toBe("羊刃喜七杀");

      const srcs = sourceBooks([{ id: "b1", title: "三命通會（四庫本）", count: 12 }]);
      expect(srcs).toEqual([{ id: "src:b1", kind: "source", bookId: "b1", word: "三命通會（四庫本）", paras: 12 }]);
      expect(shortWord("管氏地理指蒙（附青烏先生葬經）", 6, { dropNote: true })).toBe("管氏地理指蒙");
      expect(shortWord("管氏地理指蒙（附青烏先生葬經）", 5, { dropNote: true })).toBe("管氏地理…");
      expect(graphHeight(420)).toBeGreaterThanOrEqual(340);
      expect(entityCap(420)).toBeGreaterThanOrEqual(6);

      const layout = radialLayout(ents, srcs, { w: 420, h: 380, centerWord: "羊刃", centerSub: "2 段" });
      expect(layout.center.text).toBe("羊刃");
      expect(layout.nodes).toHaveLength(ents.length + srcs.length);
      expect(layout.edges).toHaveLength(layout.nodes.length);
      expect(layout.edges.find((e) => e.id === ents[0].id)?.label).toBe("羊刃喜七杀");
    });
  });

  describe("dianjiBlocks", () => {
    it("computes displayNumbers, blockLabel, uniquePageKeys, inlineBounds, and RTL packMeipi", () => {
      const blocks: DianjiBlock[] = [
        { k: "h", lv: 1, t: "論羊刃" },
        { k: "by", t: "明·萬民英撰" },
        { k: "p", t: "甲祿在寅⦅雙行小注⦆，羊刃在卯。", pb: [[0, "001-1a"], [12, "001-1a"]] },
        { k: "f", t: "五行圖" },
        { k: "p", t: "乙祿在卯。" },
      ];
      const nums = displayNumbers(blocks);
      expect(nums).toEqual([0, 0, 1, 0, 2]);
      expect(blockLabel(blocks[0], nums[0])).toBe("篇名");
      expect(blockLabel(blocks[1], nums[1])).toBe("题署");
      expect(blockLabel(blocks[2], nums[2])).toBe("第 1 段");
      expect(blockLabel(blocks[3], nums[3])).toBe("原书图");
      expect(blockLabel(blocks[4], nums[4])).toBe("第 2 段");

      expect(sourceText(blocks[2])).toBe("甲祿在寅雙行小注，羊刃在卯。");
      expect(inlineBounds(blocks[2])).toEqual([4, 8]);
      expect(baseFigBlock("![八卦图](images/aabbccdd.png)")).toEqual({ k: "f", t: "八卦图", img: "aabbccdd.png" });

      // Duplicate page keys get ~2 disambiguation while pageIdOf/pageLabel strip suffix
      const deduped = uniquePageKeys({
        firstPage: "001-1a",
        blocks,
        basePages: [
          { id: "001-1a", lines: ["首叶"] },
          { id: "001-1a", lines: ["重叶"] },
        ],
      });
      expect(deduped.basePages?.map((p) => p.id)).toEqual(["001-1a", "001-1a~2"]);
      expect(deduped.blocks?.[2].pb).toEqual([[0, "001-1a"], [12, "001-1a~2"]]);
      expect(pageIdOf("001-1a~2")).toBe("001-1a");
      expect(pageLabel("001-1a~2")).toMatchObject({ leaf: 1, side: "a", short: "1a" });

      // Vertical Meipi metrics & RTL collision packer with narrow fallback + `还有 N 条` pill
      const band = meiBandPx(18, 700);
      expect(band).toBeGreaterThan(100);
      expect(meiPerCol(18, band)).toBeGreaterThanOrEqual(4);
      expect(meiText("一段较长的眉批测试文字内容用于截断校验", 6, 2).cut).toBe(true);

      const packed = packMeipi(
        [
          { id: "a", x: 300, w: 60, w1: 24 },
          { id: "b", x: 295, w: 60, w1: 24 },
          { id: "c", x: 290, w: 60, w1: 24 },
          { id: "d", x: 285, w: 60, w1: 24 },
          { id: "e", x: 280, w: 60, w1: 24 },
        ],
        6,
        40,
        24,
      );
      expect(packed.some((p) => !p.more && p.narrow)).toBe(true);
      const morePill = packed.find((p) => p.more);
      expect(morePill && morePill.more ? morePill.ids.length : 0).toBeGreaterThan(0);

      expect(laneOf([[10, 100], [20, 90], [30, 80], [150, 200]])).toEqual([0, 1, 2, 0]);
    });
  });

  describe("dianjiState single-hero defaults & noteId helpers", () => {
    it("defaults toolsOpen closed for single-hero reading while persisting explicit user open/close overrides and new fields", () => {
      const origWidth = window.innerWidth;
      try {
        Object.defineProperty(window, "innerWidth", { value: 1440, configurable: true });
        expect(defaultToolsOpenForViewport()).toBe(false);
        const wideInit = loadDianjiState();
        expect(wideInit.toolsOpen).toBe(false);
        expect(wideInit.tocOpen).toBe(true);
        expect(wideInit.meipi).toBe(true);
        expect(wideInit.shelfSort).toBe("cat");
        expect(wideInit.shelfSortDir).toBe("asc");
        expect(wideInit.inspectorTab).toBe("entities");
        expect(wideInit.readerRev).toBe(DIANJI_READER_REV);

        // Explicit user open persists on wide desktop
        saveDianjiState({ toolsOpen: true, meipi: false, shelfSort: "chars", shelfSortDir: "desc", inspectorTab: "cite" });
        const persisted = loadDianjiState();
        expect(persisted.toolsOpen).toBe(true);
        expect(persisted.meipi).toBe(false);
        expect(persisted.shelfSort).toBe("chars");
        expect(persisted.shelfSortDir).toBe("desc");
        expect(persisted.inspectorTab).toBe("cite");

        localStorage.clear();
        Object.defineProperty(window, "innerWidth", { value: 960, configurable: true });
        expect(defaultToolsOpenForViewport()).toBe(false);
        expect(loadDianjiState().toolsOpen).toBe(false);
      } finally {
        Object.defineProperty(window, "innerWidth", { value: origWidth, configurable: true });
      }

      const n = saveDianjiNote({ book: "kr3g0042", chapter: 0, note: "初稿" }).note!;
      const upd = updateDianjiNoteById(n.id, { note: "修订", ai: { materialId: "m1", question: "q", excerpt: "e", at: 1 } });
      expect(upd.ok).toBe(true);
      expect(upd.prev?.note).toBe("初稿");
      const undo = restoreDianjiNoteAi(n.id, null);
      expect(undo.ok).toBe(true);
      expect(undo.note?.ai).toBeUndefined();
      expect(updateDianjiNoteById("missing-id", { note: "x" }).missing).toBe(true);
    });

    it("defaults scriptDisplay to hans and migrates legacy rev-2 original cache to hans while preserving explicit hant/rev-3 choices", () => {
      localStorage.clear();
      expect(loadDianjiState().scriptDisplay).toBe("hans");

      // Legacy rev-2 default ("original") auto-upgrades to Simplified Chinese ("hans")
      localStorage.setItem(
        "xuanyu.dianji.state.v1",
        JSON.stringify({ scriptDisplay: "original", readerRev: 2 }),
      );
      const migrated = loadDianjiState();
      expect(migrated.scriptDisplay).toBe("hans");
      expect(migrated.readerRev).toBe(DIANJI_READER_REV);

      // Legacy rev-2 explicit Traditional ("hant") is respected
      localStorage.setItem(
        "xuanyu.dianji.state.v1",
        JSON.stringify({ scriptDisplay: "hant", readerRev: 2 }),
      );
      expect(loadDianjiState().scriptDisplay).toBe("hant");

      // Explicit rev-3+ switch to "original" persists across reloads
      saveDianjiState({ scriptDisplay: "original" });
      expect(loadDianjiState().scriptDisplay).toBe("original");
      saveDianjiState({ scriptDisplay: "hans" });
      expect(loadDianjiState().scriptDisplay).toBe("hans");
    });
  });

  describe("dianjiClient bigCache & also/texts payload", () => {
    it("isolates texts > 0 search responses in an 8-entry LRU bigCache without evicting normal cache", async () => {
      const transport = vi.fn(async (action: string, payload: Record<string, unknown>) => {
        if (action === "catalog") {
          const cat: DianjiCatalogResponse = {
            categories: [],
            books: [],
            totals: { books: 186, chapters: 1694, chars: 6615857 },
            generated: "2026-10-01",
          };
          return cat;
        }
        return {
          queries: [String(payload.q || "")],
          totalHits: 1,
          totalParas: 1,
          bookHits: 1,
          offset: 0,
          hits: [],
          books: [],
          facets: { category: [], era: [], book: [] },
          titleHits: [],
          also: (payload.also as string[][] | undefined) ?? [],
          ...(payload.texts ? { paraTexts: [], textsTruncated: false } : {}),
          truncated: false,
          elapsedMs: 1,
        };
      });
      __setDianjiTransportForTests(transport);

      await fetchDianjiCatalog();
      const r1 = await searchDianji({ q: "羊刃", also: ["七杀"], texts: 100, exact: true });
      const r2 = await searchDianji({ q: "羊刃", also: ["七杀"], texts: 100, exact: true });
      expect(r1).toBe(r2);
      expect(transport).toHaveBeenCalledTimes(2); // 1 catalog + 1 big search
      expect(transport.mock.calls[1][1]).toMatchObject({ q: "羊刃", also: [["七杀"]], texts: 100 });

      // Fill bigCache past LRU cap (8) -> evicts oldest big entry while preserving catalog cache
      for (let i = 0; i < 8; i += 1) {
        await searchDianji({ q: `词${i}`, texts: 50, exact: true });
      }
      await fetchDianjiCatalog(); // still cached!
      const callsBefore = transport.mock.calls.length;
      await searchDianji({ q: "羊刃", also: ["七杀"], texts: 100, exact: true }); // evicted -> re-fetched
      expect(transport.mock.calls.length).toBe(callsBefore + 1);
    });
  });

  describe("dianjiAskInPlace routing, caching & ASK_NONCE", () => {
    it("prefers utility model slot, falls back to active custom model, caches per note+qkey, and audits quotes", async () => {
      // Unconfigured -> no_model
      expect(resolveInPlaceModel()).toBeNull();
      expect(inPlaceErrorText("no_model")).toContain("还没有可用的模型");

      // Configure custom provider with active model "deepseek-chat"
      const profiles: CustomApiProfiles = {
        version: 2,
        selection: { providerId: "p1", modelId: "deepseek-chat" },
        profiles: [
          {
            id: "p1",
            name: "DeepSeek",
            models: ["deepseek-chat", "deepseek-fast"],
            config: {
              providerPreset: "deepseek",
              endpoint: "https://api.deepseek.com/v1",
              apiKey: "sk-test",
              model: "deepseek-chat",
              temperature: 0.7,
              maxTokens: 2048,
            },
          },
        ],
      };
      localStorage.setItem(CUSTOM_PROFILES_STORAGE_KEY, JSON.stringify(profiles));
      setStoredAiMode("custom");

      // Without utility route -> falls back to active custom model
      clearModelRoutes();
      const activeResolved = resolveInPlaceModel();
      expect(activeResolved?.mode).toBe("custom");
      expect(activeResolved?.model).toBe("deepseek-chat");
      expect(activeResolved?.slot).toBe("active");

      // With utility route -> prefers utility model slot
      updateModelRoute("utility", { model: "deepseek-fast", temperature: 0.2 });
      const utilResolved = resolveInPlaceModel();
      expect(utilResolved?.mode).toBe("custom");
      expect(utilResolved?.model).toBe("deepseek-fast");
      expect(utilResolved?.slot).toBe("utility");

      expect(inPlaceTimeoutMs({ providerPreset: "ollama" })).toBe(180_000);
      expect(inPlaceQuestion("claim", "甲禄在寅")).toContain("「甲禄在寅」");
      expect(inPlaceQuestion("claim", "甲禄在寅")).toContain("“如果 … 那么 …”");
      expect(inPlaceUserText({ title: "渊海子平", chapterTitle: "卷一", paraNo: 3, paragraph: "甲禄在寅。", exact: "甲禄在寅", question: "解释" })).toContain("第 3 段");

      // ASK_NONCE increments monotonically & session ANSWERS cache prevents re-billing
      expect(nextAskNonce()).toBe(1);
      expect(nextAskNonce()).toBe(2);

      const complete = vi.fn(async () => "原文「甲禄在寅」意指甲木临官在寅位。");
      const mockResolved: ResolvedInPlaceModel = {
        mode: "custom",
        model: "deepseek-fast",
        slot: "utility",
        timeoutMs: 90_000,
      };
      const first = await askInPlace(
        {
          noteId: "n1",
          qkey: "explain",
          title: "渊海子平",
          paragraph: "甲禄在寅，羊刃在卯。",
          exact: "甲禄在寅",
          question: inPlaceQuestion("explain", "甲禄在寅"),
          para: 0,
          texts: ["甲禄在寅，羊刃在卯。"],
        },
        { resolve: () => mockResolved, complete },
      );
      expect(first.ok).toBe(true);
      expect(first.model).toBe("deepseek-fast");
      expect(first.slot).toBe("utility");
      expect(first.checks).toEqual([{ text: "甲禄在寅", ok: true, para: 0 }]);
      expect(getCachedInPlaceAnswer("n1", "explain")?.res).toBe(first);

      // Second call returns cached answer without invoking complete again
      const second = await askInPlace(
        {
          noteId: "n1",
          qkey: "explain",
          title: "渊海子平",
          paragraph: "甲禄在寅，羊刃在卯。",
          exact: "甲禄在寅",
          question: inPlaceQuestion("explain", "甲禄在寅"),
        },
        { resolve: () => mockResolved, complete },
      );
      expect(second).toBe(first);
      expect(complete).toHaveBeenCalledTimes(1);
    });
  });
});
