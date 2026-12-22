import React, { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  createInterruptibleScalar,
  GestureVelocityTracker,
  type InterruptibleScalarController,
} from "../../design/interruptibleMotion";
import { IOS_SHEET_SPRING, REDUCED_MOTION } from "../../design/motion";
import { haptic } from "../../mobile/mobileHaptics";
import styles from "./ios-swipe-action-row.module.css";

export type SwipeActionTone = "accent" | "amber" | "danger";

export interface IosSwipeActionItem {
  id: string;
  label: string;
  icon?: ReactNode;
  tone?: SwipeActionTone;
  onAction: () => void;
}

export interface IosSwipeActionRowProps {
  actions: readonly IosSwipeActionItem[];
  disabled?: boolean;
  className?: string;
  surfaceClassName?: string;
  children: ReactNode;
}

const ACTION_WIDTH = 68;
const INTENT_PX = 10;
const OPEN_VELOCITY = -0.32;
const CLOSE_VELOCITY = 0.28;

function overpullRubber(excess: number): number {
  if (excess <= 0) return 0;
  return 22 * (1 - 1 / (1 + excess / 44));
}

/**
 * 原生 iOS 27 列表行左滑操作托盘（从右向左拉出置顶/收藏/删除等彩色操作槽）：
 * - 基于统一 `createInterruptibleScalar` 物理弹簧内核，支持半途抓停、反向推回与轻触自动收拢；
 * - 严格从右向左触发且在竖向滚动时自动放行，不与左边缘右滑返回手势冲突。
 */
export function IosSwipeActionRow({
  actions,
  disabled = false,
  className = "",
  surfaceClassName = "",
  children,
}: IosSwipeActionRowProps) {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const ctrlRef = useRef<InterruptibleScalarController | null>(null);
  const velRef = useRef<GestureVelocityTracker | null>(null);
  if (!ctrlRef.current) ctrlRef.current = createInterruptibleScalar(0);
  if (!velRef.current) velRef.current = new GestureVelocityTracker(110);

  const [isOpen, setIsOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const isOpenRef = useRef(false);
  isOpenRef.current = isOpen;

  const trayWidth = actions.length * ACTION_WIDTH;
  const suppressClickUntilRef = useRef(0);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    baseOffset: number;
    locked: boolean;
  } | null>(null);

  const applyOffset = useCallback((x: number) => {
    const surface = surfaceRef.current;
    if (!surface) return;
    surface.style.transform = Math.abs(x) < 0.2 ? "" : `translate3d(${x.toFixed(2)}px, 0, 0)`;
  }, []);

  const animateTo = useCallback(
    (target: number, velocityPxPerSec = 0) => {
      const ctrl = ctrlRef.current;
      if (!ctrl) return;
      const reduced = typeof window !== "undefined" && (window.matchMedia?.(REDUCED_MOTION).matches ?? false);
      const nextOpen = target < -4;
      setIsOpen(nextOpen);
      if (reduced || Math.abs(ctrl.getValue() - target) < 0.5) {
        ctrl.snap(target);
        applyOffset(target);
        return;
      }
      ctrl.animateTo(target, {
        velocity: velocityPxPerSec,
        spring: IOS_SHEET_SPRING,
        reduced: false,
        onUpdate: applyOffset,
        onComplete: () => applyOffset(target),
      });
    },
    [applyOffset],
  );

  const closeTray = useCallback(() => {
    animateTo(0, 0);
  }, [animateTo]);

  useEffect(() => {
    if (!isOpen) return;
    const onDocDown = (e: PointerEvent) => {
      if (rowRef.current && !rowRef.current.contains(e.target as Node)) {
        closeTray();
      }
    };
    document.addEventListener("pointerdown", onDocDown, { passive: true });
    return () => document.removeEventListener("pointerdown", onDocDown);
  }, [isOpen, closeTray]);

  useEffect(() => {
    if (disabled || trayWidth === 0) return;
    const onWinMove = (e: PointerEvent) => {
      const g = dragRef.current;
      if (!g) return;
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      if (!g.locked) {
        if (Math.abs(dx) < INTENT_PX && Math.abs(dy) < INTENT_PX) return;
        if (Math.abs(dy) >= Math.abs(dx) * 0.9 || (!isOpenRef.current && dx >= 0)) {
          dragRef.current = null;
          return;
        }
        g.locked = true;
        setDragging(true);
      }
      const raw = g.baseOffset + dx;
      let mapped: number;
      if (raw > 0) {
        mapped = 0;
      } else if (raw < -trayWidth) {
        mapped = -trayWidth - overpullRubber(-raw - trayWidth);
      } else {
        mapped = raw;
      }
      const now = performance.now();
      suppressClickUntilRef.current = now + 260;
      velRef.current?.push(e.clientX, now);
      ctrlRef.current?.drive(mapped, velRef.current?.velocityPxPerSec(now) ?? 0);
      applyOffset(mapped);
    };

    const finish = (cancelled: boolean) => {
      const g = dragRef.current;
      if (!g) return;
      dragRef.current = null;
      setDragging(false);
      if (!g.locked) return;
      const now = performance.now();
      suppressClickUntilRef.current = now + 260;
      const velMs = velRef.current?.velocityPxPerMs(now) ?? 0;
      const current = ctrlRef.current?.getValue() ?? 0;
      const shouldOpen =
        !cancelled &&
        velMs < CLOSE_VELOCITY &&
        (current <= -trayWidth * 0.42 || velMs <= OPEN_VELOCITY);
      if (shouldOpen && !isOpenRef.current) haptic("selection");
      animateTo(shouldOpen ? -trayWidth : 0, velMs * 1000);
    };

    const onWinUp = () => finish(false);
    const onWinCancel = () => finish(true);

    window.addEventListener("pointermove", onWinMove, { passive: true });
    window.addEventListener("pointerup", onWinUp, { passive: true });
    window.addEventListener("pointercancel", onWinCancel, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onWinMove);
      window.removeEventListener("pointerup", onWinUp);
      window.removeEventListener("pointercancel", onWinCancel);
    };
  }, [animateTo, applyOffset, disabled, trayWidth]);

  useEffect(() => {
    const ctrl = ctrlRef.current;
    return () => ctrl?.dispose();
  }, []);

  if (disabled || actions.length === 0) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div
      ref={rowRef}
      className={`${styles.row}${className ? ` ${className}` : ""}`}
      data-swipe-open={isOpen ? "true" : "false"}
      data-swipe-dragging={dragging ? "true" : "false"}
      data-edge-swipe-ignore="true"
    >
      <div className={styles.actions} role="group" aria-label="快捷行操作">
        {actions.map((act) => {
          const toneClass =
            act.tone === "danger"
              ? styles.toneDanger
              : act.tone === "amber"
                ? styles.toneAmber
                : styles.toneAccent;
          return (
            <button
              key={act.id}
              type="button"
              tabIndex={isOpen ? 0 : -1}
              className={`${styles.actionBtn} ${toneClass}`}
              onClick={(e) => {
                e.stopPropagation();
                haptic("selection");
                closeTray();
                act.onAction();
              }}
            >
              {act.icon}
              <span>{act.label}</span>
            </button>
          );
        })}
      </div>

      <div
        ref={surfaceRef}
        className={`${styles.surface}${surfaceClassName ? ` ${surfaceClassName}` : ""}`}
        onPointerDown={(e) => {
          if (e.pointerType !== "touch" && e.button !== 0) return;
          const target = e.target as HTMLElement | null;
          if (target?.closest("input, textarea, select")) return;
          const ctrl = ctrlRef.current;
          const base = ctrl?.isAnimating() ? ctrl.grab().value : ctrl?.getValue() ?? 0;
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            baseOffset: base,
            locked: false,
          };
          velRef.current?.reset(e.clientX, performance.now());
        }}
        onClickCapture={(e) => {
          if (performance.now() < suppressClickUntilRef.current) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          if (isOpenRef.current) {
            e.preventDefault();
            e.stopPropagation();
            closeTray();
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}
