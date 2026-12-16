import { useCallback, useEffect, useMemo, useState } from "react";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import { copyToClipboard } from "../../platform/tauriBridge";
import { listClaims, subscribeClaims, type VerifyClaimEntry } from "../../verify/verifyStore";
import { blockLabel, blockPlain, displayNumbers, inlineBounds, pageAtOffset, sourceText } from "../dianjiBlocks";
import {
  buildCitationText,
  citationName,
  citeErrorText,
  citeKeyOf,
  citeToAiAnalysis,
  listActiveCites,
  listChapterCiteRecs,
  quoteWithCitation,
  sendNotesToAiAnalysis,
  subscribeDianjiCites,
  unciteFromAiAnalysis,
  type DianjiChapterCiteItem,
  type DianjiCiteSource,
} from "../dianjiCite";
import { chapterEntities, type DianjiEntityHit } from "../dianjiEntities";
import { notesToMarkdown, resolveAnchor, type DianjiMarkEntry, type DianjiNoteEntry } from "../dianjiNotesStore";
import type { DianjiUiState } from "../dianjiState";
import type { DianjiBlock, DianjiBookDetail, DianjiChapterResponse } from "../dianjiTypes";
import { useEntityIndex } from "../useEntityIndex";
import { chapterCitationList } from "./DianjiCitePanel";
import { chapterEntityList } from "./DianjiEntityPanel";
import { notesExportNaming } from "./DianjiNotesPanel";
import { createNoteStudyController } from "./useNoteStudy";

export interface UseDianjiWorkbenchArgs {
  book: DianjiBookDetail | null;
  chapter: number;
  chapterData: DianjiChapterResponse | null;
  state: DianjiUiState;
  blocks?: readonly DianjiBlock[];
  sourceTexts: readonly string[];
  paraPages: readonly string[];
  focusedPara: number | null;
  allNotes: readonly DianjiNoteEntry[];
  allMarks: readonly DianjiMarkEntry[];
  onAskAiQuote?: (payload: { bookTitle: string; chapterTitle?: string; quote: string; paraNo: number }) => void;
  onJumpToVerify?: () => void;
  onToast: (msg: string, undo?: () => void, actionLabel?: string) => void;
}

export function useDianjiWorkbench({
  book, chapter, chapterData, state, blocks, sourceTexts, paraPages, focusedPara,
  allNotes, allMarks, onAskAiQuote, onJumpToVerify, onToast,
}: UseDianjiWorkbenchArgs) {
  const entitiesEnabled = state.entities !== false;
  const entityIndex = useEntityIndex(entitiesEnabled);

  const displayNums = useMemo(
    () => (blocks && blocks.length ? displayNumbers(blocks) : sourceTexts.map((_, i) => i + 1)),
    [blocks, sourceTexts],
  );
  const plainTexts = useMemo(
    () => (blocks && blocks.length ? blocks.map(blockPlain) : [...sourceTexts]),
    [blocks, sourceTexts],
  );
  const entitySourceTexts = useMemo(
    () => (blocks && blocks.length ? blocks.map(sourceText) : [...sourceTexts]),
    [blocks, sourceTexts],
  );

  const entsByPara = useMemo<DianjiEntityHit[][]>(() => {
    if (!entitiesEnabled || !entityIndex.matcher || !entitySourceTexts.length) return [];
    const heads = blocks ? blocks.map((b) => b.k === "h") : null;
    const bounds = blocks ? blocks.map(inlineBounds) : null;
    return chapterEntities(entitySourceTexts, heads, entityIndex.matcher, entityIndex.books, bounds);
  }, [blocks, entitiesEnabled, entityIndex.books, entityIndex.matcher, entitySourceTexts]);

  const entityRows = useMemo(() => chapterEntityList(entsByPara), [entsByPara]);
  const [activeEntityKey, setActiveEntityKey] = useState("");
  useEffect(() => { setActiveEntityKey(""); }, [book?.id, chapter, state.layer]);

  const activeEntityHit = useMemo(() => {
    if (!activeEntityKey) return null;
    const p = Number(activeEntityKey.split(":")[0]);
    const hit = (entsByPara[p] || []).find((x) => `${p}:${x.start}` === activeEntityKey);
    return hit ? { ...hit, key: activeEntityKey } : null;
  }, [activeEntityKey, entsByPara]);

  const [activeCites, setActiveCites] = useState<Record<string, string>>({});
  const [citeRecs, setCiteRecs] = useState<Record<number, DianjiChapterCiteItem[]>>({});
  const [citeBusy, setCiteBusy] = useState(false);

  const refreshCites = useCallback(() => {
    void listActiveCites()
      .then((next) => setActiveCites((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next)))
      .catch(() => {});
    if (!book) { setCiteRecs((prev) => (Object.keys(prev).length ? {} : prev)); return; }
    void listChapterCiteRecs({ book: book.id, chapter, texts: plainTexts })
      .then((res) => {
        const next = res.byPara || {};
        setCiteRecs((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      })
      .catch(() => {});
  }, [book, chapter, plainTexts]);

  useEffect(() => {
    refreshCites();
    return subscribeDianjiCites(refreshCites);
  }, [refreshCites]);

  const chapterCitations = useMemo(() => chapterCitationList(citeRecs, displayNums), [citeRecs, displayNums]);
  const citeCountsByPara = useMemo(() => {
    const counts: Record<number, number> = {};
    Object.entries(citeRecs).forEach(([p, arr]) => { counts[Number(p)] = arr.length; });
    return counts;
  }, [citeRecs]);

  const wholeCiteKey = book ? citeKeyOf({ book: book.id, chapter }) : "";
  const wholeCited = Boolean(wholeCiteKey && activeCites[wholeCiteKey]);

  const headBefore = useCallback((para: number) => {
    if (!blocks || !blocks.length) return "";
    let h = -1;
    for (let i = 0; i <= Math.min(para, blocks.length - 1); i += 1) if (blocks[i].k === "h") h = i;
    return h >= 0 ? plainTexts[h] || "" : "";
  }, [blocks, plainTexts]);

  const citeSrcAt = useCallback((para: number, srcOff = 0): DianjiCiteSource => ({
    title: book?.title || "",
    author: book?.author,
    dynasty: book?.dynasty,
    chapterTitle: chapterData?.title || `第 ${chapter + 1} 卷`,
    head: headBefore(para),
    edition: book?.edition,
    page: blocks?.[para] ? pageAtOffset(blocks[para], paraPages[para] || "", srcOff) : paraPages[para] || "",
    sourceName: book?.source?.name,
    license: book?.source?.license,
    url: book?.source?.url,
  }), [blocks, book, chapter, chapterData?.title, headBefore, paraPages]);

  const sampleParaIdx = useMemo(() => {
    if (focusedPara !== null && plainTexts[focusedPara]) return focusedPara;
    const firstBody = displayNums.findIndex((n) => n > 0);
    return firstBody >= 0 ? firstBody : 0;
  }, [displayNums, focusedPara, plainTexts]);

  const citePreview = useMemo(() => {
    if (!book || !plainTexts.length) return "";
    const sample = (plainTexts[sampleParaIdx] || "").replace(/\s+/g, " ").trim().slice(0, 36);
    return sample ? quoteWithCitation(sample, citeSrcAt(sampleParaIdx), state.citeFormat) : "";
  }, [book, citeSrcAt, plainTexts, sampleParaIdx, state.citeFormat]);

  const handleCiteWhole = useCallback(async () => {
    if (!book || !chapterData || citeBusy) return;
    setCiteBusy(true);
    try {
      if (wholeCited) {
        await unciteFromAiAnalysis(wholeCiteKey);
        onToast("已将本卷移出 AI 分析参考");
      } else {
        const res = await citeToAiAnalysis({
          key: wholeCiteKey,
          name: citationName({ title: book.title, chapterTitle: chapterData.title }),
          text: buildCitationText({
            title: book.title, author: book.author, dynasty: book.dynasty, chapterTitle: chapterData.title,
            paragraphs: plainTexts, sourceName: book.source?.name, license: book.source?.license,
          }),
          citeSrc: citeSrcAt(0),
        });
        onToast(`整卷已加入 AI 分析参考（〔典${res.citeNo}〕）`);
      }
      refreshCites();
    } catch (err) { onToast(citeErrorText(err, "这一卷")); } finally { setCiteBusy(false); }
  }, [book, chapterData, citeBusy, citeSrcAt, onToast, plainTexts, refreshCites, wholeCiteKey, wholeCited]);

  const handleCitePara = useCallback(async (paraIdx: number) => {
    if (!book || !chapterData) return;
    const body = plainTexts[paraIdx] || "";
    if (!body.trim()) return;
    const label = blockLabel(blocks?.[paraIdx], displayNums[paraIdx] || 0);
    try {
      const res = await citeToAiAnalysis({
        key: citeKeyOf({ book: book.id, chapter, from: paraIdx, to: paraIdx }),
        name: citationName({ title: book.title, chapterTitle: `${chapterData.title} ${label}`.trim() }),
        text: buildCitationText({
          title: book.title, author: book.author, dynasty: book.dynasty, chapterTitle: chapterData.title,
          paragraphs: [body], ...(displayNums[paraIdx] > 0 ? { from: displayNums[paraIdx] - 1 } : {}),
          sourceName: book.source?.name, license: book.source?.license,
        }),
        citeSrc: citeSrcAt(paraIdx),
      });
      refreshCites();
      onToast(`已将${label}加入 AI 分析参考（〔典${res.citeNo}〕）`);
    } catch (err) { onToast(citeErrorText(err, "这一段")); }
  }, [blocks, book, chapter, chapterData, citeSrcAt, displayNums, onToast, plainTexts, refreshCites]);

  const handleUncite = useCallback(async (citeKey: string) => {
    await unciteFromAiAnalysis(citeKey);
    refreshCites();
    onToast("已从 AI 分析参考移出");
  }, [onToast, refreshCites]);

  const [verifyClaims, setVerifyClaims] = useState<VerifyClaimEntry[]>(() => listClaims());
  useEffect(() => subscribeClaims(() => setVerifyClaims(listClaims())), []);

  const bookClaims = useMemo(
    () => (book
      ? verifyClaims
          .filter((c) => c.source?.sourceBookId === book.id)
          .sort((a, b) => (a.source?.sourceChapter ?? 0) - (b.source?.sourceChapter ?? 0) || (a.source?.anchor?.para ?? 0) - (b.source?.anchor?.para ?? 0))
      : []),
    [book, verifyClaims],
  );

  const bookNotes = useMemo(() => (book ? allNotes.filter((n) => n.book === book.id) : []), [allNotes, book]);
  const bookMarks = useMemo(() => (book ? allMarks.filter((m) => m.book === book.id) : []), [allMarks, book]);

  const { lostNoteIds, movedNoteIds, resolvedParaByNoteId } = useMemo(() => {
    const lost = new Set<string>();
    const moved = new Set<string>();
    const paraMap = new Map<string, number>();
    for (const n of bookNotes) {
      if (n.chapter !== chapter) continue;
      const r = resolveAnchor(n.anchor, sourceTexts);
      if (r.status === "lost") lost.add(n.id);
      else { if (r.status === "moved") moved.add(n.id); paraMap.set(n.id, r.para); }
    }
    return { lostNoteIds: lost, movedNoteIds: moved, resolvedParaByNoteId: paraMap };
  }, [bookNotes, chapter, sourceTexts]);

  const handleHandoffAi = useCallback((label: string, prompt: string) => {
    if (onAskAiQuote && book) {
      onAskAiQuote({ bookTitle: book.title, chapterTitle: chapterData?.title || `第 ${chapter + 1} 卷`, quote: "", paraNo: 0 });
    }
    if (prompt) dispatchOracleAsk({ label, prompt, autoSend: false });
  }, [book, chapter, chapterData?.title, onAskAiQuote]);

  const study = useMemo(
    () => createNoteStudyController({
      book, chapter, ready: Boolean(chapterData && chapterData.idx === chapter),
      chapterTitle: chapterData?.title || `第 ${chapter + 1} 卷`, sourceTexts, blocks, plainTexts,
      verifyClaims, citeFormat: state.citeFormat, citeSrcAt, onJumpToVerify, onHandoffAi: handleHandoffAi, onToast,
    }),
    [book, chapter, chapterData, sourceTexts, blocks, plainTexts, verifyClaims, state.citeFormat, citeSrcAt, onJumpToVerify, handleHandoffAi, onToast],
  );

  const handleSendNotesToAi = useCallback(
    async (notes: readonly DianjiNoteEntry[], marks: readonly DianjiMarkEntry[], scope: "chapter" | "book" | "filtered") => {
      const naming = notesExportNaming(book, chapter, chapterData?.title || "", scope);
      try {
        const res = await sendNotesToAiAnalysis(notes, { title: naming.title, marks });
        refreshCites();
        onToast(`已将 ${notes.length + marks.length} 条笔记加入 AI 分析参考（〔典${res.citeNo}〕）`);
      } catch (err) { onToast(citeErrorText(err, "这些笔记")); }
    },
    [book, chapter, chapterData?.title, onToast, refreshCites],
  );

  const handleExportNotes = useCallback(
    (notes: readonly DianjiNoteEntry[], marks: readonly DianjiMarkEntry[], scope: "chapter" | "book" | "filtered") => {
      const naming = notesExportNaming(book, chapter, chapterData?.title || "", scope);
      const md = notesToMarkdown(notes, marks, naming.title);
      try {
        const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = naming.name;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        onToast(`已导出 ${naming.name}`);
      } catch {
        void copyToClipboard(md);
        onToast("已复制 Markdown 笔记到剪贴板");
      }
    },
    [book, chapter, chapterData?.title, onToast],
  );

  return {
    displayNums, plainTexts, entityIndex, entsByPara, entityRows, activeEntityKey, setActiveEntityKey,
    activeEntityHit, chapterCitations, citeCountsByPara, wholeCited, citeBusy, citePreview,
    handleCiteWhole, handleCitePara, handleUncite, bookClaims, bookNotes, bookMarks,
    lostNoteIds, movedNoteIds, resolvedParaByNoteId, study, handleSendNotesToAi, handleExportNotes, headBefore,
  };
}
