import { animate } from "motion";
import { copyUiVisual, placeUiVisual, playUiFrames, uiBox, uiBoxTransform, uiMotionTiming, type UiBox } from "../../design/motion";

type Surface = { node: HTMLElement; box: UiBox; radius: string; fill: string; border: string };

export function pickerMotionAnchor(layer: HTMLElement | null, frame: HTMLElement | null, title: HTMLElement | null) {
  const frameBox = uiBox(frame, layer);
  const titleBox = uiBox(title, layer);
  if (!frame || !title || !frameBox || !titleBox) return null;
  const travelling = frame.hasAttribute("data-picker-motion-frame");
  const topSkin = travelling && frame.lastElementChild;
  const paint = topSkin instanceof HTMLElement && Number(getComputedStyle(topSkin).opacity) > 0.5
    ? topSkin : travelling ? frame.firstElementChild ?? frame : frame;
  const surface = getComputedStyle(paint);
  const type = getComputedStyle(title);
  return {
    surface: { node: frame, box: frameBox, radius: surface.borderRadius,
      fill: surface.backgroundColor, border: surface.borderTopColor },
    title, titleBox,
    typography: { fontFamily: type.fontFamily, fontSize: type.fontSize, fontWeight: type.fontWeight,
      lineHeight: type.lineHeight, letterSpacing: type.letterSpacing, color: type.color },
  };
}

export type PickerMotionAnchor = NonNullable<ReturnType<typeof pickerMotionAnchor>>;
type PickerScrub = {
  readonly progress: number;
  seek: (progress: number) => void;
  pause: () => void;
  settle: (target: 0 | 1, velocity: number, done: () => void) => void;
};
export type PickerFlight = { frame: HTMLElement | null; title: HTMLElement | null; cancel: () => void; scrub?: PickerScrub };
type PickerExit = { node: HTMLElement; box: UiBox; scroll: { node: HTMLElement; top: number; left: number }[] };

/** Preserve the visible detail when its controls are removed, including during an unfinished entry. */
export function copyPickerExit(detail: HTMLElement | null, layer: HTMLElement | null): PickerExit | null {
  const box = uiBox(detail, layer);
  if (!detail || !box) return null;
  const node = copyUiVisual(detail);
  const title = node.querySelector<HTMLElement>("[data-picker-shared-title]");
  if (title) title.style.opacity = "0";

  const parts = detail.querySelectorAll<HTMLElement>("[data-picker-motion-fade]");
  const copies = node.querySelectorAll<HTMLElement>("[data-picker-motion-fade]");
  const scroll = Array.from(parts, (part, index) => {
    const copy = copies[index];
    copy.style.opacity = getComputedStyle(part).opacity;
    return { node: copy, top: part.scrollTop, left: part.scrollLeft };
  });
  return { node, box, scroll };
}

function skin(layer: HTMLElement, surface: Surface, border: boolean) {
  const node = layer.ownerDocument.createElement("div");
  Object.assign(node.style, { position: "absolute", inset: "0", borderRadius: surface.radius,
    backgroundColor: surface.fill, border: border ? `1px solid ${surface.border}` : "none" });
  layer.appendChild(node);
  return node;
}

export function playPickerDetail(layer: HTMLElement, from: PickerMotionAnchor | null, to: PickerMotionAnchor | null,
  detail: HTMLElement | null, catalogue: HTMLElement | null, compact: boolean, keyboard: boolean,
  leaving: PickerExit | null, interactive = false): PickerFlight | null {
  const duration = keyboard ? "--xy-fast" : compact ? "--xy-picker-detail-compact-motion" : "--xy-picker-detail-motion";
  const timing = uiMotionTiming(layer, duration);
  if (!timing || (interactive && (timing.reduced || !from || !to))) return null;
  const options = interactive ? { ...timing, easing: "linear", fill: "both" as const } : timing;
  const animations: Animation[] = [];
  let progress = 0;
  let settling: ReturnType<typeof animate> | undefined;
  const play = (node: HTMLElement, frames: Keyframe[]) => {
    const animation = playUiFrames(node, frames, options);
    if (animation) {
      animations.push(animation);
      if (interactive) {
        animation.pause();
        animation.currentTime = 0;
      }
    }
    return animation;
  };
  function cancel() {
    settling?.stop();
    for (const animation of animations) {
      animation.onfinish = null;
      animation.cancel();
    }
    detail?.removeAttribute("data-picker-motion-surface");
    layer.replaceChildren();
  }

  if (timing.reduced || !from || !to) {
    const visible = detail ?? catalogue;
    if (!visible) return null;
    const fade = play(visible, [{ opacity: 0.72 }, { opacity: 1 }]);
    if (fade) fade.onfinish = cancel;
    return { frame: null, title: null, cancel };
  }

  let frame: HTMLElement | null = null;
  if (compact) {
    frame = layer.ownerDocument.createElement("div");
    frame.className = "xy-picker-motion-frame";
    frame.dataset.pickerMotionFrame = "";
    placeUiVisual(frame, layer, to.surface.box);
    const first = skin(frame, from.surface, !!detail);
    const last = skin(frame, to.surface, !detail);
    play(first, [{ opacity: 1 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }]);
    play(last, [{ opacity: 0 }, { opacity: 1, offset: 0.55 }, { opacity: 1 }]);
    // Static defaults match the end of the effect before the visual layer is removed.
    first.style.opacity = "0";
    play(frame, [{ transform: uiBoxTransform(from.surface.box, to.surface.box) }, { transform: "none" }]);
    detail?.setAttribute("data-picker-motion-surface", "");
  }

  if (leaving) {
    const { node, box, scroll } = leaving;
    node.classList.add("xy-picker-motion-leaving");
    node.removeAttribute("data-picker-motion-surface");
    placeUiVisual(node, layer, box);
    for (const { node: part, top, left } of scroll) {
      if (top) part.scrollTop = top;
      if (left) part.scrollLeft = left;
    }
    play(node, [{ opacity: 1 }, { opacity: 0, offset: 0.3 }, { opacity: 0 }]);
    node.style.opacity = "0";
  }

  const title = copyUiVisual(to.title);
  title.dataset.pickerMotionTitle = "";
  Object.assign(title.style, to.typography, { display: "block", zIndex: "3" });
  placeUiVisual(title, layer, to.titleBox);
  if (from.title.isConnected && !layer.contains(from.title)) {
    play(from.title, [{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }]);
  }
  play(to.title, [{ opacity: 0 }, { opacity: 0 }]);
  for (const part of detail?.querySelectorAll<HTMLElement>("[data-picker-motion-fade]") ?? []) {
    if (part === layer.ownerDocument.activeElement) continue;
    play(part, [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }]);
  }
  const travel = play(title, [{ transform: uiBoxTransform(from.titleBox, to.titleBox) }, { transform: "none" }]);
  if (!interactive) {
    if (travel) travel.onfinish = cancel;
    return { frame, title, cancel };
  }

  const seek = (value: number) => {
    progress = Math.max(0, Math.min(1, value));
    for (const animation of animations) animation.currentTime = progress * timing.duration;
  };
  return { frame, title, cancel, scrub: {
    get progress() { return progress; },
    seek,
    pause: () => settling?.stop(),
    settle(target, velocity, done) {
      settling?.stop();
      if (target === progress) { done(); return; }
      settling = animate(progress, target, {
        type: "spring", stiffness: 420, damping: 40, velocity, restDelta: 0.006, restSpeed: 0.06,
        onUpdate: seek, onComplete: () => { seek(target); done(); },
      });
    },
  } };
}
