import { useCallback, useLayoutEffect, useRef } from "react";
import { copyUiVisual, placeUiVisual, playUiFrames, REDUCED_MOTION, uiBox, uiMotionTiming, type UiBox } from "../../design/motion";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { subscribeShellScroll } from "../../shell/shellScroll";

type VisibleCard = { box: UiBox; row: number; opacity: number; node: HTMLElement };

function visibleBox(node: HTMLElement, layer: HTMLElement) {
  const box = uiBox(node, layer);
  return box && box.top < layer.offsetHeight && box.top + box.height > 0 ? box : null;
}

function cataloguePositions(list: HTMLElement, layer: HTMLElement) {
  const positions = new Map<string, VisibleCard>();
  for (const grid of list.querySelectorAll<HTMLElement>(".mobile-realm-tiles-grid")) {
    let row = -1;
    let rowTop = -1;
    for (const node of grid.querySelectorAll<HTMLElement>(":scope > [data-catalog-entry]")) {
      if (node.offsetTop !== rowTop) {
        rowTop = node.offsetTop;
        row++;
      }
      const box = visibleBox(node, layer);
      if (box) positions.set(node.dataset.catalogEntry!, { box, row, node, opacity: Number(getComputedStyle(node).opacity) });
    }
  }
  return positions;
}

/** Measure once on either side of the search update so the real results stay usable. */
export function useCatalogueSearchMotion(needle: string, desktop: boolean) {
  const listRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const prepared = useRef<Map<string, VisibleCard> | null>(null);
  const playing = useRef(new Set<Animation>());
  const press = useRef<AbortController | null>(null);
  const reduced = useMediaQuery(REDUCED_MOTION);
  const duration = desktop ? "--xy-fast" : "--xy-search-compact-motion";

  function capture() {
    const list = listRef.current;
    const layer = layerRef.current;
    if (!list || !layer || !layer.offsetHeight || !uiMotionTiming(layer, duration, "ease-in-out")) return;
    const previous = reduced ? new Map<string, VisibleCard>() : cataloguePositions(list, layer);
    if (!reduced) {
      for (const ghost of layer.querySelectorAll<HTMLElement>("[data-catalog-motion-row]")) {
        const key = ghost.dataset.catalogEntry!;
        const box = visibleBox(ghost, layer);
        const opacity = Number(getComputedStyle(ghost).opacity);
        if (box && opacity > (previous.get(key)?.opacity ?? 0)) {
          previous.set(key, { box, opacity, node: ghost, row: Number(ghost.dataset.catalogMotionRow) });
        }
      }
      for (const card of previous.values()) card.node = copyUiVisual(card.node);
    }
    prepared.current = previous;
  }

  const cancel = useCallback(() => {
    prepared.current = null;
    press.current?.abort();
    press.current = null;
    for (const animation of playing.current) {
      animation.onfinish = null;
      animation.cancel();
    }
    playing.current.clear();
    layerRef.current?.replaceChildren();
  }, []);

  function holdCard(target: EventTarget, pointerId: number) {
    if (press.current || !(target instanceof Element)) return;
    const card = target.closest<HTMLElement>("[data-catalog-entry]");
    const animation = card?.getAnimations?.().find(item => playing.current.has(item));
    if (!animation || animation.playState !== "running") return;
    animation.pause();
    const controller = new AbortController();
    press.current = controller;
    const release = (event: Event) => {
      if (event instanceof PointerEvent && event.pointerId !== pointerId) return;
      controller.abort();
      press.current = null;
      animation.play();
    };
    const options = { capture: true, signal: controller.signal };
    window.addEventListener("pointerup", release, options);
    window.addEventListener("pointercancel", release, options);
    window.addEventListener("blur", release, options);
  }

  useLayoutEffect(() => {
    window.addEventListener("resize", cancel);
    const unsubscribeScroll = subscribeShellScroll(cancel, { passive: true });
    return () => {
      window.removeEventListener("resize", cancel);
      unsubscribeScroll();
      cancel();
    };
  }, [cancel, desktop, reduced]);

  useLayoutEffect(() => {
    const previous = prepared.current;
    const list = listRef.current;
    const layer = layerRef.current;
    if (!previous || !layer || !list) return;
    cancel();
    const timing = uiMotionTiming(layer, duration, "ease-in-out");
    if (!timing) return;

    const play = (target: HTMLElement, frames: Keyframe[], done?: () => void) => {
      const animation = playUiFrames(target, frames, timing);
      if (!animation) { done?.(); return; }
      playing.current.add(animation);
      animation.onfinish = () => { playing.current.delete(animation); done?.(); };
    };
    if (timing.reduced) {
      play(list, [{ opacity: 0.84 }, { opacity: 1 }]);
      return;
    }

    const next = cataloguePositions(list, layer);
    const exit = (card: VisibleCard, direction = 0) => {
      const { node, box, opacity, row } = card;
      if (opacity <= 0) return;
      node.dataset.catalogMotionRow = String(row);
      placeUiVisual(node, layer, box);
      node.style.opacity = "0";
      play(node, [{ opacity, transform: "none" },
        { opacity: 0, transform: direction ? `translateX(${direction * 12}px)` : "none", offset: 0.3 }, { opacity: 0 }],
      () => node.remove());
    };
    for (const [id, card] of previous) if (!next.has(id)) exit(card);
    for (const [id, card] of next) {
      const before = previous.get(id);
      const { node, box, row } = card;
      const active = node.contains(list.ownerDocument.activeElement);
      const direction = desktop && before && before.row !== row ? Math.sign(row - before.row) : 0;
      if (direction && before && !active) exit(before, direction);
      if ((!before || direction) && !active) {
        const transform = direction ? `translateX(${-direction * 12}px)` : "none";
        play(node, [{ opacity: 0, transform }, { opacity: 0, transform, offset: 0.5 }, { opacity: 1, transform: "none" }]);
      } else if (before && !active) {
        const x = before.box.left - box.left;
        const y = before.box.top - box.top;
        if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5 || before.opacity < 1) {
          play(node, [{ transform: `translate(${x}px, ${y}px)`, opacity: before.opacity }, { transform: "none", opacity: 1 }]);
        }
      }
    }
  }, [needle]);

  return { listRef, layerRef, capture, cancel, holdCard };
}
