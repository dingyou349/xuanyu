import { useCallback, useEffect, useState, type RefObject } from "react";
import type { DianjiLayer } from "../dianjiTypes";
import type { SelectionBarState } from "./dianjiReaderUtils";

export interface UseDianjiSelectionArgs {
  paperRef: RefObject<HTMLElement | null>;
  layer: DianjiLayer;
  sourceTexts: string[];
  convertedSourceTexts: string[];
}

/**
 * Tracks in-paper text selections for the floating Neo-Song Ink Popover,
 * mapping OpenCC-converted selections back to raw paragraph offsets and
 * dismissing cleanly on outside pointer clicks.
 */
export function useDianjiSelection({
  paperRef,
  layer,
  sourceTexts,
  convertedSourceTexts,
}: UseDianjiSelectionArgs) {
  const [selectionBar, setSelectionBar] = useState<SelectionBarState | null>(null);

  // Dismiss selection ink bar when clicking outside paper
  useEffect(() => {
    if (!selectionBar) return;
    const onPointerDown = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target?.closest(".xy-dianji-sel-bar")) return;
      setSelectionBar(null);
    };
    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
  }, [selectionBar]);

  const handlePaperSelectionEnd = useCallback(() => {
    if (layer === "base" || !paperRef.current || typeof window === "undefined") {
      setSelectionBar(null);
      return;
    }
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      setSelectionBar(null);
      return;
    }
    const selectedText = sel.toString().replace(/\s+/g, " ").trim();
    if (selectedText.length < 2 || selectedText.length > 400) {
      setSelectionBar(null);
      return;
    }
    const range = sel.getRangeAt(0);
    const startEl =
      range.startContainer instanceof Element
        ? range.startContainer
        : range.startContainer.parentElement;
    const paraEl = startEl?.closest<HTMLElement>("[data-dj-para]");
    if (!paraEl || !paperRef.current.contains(paraEl)) {
      setSelectionBar(null);
      return;
    }
    const paraIdx = Number(paraEl.dataset.djPara);
    if (!Number.isInteger(paraIdx) || paraIdx < 0) {
      setSelectionBar(null);
      return;
    }

    const fullRaw = sourceTexts[paraIdx] || "";
    const fullConv = convertedSourceTexts[paraIdx] || fullRaw;
    let start = fullRaw.indexOf(selectedText);
    let end = start >= 0 ? start + selectedText.length : -1;
    if (start < 0) {
      const convIdx = fullConv.indexOf(selectedText);
      if (convIdx >= 0) {
        start = Math.min(convIdx, Math.max(0, fullRaw.length - 1));
        end = Math.min(fullRaw.length, start + selectedText.length);
      } else {
        start = 0;
        end = Math.min(fullRaw.length, selectedText.length);
      }
    }

    const paperRect = paperRef.current.getBoundingClientRect();
    const rangeRect = range.getBoundingClientRect();
    if (rangeRect.width === 0 && rangeRect.height === 0) {
      setSelectionBar(null);
      return;
    }
    const rawX = rangeRect.left + rangeRect.width / 2 - paperRect.left;
    const halfGuard = Math.min(180, paperRect.width * 0.44);
    const x = Math.min(Math.max(rawX, halfGuard), Math.max(halfGuard, paperRect.width - halfGuard));
    const y = Math.max(8, rangeRect.top - paperRect.top - 56);

    setSelectionBar({
      para: paraIdx,
      text: selectedText,
      start,
      end,
      x,
      y,
    });
  }, [convertedSourceTexts, layer, paperRef, sourceTexts]);

  return {
    selectionBar,
    setSelectionBar,
    handlePaperSelectionEnd,
  };
}
