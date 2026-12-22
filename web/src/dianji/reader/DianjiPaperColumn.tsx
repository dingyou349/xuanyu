import React, { useMemo, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { BottomSheet } from "../../components/ui/adaptive-dialog";
import { Button } from "../../components/ui/button";
import { RESPONSIVE_QUERIES } from "../../design/breakpoints";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { displayNumbers } from "../dianjiBlocks";
import type { DianjiEntityHit } from "../dianjiEntities";
import type { DianjiExportFormat, DianjiExportScope } from "../dianjiExport";
import type { DianjiOfflineStatus } from "../dianjiOffline";
import { resolveDianjiCategoryPlate } from "../dianjiPlate";
import { DianjiParagraphRow, type ConvertedParaNoteItem, type EditingParaDraft } from "../DianjiParagraphRow";
import type { DianjiNoteColor, DianjiNoteEntry, DianjiUiState } from "../dianjiState";
import type { DianjiBlock, DianjiBookDetail, DianjiChapterMeta, DianjiChapterResponse } from "../dianjiTypes";
import { DianjiColophonCard } from "./DianjiColophonCard";
import { DianjiEntityCard } from "./DianjiEntityCard";
import { DianjiSelectionBar } from "./DianjiFloatingControls";
import { DianjiFolios } from "./DianjiFolio";
import { DianjiMeipi, MEI_MIN_CHARS, MEI_TEXT_MIN, meiBandPx, meiPerCol, meiTextRoom } from "./DianjiMeipi";
import { DianjiMobileParagraphSheet } from "./DianjiMobileParagraphSheet";
import type { SelectionBarState } from "./dianjiReaderUtils";

export interface DianjiPaperColumnProps {
  book: DianjiBookDetail;
  chapter: number;
  chapterData: DianjiChapterResponse;
  state: DianjiUiState;
  onPatchState: (patch: Partial<DianjiUiState>) => void;
  paperRef: RefObject<HTMLElement | null>;
  paperStyle: React.CSSProperties;
  isPagedMode: boolean;
  isCompactViewport: boolean;
  focusMode?: boolean;
  pagedIndex: number;
  pagedTotal: number;
  pagedMetrics: { width: number; colWidth: number; gap: number; cols: number };
  pagedViewportRef: RefObject<HTMLDivElement | null>;
  pagedFlowRef: RefObject<HTMLDivElement | null>;
  setPagedIndex: Dispatch<SetStateAction<number>>;
  stepPaged: (delta: -1 | 1) => void;
  prevChapterInfo: DianjiChapterMeta | null;
  nextChapterInfo: DianjiChapterMeta | null;
  onNavigateChapter: (chapter: number, paragraph?: number | null) => void;
  sourceTextsCount: number;
  convertedSourceTexts: string[];
  convertedBlocks?: DianjiBlock[];
  displayNums?: readonly number[];
  convertedBaseList: string[];
  paraPages: string[];
  notesByPara: Map<number, ConvertedParaNoteItem[]>;
  entsByPara?: ReadonlyArray<readonly DianjiEntityHit[]>;
  citeCountsByPara?: Record<number, number>;
  activeEntityKey?: string;
  activeEntityHit?: (DianjiEntityHit & { key?: string }) | null;
  combinedHighlights: string[];
  markedSet: Set<number>;
  targetParagraph?: number | null;
  focusedPara: number | null;
  openInlineNotePair: { para: number; seg: number } | null;
  editingPara: EditingParaDraft | null;
  selectionBar: SelectionBarState | null;
  chapterHasInlineNotes: boolean;
  estReadMinutes: number;
  offlineStatus: DianjiOfflineStatus | null;
  exportBusy: string;
  hasAskAi: boolean;
  displayText: (s: string) => string;
  onClearInlineNote: () => void;
  onToast: (msg: string, undo?: () => void, actionLabel?: string) => void;
  onPaperTap: (ev: React.MouseEvent<HTMLElement>) => void;
  onPaperSelectionEnd: () => void;
  onPagedTouchStart: (ev: React.TouchEvent) => void;
  onPagedTouchEnd: (ev: React.TouchEvent) => void;
  onFocusToggle: (paraIdx: number) => void;
  onToggleInlineNote: (paraIdx: number, segIdx: number | null) => void;
  onOpenNoteInRail: (noteId?: string) => void;
  onOpenEntity?: (key: string) => void;
  onCloseEntity?: () => void;
  onSearchAllEntity?: (word: string) => void;
  onOpenBookEntity?: (bookId: string) => void;
  onOpenPage?: (pageKey: string) => void;
  onCitePara?: (paraIdx: number) => void;
  onToggleMark: (paraIdx: number) => void;
  onOpenNoteEditor: (
    paraIdx: number,
    override?: { quote: string; start: number; end: number; existing?: DianjiNoteEntry },
  ) => void;
  onCopyCitation: (paraIdx: number, customQuote?: string) => Promise<void> | void;
  onAskAi: (paraIdx: number, customQuote?: string) => void;
  onVerifyQuote: (paraIdx: number, customQuote?: string) => void;
  onChangeEditingDraft: Dispatch<SetStateAction<EditingParaDraft | null>>;
  onSaveNote: () => void;
  onQuickHighlight: (sel: SelectionBarState, color: DianjiNoteColor) => void;
  onCopyChapterSource: () => void;
  onExportOffline: (scope: DianjiExportScope, format: DianjiExportFormat) => void;
  onOpenOfflineManager?: () => void;
}

/**
 * Single-layer Neo-Song reading paper column (reading or base layer), preserving
 * paged spread reading mode while supporting vertical Meipi margin notes,
 * vertical base-page Folios, display paragraph numbering, and inline Entity cards.
 */
export function DianjiPaperColumn({
  book, chapter, chapterData, state, onPatchState, paperRef, paperStyle, isPagedMode,
  isCompactViewport, focusMode = false, pagedIndex, pagedTotal, pagedMetrics, pagedViewportRef, pagedFlowRef,
  setPagedIndex, stepPaged, prevChapterInfo, nextChapterInfo, onNavigateChapter,
  sourceTextsCount, convertedSourceTexts, convertedBlocks, displayNums, convertedBaseList,
  paraPages, notesByPara, entsByPara, citeCountsByPara, activeEntityKey = "", activeEntityHit,
  combinedHighlights, markedSet, targetParagraph, focusedPara, openInlineNotePair, editingPara,
  selectionBar, chapterHasInlineNotes, estReadMinutes, offlineStatus, exportBusy, hasAskAi,
  displayText, onClearInlineNote, onToast, onPaperTap, onPaperSelectionEnd, onPagedTouchStart,
  onPagedTouchEnd, onFocusToggle, onToggleInlineNote, onOpenNoteInRail, onOpenEntity, onCloseEntity,
  onSearchAllEntity, onOpenBookEntity, onOpenPage, onCitePara, onToggleMark, onOpenNoteEditor,
  onCopyCitation, onAskAi, onVerifyQuote, onChangeEditingDraft, onSaveNote, onQuickHighlight,
  onCopyChapterSource, onExportOffline, onOpenOfflineManager,
}: DianjiPaperColumnProps) {
  const isPhone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });
  const [hotMeipiId, setHotMeipiId] = useState("");
  const [mobileParaIdx, setMobileParaIdx] = useState<number | null>(null);
  const [colophonTipOpen, setColophonTipOpen] = useState(false);

  const resolvedNums = useMemo(
    () =>
      displayNums ||
      (convertedBlocks && convertedBlocks.length
        ? displayNumbers(convertedBlocks)
        : convertedSourceTexts.map((_, i) => i + 1)),
    [convertedBlocks, convertedSourceTexts, displayNums],
  );

  const meipiItems = useMemo(() => {
    const out: Array<{ id: string; note: string; text: string }> = [];
    for (const list of notesByPara.values()) {
      for (const item of list) {
        if (item.note.note.trim()) {
          out.push({ id: item.note.id, note: item.note.note, text: item.note.anchor?.exact || "" });
        }
      }
    }
    return out;
  }, [notesByPara]);

  const verticalReading = state.writingMode === "vertical" && state.layer === "reading" && !isPagedMode;
  const approxColH = paperRef.current?.clientHeight || 620;
  const meiBand = verticalReading && state.meipi !== false ? meiBandPx(state.fontSize, approxColH) : 0;
  const meiFits =
    meiBand > 0 &&
    meiPerCol(state.fontSize, meiBand) >= MEI_MIN_CHARS &&
    meiTextRoom(state.fontSize, approxColH, meiBand) >= MEI_TEXT_MIN;
  const meiActive = Boolean(verticalReading && state.meipi !== false && meipiItems.length > 0 && meiFits);
  const effectiveZhupi = Boolean(state.zhupi && !meiActive);

  const mergedPaperStyle = useMemo(
    () =>
      meiActive
        ? ({ ...paperStyle, "--xy-dj-mei-h": `${meiBand}px` } as React.CSSProperties)
        : paperStyle,
    [meiActive, meiBand, paperStyle],
  );

  const plate = resolveDianjiCategoryPlate(book.category);

  const mastheadNode = (
    <header className="xy-dianji-chapter-masthead" data-plate={plate.key}>
      <div className="xy-dianji-masthead-eyebrow">
        {book.category && <span className="xy-dj-masthead-cat" data-plate={plate.key}>{book.category}</span>}
        <span className="xuanyu-script-keep">《{displayText(book.title)}》</span>
        {(book.dynasty || book.author) && (
          <span className="xuanyu-script-keep">
            · {[book.dynasty || book.era, book.author ? displayText(book.author) : ""].filter(Boolean).join(" ")}
          </span>
        )}
        {state.layer === "base" && <span className="xy-dj-masthead-layer">底本层 · 原始行款</span>}
      </div>
      <h2 className="xy-dianji-masthead-title xuanyu-script-keep">{displayText(chapterData.title || `第 ${chapter + 1} 卷`)}</h2>
      <div className="xy-dianji-masthead-meta">
        <span className="xy-telemetry-num">
          {chapterData.charCount > 0 ? `${chapterData.charCount.toLocaleString()} 字 · ` : ""}
          {state.layer === "base" ? convertedBaseList.length : sourceTextsCount} 段 · 约 {estReadMinutes} 分钟
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {chapterHasInlineNotes && state.layer === "reading" && (
            <button
              type="button"
              className={`xy-dianji-masthead-pill${state.foldNotes ? " is-active" : ""}`}
              onClick={() => {
                const next = !state.foldNotes;
                onPatchState({ foldNotes: next });
                onClearInlineNote();
                onToast(next ? "夹注已折叠为「注」标，轻点即可查阅" : "夹注已展开随文显示");
              }}
            >
              {state.foldNotes ? "展开夹注" : "折叠夹注"}
            </button>
          )}
          {book.source?.name && (
            <button
              type="button"
              className={`xy-dianji-masthead-pill${colophonTipOpen ? " is-active" : ""}`}
              aria-expanded={colophonTipOpen}
              onClick={() => setColophonTipOpen((v) => !v)}
            >
              底本牌记
            </button>
          )}
        </div>
      </div>
      {colophonTipOpen && (
        <div className="xy-dj-masthead-tip">
          <span>
            据 {book.source?.name?.replace(/\s*\([^)]*\)/, "") || "玄语典籍库"} · {book.source?.license || "CC BY-SA 4.0"}
            {state.layer === "reading" && book.readingStatus === "machine-punctuated-initial"
              ? "；阅读层含自动句读，考据引文请对照「底本」或「对照」层。"
              : "。"}
          </span>
          <button
            type="button"
            className="xy-dj-link-btn shrink-0"
            onClick={() => {
              if (isPagedMode) setPagedIndex(Math.max(0, pagedTotal - 1));
              else document.getElementById("xy-dj-colophon")?.scrollIntoView({ behavior: "smooth", block: "center" });
            }}
          >
            卷末完整牌记
          </button>
        </div>
      )}
    </header>
  );

  const canDeferPara = !isPagedMode && state.writingMode === "horizontal";

  const bodyNodes =
    state.layer === "base" ? (
      <DianjiFolios data={chapterData} figureBook={book.id} />
    ) : (
      convertedSourceTexts.map((convTxt, idx) => (
        <DianjiParagraphRow
          key={idx}
          bookId={book.id}
          idx={idx}
          displayNo={resolvedNums[idx]}
          convertedText={convTxt}
          convertedBlock={convertedBlocks?.[idx]}
          pageLabel={paraPages[idx]}
          paraNotes={notesByPara.get(idx)}
          paraEntities={entsByPara?.[idx]}
          combinedHighlights={combinedHighlights}
          showParaNo={state.showParaNo}
          showPages={state.showPages}
          foldNotes={state.foldNotes}
          zhupi={effectiveZhupi}
          isMarked={markedSet.has(idx)}
          isTarget={targetParagraph === idx}
          isFocused={focusedPara === idx}
          isDeferred={canDeferPara && idx >= 8}
          isCompactViewport={isCompactViewport}
          openInlineNoteIndex={openInlineNotePair && openInlineNotePair.para === idx ? openInlineNotePair.seg : null}
          editingDraft={editingPara && editingPara.para === idx ? editingPara : null}
          hasAskAi={hasAskAi}
          hotMeipiId={hotMeipiId}
          activeEntityKey={activeEntityKey}
          citeCount={citeCountsByPara?.[idx] || 0}
          displayText={displayText}
          onFocusToggle={(p) => {
            onFocusToggle(p);
            if (isPhone && !focusMode) setMobileParaIdx(p);
          }}
          onToggleInlineNote={onToggleInlineNote}
          onOpenNoteInRail={onOpenNoteInRail}
          onOpenEntity={onOpenEntity}
          onOpenPage={onOpenPage}
          onCitePara={onCitePara}
          onToggleMark={onToggleMark}
          onOpenNoteEditor={onOpenNoteEditor}
          onCopyCitation={onCopyCitation}
          onAskAi={onAskAi}
          onVerifyQuote={onVerifyQuote}
          onChangeEditingDraft={onChangeEditingDraft}
          onSaveNote={onSaveNote}
        />
      ))
    );

  const colophonNode = (
    <DianjiColophonCard
      book={book}
      offlineStatus={offlineStatus}
      exportBusy={exportBusy}
      displayText={displayText}
      onCopyChapterSource={onCopyChapterSource}
      onExportOffline={onExportOffline}
      onOpenOfflineManager={onOpenOfflineManager}
    />
  );

  return (
    <article
      ref={paperRef}
      data-paper-tint={state.paperTint}
      style={mergedPaperStyle}
      onClick={onPaperTap}
      onMouseUp={onPaperSelectionEnd}
      onTouchStart={onPagedTouchStart}
      onTouchEnd={(e) => { onPagedTouchEnd(e); onPaperSelectionEnd(); }}
      onKeyUp={onPaperSelectionEnd}
      className={`xy-dianji-paper relative${state.justify ? " is-justify" : ""}${state.firstLineIndent ? " is-indent" : ""}${state.focusParagraph ? " is-focus-para" : ""}${state.writingMode === "vertical" ? " is-vertical" : ""}${meiActive ? " is-meipi" : ""}${state.noteContrast ? " is-note-contrast" : ""}${isPagedMode ? " is-paged" : ""}`}
    >
      {meiActive && (
        <DianjiMeipi
          boxRef={paperRef}
          items={meipiItems}
          fs={state.fontSize}
          bandPx={meiBand}
          onOpen={(noteId) => onOpenNoteInRail(noteId)}
          onHot={setHotMeipiId}
          relayout={`${book.id}:${chapter}:${state.fontSize}:${state.lineHeight}:${meipiItems.length}`}
        />
      )}

      {selectionBar && (
        <DianjiSelectionBar
          selectionBar={selectionBar}
          hasAskAi={hasAskAi}
          onQuickHighlight={onQuickHighlight}
          onOpenNoteEditor={(sel) => onOpenNoteEditor(sel.para, { quote: sel.text, start: sel.start, end: sel.end })}
          onCopyCitation={(sel) => void onCopyCitation(sel.para, sel.text)}
          onAskAi={(sel) => onAskAi(sel.para, sel.text)}
          onVerifyQuote={(sel) => onVerifyQuote(sel.para, sel.text)}
        />
      )}

      {isPagedMode ? (
        <div className="xy-dianji-paged-shell" data-testid="dianji-paged-shell">
          <div className="xy-dianji-paged-frame">
            <button type="button" className="xy-dianji-page-edge xy-dianji-page-edge--prev absolute inset-y-0 -left-2 z-[2]" aria-label={pagedIndex > 0 ? "上一页" : "上一卷"} disabled={pagedIndex === 0 && !prevChapterInfo} onClick={(e) => { e.stopPropagation(); stepPaged(-1); }}>
              <ChevronLeft className="size-5" />
            </button>
            <div ref={pagedViewportRef} className="xy-dianji-paged-viewport">
              <div
                ref={pagedFlowRef}
                className={`xy-dianji-paged-flow${pagedMetrics.cols === 2 ? " is-two-col" : ""}`}
                style={{
                  width: pagedMetrics.width > 0 ? `${pagedMetrics.width}px` : "100%",
                  columnWidth: pagedMetrics.colWidth > 0 ? `${pagedMetrics.colWidth}px` : undefined,
                  columnCount: pagedMetrics.cols,
                  columnGap: `${pagedMetrics.gap}px`,
                  transform: `translate3d(-${pagedIndex * (pagedMetrics.width + pagedMetrics.gap)}px, 0, 0)`,
                }}
              >
                {mastheadNode}
                {bodyNodes}
                {colophonNode}
              </div>
            </div>
            <button type="button" className="xy-dianji-page-edge xy-dianji-page-edge--next absolute inset-y-0 -right-2 z-[2]" aria-label={pagedIndex + 1 < pagedTotal ? "下一页" : "下一卷"} disabled={pagedIndex + 1 >= pagedTotal && !nextChapterInfo} onClick={(e) => { e.stopPropagation(); stepPaged(1); }}>
              <ChevronRight className="size-5" />
            </button>
          </div>
          <footer className="xy-dianji-paged-bar" aria-label="书页翻页控制">
            <div className="flex items-center gap-1.5">
              <Button size="xs" variant="ghost" disabled={!prevChapterInfo} onClick={() => prevChapterInfo && onNavigateChapter(chapter - 1, null)}>上一卷</Button>
              <Button size="xs" variant="outline" disabled={pagedIndex === 0 && !prevChapterInfo} onClick={() => stepPaged(-1)}><ChevronLeft className="size-3.5" /> 上一页</Button>
            </div>
            <div className="xy-dianji-paged-scrubber">
              <span className="xy-telemetry-num shrink-0 whitespace-nowrap text-xs text-xy-text-muted">第 {pagedIndex + 1} / {pagedTotal} 页</span>
              {pagedTotal > 1 && <input type="range" aria-label="书页进度跳转" min={0} max={pagedTotal - 1} step={1} value={pagedIndex} onChange={(e) => setPagedIndex(Number(e.target.value))} />}
            </div>
            <div className="flex items-center gap-1.5">
              <Button size="xs" variant="outline" disabled={pagedIndex + 1 >= pagedTotal && !nextChapterInfo} onClick={() => stepPaged(1)}>下一页 <ChevronRight className="size-3.5" /></Button>
              <Button size="xs" variant="ghost" disabled={!nextChapterInfo} onClick={() => nextChapterInfo && onNavigateChapter(chapter + 1, null)}>下一卷</Button>
            </div>
          </footer>
        </div>
      ) : (
        <>
          {mastheadNode}
          {bodyNodes}
          {colophonNode}
          <footer className="xy-dianji-chapter-nav" aria-label="卷目翻页">
            <button type="button" className="xy-dianji-chapter-card xy-dianji-chapter-card--prev" disabled={!prevChapterInfo} onClick={() => prevChapterInfo && onNavigateChapter(chapter - 1, null)}>
              <span className="xy-dianji-chapter-dir"><ChevronLeft className="size-3.5" /> 上一卷</span>
              <span className="xy-dianji-chapter-name xuanyu-script-keep">{prevChapterInfo ? displayText(prevChapterInfo.title || `第 ${chapter} 卷`) : "已是首卷"}</span>
            </button>
            <div className="xy-dianji-chapter-counter">
              <span className="xy-telemetry-num">第 {chapter + 1} / {book.chapters.length} 卷</span>
              <span className="text-[10.5px] opacity-70">← / → 快捷翻卷</span>
            </div>
            <button type="button" className="xy-dianji-chapter-card xy-dianji-chapter-card--next" disabled={!nextChapterInfo} onClick={() => nextChapterInfo && onNavigateChapter(chapter + 1, null)}>
              <span className="xy-dianji-chapter-dir">下一卷 <ChevronRight className="size-3.5" /></span>
              <span className="xy-dianji-chapter-name xuanyu-script-keep">{nextChapterInfo ? displayText(nextChapterInfo.title || `第 ${chapter + 2} 卷`) : "已是末卷"}</span>
            </button>
          </footer>
        </>
      )}

      {activeEntityHit && onCloseEntity && (
        isPhone ? (
          <BottomSheet open title={activeEntityHit.ent.label || "实体释义"} onClose={onCloseEntity}>
            <div className="px-3 pb-4">
              <DianjiEntityCard hit={activeEntityHit} onClose={onCloseEntity} onSearchAll={onSearchAllEntity} onOpenBook={onOpenBookEntity} onToast={onToast} />
            </div>
          </BottomSheet>
        ) : (
          <DianjiEntityCard hit={activeEntityHit} onClose={onCloseEntity} onSearchAll={onSearchAllEntity} onOpenBook={onOpenBookEntity} onToast={onToast} />
        )
      )}

      {isPhone && mobileParaIdx !== null && convertedSourceTexts[mobileParaIdx] !== undefined && (
        <DianjiMobileParagraphSheet
          open
          paraIdx={mobileParaIdx}
          paraNo={resolvedNums[mobileParaIdx] || mobileParaIdx + 1}
          text={convertedSourceTexts[mobileParaIdx] || ""}
          pageKey={paraPages[mobileParaIdx]}
          isMarked={markedSet.has(mobileParaIdx)}
          citeCount={citeCountsByPara?.[mobileParaIdx] || 0}
          hasAskAi={hasAskAi}
          onClose={() => setMobileParaIdx(null)}
          onAskAi={(p) => onAskAi(p)}
          onQuickHighlight={(p, color) => {
            const raw = convertedSourceTexts[p] || "";
            if (raw) onQuickHighlight({ para: p, text: raw.slice(0, 120), start: 0, end: Math.min(120, raw.length), x: 0, y: 0 }, color);
          }}
          onToggleMark={onToggleMark}
          onOpenNoteEditor={(p) => onOpenNoteEditor(p)}
          onCopyCitation={(p) => void onCopyCitation(p)}
          onVerifyQuote={(p) => onVerifyQuote(p)}
          onCitePara={onCitePara}
        />
      )}
    </article>
  );
}
