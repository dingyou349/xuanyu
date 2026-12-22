import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { readVisualViewportBounds, subscribeVisualViewport } from "../shared/floatingPosition";
import { REDUCED_MOTION } from "../../design/motion";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { haptic } from "../../mobile/mobileHaptics";
import { renderMotionBodyPortal } from "./MotionPrimitives";
import { useInterruptiblePresence } from "./useInterruptiblePresence";
import styles from "./ios-context-menu.module.css";

export interface IosContextMenuAction {
  id: string;
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  dividerBefore?: boolean;
  onSelect: () => void;
}

export interface IosContextMenuCardProps {
  title: string;
  subtitle?: string;
  actions: readonly IosContextMenuAction[];
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

interface AnchorLayout {
  cardLeft: number;
  cardTop: number;
  cardWidth: number;
  menuLeft: number;
  menuTop: number;
  origin: string;
}

const LONG_PRESS_MS = 420;
const MOVE_CANCEL_PX = 10;
const MENU_WIDTH = 224;
const VIEWPORT_PAD = 12;

function computeContextLayout(rect: DOMRect, actionCount: number): AnchorLayout {
  const vp = readVisualViewportBounds();
  const estMenuH = Math.min(300, actionCount * 42 + 16);
  const estPreviewH = 74;

  const cardWidth = Math.min(vp.width - VIEWPORT_PAD * 2, Math.max(220, Math.min(340, rect.width)));
  const cardLeft = Math.max(vp.left + VIEWPORT_PAD, Math.min(vp.right - cardWidth - VIEWPORT_PAD, rect.left));
  const preferredCardTop = Math.max(
    vp.top + VIEWPORT_PAD + 8,
    Math.min(vp.bottom - estPreviewH - VIEWPORT_PAD - 8, rect.top),
  );

  const spaceBelow = vp.bottom - (preferredCardTop + estPreviewH) - VIEWPORT_PAD;
  const placeAbove = spaceBelow < estMenuH + 10 && preferredCardTop - vp.top > estMenuH + 18;
  const cardTop = placeAbove
    ? Math.min(vp.bottom - estPreviewH - VIEWPORT_PAD, Math.max(vp.top + estMenuH + VIEWPORT_PAD + 10, preferredCardTop))
    : Math.min(vp.bottom - estMenuH - estPreviewH - VIEWPORT_PAD - 10, preferredCardTop);
  const clampedCardTop = Math.max(vp.top + VIEWPORT_PAD, cardTop);

  const menuLeft = Math.max(vp.left + VIEWPORT_PAD, Math.min(vp.right - MENU_WIDTH - VIEWPORT_PAD, cardLeft));
  const menuTop = placeAbove
    ? Math.max(vp.top + VIEWPORT_PAD, clampedCardTop - estMenuH - 10)
    : Math.min(vp.bottom - estMenuH - VIEWPORT_PAD, clampedCardTop + estPreviewH + 10);

  return {
    cardLeft,
    cardTop: clampedCardTop,
    cardWidth,
    menuLeft,
    menuTop,
    origin: placeAbove ? "bottom left" : "top left",
  };
}

/**
 * 原生 iOS 27 卡片长按 / 桌面右键上下文浮起预览菜单：
 * - 触控长按 420ms 或桌面右键唤醒，柔焦背景并浮起高光预览卡与液态玻璃菜单；
 * - 仅用于导航卡片与列表条目，严禁包裹正文阅读段落。
 */
export function IosContextMenuCard({
  title,
  subtitle,
  actions,
  disabled = false,
  className = "",
  children,
}: IosContextMenuCardProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const reduced = useMediaQuery(REDUCED_MOTION);
  const [open, setOpen] = useState(false);
  const [holding, setHolding] = useState(false);
  const [layout, setLayout] = useState<AnchorLayout | null>(null);
  const { mounted, active, onExitSettled } = useInterruptiblePresence(open, { reduced, fallbackMs: 240 });

  const timerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);

  const clearHold = useCallback(() => {
    setHolding(false);
    startPosRef.current = null;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearHold, [clearHold]);

  const openMenu = useCallback(() => {
    if (disabled || actions.length === 0 || !hostRef.current) return;
    const rect = hostRef.current.getBoundingClientRect();
    setLayout(computeContextLayout(rect, actions.length));
    haptic("medium");
    setOpen(true);
  }, [actions.length, disabled]);

  const closeMenu = useCallback(() => {
    setOpen(false);
  }, []);

  useLayoutEffect(() => {
    if (!open || !hostRef.current) return;
    const sync = () => {
      if (!hostRef.current) return;
      setLayout(computeContextLayout(hostRef.current.getBoundingClientRect(), actions.length));
    };
    return subscribeVisualViewport(sync, [hostRef.current]);
  }, [actions.length, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeMenu();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, closeMenu]);

  if (disabled || actions.length === 0) {
    return <div className={className}>{children}</div>;
  }

  return (
    <>
      <div
        ref={hostRef}
        className={`${styles.host}${className ? ` ${className}` : ""}`}
        data-context-holding={holding ? "true" : undefined}
        data-context-lifted={open ? "true" : undefined}
        onPointerDown={(e) => {
          if (e.pointerType !== "touch") return;
          const target = e.target as HTMLElement | null;
          if (target?.closest("input, textarea, select")) return;
          suppressClickRef.current = false;
          setHolding(true);
          startPosRef.current = { x: e.clientX, y: e.clientY };
          if (timerRef.current !== null) window.clearTimeout(timerRef.current);
          timerRef.current = window.setTimeout(() => {
            timerRef.current = null;
            setHolding(false);
            suppressClickRef.current = true;
            openMenu();
          }, LONG_PRESS_MS);
        }}
        onPointerMove={(e) => {
          const start = startPosRef.current;
          if (!start) return;
          if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > MOVE_CANCEL_PX) {
            clearHold();
          }
        }}
        onPointerUp={clearHold}
        onPointerCancel={clearHold}
        onPointerLeave={clearHold}
        onContextMenu={(e) => {
          const target = e.target as HTMLElement | null;
          if (target?.closest("input, textarea, [contenteditable]")) return;
          e.preventDefault();
          clearHold();
          suppressClickRef.current = true;
          openMenu();
        }}
        onClickCapture={(e) => {
          if (suppressClickRef.current) {
            suppressClickRef.current = false;
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        {children}
      </div>

      {renderMotionBodyPortal(
        mounted && layout ? (
          <div className="xy-motion-drawer-root" data-testid="xy-ios-context-menu-portal">
            <div className={styles.layer} data-state={active ? "open" : "closing"}>
              <div className={styles.backdrop} aria-hidden="true" onClick={closeMenu} />
              <div
                className={styles.previewCard}
                aria-hidden="true"
                style={{
                  left: `${layout.cardLeft}px`,
                  top: `${layout.cardTop}px`,
                  width: `${layout.cardWidth}px`,
                }}
              >
                <p className={styles.previewTitle}>{title}</p>
                {subtitle ? <p className={styles.previewSub}>{subtitle}</p> : null}
              </div>

              <div
                className={styles.menu}
                role="menu"
                aria-label={`${title} 快捷菜单`}
                aria-hidden={!active || undefined}
                style={{
                  left: `${layout.menuLeft}px`,
                  top: `${layout.menuTop}px`,
                  transformOrigin: layout.origin,
                }}
                onTransitionEnd={(e) => {
                  if (!active && e.target === e.currentTarget) onExitSettled();
                }}
              >
                {actions.map((act) => (
                  <React.Fragment key={act.id}>
                    {act.dividerBefore ? <div className={styles.divider} role="separator" /> : null}
                    <button
                      type="button"
                      role="menuitem"
                      className={`${styles.item}${act.danger ? ` ${styles.itemDanger}` : ""}`}
                      onClick={() => {
                        haptic("selection");
                        closeMenu();
                        act.onSelect();
                      }}
                    >
                      <span>{act.label}</span>
                      {act.icon ? <span className={styles.itemIcon} aria-hidden="true">{act.icon}</span> : null}
                    </button>
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>
        ) : null,
      )}
    </>
  );
}
