import { Button } from "@/components/ui/button";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "../../design/icons";
import {
  createInterruptibleScalar,
  GestureVelocityTracker,
  type InterruptibleScalarController,
} from "../../design/interruptibleMotion";
import { IOS_SHEET_SPRING, REDUCED_MOTION } from "../../design/motion";
import { Toast, ToastAction, ToastClose, ToastPortal, ToastProvider, ToastTitle, ToastViewport, useToastManager } from "../ui/toast";
import styles from "./toast-stack.module.css";

export type AppToastTone = "info" | "success" | "warning" | "danger";

type ToastApi = (message: string, tone?: AppToastTone) => void;
type ManagedToastItem = ReturnType<typeof useToastManager>["toasts"][number];

const ToastContext = createContext<ToastApi | null>(null);

const TONE_ICON = {
  info: "info",
  success: "success",
  warning: "warning",
  danger: "error",
} as const;

const TOAST_DISMISS_DISTANCE = -24;
const TOAST_DISMISS_VELOCITY = -0.45;
const TOAST_FLICK_OUT_Y = -74;
const TOAST_DOWN_MAX_STRETCH = 18;

function toastRubberBandDown(dy: number): number {
  if (dy <= 0) return 0;
  return TOAST_DOWN_MAX_STRETCH * (1 - 1 / (1 + dy / 36));
}

export interface AppToastProviderProps {
  children: ReactNode;
  duration?: number;
}

export function AppToastProvider({ children, duration = 3000 }: AppToastProviderProps) {
  return (
    <ToastProvider timeout={Math.max(1, duration)} limit={Number.MAX_SAFE_INTEGER}>
      <AppToastBridge>{children}</AppToastBridge>
    </ToastProvider>
  );
}

function InteractiveToastItem({
  item,
  stackIndex,
  stackedCollapsed,
  onExpandStack,
  onClose,
}: {
  item: ManagedToastItem;
  stackIndex: number;
  stackedCollapsed: boolean;
  onExpandStack: () => void;
  onClose: (id: string) => void;
}) {
  const tone = (item.type || "info") as AppToastTone;
  const ending = item.transitionStatus === "ending";
  const elRef = useRef<HTMLDivElement | null>(null);
  const ctrlRef = useRef<InterruptibleScalarController | null>(null);
  const velRef = useRef<GestureVelocityTracker | null>(null);
  if (!ctrlRef.current) ctrlRef.current = createInterruptibleScalar(0);
  if (!velRef.current) velRef.current = new GestureVelocityTracker(110);

  const dragRef = useRef<{ startY: number; baseY: number; moved: boolean } | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const applyDragFrame = useCallback((y: number, swiping: boolean) => {
    const el = elRef.current;
    if (!el) return;
    if (swiping) {
      el.dataset.toastSwiping = "true";
    } else {
      delete el.dataset.toastSwiping;
    }
    el.style.setProperty("--xy-toast-drag-y", `${y.toFixed(2)}px`);
    const opacity = y < 0 ? Math.max(0.18, 1 + y / 88) : 1;
    el.style.setProperty("--xy-toast-drag-opacity", opacity.toFixed(3));
  }, []);

  const clearDragStyles = useCallback(() => {
    const el = elRef.current;
    if (!el) return;
    delete el.dataset.toastSwiping;
    el.style.removeProperty("--xy-toast-drag-y");
    el.style.removeProperty("--xy-toast-drag-opacity");
  }, []);

  const finishDrag = useCallback(
    (cancelled: boolean) => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;
      const ctrl = ctrlRef.current;
      const tracker = velRef.current;
      if (!ctrl) return;

      const currentY = ctrl.getValue();
      const now = performance.now();
      const velMs = tracker?.velocityPxPerMs(now) ?? 0;
      const velSec = velMs * 1000;
      const reduced = typeof window !== "undefined" && (window.matchMedia?.(REDUCED_MOTION).matches ?? false);

      if (!drag.moved) {
        if (Math.abs(currentY) < 0.5) clearDragStyles();
        return;
      }

      const shouldDismiss = !cancelled && (currentY <= TOAST_DISMISS_DISTANCE || velMs <= TOAST_DISMISS_VELOCITY);
      if (shouldDismiss) {
        if (reduced) {
          clearDragStyles();
          onCloseRef.current(item.id);
          return;
        }
        ctrl.animateTo(TOAST_FLICK_OUT_Y, {
          velocity: Math.min(velSec, -260),
          spring: IOS_SHEET_SPRING,
          reduced: false,
          onUpdate: (v) => applyDragFrame(v, true),
          onComplete: () => {
            clearDragStyles();
            onCloseRef.current(item.id);
          },
        });
        return;
      }

      if (reduced || Math.abs(currentY) < 0.5) {
        ctrl.snap(0);
        clearDragStyles();
        return;
      }

      ctrl.animateTo(0, {
        velocity: velSec,
        spring: IOS_SHEET_SPRING,
        reduced: false,
        onUpdate: (v) => applyDragFrame(v, true),
        onComplete: clearDragStyles,
      });
    },
    [applyDragFrame, clearDragStyles, item.id],
  );

  useEffect(() => {
    const onWinMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const rawDy = e.clientY - drag.startY;
      if (!drag.moved && Math.abs(rawDy) < 4) return;
      drag.moved = true;
      const rawY = drag.baseY + rawDy;
      const mappedY = rawY > 0 ? toastRubberBandDown(rawY) : rawY;
      const now = performance.now();
      velRef.current?.push(e.clientY, now);
      ctrlRef.current?.drive(mappedY, velRef.current?.velocityPxPerSec(now) ?? 0);
      applyDragFrame(mappedY, true);
    };
    const onWinUp = () => finishDrag(false);
    const onWinCancel = () => finishDrag(true);

    window.addEventListener("pointermove", onWinMove, { passive: true });
    window.addEventListener("pointerup", onWinUp, { passive: true });
    window.addEventListener("pointercancel", onWinCancel, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onWinMove);
      window.removeEventListener("pointerup", onWinUp);
      window.removeEventListener("pointercancel", onWinCancel);
    };
  }, [applyDragFrame, finishDrag]);

  useEffect(() => {
    const ctrl = ctrlRef.current;
    return () => ctrl?.dispose();
  }, []);

  return (
    <Toast
      ref={elRef}
      unstyled
      toast={item}
      swipeDirection={[]}
      data-stack-index={Math.min(stackIndex, 3)}
      className={`xy-toast xy-toast-${tone} xy-toast-pill ${styles.stackItem}`}
      role={tone === "danger" ? "alert" : "status"}
      aria-hidden={ending || stackIndex >= 3}
      inert={ending}
      onPointerDown={(e) => {
        if (e.button > 0) return;
        const targetEl = e.target as HTMLElement | null;
        if (targetEl?.closest("button, a, [data-slot='toast-close'], [data-slot='toast-action']")) return;
        if (stackedCollapsed && stackIndex > 0) {
          onExpandStack();
          return;
        }
        const ctrl = ctrlRef.current;
        const caught = ctrl?.isAnimating() ? ctrl.grab().value : ctrl?.getValue() ?? 0;
        dragRef.current = { startY: e.clientY, baseY: caught, moved: Math.abs(caught) > 1 };
        velRef.current?.reset(e.clientY, performance.now());
      }}
    >
      <span className="xy-toast-icon" aria-hidden="true">
        <Icon name={TONE_ICON[tone]} size={18} />
      </span>
      <ToastTitle render={<span />} className="xy-toast-message" />
      {item.actionProps && (
        <ToastAction
          disabled={item.actionProps.disabled || ending}
          render={<Button type="button" variant="outline" size="sm" />}
        />
      )}
      <ToastClose
        aria-hidden={ending}
        render={
          <Button variant="ghost" size="icon-sm" aria-label="关闭提示" title="关闭提示" type="button">
            <Icon name="close" size={14} />
          </Button>
        }
      />
    </Toast>
  );
}

function AppToastBridge({ children }: { children: ReactNode }) {
  const { add, close, toasts } = useToastManager();
  const [expanded, setExpanded] = useState(false);

  const toast = useCallback<ToastApi>(
    (message, tone = "info") => {
      add({ title: message, type: tone, priority: "low" });
    },
    [add],
  );

  useEffect(() => {
    if (toasts.length <= 1) setExpanded(false);
  }, [toasts.length]);

  const reversed = toasts.toReversed();
  const stacked = reversed.length > 1;

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {reversed.length > 0 && (
        <ToastPortal className={`xy-toast-stack ${styles.stackRoot}`} aria-live="polite" aria-atomic="false">
          <ToastViewport unstyled style={{ display: "contents" }}>
            <div
              className={styles.stackDeck}
              data-toast-stacked={stacked ? "true" : "false"}
              data-toast-expanded={expanded ? "true" : "false"}
              onMouseEnter={() => {
                if (stacked) setExpanded(true);
              }}
              onMouseLeave={() => setExpanded(false)}
              onFocusCapture={() => {
                if (stacked) setExpanded(true);
              }}
              onBlurCapture={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setExpanded(false);
                }
              }}
            >
              {reversed.map((item, idx) => (
                <InteractiveToastItem
                  key={item.id}
                  item={item}
                  stackIndex={idx}
                  stackedCollapsed={stacked && !expanded}
                  onExpandStack={() => setExpanded(true)}
                  onClose={close}
                />
              ))}
            </div>
          </ToastViewport>
        </ToastPortal>
      )}
    </ToastContext.Provider>
  );
}

export function useAppToast(): ToastApi {
  const value = useContext(ToastContext);
  if (!value) throw new Error("useAppToast must be used inside AppToastProvider");
  return value;
}

export function ToastNotice({
  message,
  tone = "info",
  onConsumed,
}: {
  message: string;
  tone?: AppToastTone;
  onConsumed: () => void;
}) {
  const provided = useContext(ToastContext);
  if (!provided) {
    return (
      <AppToastProvider>
        <ToastNoticeRelay message={message} tone={tone} onConsumed={onConsumed} />
      </AppToastProvider>
    );
  }
  return <ToastNoticeRelay message={message} tone={tone} onConsumed={onConsumed} />;
}

function ToastNoticeRelay({
  message,
  tone,
  onConsumed,
}: {
  message: string;
  tone: AppToastTone;
  onConsumed: () => void;
}) {
  const toast = useAppToast();
  const consumed = useRef(onConsumed);
  const delivered = useRef("");
  consumed.current = onConsumed;
  useEffect(() => {
    if (!message) {
      delivered.current = "";
      return;
    }
    if (delivered.current === message) return;
    delivered.current = message;
    toast(message, tone);
    consumed.current();
  }, [message, tone, toast]);
  return null;
}
