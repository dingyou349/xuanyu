import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { REDUCED_MOTION } from "../../design/motion";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { renderMotionBodyPortal } from "./MotionPrimitives";
import { useInterruptiblePresence } from "./useInterruptiblePresence";
import {
  acquireMobileStackOverlay,
  releaseMobileStackOverlay,
  setMobileStackRootDepth,
} from "./mobileStackRootState";
import { useMobileStackHistorySync, useMobileStackMotion } from "./useMobileStackSwipe";
import "./mobile-stack-drilldown.css";

function readInheritedTheme(anchor: HTMLElement | null): string | undefined {
  if (typeof document === "undefined") return undefined;
  const scoped = anchor?.closest<HTMLElement>("[data-theme]")?.dataset.theme;
  return scoped || document.documentElement.dataset.theme || undefined;
}

export interface MobileStackDrillDownProps {
  open: boolean;
  /** Stable identifier for the active detail record so switching items resets detail scroll. */
  detailKey?: string | number | null;
  /** Accessible name for the foreground detail surface. */
  detailLabel: string;
  /** Invoked when the user swipes back from the left edge or triggers browser/OS Back. */
  onClose?: () => void;
  /** Scoped wrapper classes copied onto the portaled surface (e.g. "xuanshi-root xuanshi-app is-embedded"). */
  detailScopeClassName?: string;
  /** Optional class on the scrollable detail content container. */
  detailBodyClassName?: string;
  /** Flush padding mode for full-bleed subpages such as the Dianji reader. */
  flushBody?: boolean;
  /** Optional test id on the detail card surface. */
  detailTestId?: string;
  /** Syncs a temporary browser History entry so OS Back pops the detail instead of leaving the page. */
  syncHistory?: boolean;
  /** Underlying master view — remains mounted and scroll-preserved behind the pushed detail. */
  master: ReactNode;
  /** Foreground pushed detail view. */
  detail: ReactNode;
}

/**
 * iOS 27 移动端纵深推入与 1:1 边缘跟手返回容器（单物理内核）：
 * - 底层主列表常驻挂载（标记 `inert` + `aria-hidden`），保留精确滚动位与筛选态；
 * - 顶层全屏详情卡片通过 Portal 挂载并由单一可打断弹簧控制器驱动推入、退场、边缘右滑与半途折返；
 * - 退场期间保留末帧详情内容并支持重开零闪断接管，结算后恢复滚动位与触发焦点。
 */
export function MobileStackDrillDown({
  open,
  detailKey,
  detailLabel,
  onClose,
  detailScopeClassName = "",
  detailBodyClassName = "",
  flushBody = false,
  detailTestId = "xy-mobile-stack-sheet",
  syncHistory = true,
  master,
  detail,
}: MobileStackDrillDownProps) {
  const activeOpen = Boolean(open && detail);
  const reduced = useMediaQuery(REDUCED_MOTION);
  const { mounted, active, onExitSettled } = useInterruptiblePresence(activeOpen, { reduced, fallbackMs: 560 });
  const masterRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const scrimRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastDetailRef = useRef<ReactNode>(detail);
  const lastLabelRef = useRef<string>(detailLabel);

  if (activeOpen) {
    lastDetailRef.current = detail;
    lastLabelRef.current = detailLabel;
  }

  const [inheritedTheme, setInheritedTheme] = useState<string | undefined>(undefined);

  const openerRef = useRef<HTMLElement | null>(null);
  const savedScrollRef = useRef<{ windowY: number; shellMainTop: number; shellEl: HTMLElement | null } | null>(null);
  const overlayRegisteredRef = useRef(false);

  const releaseOverlaySlot = useCallback(() => {
    if (!overlayRegisteredRef.current) return;
    overlayRegisteredRef.current = false;
    releaseMobileStackOverlay();
  }, []);

  const restoreFocusAndScroll = useCallback(() => {
    const saved = savedScrollRef.current;
    savedScrollRef.current = null;
    if (saved) {
      if (saved.shellEl && saved.shellEl.isConnected && saved.shellEl.scrollTop !== saved.shellMainTop) {
        saved.shellEl.scrollTop = saved.shellMainTop;
      }
      if (typeof window !== "undefined" && Math.abs((window.scrollY || 0) - saved.windowY) > 2) {
        window.scrollTo?.({ top: saved.windowY, behavior: "instant" as ScrollBehavior });
      }
    }
    const opener = openerRef.current;
    openerRef.current = null;
    if (opener && opener.isConnected) {
      try {
        opener.focus({ preventScroll: true });
      } catch {
        /* ignore focus errors in detached environments */
      }
    }
  }, []);

  const handleExitComplete = useCallback(() => {
    onExitSettled();
    releaseOverlaySlot();
    restoreFocusAndScroll();
  }, [onExitSettled, releaseOverlaySlot, restoreFocusAndScroll]);

  useLayoutEffect(() => {
    if (activeOpen) {
      setInheritedTheme(readInheritedTheme(masterRef.current));
      if (typeof document !== "undefined") {
        const activeEl = document.activeElement;
        openerRef.current = activeEl instanceof HTMLElement ? activeEl : null;
        const shellEl = document.querySelector<HTMLElement>(".xy-shell-main");
        savedScrollRef.current = {
          windowY: typeof window !== "undefined" ? window.scrollY || 0 : 0,
          shellMainTop: shellEl?.scrollTop ?? 0,
          shellEl,
        };
      }
      if (!overlayRegisteredRef.current) {
        overlayRegisteredRef.current = true;
        acquireMobileStackOverlay();
      } else {
        setMobileStackRootDepth(1, false);
      }
    } else if (!mounted && overlayRegisteredRef.current) {
      releaseOverlaySlot();
      restoreFocusAndScroll();
    }
  }, [activeOpen, mounted, releaseOverlaySlot, restoreFocusAndScroll]);

  useEffect(() => () => releaseOverlaySlot(), [releaseOverlaySlot]);

  useEffect(() => {
    if (activeOpen && scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [activeOpen, detailKey]);

  useEffect(() => {
    if (!activeOpen) return;
    const timer = window.setTimeout(() => {
      const sheet = sheetRef.current;
      if (!sheet || sheet.contains(document.activeElement)) return;
      sheet.focus({ preventScroll: true });
    }, 36);
    return () => window.clearTimeout(timer);
  }, [activeOpen]);

  useMobileStackHistorySync({ open: activeOpen, enabled: syncHistory, onClose });

  useMobileStackMotion({
    mounted,
    active,
    reduced,
    sheetRef,
    scrimRef,
    onClose,
    onExitSettled: handleExitComplete,
  });

  const portalContent = mounted ? (
    <div
      className="xy-motion-drawer-root xy-mobile-stack-portal"
      data-theme={inheritedTheme}
      data-state={active ? "open" : "closing"}
      data-testid="xy-mobile-stack-portal"
    >
      <div ref={scrimRef} className="xy-mobile-stack-scrim" aria-hidden="true" />
      <div
        ref={sheetRef}
        className="xy-mobile-stack-sheet"
        role="region"
        aria-label={lastLabelRef.current}
        aria-hidden={!active || undefined}
        inert={!active ? true : undefined}
        data-testid={detailTestId}
        tabIndex={-1}
      >
        <div ref={scrollRef} className="xy-mobile-stack-scroll">
          <div
            className={`xy-mobile-stack-scope${detailScopeClassName ? ` ${detailScopeClassName}` : ""}`}
            data-theme={inheritedTheme}
          >
            <div
              className={`xy-mobile-stack-body${flushBody ? " xy-mobile-stack-body--flush" : ""}${detailBodyClassName ? ` ${detailBodyClassName}` : ""}`}
            >
              {activeOpen ? detail : lastDetailRef.current}
            </div>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div className="xy-mobile-stack-root" data-testid="xy-mobile-stack-drilldown">
      <div
        ref={masterRef}
        className="xy-mobile-stack-master"
        aria-hidden={activeOpen || undefined}
        inert={activeOpen ? true : undefined}
      >
        {master}
      </div>
      {renderMotionBodyPortal(portalContent)}
    </div>
  );
}
