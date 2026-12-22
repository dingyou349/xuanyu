import { useCallback, useEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import type { DianjiUiState } from "../dianjiState";
import type { DianjiBookDetail } from "../dianjiTypes";
import type { EditingParaDraft } from "../DianjiParagraphRow";
import {
  AUTO_SCROLL_SPEEDS,
  isEditableEventTarget,
  resolveDianjiScrollContainer,
  type SelectionBarState,
} from "./dianjiReaderUtils";

export interface UseDianjiReaderControlsArgs {
  book: DianjiBookDetail | null;
  chapter: number;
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
  selectionBar: SelectionBarState | null;
  setSelectionBar: Dispatch<SetStateAction<SelectionBarState | null>>;
  editingPara: EditingParaDraft | null;
  setEditingPara: Dispatch<SetStateAction<EditingParaDraft | null>>;
  stageRef: RefObject<HTMLElement | null>;
  showToast: (msg: string, undo?: () => void, actionLabel?: string) => void;
  scrollReadingBy: (deltaY: number) => void;
  stepPaged: (delta: -1 | 1) => void;
}

export function useDianjiReaderControls({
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
}: UseDianjiReaderControlsArgs) {
  const [autoScrollOn, setAutoScrollOn] = useState(false);
  const [autoScrollSpeedIdx, setAutoScrollSpeedIdx] = useState(1);
  const prevRailsRef = useRef<{ tocOpen: boolean; toolsOpen: boolean } | null>(null);

  // Delta-time sub-pixel constant-speed auto-scroll engine (auto-pauses cleanly on manual wheel/touch)
  useEffect(() => {
    if (!autoScrollOn || !canAutoScroll) return;
    const scrollEl = resolveDianjiScrollContainer(stageRef.current, isCompactViewport);
    const pxPerSec = AUTO_SCROLL_SPEEDS[autoScrollSpeedIdx]?.pxPerSec ?? 42;
    let raf = 0;
    let lastTs = 0;
    let carry = 0;

    const pauseByUser = () => {
      setAutoScrollOn(false);
      showToast("检测到手动滑动，已暂停自动滚读");
    };

    const tick = (ts: number) => {
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      carry += pxPerSec * dt;
      const step = Math.trunc(carry);
      if (step >= 1) {
        carry -= step;
        if (scrollEl) {
          const maxScroll = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
          if (scrollEl.scrollTop + step >= maxScroll - 1) {
            scrollEl.scrollTop = maxScroll;
            setAutoScrollOn(false);
            showToast("已读至本卷末尾");
            return;
          }
          scrollEl.scrollTop += step;
        } else {
          const doc = document.documentElement;
          const maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight);
          const cur = window.scrollY || doc.scrollTop || 0;
          if (cur + step >= maxScroll - 1) {
            window.scrollTo({ top: maxScroll, behavior: "auto" });
            setAutoScrollOn(false);
            showToast("已读至本卷末尾");
            return;
          }
          window.scrollBy(0, step);
        }
      }
      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    const target: EventTarget = scrollEl ?? window;
    target.addEventListener("wheel", pauseByUser, { passive: true });
    target.addEventListener("touchstart", pauseByUser, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      target.removeEventListener("wheel", pauseByUser);
      target.removeEventListener("touchstart", pauseByUser);
    };
  }, [autoScrollOn, autoScrollSpeedIdx, canAutoScroll, isCompactViewport, showToast, stageRef]);

  const toggleAutoScroll = useCallback(() => {
    if (!canAutoScroll) return;
    setAutoScrollOn((prev) => {
      const next = !prev;
      showToast(next ? `已开启自动滚读（${AUTO_SCROLL_SPEEDS[autoScrollSpeedIdx]?.label}）` : "已暂停自动滚读");
      return next;
    });
  }, [autoScrollSpeedIdx, canAutoScroll, showToast]);

  // Toggle Zen Focus Mode (remembers & restores side rails cleanly)
  const toggleFocusMode = useCallback(() => {
    setFocusMode((prev) => {
      if (!prev) {
        prevRailsRef.current = { tocOpen: state.tocOpen, toolsOpen: state.toolsOpen };
        onPatchState({ tocOpen: false, toolsOpen: false });
        return true;
      }
      const restore = prevRailsRef.current;
      if (restore) {
        onPatchState({ tocOpen: restore.tocOpen, toolsOpen: restore.toolsOpen });
      }
      return false;
    });
  }, [onPatchState, setFocusMode, state.tocOpen, state.toolsOpen]);

  // Keyboard shortcuts for scholarly study
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") {
        if (openInlineNoteKey) {
          setOpenInlineNoteKey(null);
          return;
        }
        if (selectionBar) {
          setSelectionBar(null);
          return;
        }
        if (editingPara) {
          setEditingPara(null);
          return;
        }
        if (exportOpen) {
          setExportOpen(false);
          return;
        }
        if (aaOpen) {
          setAaOpen(false);
          return;
        }
        if (focusMode) {
          toggleFocusMode();
          return;
        }
        if (autoScrollOn) {
          setAutoScrollOn(false);
        }
        return;
      }
      if (isEditableEventTarget(e.target)) return;
      if (isPagedMode && (e.key === "ArrowLeft" || e.key === "PageUp")) {
        e.preventDefault();
        stepPaged(-1);
      } else if (isPagedMode && (e.key === "ArrowRight" || e.key === "PageDown" || e.key === " ")) {
        e.preventDefault();
        stepPaged(1);
      } else if (!isPagedMode && state.writingMode === "horizontal" && (e.key === " " || e.key === "PageDown" || e.key === "PageUp")) {
        e.preventDefault();
        const scrollEl = resolveDianjiScrollContainer(stageRef.current, isCompactViewport);
        const viewportH = scrollEl ? scrollEl.clientHeight : window.innerHeight;
        const step = Math.max(220, Math.round(viewportH * 0.82));
        const up = e.key === "PageUp" || (e.key === " " && e.shiftKey);
        scrollReadingBy(up ? -step : step);
      } else if (!isPagedMode && state.writingMode === "horizontal" && (e.key === "j" || e.key === "J")) {
        e.preventDefault();
        scrollReadingBy(148);
      } else if (!isPagedMode && state.writingMode === "horizontal" && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        scrollReadingBy(-148);
      } else if (canAutoScroll && (e.key === "a" || e.key === "A")) {
        e.preventDefault();
        toggleAutoScroll();
      } else if (e.key === "ArrowLeft" && book && book.layout !== "scan" && chapter > 0) {
        e.preventDefault();
        onNavigateChapter(chapter - 1, null);
      } else if (e.key === "ArrowRight" && book && book.layout !== "scan" && chapter + 1 < book.chapters.length) {
        e.preventDefault();
        onNavigateChapter(chapter + 1, null);
      } else if (e.key === "[") {
        e.preventDefault();
        setFocusMode(false);
        setTocVisible(!tocVisible);
      } else if (e.key === "]") {
        e.preventDefault();
        setFocusMode(false);
        setToolsVisible(!toolsVisible);
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        toggleFocusMode();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    aaOpen,
    autoScrollOn,
    book,
    canAutoScroll,
    chapter,
    editingPara,
    exportOpen,
    focusMode,
    isCompactViewport,
    isPagedMode,
    onNavigateChapter,
    openInlineNoteKey,
    scrollReadingBy,
    selectionBar,
    setAaOpen,
    setEditingPara,
    setExportOpen,
    setFocusMode,
    setOpenInlineNoteKey,
    setSelectionBar,
    setTocVisible,
    setToolsVisible,
    stageRef,
    state.writingMode,
    stepPaged,
    tocVisible,
    toggleAutoScroll,
    toggleFocusMode,
    toolsVisible,
  ]);

  return {
    autoScrollOn,
    setAutoScrollOn,
    autoScrollSpeedIdx,
    setAutoScrollSpeedIdx,
    toggleAutoScroll,
    toggleFocusMode,
  };
}
