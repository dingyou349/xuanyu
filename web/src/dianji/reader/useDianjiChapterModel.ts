import type React from "react";
import { useEffect, useMemo } from "react";
import { useXuanyuQuery, useXuanyuQueryClient } from "../../hooks/useXuanyuQuery";
import { normalizeDianjiBaseLines, normalizeDianjiReadingLines } from "../../platform/boundarySchema";
import { uniquePageKeys } from "../dianjiBlocks";
import { dianjiErrorText } from "../dianjiClient";
import type { ConvertedParaNoteItem } from "../DianjiParagraphRow";
import { dianjiBookQueryOptions, dianjiChapterQueryOptions } from "../dianjiQueries";
import {
  resolveAnchor,
  touchDianjiRecent,
  type DianjiMarkEntry,
  type DianjiNoteEntry,
  type DianjiUiState,
} from "../dianjiState";
import {
  blockSourceText,
  computeParagraphPages,
  NOTE_OPEN,
  replaceGaiji,
} from "../dianjiText";
import { DIANJI_FONT_STACK } from "../DianjiTypographyPopover";
import { cleanSnippetText } from "./dianjiReaderUtils";

export interface UseDianjiChapterModelArgs {
  bookId: string;
  chapter: number;
  targetParagraph?: number | null;
  state: DianjiUiState;
  allNotes: DianjiNoteEntry[];
  allMarks: DianjiMarkEntry[];
  displayText: (text: string) => string;
}

export function useDianjiChapterModel({
  bookId,
  chapter,
  targetParagraph,
  state,
  allNotes,
  allMarks,
  displayText,
}: UseDianjiChapterModelArgs) {
  const queryClient = useXuanyuQueryClient();
  const bookQuery = useXuanyuQuery(dianjiBookQueryOptions(bookId));
  const book = bookQuery.data ?? null;
  const fetchLayer = state.layer === "reading" ? "reading" : "both";
  const chapterQuery = useXuanyuQuery({
    ...dianjiChapterQueryOptions(book?.id ?? "", chapter, fetchLayer),
    enabled: Boolean(book && book.layout !== "scan"),
  });

  const chapterData = useMemo(
    () => (book && book.layout !== "scan" && chapterQuery.data ? uniquePageKeys(chapterQuery.data) : null),
    [book, chapterQuery.data],
  );
  const loading = Boolean(bookId) && (bookQuery.isPending || (Boolean(book && book.layout !== "scan") && chapterQuery.isPending));
  const error = bookQuery.isError
    ? dianjiErrorText(bookQuery.error)
    : book && book.layout !== "scan" && chapterQuery.isError
      ? dianjiErrorText(chapterQuery.error)
      : "";

  const readingList = useMemo(() => normalizeDianjiReadingLines(chapterData?.reading), [chapterData?.reading]);
  const baseList = useMemo(() => normalizeDianjiBaseLines(chapterData?.base), [chapterData?.base]);
  const blocks = useMemo(() => (Array.isArray(chapterData?.blocks) ? chapterData.blocks : undefined), [chapterData?.blocks]);

  const sourceTexts = useMemo(() => {
    if (blocks && blocks.length) return blocks.map((b, i) => blockSourceText(b, readingList[i] || ""));
    return readingList.map((s) => replaceGaiji(s));
  }, [blocks, readingList]);

  const convertedSourceTexts = useMemo(() => {
    if (state.scriptDisplay === "original") return sourceTexts;
    return sourceTexts.map(displayText);
  }, [sourceTexts, state.scriptDisplay, displayText]);

  const convertedBaseList = useMemo(
    () => baseList.map((line) => displayText(replaceGaiji(line))),
    [baseList, displayText],
  );

  const convertedBlocks = useMemo(() => {
    if (!blocks || blocks.length === 0) return undefined;
    if (state.scriptDisplay === "original") return blocks;
    return blocks.map((b) => ({
      ...b,
      t: b.t ? displayText(b.t) : b.t,
      lines: b.lines ? b.lines.map(displayText) : b.lines,
      rows: b.rows ? b.rows.map((row) => row.map(displayText)) : b.rows,
    }));
  }, [blocks, state.scriptDisplay, displayText]);

  const paraPages = useMemo(
    () => computeParagraphPages(blocks, chapterData?.firstPage, sourceTexts.length),
    [blocks, chapterData?.firstPage, sourceTexts.length],
  );

  useEffect(() => {
    if (!book || book.layout === "scan" || !chapterData) return;
    const firstBody = (chapterData.reading || []).find((p) => cleanSnippetText(p).length >= 12 && !p.startsWith("###"));
    touchDianjiRecent({
      book: book.id,
      title: book.title,
      chapter,
      chapterTitle: chapterData.title || `第 ${chapter + 1} 卷`,
      paragraph: typeof targetParagraph === "number" ? targetParagraph : undefined,
      totalChapters: book.chapters.length,
      category: book.category,
      snippet: firstBody ? cleanSnippetText(firstBody).slice(0, 72) : undefined,
    });
    if (chapter + 1 < book.chapters.length) {
      void queryClient.prefetchQuery(dianjiChapterQueryOptions(book.id, chapter + 1, fetchLayer));
    }
  }, [book, chapter, chapterData, fetchLayer, queryClient, targetParagraph]);

  const chapterNotes = useMemo(() => {
    if (!book) return [];
    return allNotes
      .filter((n) => n.book === book.id && n.chapter === chapter)
      .map((n) => ({ note: n, resolved: resolveAnchor(n.anchor, sourceTexts) }));
  }, [allNotes, book, chapter, sourceTexts]);

  const notesByPara = useMemo(() => {
    const map = new Map<number, ConvertedParaNoteItem[]>();
    for (const item of chapterNotes) {
      if (item.resolved.status === "lost") continue;
      const list = map.get(item.resolved.para) ?? [];
      list.push({
        note: item.note,
        resolved: item.resolved,
        convertedExact: item.note.anchor?.exact ? displayText(item.note.anchor.exact) : "",
      });
      map.set(item.resolved.para, list);
    }
    return map;
  }, [chapterNotes, displayText]);

  const markedSet = useMemo(() => {
    const s = new Set<number>();
    if (!book) return s;
    for (const m of allMarks) if (m.book === book.id && m.chapter === chapter) s.add(m.paragraph);
    return s;
  }, [allMarks, book, chapter]);

  const chapterHasInlineNotes = useMemo(() => {
    if (blocks && blocks.length) return blocks.some((b) => (b.t && b.t.includes(NOTE_OPEN)) || (b.lines || []).some((l) => l.includes(NOTE_OPEN)));
    return readingList.some((s) => s.includes(NOTE_OPEN));
  }, [blocks, readingList]);

  const estReadMinutes = useMemo(() => {
    const chars = chapterData?.charCount || sourceTexts.reduce((acc, s) => acc + s.length, 0);
    return Math.max(1, Math.round(chars / 320));
  }, [chapterData?.charCount, sourceTexts]);

  const paperStyle = useMemo(
    () => ({
      "--xy-dj-font": DIANJI_FONT_STACK[state.fontFamily],
      "--xy-dj-weight": String(state.fontWeight),
      "--xy-dj-size": `${state.fontSize}px`,
      "--xy-dj-lh": String(state.lineHeight),
      "--xy-dj-ls": `${state.letterSpacing}em`,
      "--xy-dj-para-gap": `${state.paragraphGap}px`,
      "--xy-dj-col-w": `${state.columnWidth}px`,
      fontFamily: DIANJI_FONT_STACK[state.fontFamily],
      fontWeight: state.fontWeight,
    }) as React.CSSProperties,
    [state.columnWidth, state.fontFamily, state.fontSize, state.fontWeight, state.letterSpacing, state.lineHeight, state.paragraphGap],
  );

  return {
    book,
    chapterData,
    loading,
    error,
    blocks,
    sourceTexts,
    convertedSourceTexts,
    convertedBaseList,
    convertedBlocks,
    paraPages,
    chapterNotes,
    notesByPara,
    markedSet,
    chapterHasInlineNotes,
    estReadMinutes,
    paperStyle,
  };
}
