import type React from "react";
import { useCallback, type Dispatch, type SetStateAction } from "react";
import { copyToClipboard } from "../../platform/tauriBridge";
import { requestOpenVerifyFromDianji } from "../../verify/verifyNav";
import { exportDianjiOfflineFile, type DianjiExportFormat, type DianjiExportScope } from "../dianjiExport";
import type { EditingParaDraft } from "../DianjiParagraphRow";
import {
  DIANJI_NOTE_COLOR_LABELS,
  makeAnchor,
  removeDianjiNote,
  saveDianjiNote,
  toggleDianjiMark,
  type DianjiMarkEntry,
  type DianjiNoteColor,
  type DianjiNoteEntry,
  type DianjiUiState,
} from "../dianjiState";
import { DIANJI_CITE_FORMAT_OPTIONS, formatCitation } from "../dianjiText";
import type { DianjiBookDetail, DianjiChapterResponse, DianjiInspectorTab, DianjiSearchHit } from "../dianjiTypes";
import type { DianjiAskAiPayload } from "../DianJiWorkspace";
import { SCRIPT_CYCLE, SCRIPT_SHORT_LABEL, type SelectionBarState } from "./dianjiReaderUtils";

export interface UseDianjiReaderActionsArgs {
  book: DianjiBookDetail | null;
  chapter: number;
  chapterData: DianjiChapterResponse | null;
  state: DianjiUiState;
  sourceTexts: string[];
  paraPages: string[];
  displayNums: number[];
  resolvedParaByNoteId: Map<string, number>;
  editingPara: EditingParaDraft | null;
  setEditingPara: Dispatch<SetStateAction<EditingParaDraft | null>>;
  openInlineNoteKey: string | null;
  setOpenInlineNoteKey: Dispatch<SetStateAction<string | null>>;
  setFocusedPara: Dispatch<SetStateAction<number | null>>;
  setActiveNoteId: Dispatch<SetStateAction<string>>;
  setActivePage: Dispatch<SetStateAction<string>>;
  setLocalHighlights: Dispatch<SetStateAction<string[]>>;
  setSelectionBar: Dispatch<SetStateAction<SelectionBarState | null>>;
  setExportOpen: Dispatch<SetStateAction<boolean>>;
  exportBusy: string;
  setExportBusy: Dispatch<SetStateAction<string>>;
  setActiveEntityKey: (key: string) => void;
  displayText: (text: string) => string;
  onPatchState: (patch: Partial<DianjiUiState>) => void;
  onNavigateChapter: (chapter: number, paragraph?: number | null) => void;
  onJumpToVerify?: () => void;
  onAskAiQuote?: (payload: DianjiAskAiPayload) => void;
  openInspectorTab: (tab: DianjiInspectorTab) => void;
  showToast: (msg: string, undo?: () => void, actionLabel?: string) => void;
}

export function useDianjiReaderActions({
  book,
  chapter,
  chapterData,
  state,
  sourceTexts,
  paraPages,
  displayNums,
  resolvedParaByNoteId,
  editingPara,
  setEditingPara,
  openInlineNoteKey,
  setOpenInlineNoteKey,
  setFocusedPara,
  setActiveNoteId,
  setActivePage,
  setLocalHighlights,
  setSelectionBar,
  setExportOpen,
  exportBusy,
  setExportBusy,
  setActiveEntityKey,
  displayText,
  onPatchState,
  onNavigateChapter,
  onJumpToVerify,
  onAskAiQuote,
  openInspectorTab,
  showToast,
}: UseDianjiReaderActionsArgs) {
  const jumpToParagraph = useCallback((paraIdx: number) => {
    setFocusedPara(paraIdx);
    document.getElementById(`xy-dj-p-${paraIdx}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [setFocusedPara]);

  const handleOpenNoteInRail = useCallback(
    (noteId?: string) => {
      if (noteId) setActiveNoteId(noteId);
      openInspectorTab("notes");
    },
    [openInspectorTab, setActiveNoteId],
  );

  const handleOpenEntity = useCallback(
    (key: string) => {
      setActiveEntityKey(key);
      const [pStr] = key.split(":");
      const p = Number(pStr);
      if (Number.isInteger(p) && p >= 0) jumpToParagraph(p);
    },
    [jumpToParagraph, setActiveEntityKey],
  );

  const handleOpenPage = useCallback(
    (pageKey: string) => {
      setActivePage(pageKey);
      if (state.layer === "reading") onPatchState({ layer: "both" });
    },
    [onPatchState, setActivePage, state.layer],
  );

  const handleCopyCitation = useCallback(
    async (paraIdx: number, customQuote?: string) => {
      if (!book || !chapterData) return;
      const text = customQuote || sourceTexts[paraIdx] || "";
      const formatted = formatCitation(
        {
          title: book.title, author: book.author, dynasty: book.dynasty, chapterTitle: chapterData.title,
          paragraph: paraIdx, page: paraPages[paraIdx], edition: book.edition,
          sourceName: book.source?.name, sourceLicense: book.source?.license, sourceUrl: book.source?.url,
          quote: text.slice(0, 260),
        },
        state.citeFormat,
      );
      await copyToClipboard(formatted);
      setSelectionBar(null);
      showToast(`已按「${DIANJI_CITE_FORMAT_OPTIONS.find((x) => x.key === state.citeFormat)?.label}」复制引文`);
    },
    [book, chapterData, paraPages, setSelectionBar, showToast, sourceTexts, state.citeFormat],
  );

  const handleToggleMark = useCallback(
    (paraIdx: number) => {
      if (!book || !chapterData) return;
      const res = toggleDianjiMark({
        book: book.id, chapter, paragraph: paraIdx, title: book.title,
        chapterTitle: chapterData.title || `第 ${chapter + 1} 卷`, text: sourceTexts[paraIdx] || "",
      });
      showToast(res.full ? "整段收藏已达 500 条上限，请先在笔记中清理" : res.marked ? "已收藏此段至典籍笔记" : "已移出整段收藏");
    },
    [book, chapter, chapterData, showToast, sourceTexts],
  );

  const handleQuickHighlight = (sel: SelectionBarState, color: DianjiNoteColor) => {
    if (!book || !chapterData) return;
    const anchor = makeAnchor(sourceTexts[sel.para] || "", sel.para, sel.start, sel.end);
    const res = saveDianjiNote({
      book: book.id, chapter, title: book.title, chapterTitle: chapterData.title || `第 ${chapter + 1} 卷`,
      page: paraPages[sel.para] || "", paraNo: displayNums[sel.para] || sel.para + 1,
      anchor, color, note: "", tags: [],
    });
    setSelectionBar(null);
    window.getSelection()?.removeAllRanges();
    if (res.ok && res.note) {
      const savedId = res.note.id;
      showToast(`已添「${DIANJI_NOTE_COLOR_LABELS[color]}」划线`, () => { removeDianjiNote(savedId); });
    } else if (res.full) showToast("批注已达 3000 条上限");
  };

  const handleOpenNoteEditor = useCallback(
    (paraIdx: number, override?: { quote: string; start: number; end: number; existing?: DianjiNoteEntry }) => {
      const full = sourceTexts[paraIdx] || "";
      if (override?.existing) {
        const n = override.existing;
        setEditingPara({
          para: paraIdx, quote: n.anchor?.exact || full.slice(0, 160), start: override.start, end: override.end,
          color: n.color || "yellow", note: n.note || "", tags: (n.tags || []).join(" "), existingId: n.id,
        });
        setSelectionBar(null);
        return;
      }
      if (override) {
        setEditingPara({ para: paraIdx, quote: override.quote, start: override.start, end: override.end, color: "yellow", note: "", tags: "" });
        setSelectionBar(null);
        window.getSelection()?.removeAllRanges();
        return;
      }
      const sel = typeof window !== "undefined" ? window.getSelection()?.toString().trim() || "" : "";
      let start = 0;
      let end = Math.min(full.length, 160);
      let quote = full.slice(start, end);
      if (sel && sel.length >= 2 && full.includes(sel)) { start = full.indexOf(sel); end = start + sel.length; quote = sel; }
      setEditingPara({ para: paraIdx, quote, start, end, color: "yellow", note: "", tags: "" });
    },
    [setEditingPara, setSelectionBar, sourceTexts],
  );

  const handleSaveNote = useCallback(() => {
    if (!book || !chapterData || !editingPara) return;
    const anchor = makeAnchor(sourceTexts[editingPara.para] || "", editingPara.para, editingPara.start, editingPara.end);
    const res = saveDianjiNote({
      id: editingPara.existingId, book: book.id, chapter, title: book.title,
      chapterTitle: chapterData.title || `第 ${chapter + 1} 卷`, page: paraPages[editingPara.para] || "",
      paraNo: displayNums[editingPara.para] || editingPara.para + 1,
      anchor, color: editingPara.color, note: editingPara.note,
      tags: editingPara.tags.split(/[\s,，、#]+/).filter(Boolean),
    });
    if (res.ok) {
      setEditingPara(null);
      showToast(editingPara.existingId ? "批注已更新" : "划线与批注已保存");
    } else if (res.full) showToast("批注已达 3000 条上限");
  }, [book, chapter, chapterData, displayNums, editingPara, paraPages, setEditingPara, showToast, sourceTexts]);

  const handleVerifyQuote = useCallback(
    (paraIdx: number, customQuote?: string) => {
      if (!book || !chapterData) return;
      const sel = customQuote || (typeof window !== "undefined" ? window.getSelection()?.toString().trim() || "" : "");
      const quote = sel && sel.length >= 3 ? sel.slice(0, 200) : (sourceTexts[paraIdx] || "").slice(0, 200);
      setSelectionBar(null);
      requestOpenVerifyFromDianji({
        sourceBookId: book.id, sourceBookTitle: book.title, sourceChapter: chapter,
        sourceChapterTitle: chapterData.title || `第 ${chapter + 1} 卷`, sourceParagraph: paraIdx,
        sourceQuote: quote, suggestedTitle: `《${book.title}》${quote.slice(0, 18)}`, bookCategory: book.category,
      });
      onJumpToVerify?.();
    },
    [book, chapter, chapterData, onJumpToVerify, setSelectionBar, sourceTexts],
  );

  const handleAskAi = useCallback(
    (paraIdx: number, customQuote?: string) => {
      if (!book || !chapterData || !onAskAiQuote) return;
      const quote = (customQuote || sourceTexts[paraIdx] || "").slice(0, 320).trim();
      if (!quote) return;
      setSelectionBar(null);
      onAskAiQuote({
        bookId: book.id,
        bookTitle: book.title,
        chapter,
        chapterTitle: chapterData.title || `第 ${chapter + 1} 卷`,
        quote,
        paraNo: displayNums[paraIdx] || paraIdx + 1,
      });
    },
    [book, chapterData, displayNums, onAskAiQuote, setSelectionBar, sourceTexts],
  );

  const handleOpenBookHit = useCallback(
    (hit: DianjiSearchHit, queries: string[]) => {
      setLocalHighlights(queries);
      if (hit.chapter === chapter) {
        jumpToParagraph(hit.paragraph);
      } else {
        onNavigateChapter(hit.chapter, hit.paragraph);
      }
    },
    [chapter, jumpToParagraph, onNavigateChapter, setLocalHighlights],
  );

  const cycleScriptDisplay = () => {
    const next = SCRIPT_CYCLE[(SCRIPT_CYCLE.indexOf(state.scriptDisplay) + 1) % SCRIPT_CYCLE.length];
    onPatchState({ scriptDisplay: next });
    showToast(`显示字形已切换为「${SCRIPT_SHORT_LABEL[next]}」（不改动底本）`);
  };

  const handleExportOffline = async (scope: DianjiExportScope, format: DianjiExportFormat) => {
    if (!book || book.layout === "scan" || exportBusy) return;
    setExportBusy(scope === "book" ? "正在打包全书…" : "正在生成本卷…");
    try {
      const res = await exportDianjiOfflineFile({
        book, scope, format, layer: state.layer, currentChapter: chapterData,
        transformText: state.scriptDisplay === "original" ? undefined : displayText,
        onProgress: (done, total) => { if (scope === "book") setExportBusy(`正在整理 ${done}/${total} 卷…`); },
      });
      setExportOpen(false);
      showToast(scope === "book" ? `已导出《${book.title}》全书 ${res.chapterCount} 卷（含来源牌记）` : `已导出本卷离线文件（${res.filename}）`);
    } catch { showToast("离线导出未完成，请确认书库可用后重试"); } finally { setExportBusy(""); }
  };

  const handleCopyChapterSource = async () => {
    if (!book || !chapterData) return;
    const formatted = formatCitation({
      title: book.title, author: book.author, dynasty: book.dynasty, chapterTitle: chapterData.title,
      edition: book.edition, sourceName: book.source?.name, sourceLicense: book.source?.license, sourceUrl: book.source?.url,
    }, state.citeFormat);
    await copyToClipboard(formatted);
    showToast(`已复制本卷出处（${DIANJI_CITE_FORMAT_OPTIONS.find((x) => x.key === state.citeFormat)?.label}）`);
  };

  const handlePaperTap = (ev: React.MouseEvent<HTMLElement>) => {
    const target = ev.target as HTMLElement | null;
    if (target?.closest("button, a, input, textarea, select, .xy-dianji-sel-bar, .xy-dianji-note-inline-card, .xy-dj-entcard")) return;
    const sel = typeof window !== "undefined" ? window.getSelection() : null;
    if (sel && !sel.isCollapsed) return;
    if (openInlineNoteKey) setOpenInlineNoteKey(null);
  };

  const paraNoOfNote = (n: DianjiNoteEntry) => {
    if (n.chapter === chapter) {
      const p = resolvedParaByNoteId.get(n.id);
      if (typeof p === "number") return displayNums[p] || p + 1;
    }
    return n.paraNo || (n.anchor ? n.anchor.para + 1 : 0);
  };

  const handleOpenNoteEntry = (n: DianjiNoteEntry) => {
    setActiveNoteId(n.id);
    if (n.chapter === chapter) {
      const p = resolvedParaByNoteId.get(n.id);
      if (typeof p === "number") jumpToParagraph(p);
    } else onNavigateChapter(n.chapter, n.anchor?.para ?? 0);
  };

  const handleSaveNoteInline = (n: DianjiNoteEntry, text: string, tags: string[]) => {
    const res = saveDianjiNote({ ...n, note: text, tags });
    showToast(res.ok ? "批注已保存" : "保存失败，请检查存储空间");
    return res.ok;
  };

  const handleRemoveNoteEntry = (n: DianjiNoteEntry) => {
    const { removed } = removeDianjiNote(n.id);
    if (removed) showToast("已删除批注", () => { saveDianjiNote(removed); });
  };

  const handleOpenMarkEntry = (m: DianjiMarkEntry) => {
    if (m.chapter === chapter) jumpToParagraph(m.paragraph);
    else onNavigateChapter(m.chapter, m.paragraph);
  };

  const handleDropMarkEntry = (m: DianjiMarkEntry) => {
    toggleDianjiMark(m);
    showToast("已移出整段收藏");
  };

  return {
    jumpToParagraph,
    handleOpenNoteInRail,
    handleOpenEntity,
    handleOpenPage,
    handleCopyCitation,
    handleToggleMark,
    handleQuickHighlight,
    handleOpenNoteEditor,
    handleSaveNote,
    handleVerifyQuote,
    handleAskAi,
    handleOpenBookHit,
    cycleScriptDisplay,
    handleExportOffline,
    handleCopyChapterSource,
    handlePaperTap,
    paraNoOfNote,
    handleOpenNoteEntry,
    handleSaveNoteInline,
    handleRemoveNoteEntry,
    handleOpenMarkEntry,
    handleDropMarkEntry,
  };
}
