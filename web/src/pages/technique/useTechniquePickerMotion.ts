import { useLayoutEffect, useRef, type RefObject } from "react";
import { REDUCED_MOTION } from "../../design/motion";
import type { TechniqueMenuItem } from "../../design/techniqueMenu";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { haptic } from "../../mobile/mobileHaptics";
import {
  copyPickerExit,
  pickerMotionAnchor,
  playPickerDetail,
  type PickerFlight,
  type PickerMotionAnchor,
} from "./techniqueDetailMotion";
import { useTechniqueBackSwipe, type BackSwipePreview } from "./useTechniqueBackSwipe";

export interface UseTechniquePickerMotionOptions {
  open: boolean;
  compact: boolean;
  detail: TechniqueMenuItem | undefined;
  detailId: string | null;
  mobileDetail: boolean;
  listRef: RefObject<HTMLDivElement | null>;
  setDetailId: (id: string | null) => void;
}

export function useTechniquePickerMotion({
  open,
  compact,
  detail,
  detailId,
  mobileDetail,
  listRef,
  setDetailId,
}: UseTechniquePickerMotionOptions) {
  const detailSurface = useRef<HTMLElement>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const detailTitle = useRef<HTMLSpanElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const motionLayer = useRef<HTMLDivElement>(null);
  const flight = useRef<(PickerFlight & { menuId: string }) | null>(null);
  const swipePreview = useRef<BackSwipePreview | null>(null);
  const pending = useRef<{
    menuId: string;
    from: PickerMotionAnchor | null;
    keyboard: boolean;
    leaving: ReturnType<typeof copyPickerExit>;
  } | null>(null);
  const browseScroll = useRef(0);
  const returnToMenu = useRef<string | null>(null);
  const reduced = useMediaQuery(REDUCED_MOTION);

  function stopMotion() {
    flight.current?.cancel();
    flight.current = null;
  }

  function browseButton(id: string) {
    return Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>("[data-picker-detail]") ?? []).find(
      (button) => button.dataset.pickerDetail === id,
    );
  }

  function returnToBrowse(id: string) {
    returnToMenu.current = id;
    setDetailId(null);
  }

  function beforeDetailChange(menuId: string, from: PickerMotionAnchor | null, keyboard: boolean) {
    const leaving = reduced || !compact ? null : copyPickerExit(detailSurface.current, motionLayer.current);
    stopMotion();
    pending.current = { menuId, from, keyboard, leaving };
  }

  function closeDetail(keyboard: boolean) {
    if (!detailId) return;
    haptic("light");
    if (swipePreview.current) {
      swipePreview.current.release(true, 0);
      return;
    }
    const current = flight.current;
    const from = compact
      ? pickerMotionAnchor(
          motionLayer.current,
          current?.frame?.isConnected ? current.frame : detailSurface.current,
          current?.title?.isConnected ? current.title : detailTitle.current,
        )
      : null;
    beforeDetailChange(detailId, from, keyboard);
    returnToBrowse(detailId);
  }

  function showDetail(menu: TechniqueMenuItem, trigger: HTMLElement | null, keyboard: boolean) {
    if (detailId === menu.id) {
      closeDetail(keyboard);
      return;
    }
    haptic("selection");
    const card = trigger?.closest<HTMLElement>(".xy-picker-tile") ?? null;
    const current = flight.current?.menuId === menu.id ? flight.current : null;
    const from = compact
      ? pickerMotionAnchor(
          motionLayer.current,
          current?.frame?.isConnected ? current.frame : card,
          current?.title?.isConnected ? current.title : card?.querySelector<HTMLElement>(".xy-menu-item-title") ?? null,
        )
      : null;
    beforeDetailChange(menu.id, from, keyboard);
    browseScroll.current = listRef.current?.scrollTop ?? 0;
    setDetailId(menu.id);
  }

  function startBackSwipe(): BackSwipePreview | null {
    if (swipePreview.current) {
      flight.current?.scrub?.pause();
      return swipePreview.current;
    }
    const layer = motionLayer.current;
    const host = layer?.parentElement;
    const surface = detailSurface.current;
    if (!detailId || reduced || !layer || !host || !surface) return null;

    const current = flight.current;
    const opening = current?.frame?.isConnected && current.title?.isConnected ? current : null;
    const from = pickerMotionAnchor(layer, opening?.frame ?? surface, opening?.title ?? detailTitle.current);
    const tile = browseButton(detailId)?.closest<HTMLElement>(".xy-picker-tile") ?? null;
    const to = pickerMotionAnchor(layer, tile, tile?.querySelector<HTMLElement>(".xy-menu-item-title") ?? null);
    if (!from || !to) return null;
    const leaving = copyPickerExit(surface, layer);
    stopMotion();
    const transition = playPickerDetail(layer, from, to, null, listRef.current, true, false, leaving, true);
    const scrub = transition?.scrub;
    if (!transition || !scrub) return null;

    host.setAttribute("data-picker-swipe-preview", "");
    flight.current = {
      ...transition,
      menuId: detailId,
      cancel: () => {
        transition.cancel();
        host.removeAttribute("data-picker-swipe-preview");
        swipePreview.current = null;
      },
    };
    const preview: BackSwipePreview = {
      get progress() {
        return scrub.progress;
      },
      seek: scrub.seek,
      release(back, velocity) {
        scrub.settle(back ? 1 : 0, velocity, () => {
          if (back) {
            returnToBrowse(detailId);
            return;
          }
          stopMotion();
          if (opening) {
            const rest = pickerMotionAnchor(layer, surface, detailTitle.current);
            const resume = playPickerDetail(layer, from, rest, surface, listRef.current, true, false, null);
            flight.current = resume && { ...resume, menuId: detailId };
          }
        });
      },
    };
    swipePreview.current = preview;
    return preview;
  }

  const { handlers: backSwipe, reset: resetBackSwipe } = useTechniqueBackSwipe(startBackSwipe, () => closeDetail(false));

  useLayoutEffect(() => {
    const stop = () => {
      resetBackSwipe();
      flight.current?.cancel();
      flight.current = null;
    };
    const viewport = window.visualViewport;
    window.addEventListener("resize", stop);
    viewport?.addEventListener("resize", stop);
    return () => {
      window.removeEventListener("resize", stop);
      viewport?.removeEventListener("resize", stop);
      stop();
    };
  }, [open, compact, reduced, resetBackSwipe]);

  useLayoutEffect(() => {
    let target = detailSurface.current;
    let title: HTMLElement | null = detailTitle.current;
    if (detail) {
      if (mobileDetail) {
        backButton.current?.focus({ preventScroll: true });
      } else {
        const firstSubtab = detailSurface.current?.querySelector<HTMLButtonElement>(".xy-picker-subtab");
        (firstSubtab ?? detailHeading.current)?.focus({ preventScroll: true });
      }
    } else if (returnToMenu.current && listRef.current) {
      if (swipePreview.current) stopMotion();
      const list = listRef.current;
      if (compact) list.scrollTop = browseScroll.current;
      const trigger = browseButton(returnToMenu.current);
      target = trigger?.closest<HTMLElement>(".xy-picker-tile") ?? null;
      title = target?.querySelector<HTMLElement>(".xy-menu-item-title") ?? null;
      returnToMenu.current = null;
      trigger?.focus({ preventScroll: true });
    }
    const next = pending.current;
    pending.current = null;
    const layer = motionLayer.current;
    if (next && layer && compact) {
      const to = pickerMotionAnchor(layer, target, title);
      const transition = playPickerDetail(
        layer,
        next.from,
        to,
        detailSurface.current,
        listRef.current,
        compact,
        next.keyboard,
        next.leaving,
      );
      flight.current = transition && { ...transition, menuId: next.menuId };
    }
  }, [compact, detail, mobileDetail, listRef]);

  return {
    detailSurface,
    detailHeading,
    detailTitle,
    backButton,
    motionLayer,
    backSwipe,
    stopMotion,
    showDetail,
    closeDetail,
  };
}
