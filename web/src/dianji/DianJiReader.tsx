import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MotionContentSwap } from "../components/motion/MotionPrimitives";
import { Button } from "../components/ui/button";
import { blockLabel, pageLabel } from "./dianjiBlocks";
import type { DianjiOfflineStatus } from "./dianjiOffline";
import type { EditingParaDraft } from "./DianjiParagraphRow";
import {
  isDianjiFavorite,
  listDianjiMarks,
  listDianjiNotes,
  subscribeDianjiFavorites,
  subscribeDianjiNotes,
  toggleDianjiFavorite,
  type DianjiMarkEntry,
  type DianjiNoteEntry,
  type DianjiUiState,
  type DianjiViewMode,
} from "./dianjiState";
import { haptic } from "../mobile/mobileHaptics";
import type { DianjiInspectorTab } from "./dianjiTypes";
import type { DianjiAskAiPayload } from "./DianJiWorkspace";
import { DianjiAuxPanel } from "./reader/DianjiAuxPanel";
import { DianjiComparisonView } from "./reader/DianjiComparisonView";
import { DianjiFloatingScrollControls, DianjiMobileReadingDock } from "./reader/DianjiFloatingControls";
import { DianjiPaperColumn } from "./reader/DianjiPaperColumn";
import { DianjiReaderHeader } from "./reader/DianjiReaderHeader";
import { AUTO_SCROLL_SPEEDS } from "./reader/dianjiReaderUtils";
import { DianjiScanViewer } from "./reader/DianjiScanViewer";
import { DianjiStatusBar, readingLayoutOf } from "./reader/DianjiStatusBar";
import { DianjiTocRail } from "./reader/DianjiTocRail";
import { useDianjiChapterModel } from "./reader/useDianjiChapterModel";
import { useDianjiReaderActions } from "./reader/useDianjiReaderActions";
import { useDianjiReaderPanels } from "./reader/useDianjiReaderPanels";
import { useDianjiScriptDisplay } from "./reader/useDianjiScriptDisplay";
import { useDianjiScrollEngine } from "./reader/useDianjiScrollEngine";
import { useDianjiSelection } from "./reader/useDianjiSelection";
import { useDianjiWorkbench } from "./reader/useDianjiWorkbench";
import "./shelf/dianji-cover-tokens.css";
import "./reader/dianji-reader-workbench.css";
import "./reader/dianji-reader-ios27.css";
import "./reader/dianji-reader-codex.css";
import "./reader/dianji-reader-aux.css";

export interface DianJiReaderProps {
  bookId: string;
  chapter: number;
  targetParagraph?: number | null;
  highlightQueries?: string[];
  noteCount?: number;
  offlineStatus?: DianjiOfflineStatus | null;
  state: DianjiUiState;
  onPatchState: (patch: Partial<DianjiUiState>) => void;
  onOpenOfflineManager?: () => void;
  onBackToShelf: () => void;
  onSwitchView?: (view: DianjiViewMode) => void;
  onNavigateChapter: (chapter: number, paragraph?: number | null) => void;
  onOpenExternalHit?: (bookId: string, chapter: number, paragraph: number, query?: string) => void;
  onJumpToVerify?: () => void;
  onAskAiQuote?: (payload: DianjiAskAiPayload) => void;
}

export function DianJiReader({
  bookId,
  chapter,
  targetParagraph,
  highlightQueries,
  noteCount = 0,
  offlineStatus = null,
  state,
  onPatchState,
  onOpenOfflineManager,
  onBackToShelf,
  onSwitchView,
  onNavigateChapter,
  onOpenExternalHit,
  onJumpToVerify,
  onAskAiQuote,
}: DianJiReaderProps) {
  const [aaOpen, setAaOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportBusy, setExportBusy] = useState("");
  const [focusMode, setFocusMode] = useState(false);
  const [openInlineNoteKey, setOpenInlineNoteKey] = useState<string | null>(null);
  const [focusedPara, setFocusedPara] = useState<number | null>(null);
  const [activeNoteId, setActiveNoteId] = useState("");
  const [activePage, setActivePage] = useState("");
  const [focusClaimsSeq, setFocusClaimsSeq] = useState(0);
  const [localHighlights, setLocalHighlights] = useState<string[]>([]);
  const [tocQuery, setTocQuery] = useState("");
  const [toast, setToast] = useState<{ msg: string; undo?: () => void; actionLabel?: string } | null>(null);
  const [allNotes, setAllNotes] = useState<DianjiNoteEntry[]>(() => listDianjiNotes());
  const [allMarks, setAllMarks] = useState<DianjiMarkEntry[]>(() => listDianjiMarks());
  const [editingPara, setEditingPara] = useState<EditingParaDraft | null>(null);
  const [scanVolIdx, setScanVolIdx] = useState(0);
  const [scanPage, setScanPage] = useState(1);
  const [isFavorite, setIsFavorite] = useState(() => Boolean(bookId && isDianjiFavorite(bookId)));
  const displayText = useDianjiScriptDisplay(state.scriptDisplay);

  const {
    isCompactViewport,
    useOverlayTocRail,
    useOverlayToolsRail,
    tocVisible,
    toolsVisible,
    setTocVisible,
    setToolsVisible,
    openInspectorTab,
  } = useDianjiReaderPanels(state, onPatchState, setFocusMode);
  const paperRef = useRef<HTMLElement | null>(null);
  const bothGridRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const inspectorTab: DianjiInspectorTab = state.inspectorTab || "entities";

  const showToast = useCallback((msg: string, undo?: () => void, actionLabel = "撤销") => {
    setToast({ msg, undo, actionLabel });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  const handleLivePreviewCssVar = useCallback((prop: string, value: string) => {
    for (const el of [paperRef.current, bothGridRef.current]) {
      if (!el) continue;
      el.style.setProperty(prop, value);
      if (prop === "--xy-dj-font") el.style.fontFamily = value;
      if (prop === "--xy-dj-weight") el.style.fontWeight = value;
    }
  }, []);

  useEffect(() => {
    setIsFavorite(Boolean(bookId && isDianjiFavorite(bookId)));
    return subscribeDianjiFavorites(() => setIsFavorite(Boolean(bookId && isDianjiFavorite(bookId))));
  }, [bookId]);

  const handleToggleBookFavorite = useCallback(() => {
    if (!bookId) return;
    haptic("selection");
    const nextList = toggleDianjiFavorite(bookId);
    const added = nextList.includes(bookId);
    setIsFavorite(added);
    showToast(added ? "已收入「我的藏书」" : "已从「我的藏书」移出");
  }, [bookId, showToast]);

  useEffect(() => {
    return subscribeDianjiNotes(() => {
      setAllNotes(listDianjiNotes());
      setAllMarks(listDianjiMarks());
    });
  }, []);

  const model = useDianjiChapterModel({
    bookId, chapter, targetParagraph, state, allNotes, allMarks, displayText,
  });
  const { book, chapterData, loading, error, blocks, sourceTexts, convertedSourceTexts, convertedBaseList, convertedBlocks, paraPages, chapterNotes, notesByPara, markedSet, chapterHasInlineNotes, estReadMinutes, paperStyle } = model;

  const workbench = useDianjiWorkbench({
    book, chapter, chapterData, state, blocks, sourceTexts, paraPages, focusedPara,
    allNotes, allMarks, onAskAiQuote, onJumpToVerify, onToast: showToast,
  });

  const { selectionBar, setSelectionBar, handlePaperSelectionEnd } = useDianjiSelection({
    paperRef, layer: state.layer, sourceTexts, convertedSourceTexts,
  });

  useEffect(() => {
    setSelectionBar(null);
    setLocalHighlights([]);
  }, [bookId, chapter, state.layer, setSelectionBar]);
  useEffect(() => {
    if (!book || book.layout !== "scan") return;
    setScanVolIdx(Math.min(chapter, Math.max(0, (book.scans?.length ?? 1) - 1)));
    setScanPage(1);
  }, [book, chapter]);
  const isPagedMode = Boolean(state.readingFlow === "paged" && state.writingMode === "horizontal" && state.layer !== "both" && book && book.layout !== "scan");
  const canAutoScroll = Boolean(!isPagedMode && state.writingMode === "horizontal" && book && book.layout !== "scan" && !loading && chapterData);

  const scroll = useDianjiScrollEngine({
    bookId, chapter, book, chapterData, loading, targetParagraph, state, onPatchState, onNavigateChapter,
    isCompactViewport, isPagedMode, canAutoScroll, tocVisible, toolsVisible, setTocVisible, setToolsVisible,
    focusMode, setFocusMode, aaOpen, setAaOpen, exportOpen, setExportOpen, openInlineNoteKey, setOpenInlineNoteKey,
    setFocusedPara, selectionBar, setSelectionBar, editingPara, setEditingPara, paperRef, stageRef, showToast,
  });

  const actions = useDianjiReaderActions({
    book, chapter, chapterData, state, sourceTexts, paraPages,
    displayNums: workbench.displayNums, resolvedParaByNoteId: workbench.resolvedParaByNoteId,
    editingPara, setEditingPara, openInlineNoteKey, setOpenInlineNoteKey, setFocusedPara,
    setActiveNoteId, setActivePage, setLocalHighlights, setSelectionBar, setExportOpen, exportBusy, setExportBusy,
    setActiveEntityKey: workbench.setActiveEntityKey, displayText, onPatchState, onNavigateChapter,
    onJumpToVerify, onAskAiQuote, openInspectorTab, showToast,
  });

  const openInlineNotePair = useMemo(() => {
    if (!openInlineNoteKey) return null;
    const [pStr, sStr] = openInlineNoteKey.split("-");
    const p = Number(pStr);
    const s = Number(sStr);
    return Number.isInteger(p) && Number.isInteger(s) ? { para: p, seg: s } : null;
  }, [openInlineNoteKey]);

  const combinedHighlights = useMemo(
    () => [...(highlightQueries || []), ...localHighlights],
    [highlightQueries, localHighlights],
  );

  const prevChapterInfo = book && chapter > 0 ? book.chapters[chapter - 1] : null;
  const nextChapterInfo = book && chapter + 1 < book.chapters.length ? book.chapters[chapter + 1] : null;

  const statusParaIdx = focusedPara ?? (typeof targetParagraph === "number" ? targetParagraph : 0);
  const statusHead = workbench.headBefore(statusParaIdx);
  const statusParaLabel = sourceTexts.length > 0 ? blockLabel(blocks?.[statusParaIdx], workbench.displayNums[statusParaIdx] || 0) : "";
  const statusWhere = book
    ? [
        `《${displayText(book.title)}》`,
        displayText(chapterData?.title || (book.chapters[chapter]?.title ?? `第 ${chapter + 1} 卷`)),
        statusHead ? displayText(statusHead) : "",
        statusParaLabel,
      ].filter(Boolean).join(" · ")
    : "";
  const statusPageKey = activePage || paraPages[statusParaIdx] || chapterData?.firstPage || "";
  const statusPageLabel = statusPageKey ? `叶 ${pageLabel(statusPageKey).short}` : "";
  const statusSource = book
    ? [book.edition ? displayText(book.edition) : "", book.source?.name ? `${book.source.name.replace(/\s*\([^)]*\)/, "")}${book.source.license ? ` · ${book.source.license}` : ""}` : ""].filter(Boolean).join(" · ")
    : "";

  if (!bookId) {
    return (
      <div className="p-10 text-center text-sm text-xy-text-muted">
        请先从「书架」或「全文检索」选择一本典籍开读。
        <div className="mt-3"><Button size="sm" variant="outline" onClick={onBackToShelf}>返回书架</Button></div>
      </div>
    );
  }

  return (
    <div data-testid="dianji-reader" className={`xy-dianji-reader flex flex-1 flex-col${focusMode ? " is-focus" : ""}`}>
      <DianjiReaderHeader
        book={book} chapter={chapter} chapterData={chapterData} state={state} onPatchState={onPatchState}
        tocVisible={tocVisible} toolsVisible={toolsVisible} focusMode={focusMode} aaOpen={aaOpen}
        exportOpen={exportOpen} exportBusy={exportBusy} autoScrollOn={scroll.autoScrollOn} canAutoScroll={canAutoScroll}
        isFavorite={isFavorite} onToggleFavorite={handleToggleBookFavorite}
        chapterNoteCount={chapterNotes.length} noteCount={noteCount} entityCount={workbench.entityRows.length}
        offlineStatus={offlineStatus} progressFillRef={scroll.progressFillRef} displayText={displayText}
        onBackToShelf={onBackToShelf}
        onAskChapter={onAskAiQuote && book && book.layout !== "scan" ? () => actions.handleAskAi(statusParaIdx, sourceTexts.slice(0, 4).join("\n").slice(0, 420)) : undefined}
        onToggleToc={() => { setFocusMode(false); setTocVisible(!tocVisible); }}
        onToggleTools={() => { setFocusMode(false); setToolsVisible(!toolsVisible); }}
        onNavigateChapter={onNavigateChapter} onCycleScriptDisplay={actions.cycleScriptDisplay}
        onChangeAaOpen={setAaOpen} onChangeExportOpen={setExportOpen} onLivePreviewCssVar={handleLivePreviewCssVar}
        onToast={showToast} onToggleAutoScroll={scroll.toggleAutoScroll}
        onExportOffline={(sc, fmt) => void actions.handleExportOffline(sc, fmt)} onOpenOfflineManager={onOpenOfflineManager}
        onToggleFocusMode={scroll.toggleFocusMode}
      />

      {toast && (
        <div className="xy-dianji-toast xy-dianji-toast--floating fixed top-[104px] left-1/2 z-[var(--xy-z-modal-menu)] -translate-x-1/2 max-md:top-[160px]" role="status">
          <span>{toast.msg}</span>
          {toast.undo && (
            <Button size="xs" variant="outline" onClick={() => { toast.undo?.(); setToast(null); }}>
              {toast.actionLabel || "撤销"}
            </Button>
          )}
        </div>
      )}

      <div className={`xy-dianji-reader-shell${tocVisible && !useOverlayTocRail ? "" : " no-toc"}${toolsVisible && !useOverlayToolsRail ? "" : " no-tools"}`}>
        <DianjiTocRail
          open={tocVisible} book={book} chapter={chapter} tocQuery={tocQuery} onChangeTocQuery={setTocQuery}
          isCompactViewport={useOverlayTocRail} displayText={displayText} onCloseToc={() => setTocVisible(false)}
          onSelectChapter={(idx) => {
            if (book?.layout === "scan") { setScanVolIdx(idx); setScanPage(1); }
            else onNavigateChapter(idx, null);
          }}
          onJumpParagraph={actions.jumpToParagraph}
        />

        <section
          ref={stageRef}
          aria-label="典籍正文阅读区"
          className={`xy-dianji-reader-stage${focusMode ? " is-focus" : ""}${isPagedMode ? " is-paged-stage" : ""}`}
        >
          {error && <div className="mx-auto max-w-2xl rounded-lg border border-xy-danger bg-xy-surface p-4 text-sm text-xy-danger">{error}</div>}
          {loading && !error && (
            <div className="xy-dj-paper-skeleton mx-auto max-w-[720px] rounded-[22px] border border-xy-hairline bg-xy-surface p-8" role="status" aria-live="polite">
              <div className="mb-5 text-center text-xs text-xy-text-muted">正在展开卷帙…</div>
              <div className="flex flex-col gap-3.5" aria-hidden="true">
                <div className="h-6 w-2/5 animate-pulse rounded-md bg-xy-surface-sunken" />
                <div className="h-3.5 w-1/4 animate-pulse rounded bg-xy-surface-sunken" />
                <div className="mt-2 h-4 w-full animate-pulse rounded bg-xy-surface-sunken" />
                <div className="h-4 w-11/12 animate-pulse rounded bg-xy-surface-sunken" />
                <div className="h-4 w-4/5 animate-pulse rounded bg-xy-surface-sunken" />
              </div>
            </div>
          )}

          {!loading && !error && book?.layout === "scan" && (
            <DianjiScanViewer
              book={book} scanVolIdx={scanVolIdx} scanPage={scanPage}
              onChangeScanVol={(idx) => { setScanVolIdx(idx); setScanPage(1); }} onChangeScanPage={setScanPage}
            />
          )}

          {!loading && !error && book && book.layout !== "scan" && chapterData && state.layer === "both" && (
            <DianjiComparisonView
              bookId={book.id} chapterData={chapterData} bothGridRef={bothGridRef} state={state} paperStyle={paperStyle}
              sourceTexts={sourceTexts} convertedSourceTexts={convertedSourceTexts} blocks={blocks} convertedBlocks={convertedBlocks}
              paraPages={paraPages} notesByPara={notesByPara} entsByPara={workbench.entsByPara}
              combinedHighlights={combinedHighlights} openInlineNoteKey={openInlineNoteKey} activePage={activePage}
              activeEntityKey={workbench.activeEntityKey} displayText={displayText}
              onChangeOpenInlineNoteKey={setOpenInlineNoteKey} onOpenNoteInRail={actions.handleOpenNoteInRail}
              onOpenEntity={actions.handleOpenEntity} onSelectPage={setActivePage}
            />
          )}

          {!loading && !error && book && book.layout !== "scan" && chapterData && state.layer !== "both" && (
            <MotionContentSwap contentKey={`${book.id}:${chapter}:${state.layer}`} offsetY={isPagedMode ? 0 : 8}>
            <DianjiPaperColumn
              book={book} chapter={chapter} chapterData={chapterData} state={state} onPatchState={onPatchState}
              paperRef={paperRef} paperStyle={paperStyle} isPagedMode={isPagedMode} isCompactViewport={isCompactViewport} focusMode={focusMode}
              pagedIndex={scroll.pagedIndex} pagedTotal={scroll.pagedTotal} pagedMetrics={scroll.pagedMetrics}
              pagedViewportRef={scroll.pagedViewportRef} pagedFlowRef={scroll.pagedFlowRef}
              setPagedIndex={scroll.setPagedIndex} stepPaged={scroll.stepPaged}
              prevChapterInfo={prevChapterInfo} nextChapterInfo={nextChapterInfo} onNavigateChapter={onNavigateChapter}
              sourceTextsCount={sourceTexts.length} convertedSourceTexts={convertedSourceTexts}
              convertedBlocks={convertedBlocks} displayNums={workbench.displayNums} convertedBaseList={convertedBaseList}
              paraPages={paraPages} notesByPara={notesByPara} entsByPara={workbench.entsByPara}
              citeCountsByPara={workbench.citeCountsByPara} activeEntityKey={workbench.activeEntityKey}
              activeEntityHit={workbench.activeEntityHit} combinedHighlights={combinedHighlights} markedSet={markedSet}
              targetParagraph={targetParagraph} focusedPara={focusedPara} openInlineNotePair={openInlineNotePair}
              editingPara={editingPara} selectionBar={selectionBar} chapterHasInlineNotes={chapterHasInlineNotes}
              estReadMinutes={estReadMinutes} offlineStatus={offlineStatus} exportBusy={exportBusy}
              hasAskAi={Boolean(onAskAiQuote)} displayText={displayText} onClearInlineNote={() => setOpenInlineNoteKey(null)}
              onToast={showToast} onPaperSelectionEnd={handlePaperSelectionEnd}
              onPaperTap={(ev) => {
                actions.handlePaperTap(ev);
                if (isCompactViewport && !(ev.target as HTMLElement | null)?.closest(".xy-dianji-para, button, a, input, textarea, select")) setFocusMode((f) => !f);
              }}
              onPagedTouchStart={scroll.handlePagedTouchStart} onPagedTouchEnd={scroll.handlePagedTouchEnd}
              onFocusToggle={(p) => {
                if (isCompactViewport && focusMode) {
                  setFocusMode(false);
                  return;
                }
                setFocusedPara((cur) => (cur === p ? null : p));
              }}
              onToggleInlineNote={(p, s) => setOpenInlineNoteKey(s === null ? null : `${p}-${s}`)}
              onOpenNoteInRail={actions.handleOpenNoteInRail} onOpenEntity={actions.handleOpenEntity}
              onCloseEntity={() => workbench.setActiveEntityKey("")}
              onSearchAllEntity={(word) => onPatchState({ view: "search", query: word })}
              onOpenBookEntity={(bid) => onPatchState({ view: "reader", bookId: bid, chapter: 0 })}
              onOpenPage={actions.handleOpenPage} onCitePara={(p) => void workbench.handleCitePara(p)}
              onToggleMark={actions.handleToggleMark} onOpenNoteEditor={actions.handleOpenNoteEditor}
              onCopyCitation={actions.handleCopyCitation} onAskAi={actions.handleAskAi}
              onVerifyQuote={actions.handleVerifyQuote} onChangeEditingDraft={setEditingPara}
              onSaveNote={actions.handleSaveNote} onQuickHighlight={actions.handleQuickHighlight}
              onCopyChapterSource={() => void actions.handleCopyChapterSource()}
              onExportOffline={(sc, fmt) => void actions.handleExportOffline(sc, fmt)} onOpenOfflineManager={onOpenOfflineManager}
            />
            </MotionContentSwap>
          )}

          {canAutoScroll && (scroll.autoScrollOn || scroll.showBackTop) && (
            <DianjiFloatingScrollControls
              autoScrollOn={scroll.autoScrollOn} autoScrollSpeedIdx={scroll.autoScrollSpeedIdx}
              showBackTop={scroll.showBackTop} backTopPctRef={scroll.backTopPctRef}
              initialPct={scroll.lastProgressPctRef.current} onStopAutoScroll={() => scroll.setAutoScrollOn(false)}
              onCycleAutoScrollSpeed={() => scroll.setAutoScrollSpeedIdx((i) => (i + 1) % AUTO_SCROLL_SPEEDS.length)}
              onToggleAutoScroll={scroll.toggleAutoScroll} onScrollToTop={scroll.scrollReadingToTop}
            />
          )}
        </section>

        <DianjiAuxPanel
          open={toolsVisible} book={book} chapter={chapter} toolsTab={inspectorTab}
          onChangeToolsTab={(tab) => onPatchState({ inspectorTab: tab })}
          entityRows={workbench.entityRows} userTerms={workbench.entityIndex.user}
          entitiesEnabled={state.entities !== false} entitiesReady={workbench.entityIndex.ready}
          activeEntityKey={workbench.activeEntityKey} onOpenEntity={actions.handleOpenEntity}
          onEnableEntities={() => onPatchState({ entities: true })}
          bookNotes={workbench.bookNotes} bookMarks={workbench.bookMarks} bookClaims={workbench.bookClaims}
          lostNoteIds={workbench.lostNoteIds} movedNoteIds={workbench.movedNoteIds} activeNoteId={activeNoteId}
          noteCount={noteCount} study={workbench.study} focusClaimsSeq={focusClaimsSeq}
          onClaimsFocused={() => setFocusClaimsSeq(0)}
          paraNoOf={actions.paraNoOfNote}
          onOpenNote={actions.handleOpenNoteEntry}
          onSaveNoteInline={actions.handleSaveNoteInline}
          onRemoveNote={actions.handleRemoveNoteEntry}
          onOpenPara={actions.jumpToParagraph}
          onOpenMark={actions.handleOpenMarkEntry}
          onDropMark={actions.handleDropMarkEntry}
          onSendNotesToAi={(ns, ms, sc) => void workbench.handleSendNotesToAi(ns, ms, sc)}
          onExportNotes={workbench.handleExportNotes}
          wholeCited={workbench.wholeCited} citeBusy={workbench.citeBusy}
          chapterCitations={workbench.chapterCitations} citeFormat={state.citeFormat}
          citePreview={workbench.citePreview} onCiteWhole={() => void workbench.handleCiteWhole()}
          onUncite={(key) => void workbench.handleUncite(key)}
          onChangeCiteFormat={(citeFormat) => onPatchState({ citeFormat })}
          onOpenBookHit={actions.handleOpenBookHit}
          focusedPara={statusParaIdx} focusedParaText={sourceTexts[statusParaIdx] || ""}
          focusedParaEntities={workbench.entsByPara?.[statusParaIdx]}
          onOpenExternalHit={onOpenExternalHit ?? ((bid, ch) => onPatchState({ view: "reader", bookId: bid, chapter: ch }))}
          onCloseTools={() => setToolsVisible(false)} isCompactViewport={useOverlayToolsRail}
          displayText={displayText} onSwitchView={onSwitchView} onToast={showToast}
        />
      </div>

      {!focusMode && book && (
        <DianjiStatusBar
          where={statusWhere} page={statusPageLabel}
          punct={readingLayoutOf(book, book.id.startsWith("cloud:"))} source={statusSource}
          notes={workbench.bookNotes.length + workbench.bookMarks.length}
          claims={workbench.bookClaims.length} cites={workbench.chapterCitations.length}
          onNotes={() => openInspectorTab("notes")}
          onClaims={() => { openInspectorTab("notes"); setFocusClaimsSeq((n) => n + 1); }}
          onCites={() => openInspectorTab("cite")}
        />
      )}

      {book && book.layout !== "scan" && (
        <DianjiMobileReadingDock
          isPagedMode={isPagedMode} hidden={focusMode} hasAskAi={Boolean(onAskAiQuote)}
          prevDisabled={isPagedMode ? scroll.pagedIndex === 0 && !prevChapterInfo : !prevChapterInfo}
          nextDisabled={isPagedMode ? scroll.pagedIndex + 1 >= scroll.pagedTotal && !nextChapterInfo : !nextChapterInfo}
          onToggleToc={() => setTocVisible(!tocVisible)}
          onPrev={() => (isPagedMode ? scroll.stepPaged(-1) : prevChapterInfo && onNavigateChapter(chapter - 1, null))}
          onOpenTypography={() => setAaOpen(true)} onOpenExport={() => setExportOpen(true)}
          onAskChapter={() => actions.handleAskAi(statusParaIdx, sourceTexts.slice(0, 4).join("\n").slice(0, 420))}
          onNext={() => (isPagedMode ? scroll.stepPaged(1) : nextChapterInfo && onNavigateChapter(chapter + 1, null))}
        />
      )}
    </div>
  );
}
