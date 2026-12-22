import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type TouchEvent as ReactTouchEvent,
} from "react";
import { STUDY_DRAWER_SPRING } from "../design/motion";
import {
  createInterruptibleScalar,
  GestureVelocityTracker,
  type InterruptibleScalarController,
} from "../design/interruptibleMotion";
import { haptic } from "../mobile/mobileHaptics";

interface DragState {
  kind: "touch" | "pointer";
  pointerId: number | null;
  startX: number;
  startY: number;
  baseOffset: number;
  active: boolean;
  locked: boolean;
  moved: boolean;
}

export interface UseMobileDrawerMotionOptions {
  open: boolean;
  reduced: boolean;
  dialogRef: RefObject<HTMLDialogElement | null>;
  sheetRef: RefObject<HTMLElement | null>;
  onClose: () => void;
}

/**
 * 移动端 Top-Layer `<dialog>` 导航抽屉的可打断物理动效引擎：
 * - 0 React 重渲染拖拽跟踪，解析弹簧同帧驱动抽屉位姿、遮罩透明度与主画布 `--xy-drawer-depth`；
 * - 退场期间保持 `<dialog>` 打开直至落地再 `close()`，中途重开或手指抓回可瞬间无缝折返。
 */
export function useMobileDrawerMotion({
  open,
  reduced,
  dialogRef,
  sheetRef,
  onClose,
}: UseMobileDrawerMotionOptions) {
  const openRef = useRef(open);
  openRef.current = open;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const controllerRef = useRef<InterruptibleScalarController | null>(null);
  const velocityRef = useRef<GestureVelocityTracker | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressBackdropClickUntilRef = useRef(0);

  if (!controllerRef.current) controllerRef.current = createInterruptibleScalar(-312);
  if (!velocityRef.current) velocityRef.current = new GestureVelocityTracker(110);

  const measureWidth = useCallback(() => Math.max(240, sheetRef.current?.offsetWidth || 312), [sheetRef]);

  const applyVisual = useCallback(
    (x: number, driving: boolean, syncSheetTransform = true) => {
      const dialog = dialogRef.current;
      const sheet = sheetRef.current;
      const width = measureWidth();
      const clamped = Math.max(-width, Math.min(width * 0.06, x));
      const progress = Math.max(0, Math.min(1, 1 + clamped / width));
      if (dialog) {
        dialog.style.setProperty("--xy-drawer-backdrop", progress.toFixed(3));
        dialog.classList.toggle("is-dragging", driving);
      }
      if (sheet && syncSheetTransform) {
        if (driving || Math.abs(clamped) > 0.25) {
          const scale = 0.97 + 0.03 * progress;
          sheet.style.transform = `translate3d(${clamped.toFixed(2)}px, 0, 0) scale(${scale.toFixed(4)})`;
        } else {
          sheet.style.removeProperty("transform");
        }
      }
      if (typeof document !== "undefined") {
        const root = document.documentElement;
        if (driving) root.dataset.drawerDragging = "true";
        else delete root.dataset.drawerDragging;
        if (openRef.current || driving || progress > 0.005) {
          root.style.setProperty("--xy-drawer-depth", progress.toFixed(3));
        } else {
          root.style.removeProperty("--xy-drawer-depth");
        }
      }
    },
    [dialogRef, sheetRef, measureWidth],
  );

  const closeNativeDialog = useCallback(() => {
    const dialog = dialogRef.current;
    const sheet = sheetRef.current;
    if (sheet) sheet.style.removeProperty("transform");
    if (dialog) {
      dialog.classList.remove("is-dragging");
      dialog.style.setProperty("--xy-drawer-backdrop", "0");
      if (dialog.open) {
        if (typeof dialog.close === "function") dialog.close();
        else dialog.removeAttribute("open");
      }
    }
    if (typeof document !== "undefined") {
      const root = document.documentElement;
      delete root.dataset.drawerOpen;
      delete root.dataset.drawerDragging;
      root.style.removeProperty("--xy-drawer-depth");
    }
  }, [dialogRef, sheetRef]);

  const buildKeyframe = useCallback((width: number) => {
    return (v: number): Keyframe => {
      const p = Math.max(0, Math.min(1, 1 + v / width));
      return { transform: `translate3d(${v.toFixed(2)}px, 0, 0) scale(${(0.97 + 0.03 * p).toFixed(4)})` };
    };
  }, []);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const sheet = sheetRef.current;
    const controller = controllerRef.current;
    if (!dialog || !controller) return;
    const width = measureWidth();
    const root = typeof document !== "undefined" ? document.documentElement : null;

    if (open) {
      const alreadyOpen = dialog.open;
      if (!alreadyOpen) {
        if (typeof dialog.showModal === "function") {
          try {
            dialog.showModal();
          } catch {
            dialog.setAttribute("open", "");
          }
        } else {
          dialog.setAttribute("open", "");
        }
      }
      if (root) root.dataset.drawerOpen = "true";
      if (!alreadyOpen && !controller.isAnimating()) {
        controller.snap(-width);
        applyVisual(-width, true);
      }
      const useWaapi = !reduced && Boolean(sheet) && typeof sheet?.animate === "function";
      controller.animateTo(0, {
        spring: STUDY_DRAWER_SPRING,
        reduced,
        element: useWaapi ? sheet : null,
        buildKeyframe: buildKeyframe(width),
        onUpdate: (v) => applyVisual(v, true, !useWaapi),
        onComplete: () => applyVisual(0, false, true),
      });
    } else if (dialog.open) {
      const useWaapi = !reduced && Boolean(sheet) && typeof sheet?.animate === "function";
      controller.animateTo(-width, {
        spring: STUDY_DRAWER_SPRING,
        reduced,
        restDelta: 4,
        restSpeed: 32,
        element: useWaapi ? sheet : null,
        buildKeyframe: buildKeyframe(width),
        onUpdate: (v) => applyVisual(v, true, !useWaapi),
        onComplete: () => {
          if (!openRef.current) closeNativeDialog();
        },
      });
    } else {
      controller.snap(-width);
      closeNativeDialog();
    }
  }, [open, reduced, dialogRef, sheetRef, measureWidth, applyVisual, closeNativeDialog, buildKeyframe]);

  useEffect(() => {
    const controller = controllerRef.current;
    return () => {
      controller?.dispose();
      if (typeof document !== "undefined") {
        const root = document.documentElement;
        delete root.dataset.drawerOpen;
        delete root.dataset.drawerDragging;
        root.style.removeProperty("--xy-drawer-depth");
      }
    };
  }, []);

  const beginDrag = useCallback(
    (kind: "touch" | "pointer", clientX: number, clientY: number, pointerId: number | null) => {
      const controller = controllerRef.current;
      const tracker = velocityRef.current;
      if (!controller || !tracker) return;
      const liveValue = controller.getValue();
      // 仅在抽屉正在退场关闭（!open）或已被拖出明显位移且静止时，才在按下瞬间抓停接管；
      // 正常入场打开期间按下不应冻住按钮，等实际向左拖拽超过阈值后再平滑接管。
      const catchingDismiss = !openRef.current && (controller.isAnimating() || liveValue <= -16);
      const caught = catchingDismiss ? controller.grab() : { value: liveValue, velocity: 0 };
      tracker.reset(clientX, performance.now());
      dragRef.current = {
        kind,
        pointerId,
        startX: clientX,
        startY: clientY,
        baseOffset: caught.value,
        active: true,
        locked: catchingDismiss,
        moved: false,
      };
      if (catchingDismiss) applyVisual(caught.value, true, true);
    },
    [applyVisual],
  );

  const moveDrag = useCallback(
    (kind: "touch" | "pointer", clientX: number, clientY: number, pointerId: number | null) => {
      const drag = dragRef.current;
      const controller = controllerRef.current;
      const tracker = velocityRef.current;
      if (!drag || !drag.active || drag.kind !== kind || !controller || !tracker) return;
      if (kind === "pointer" && drag.pointerId !== pointerId) return;
      const dx = clientX - drag.startX;
      const dy = Math.abs(clientY - drag.startY);

      if (!drag.locked) {
        if (dy > 14 && dy > Math.abs(dx)) {
          drag.active = false;
          return;
        }
        if (dx < -10 && Math.abs(dx) > dy * 1.2) {
          drag.locked = true;
          if (controller.isAnimating()) {
            const snapped = controller.grab();
            drag.baseOffset = snapped.value;
            drag.startX = clientX;
          }
        } else {
          return;
        }
      }

      if (Math.abs(dx) >= 6) {
        drag.moved = true;
      }

      const width = measureWidth();
      const raw = drag.baseOffset + dx;
      const clamped = raw > 0 ? raw * 0.08 : Math.max(-width, raw);
      const now = performance.now();
      if (drag.moved) suppressBackdropClickUntilRef.current = now + 280;
      tracker.push(clientX, now);
      controller.drive(clamped, tracker.velocityPxPerSec(now));
      applyVisual(clamped, true, true);
    },
    [measureWidth, applyVisual],
  );

  const endDrag = useCallback(
    (kind: "touch" | "pointer", cancelled = false, pointerId: number | null = null) => {
      const drag = dragRef.current;
      const controller = controllerRef.current;
      const tracker = velocityRef.current;
      if (!drag || drag.kind !== kind || !controller || !tracker) return;
      if (kind === "pointer" && pointerId !== null && drag.pointerId !== pointerId) return;
      dragRef.current = null;
      const width = measureWidth();
      const sheet = sheetRef.current;
      const kf = buildKeyframe(width);
      const useWaapi = !reduced && Boolean(sheet) && typeof sheet?.animate === "function";

      if (!drag.locked || !drag.moved) {
        // 入场期间纯轻点按钮（未打断、未锁定拖拽）：保持原有入场动画继续自然完成，不重启不抢写 dragging
        if (!drag.locked && openRef.current && controller.isAnimating()) {
          return;
        }
        if (Math.abs(controller.getValue()) > 0.5 || !openRef.current) {
          const target = openRef.current ? 0 : -width;
          controller.animateTo(target, {
            spring: STUDY_DRAWER_SPRING,
            reduced,
            restDelta: openRef.current ? 0.5 : 4,
            restSpeed: openRef.current ? 4 : 32,
            element: useWaapi ? sheet : null,
            buildKeyframe: kf,
            onUpdate: (v) => applyVisual(v, true, !useWaapi),
            onComplete: () => (openRef.current ? applyVisual(0, false, true) : closeNativeDialog()),
          });
        } else {
          applyVisual(0, false, true);
        }
        return;
      }

      suppressBackdropClickUntilRef.current = performance.now() + 280;
      const x = controller.getValue();
      const velMs = cancelled ? 0 : tracker.velocityPxPerMs(performance.now());
      const pulledOpen = velMs >= 0.24;
      const shouldDismiss = !cancelled && !pulledOpen && (Math.abs(x) > width * 0.28 || velMs <= -0.42);

      if (shouldDismiss) {
        haptic("light");
        controller.animateTo(-width, {
          velocity: Math.min(velMs * 1000, -320),
          spring: STUDY_DRAWER_SPRING,
          reduced,
          restDelta: 4,
          restSpeed: 32,
          element: useWaapi ? sheet : null,
          buildKeyframe: kf,
          onUpdate: (v) => applyVisual(v, true, !useWaapi),
          onComplete: () => {
            closeNativeDialog();
            if (openRef.current) onCloseRef.current();
          },
        });
      } else {
        controller.animateTo(0, {
          velocity: velMs * 1000,
          spring: STUDY_DRAWER_SPRING,
          reduced,
          element: useWaapi ? sheet : null,
          buildKeyframe: kf,
          onUpdate: (v) => applyVisual(v, true, !useWaapi),
          onComplete: () => applyVisual(0, false, true),
        });
      }
    },
    [measureWidth, sheetRef, buildKeyframe, reduced, applyVisual, closeNativeDialog],
  );

  // 全局兜底监听 pointermove / pointerup / pointercancel，确保手指或鼠标拖出视口左缘松手也能 100% 结算
  useEffect(() => {
    const onWinPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      if (!dragRef.current || dragRef.current.kind !== "pointer") return;
      moveDrag("pointer", event.clientX, event.clientY, event.pointerId);
    };
    const onWinPointerUp = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      if (!dragRef.current || dragRef.current.kind !== "pointer") return;
      endDrag("pointer", false, event.pointerId);
    };
    const onWinPointerCancel = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      if (!dragRef.current || dragRef.current.kind !== "pointer") return;
      endDrag("pointer", true, event.pointerId);
    };
    window.addEventListener("pointermove", onWinPointerMove, { passive: true });
    window.addEventListener("pointerup", onWinPointerUp, { passive: true });
    window.addEventListener("pointercancel", onWinPointerCancel, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onWinPointerMove);
      window.removeEventListener("pointerup", onWinPointerUp);
      window.removeEventListener("pointercancel", onWinPointerCancel);
    };
  }, [moveDrag, endDrag]);

  const handleTouchStart = useCallback(
    (event: ReactTouchEvent<HTMLDialogElement>) => {
      if (event.touches.length !== 1 || !event.touches[0]) return;
      beginDrag("touch", event.touches[0].clientX, event.touches[0].clientY, null);
    },
    [beginDrag],
  );

  const handleTouchMove = useCallback(
    (event: ReactTouchEvent<HTMLDialogElement>) => {
      const t = event.touches[0];
      if (!t) return;
      moveDrag("touch", t.clientX, t.clientY, null);
    },
    [moveDrag],
  );

  const handleTouchEnd = useCallback(
    (cancelled = false) => endDrag("touch", cancelled, null),
    [endDrag],
  );

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDialogElement>) => {
      if (event.pointerType === "touch" || event.button !== 0) return;
      const inFlight = Boolean(controllerRef.current?.isAnimating());
      if (!inFlight && sheetRef.current && !sheetRef.current.contains(event.target as Node)) return;
      beginDrag("pointer", event.clientX, event.clientY, event.pointerId);
    },
    [beginDrag, sheetRef],
  );

  const shouldSuppressBackdropClick = useCallback(
    () => performance.now() < suppressBackdropClickUntilRef.current,
    [],
  );

  const handleClickCapture = useCallback((event: ReactMouseEvent<HTMLDialogElement>) => {
    if (performance.now() < suppressBackdropClickUntilRef.current) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, []);

  return {
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    handlePointerDown,
    handleClickCapture,
    shouldSuppressBackdropClick,
  };
}
