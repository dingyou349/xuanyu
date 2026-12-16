import type React from "react";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { DianjiUiState } from "../dianjiState";
import type { DianjiBookDetail, DianjiChapterResponse } from "../dianjiTypes";

export interface UseDianjiPagedLayoutArgs {
  book: DianjiBookDetail | null;
  chapter: number;
  chapterData: DianjiChapterResponse | null;
  loading: boolean;
  targetParagraph?: number | null;
  state: DianjiUiState;
  isPagedMode: boolean;
  tocVisible: boolean;
  toolsVisible: boolean;
  onNavigateChapter: (chapter: number, paragraph?: number | null) => void;
  paperRef: RefObject<HTMLElement | null>;
}

export function useDianjiPagedLayout({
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
}: UseDianjiPagedLayoutArgs) {
  const [pagedIndex, setPagedIndex] = useState(0);
  const [pagedTotal, setPagedTotal] = useState(1);
  const [pagedMetrics, setPagedMetrics] = useState({ width: 0, colWidth: 0, gap: 48, cols: 1 });

  const pagedViewportRef = useRef<HTMLDivElement | null>(null);
  const pagedFlowRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  // Measure CSS multi-column page geometry in Paged Book Mode
  useEffect(() => {
    if (!isPagedMode || loading || !chapterData) return;
    const viewport = pagedViewportRef.current;
    const flow = pagedFlowRef.current;
    if (!viewport || !flow) return;

    const recalc = () => {
      const vw = Math.max(240, Math.floor(viewport.clientWidth));
      const cols: 1 | 2 = state.pagedColumns === 2 && vw >= 820 ? 2 : 1;
      const gap = cols === 2 ? 48 : 32;
      const colWidth = Math.max(180, Math.floor((vw - gap * (cols - 1)) / cols));
      const exactWidth = colWidth * cols + gap * (cols - 1);
      const stride = exactWidth + gap;
      const rawW = flow.scrollWidth;
      const total = Math.max(1, Math.round((rawW + gap) / stride));
      setPagedMetrics((prev) =>
        prev.width === exactWidth && prev.colWidth === colWidth && prev.gap === gap && prev.cols === cols
          ? prev
          : { width: exactWidth, colWidth, gap, cols },
      );
      setPagedTotal(total);
      setPagedIndex((cur) => Math.min(cur, total - 1));
    };

    const raf1 = window.requestAnimationFrame(() => {
      recalc();
      window.requestAnimationFrame(recalc);
    });

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(recalc) : null;
    ro?.observe(viewport);
    return () => {
      window.cancelAnimationFrame(raf1);
      ro?.disconnect();
    };
  }, [
    chapter,
    chapterData,
    isPagedMode,
    loading,
    state.columnWidth,
    state.firstLineIndent,
    state.foldNotes,
    state.fontFamily,
    state.fontSize,
    state.fontWeight,
    state.layer,
    state.letterSpacing,
    state.lineHeight,
    state.pagedColumns,
    state.paragraphGap,
    state.scriptDisplay,
    state.showPages,
    state.showParaNo,
    state.zhupi,
    tocVisible,
    toolsVisible,
  ]);

  // Jump to target paragraph inside Paged Book Mode
  useEffect(() => {
    if (!isPagedMode || loading || typeof targetParagraph !== "number" || targetParagraph < 0) return;
    if (pagedMetrics.width <= 0) return;
    const el = document.getElementById(`xy-dj-p-${targetParagraph}`);
    if (!el) return;
    const stride = pagedMetrics.width + pagedMetrics.gap;
    if (stride > 0) {
      const targetPage = Math.max(0, Math.min(pagedTotal - 1, Math.floor(el.offsetLeft / stride)));
      setPagedIndex(targetPage);
    }
  }, [isPagedMode, loading, pagedMetrics.gap, pagedMetrics.width, pagedTotal, targetParagraph]);

  // Translate vertical mouse wheel into horizontal scroll in Vertical Classical Writing Mode
  useEffect(() => {
    if (state.writingMode !== "vertical" || loading) return;
    const el = paperRef.current;
    if (!el) return;
    const onWheel = (ev: WheelEvent) => {
      if (Math.abs(ev.deltaY) <= Math.abs(ev.deltaX)) return;
      ev.preventDefault();
      el.scrollLeft -= ev.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [loading, paperRef, state.writingMode]);

  const stepPaged = useCallback(
    (delta: -1 | 1) => {
      if (!book) return;
      if (delta < 0) {
        if (pagedIndex > 0) {
          setPagedIndex((p) => Math.max(0, p - 1));
        } else if (chapter > 0) {
          onNavigateChapter(chapter - 1, null);
        }
      } else {
        if (pagedIndex + 1 < pagedTotal) {
          setPagedIndex((p) => Math.min(pagedTotal - 1, p + 1));
        } else if (chapter + 1 < book.chapters.length) {
          onNavigateChapter(chapter + 1, null);
        }
      }
    },
    [book, chapter, onNavigateChapter, pagedIndex, pagedTotal],
  );

  const handlePagedTouchStart = useCallback(
    (ev: React.TouchEvent) => {
      const touch = isPagedMode && ev.touches.length === 1 ? ev.touches[0] : undefined;
      if (touch) touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    },
    [isPagedMode],
  );

  const handlePagedTouchEnd = useCallback(
    (ev: React.TouchEvent) => {
      const touch = isPagedMode && touchStartRef.current && ev.changedTouches.length === 1 ? ev.changedTouches[0] : undefined;
      if (!touch || !touchStartRef.current) return;
      const dx = touch.clientX - touchStartRef.current.x;
      const dy = touch.clientY - touchStartRef.current.y;
      touchStartRef.current = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) stepPaged(dx < 0 ? 1 : -1);
    },
    [isPagedMode, stepPaged],
  );

  return {
    pagedIndex,
    setPagedIndex,
    pagedTotal,
    pagedMetrics,
    pagedViewportRef,
    pagedFlowRef,
    stepPaged,
    handlePagedTouchStart,
    handlePagedTouchEnd,
  };
}
