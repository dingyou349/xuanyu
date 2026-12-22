import { useCallback, useEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import {
  clearDianjiReadingPosition,
  loadDianjiReadingPosition,
  saveDianjiReadingPosition,
  type DianjiUiState,
} from "../dianjiState";
import type { DianjiBookDetail, DianjiChapterResponse } from "../dianjiTypes";
import type { EditingParaDraft } from "../DianjiParagraphRow";
import {
  findTopVisibleParagraph,
  prefersReducedMotion,
  resolveDianjiScrollContainer,
  type SelectionBarState,
} from "./dianjiReaderUtils";
import { useDianjiPagedLayout } from "./useDianjiPagedLayout";
import { useDianjiReaderControls } from "./useDianjiReaderControls";

export interface UseDianjiScrollEngineArgs {
  bookId: string;
  chapter: number;
  book: DianjiBookDetail | null;
  chapterData: DianjiChapterResponse | null;
  loading: boolean;
  targetParagraph?: number | null;
  state: DianjiUiState;
  onPatchState: (patch: Partial<DianjiUiState>) => void;
  onNavigateChapter: (chapter: number, paragraph?: number | null) => void;
  isCompactViewport: boolean;
  isPagedMode: boolean;
  canAutoScroll: boolean;
  tocVisible: boolean;
  toolsVisible: boolean;
  setTocVisible: (next: boolean) => void;
  setToolsVisible: (next: boolean) => void;
  focusMode: boolean;
  setFocusMode: Dispatch<SetStateAction<boolean>>;
  aaOpen: boolean;
  setAaOpen: Dispatch<SetStateAction<boolean>>;
  exportOpen: boolean;
  setExportOpen: Dispatch<SetStateAction<boolean>>;
  openInlineNoteKey: string | null;
  setOpenInlineNoteKey: Dispatch<SetStateAction<string | null>>;
  setFocusedPara: Dispatch<SetStateAction<number | null>>;
  selectionBar: SelectionBarState | null;
  setSelectionBar: Dispatch<SetStateAction<SelectionBarState | null>>;
  editingPara: EditingParaDraft | null;
  setEditingPara: Dispatch<SetStateAction<EditingParaDraft | null>>;
  paperRef: RefObject<HTMLElement | null>;
  stageRef: RefObject<HTMLElement | null>;
  showToast: (msg: string, undo?: () => void, actionLabel?: string) => void;
}

/**
 * Owns 120fps reading progress hairline updates, debounced per-chapter position
 * persistence & restoration, constant-speed auto-scroll, CSS multi-column paged
 * geometry, vertical-mode wheel translation, touch swipe paging, focus mode rail
 * restoration, and keyboard study shortcuts.
 */
export function useDianjiScrollEngine({
  bookId,
  chapter,
  book,
  chapterData,
  loading,
  targetParagraph,
  state,
  onPatchState,
  onNavigateChapter,
  isCompactViewport,
  isPagedMode,
  canAutoScroll,
  tocVisible,
  toolsVisible,
  setTocVisible,
  setToolsVisible,
  focusMode,
  setFocusMode,
  aaOpen,
  setAaOpen,
  exportOpen,
  setExportOpen,
  openInlineNoteKey,
  setOpenInlineNoteKey,
  setFocusedPara,
  selectionBar,
  setSelectionBar,
  editingPara,
  setEditingPara,
  paperRef,
  stageRef,
  showToast,
}: UseDianjiScrollEngineArgs) {
  const [showBackTop, setShowBackTop] = useState(false);

  const progressFillRef = useRef<HTMLDivElement | null>(null);
  const backTopPctRef = useRef<HTMLSpanElement | null>(null);
  const lastProgressPctRef = useRef(0);
  const latestPosRef = useRef<{ para: number; ratio: number }>({ para: 0, ratio: 0 });
  const restoredChapterKeyRef = useRef("");

  const {
    pagedIndex,
    setPagedIndex,
    pagedTotal,
    pagedMetrics,
    pagedViewportRef,
    pagedFlowRef,
    stepPaged,
    handlePagedTouchStart,
    handlePagedTouchEnd,
  } = useDianjiPagedLayout({
    book,
    chapter,
    chapterData,
    loading,
    targetParagraph,
    state,
    isPagedMode,
    tocVisible,
    toolsVisible,
    onNavigateChapter,
    paperRef,
  });

  const applyProgressVisual = useCallback((ratio: number) => {
    const clamped = Math.min(1, Math.max(0, ratio));
    const pct = Math.round(clamped * 100);
    lastProgressPctRef.current = pct;
    if (progressFillRef.current) {
      progressFillRef.current.style.transform = `scaleX(${clamped})`;
    }
    if (backTopPctRef.current) {
      backTopPctRef.current.textContent = `${pct}%`;
    }
  }, []);

  // Scroll target paragraph into view after chapter loads
  useEffect(() => {
    if (loading || typeof targetParagraph !== "number" || targetParagraph < 0) return;
    const el = document.getElementById(`xy-dj-p-${targetParagraph}`);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [loading, chapterData, targetParagraph]);

  // Helper to scroll active container smoothly (mobile stack sheet, desktop stage, or window)
  const scrollReadingBy = useCallback(
    (deltaY: number) => {
      const behavior: ScrollBehavior = prefersReducedMotion() ? "auto" : "smooth";
      const scrollEl = resolveDianjiScrollContainer(stageRef.current, isCompactViewport);
      if (scrollEl) {
        scrollEl.scrollBy({ top: deltaY, behavior });
      } else if (typeof window !== "undefined") {
        window.scrollBy({ top: deltaY, behavior });
      }
    },
    [isCompactViewport, stageRef],
  );

  const scrollReadingToTop = useCallback(() => {
    const behavior: ScrollBehavior = prefersReducedMotion() ? "auto" : "smooth";
    const scrollEl = resolveDianjiScrollContainer(stageRef.current, isCompactViewport);
    if (scrollEl) {
      scrollEl.scrollTo({ top: 0, behavior });
    } else if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior });
    }
  }, [isCompactViewport, stageRef]);

  const {
    autoScrollOn,
    setAutoScrollOn,
    autoScrollSpeedIdx,
    setAutoScrollSpeedIdx,
    toggleAutoScroll,
    toggleFocusMode,
  } = useDianjiReaderControls({
    book,
    chapter,
    state,
    onPatchState,
    onNavigateChapter,
    isCompactViewport,
    isPagedMode,
    canAutoScroll,
    tocVisible,
    toolsVisible,
    setTocVisible,
    setToolsVisible,
    focusMode,
    setFocusMode,
    aaOpen,
    setAaOpen,
    exportOpen,
    setExportOpen,
    openInlineNoteKey,
    setOpenInlineNoteKey,
    selectionBar,
    setSelectionBar,
    editingPara,
    setEditingPara,
    stageRef,
    showToast,
    scrollReadingBy,
    stepPaged,
  });

  // Reset pagination, auto-scroll, scroll position & transient UI whenever chapter changes
  useEffect(() => {
    setPagedIndex(0);
    setAutoScrollOn(false);
    setOpenInlineNoteKey(null);
    setFocusedPara(null);
    applyProgressVisual(0);
    latestPosRef.current = { para: 0, ratio: 0 };
    const scrollEl = resolveDianjiScrollContainer(stageRef.current, isCompactViewport);
    if (scrollEl) {
      scrollEl.scrollTop = 0;
    } else if (typeof window !== "undefined") {
      window.scrollTo({ top: 0 });
    }
  }, [
    applyProgressVisual,
    bookId,
    chapter,
    state.layer,
    isPagedMode,
    isCompactViewport,
    setAutoScrollOn,
    setFocusedPara,
    setOpenInlineNoteKey,
    setPagedIndex,
    stageRef,
  ]);

  // Zero-React-Rerender 120fps reading progress hairline + throttled per-chapter position save
  useEffect(() => {
    if (loading || !chapterData) {
      applyProgressVisual(0);
      setShowBackTop(false);
      return;
    }
    if (isPagedMode) {
      setShowBackTop(false);
      const ratio = (pagedIndex + 1) / Math.max(1, pagedTotal);
      applyProgressVisual(ratio);
      if (bookId && pagedTotal > 1) {
        saveDianjiReadingPosition(bookId, chapter, {
          para: 0,
          ratio,
          pagedIndex,
        });
      }
      return;
    }

    let raf = 0;
    let saveTimer: number | null = null;
    const scrollEl = resolveDianjiScrollContainer(stageRef.current, isCompactViewport);

    const persistCurrentPosition = () => {
      saveTimer = null;
      if (!bookId) return;
      const viewportTop = scrollEl ? scrollEl.getBoundingClientRect().top + 28 : 112;
      const para = findTopVisibleParagraph(paperRef.current, viewportTop);
      const { ratio } = latestPosRef.current;
      latestPosRef.current = { para, ratio };
      if (ratio >= 0.01 || para > 0) {
        saveDianjiReadingPosition(bookId, chapter, { para, ratio });
      }
    };

    const update = () => {
      raf = 0;
      let scrollTop = 0;
      let scrollable = 1;
      if (scrollEl) {
        scrollTop = scrollEl.scrollTop;
        scrollable = Math.max(1, scrollEl.scrollHeight - scrollEl.clientHeight);
      } else {
        const doc = document.documentElement;
        scrollTop = window.scrollY || doc.scrollTop || 0;
        scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
      }
      const ratio = Math.min(1, Math.max(0, scrollTop / scrollable));
      latestPosRef.current.ratio = ratio;
      applyProgressVisual(ratio);
      const shouldShow = scrollTop > 420;
      setShowBackTop((prev) => (prev === shouldShow ? prev : shouldShow));
      if (saveTimer !== null) window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(persistCurrentPosition, 350);
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };

    update();
    if (scrollEl) {
      scrollEl.addEventListener("scroll", onScroll, { passive: true });
    } else {
      window.addEventListener("scroll", onScroll, { passive: true });
    }
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (scrollEl) {
        scrollEl.removeEventListener("scroll", onScroll);
      } else {
        window.removeEventListener("scroll", onScroll);
      }
      window.removeEventListener("resize", onScroll);
      if (raf) window.cancelAnimationFrame(raf);
      if (saveTimer !== null) {
        window.clearTimeout(saveTimer);
        persistCurrentPosition();
      }
    };
  }, [
    applyProgressVisual,
    bookId,
    chapter,
    chapterData,
    isCompactViewport,
    isPagedMode,
    loading,
    pagedIndex,
    pagedTotal,
    paperRef,
    stageRef,
    state.layer,
  ]);

  // Restore exact saved per-chapter reading position when reopening a chapter without explicit targetParagraph
  useEffect(() => {
    if (loading || !chapterData || !bookId || !book || book.layout === "scan") return;
    if (typeof targetParagraph === "number" && targetParagraph >= 0) return;
    const key = `${bookId}:${chapter}:${state.layer}:${isPagedMode ? "paged" : "scroll"}`;
    if (restoredChapterKeyRef.current === key) return;
    if (isPagedMode && pagedMetrics.width <= 0) return;
    restoredChapterKeyRef.current = key;

    const saved = loadDianjiReadingPosition(bookId, chapter);
    if (!saved) return;

    if (isPagedMode) {
      if (saved.pagedIndex && saved.pagedIndex > 0) {
        const clampedPage = Math.min(Math.max(0, pagedTotal - 1), saved.pagedIndex);
        if (clampedPage > 0) {
          setPagedIndex(clampedPage);
          showToast(
            `已续读至上次位置（第 ${clampedPage + 1} 页）`,
            () => {
              setPagedIndex(0);
              clearDianjiReadingPosition(bookId, chapter);
            },
            "回卷首",
          );
        }
      }
      return;
    }

    if (saved.ratio <= 0.04 && saved.para <= 2) return;
    const raf = window.requestAnimationFrame(() => {
      const scrollEl = resolveDianjiScrollContainer(stageRef.current, isCompactViewport);
      const targetEl = saved.para > 0 ? document.getElementById(`xy-dj-p-${saved.para}`) : null;
      if (scrollEl) {
        if (targetEl) {
          const offset = targetEl.getBoundingClientRect().top - scrollEl.getBoundingClientRect().top + scrollEl.scrollTop - 24;
          scrollEl.scrollTop = Math.max(0, offset);
        } else {
          const scrollable = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
          scrollEl.scrollTop = Math.round(saved.ratio * scrollable);
        }
      } else if (typeof window !== "undefined") {
        if (targetEl && typeof targetEl.scrollIntoView === "function") {
          targetEl.scrollIntoView({ behavior: "auto", block: "start" });
        } else {
          const doc = document.documentElement;
          const scrollable = Math.max(0, doc.scrollHeight - window.innerHeight);
          window.scrollTo({ top: Math.round(saved.ratio * scrollable), behavior: "auto" });
        }
      }
      applyProgressVisual(saved.ratio);
      showToast(
        saved.para > 0
          ? `已续读至上次位置（第 ${saved.para + 1} 段）`
          : `已续读至上次位置（${Math.round(saved.ratio * 100)}%）`,
        () => {
          scrollReadingToTop();
          clearDianjiReadingPosition(bookId, chapter);
        },
        "回卷首",
      );
    });
    return () => window.cancelAnimationFrame(raf);
  }, [
    applyProgressVisual,
    book,
    bookId,
    chapter,
    chapterData,
    isCompactViewport,
    isPagedMode,
    loading,
    pagedMetrics.width,
    pagedTotal,
    scrollReadingToTop,
    setPagedIndex,
    showToast,
    stageRef,
    state.layer,
    targetParagraph,
  ]);

  return {
    showBackTop,
    autoScrollOn,
    setAutoScrollOn,
    autoScrollSpeedIdx,
    setAutoScrollSpeedIdx,
    pagedIndex,
    setPagedIndex,
    pagedTotal,
    pagedMetrics,
    pagedViewportRef,
    pagedFlowRef,
    progressFillRef,
    backTopPctRef,
    lastProgressPctRef,
    scrollReadingToTop,
    toggleAutoScroll,
    stepPaged,
    toggleFocusMode,
    handlePagedTouchStart,
    handlePagedTouchEnd,
  };
}
