import React, { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { m } from "motion/react";
import { Maximize2, Minimize2, PanelLeftOpen, X } from "lucide-react";
import { MobileStackDrillDown } from "../components/motion/MobileStackDrillDown";
import { useInterruptiblePresence } from "../components/motion/useInterruptiblePresence";
import { Button } from "../components/ui/button";
import { IOS_SMOOTH_SPRING, REDUCED_MOTION, toMotionSpring } from "../design/motion";
import { consumeSharedElementZoom } from "../design/sharedElementMorph";
import { useFoldViewport } from "../hooks/useFoldViewport";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { triggerHaptic } from "../platform/tauriBridge";
import "./xuanshi-split-detail.css";

export interface XuanShiSplitHostContextValue {
  enabled: boolean;
  /** 实测 .xuanshi-stage 净宽；<= 0 时按窗口宽度估算（用于单测与首帧） */
  stageWidth: number;
  /** 进详情时是否会自动临时收起左侧 220px 分馆侧栏 */
  willAutoYieldSidebar: boolean;
  /** 当前左侧分馆侧栏是否正处于临时让位状态 */
  sidebarAutoYielded: boolean;
  onOpenSidebarOverlay?: () => void;
  onDetailActiveChange?: (active: boolean) => void;
}

const DEFAULT_SPLIT_CTX: XuanShiSplitHostContextValue = {
  enabled: false,
  stageWidth: 0,
  willAutoYieldSidebar: false,
  sidebarAutoYielded: false,
};

const XuanShiSplitContext = createContext<XuanShiSplitHostContextValue>(DEFAULT_SPLIT_CTX);
const SPLIT_TRANSITION = toMotionSpring(IOS_SMOOTH_SPRING);
const REDUCED_FADE = { duration: 0.14, ease: "easeOut" as const };

/** 双栏并排的最低舒适宽度：左侧列表 >= 236px + 间隙 16px + 右侧正文 >= 428px */
const MIN_COMFORTABLE_SPLIT_WIDTH = 680;
/** 触发「打开详情时临时让位分馆栏」的视口宽度阈值（覆盖双折/阔折/三折/窄中屏） */
const AUTO_YIELD_SIDEBAR_MAX_VIEWPORT = 1280;
const XUANSHI_SIDE_WIDTH = 220;

export function useXuanShiAdaptiveSidebar(
  stageRef: RefObject<HTMLDivElement | null>,
  compactNavigation: boolean,
  userSideCollapsed: boolean,
) {
  const fold = useFoldViewport();
  const [detailActive, setDetailActive] = useState(false);
  const [sideOverlayOpen, setSideOverlayOpen] = useState(false);
  const [stageWidth, setStageWidth] = useState(0);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const next = Math.round(el.clientWidth || 0);
      if (next > 0) setStageWidth((prev) => (Math.abs(prev - next) >= 2 ? next : prev));
    };
    measure();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [stageRef, compactNavigation]);

  const isAdaptiveFoldBand =
    !compactNavigation && (fold.width < AUTO_YIELD_SIDEBAR_MAX_VIEWPORT || fold.posture === "book");
  const autoYieldSidebar = isAdaptiveFoldBand && detailActive && !userSideCollapsed;
  const effectiveSideCollapsed = userSideCollapsed || autoYieldSidebar;
  const willAutoYieldSidebar = isAdaptiveFoldBand && !userSideCollapsed && !detailActive;

  useEffect(() => {
    if (!autoYieldSidebar) setSideOverlayOpen(false);
  }, [autoYieldSidebar]);

  const openSidebarOverlay = useCallback(() => {
    triggerHaptic();
    setSideOverlayOpen(true);
  }, []);

  const closeSidebarOverlay = useCallback(() => {
    setSideOverlayOpen(false);
  }, []);

  return {
    stageWidth,
    detailActive,
    setDetailActive,
    autoYieldSidebar,
    willAutoYieldSidebar,
    effectiveSideCollapsed,
    sideOverlayOpen,
    openSidebarOverlay,
    closeSidebarOverlay,
  };
}

export function XuanShiSplitProvider({
  enabled = true,
  stageWidth = 0,
  willAutoYieldSidebar = false,
  sidebarAutoYielded = false,
  onOpenSidebarOverlay,
  onDetailActiveChange,
  children,
}: {
  enabled?: boolean;
  stageWidth?: number;
  willAutoYieldSidebar?: boolean;
  sidebarAutoYielded?: boolean;
  onOpenSidebarOverlay?: () => void;
  onDetailActiveChange?: (active: boolean) => void;
  children: ReactNode;
}) {
  return (
    <XuanShiSplitContext.Provider
      value={{
        enabled,
        stageWidth,
        willAutoYieldSidebar,
        sidebarAutoYielded,
        onOpenSidebarOverlay,
        onDetailActiveChange,
      }}
    >
      {children}
    </XuanShiSplitContext.Provider>
  );
}

function useXuanShiSplitViewport(
  stageWidth: number,
  willAutoYieldSidebar: boolean,
): { splitCapable: boolean; splitOrientation: "side-by-side" | "tabletop" } {
  const fold = useFoldViewport();
  if (fold.posture === "tabletop") return { splitCapable: true, splitOrientation: "tabletop" };
  if (fold.posture === "book") return { splitCapable: true, splitOrientation: "side-by-side" };

  let effectiveStageWidth: number;
  if (stageWidth > 0) {
    effectiveStageWidth = stageWidth + (willAutoYieldSidebar ? XUANSHI_SIDE_WIDTH : 0);
  } else {
    // 无 ResizeObserver 或独立单测挂载时的精准估算
    const shellRailW = fold.navMode === "rail" ? 70 : fold.navMode === "sidebar" ? 220 : 0;
    const dockedSubSideW = fold.width >= AUTO_YIELD_SIDEBAR_MAX_VIEWPORT ? XUANSHI_SIDE_WIDTH : 0;
    effectiveStageWidth = Math.max(0, fold.width - shellRailW - dockedSubSideW - 24);
  }

  const sideBySide =
    effectiveStageWidth >= MIN_COMFORTABLE_SPLIT_WIDTH &&
    (!fold.shortViewport || effectiveStageWidth >= 700);
  return { splitCapable: sideBySide, splitOrientation: "side-by-side" };
}

function XuanShiPersistentSplit({
  hasDetail,
  master,
  detail,
  detailLabel,
  detailKey,
  onCloseDetail,
}: {
  hasDetail: boolean;
  master: ReactNode;
  detail: ReactNode;
  detailLabel: string;
  detailKey?: string | number | null;
  onCloseDetail?: () => void;
}) {
  const host = useContext(XuanShiSplitContext);
  const { splitCapable, splitOrientation } = useXuanShiSplitViewport(
    host.stageWidth,
    host.willAutoYieldSidebar,
  );
  const reduced = useMediaQuery(REDUCED_MOTION);
  const [detailExpanded, setDetailExpanded] = useState(false);

  useEffect(() => {
    host.onDetailActiveChange?.(hasDetail);
    return () => {
      if (hasDetail) host.onDetailActiveChange?.(false);
    };
  }, [hasDetail, host.onDetailActiveChange]);

  useEffect(() => {
    if (!hasDetail || !splitCapable) setDetailExpanded(false);
  }, [hasDetail, splitCapable]);

  useEffect(() => {
    if (!detailExpanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setDetailExpanded(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [detailExpanded]);

  const { mounted: detailMounted, active: detailActive, onExitSettled } = useInterruptiblePresence(
    splitCapable && hasDetail,
    { reduced, fallbackMs: 420 },
  );
  const lastDetailRef = useRef<ReactNode>(detail);
  const splitDetailRef = useRef<HTMLDivElement | null>(null);
  if (hasDetail && detail != null) {
    lastDetailRef.current = detail;
  }

  useEffect(() => {
    if (!splitCapable || !detailMounted || !detailActive) return;
    let anim: Animation | null = null;
    const rafId = window.requestAnimationFrame(() => {
      anim = consumeSharedElementZoom(splitDetailRef.current, ".xy-xs-split-detail", 280);
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      anim?.cancel();
    };
  }, [splitCapable, detailMounted, detailActive, detailKey]);

  if (!splitCapable) {
    return (
      <MobileStackDrillDown
        open={hasDetail}
        detailKey={detailKey}
        detailLabel={detailLabel}
        onClose={onCloseDetail}
        detailScopeClassName="xuanshi-root xuanshi-app is-embedded"
        detailBodyClassName="xuanshi-stage-inner"
        master={master}
        detail={detail}
      />
    );
  }

  const isTabletop = splitOrientation === "tabletop";
  const showDetailToolbar = hasDetail && !isTabletop;
  const renderedDetail = hasDetail ? detail : lastDetailRef.current;

  return (
    <div
      className={
        hasDetail
          ? `xy-xs-split-layout is-${splitOrientation}${detailExpanded ? " is-detail-expanded" : ""}`
          : "xy-xs-split-single"
      }
      data-testid={hasDetail ? "xuanshi-master-detail-split" : undefined}
      data-split-orientation={hasDetail ? splitOrientation : undefined}
      data-detail-expanded={hasDetail && detailExpanded ? "true" : undefined}
    >
      <div
        className={hasDetail ? "xy-xs-split-master" : "xy-xs-split-master-full"}
        role={hasDetail ? "region" : undefined}
        aria-label={hasDetail ? "目录列表" : undefined}
        aria-hidden={hasDetail && detailExpanded ? true : undefined}
      >
        {master}
      </div>
      {detailMounted && (
        <m.div
          ref={splitDetailRef}
          key="xs-split-detail"
          layout={reduced ? false : "position"}
          className="xy-xs-split-detail"
          role="region"
          aria-label={detailLabel}
          aria-hidden={!detailActive || undefined}
          inert={!detailActive ? true : undefined}
          style={!detailActive ? { pointerEvents: "none" } : undefined}
          initial={
            reduced
              ? { opacity: 0 }
              : isTabletop
                ? { opacity: 0, y: -14 }
                : { opacity: 0, x: 24 }
          }
          animate={
            detailActive
              ? reduced
                ? { opacity: 1 }
                : { opacity: 1, x: 0, y: 0 }
              : reduced
                ? { opacity: 0 }
                : isTabletop
                  ? { opacity: 0, y: -10 }
                  : { opacity: 0, x: 18 }
          }
          transition={reduced ? REDUCED_FADE : SPLIT_TRANSITION}
          onAnimationComplete={() => {
            if (!detailActive) onExitSettled();
          }}
        >
          {showDetailToolbar && (
            <div className="xy-xs-split-detail-toolbar" data-testid="xuanshi-detail-toolbar">
              <div className="xy-xs-split-detail-toolbar-left">
                {host.sidebarAutoYielded && host.onOpenSidebarOverlay && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    motionPreset="press"
                    className="xy-xs-split-toolbar-pill"
                    aria-label="浮层展开分馆目录"
                    data-testid="xuanshi-detail-sidebar-overlay-btn"
                    onClick={host.onOpenSidebarOverlay}
                  >
                    <PanelLeftOpen className="size-3.5 text-xy-accent" aria-hidden="true" />
                    <span>分馆</span>
                  </Button>
                )}
                <span className="xy-xs-split-detail-label">{detailLabel}</span>
              </div>
              <div className="xy-xs-split-detail-toolbar-right">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  motionPreset="press"
                  className={`xy-xs-split-toolbar-pill${detailExpanded ? " is-active" : ""}`}
                  aria-pressed={detailExpanded}
                  aria-label={detailExpanded ? "还原双栏对照" : "展开全屏阅读"}
                  data-testid="xuanshi-detail-expand-toggle"
                  onClick={() => {
                    triggerHaptic();
                    setDetailExpanded((v) => !v);
                  }}
                >
                  {detailExpanded ? (
                    <>
                      <Minimize2 className="size-3.5" aria-hidden="true" />
                      <span>双栏对照</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="size-3.5" aria-hidden="true" />
                      <span>展开全屏</span>
                    </>
                  )}
                </Button>
                {onCloseDetail && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    motionPreset="press"
                    className="xy-xs-split-toolbar-close"
                    aria-label="关闭详情"
                    onClick={() => {
                      triggerHaptic();
                      setDetailExpanded(false);
                      onCloseDetail();
                    }}
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </Button>
                )}
              </div>
            </div>
          )}
          <div className={detailExpanded ? "xy-xs-split-detail-body is-expanded" : "xy-xs-split-detail-body"}>
            {renderedDetail}
          </div>
        </m.div>
      )}
    </div>
  );
}

export interface XuanShiMasterDetailSplitProps {
  hasDetail: boolean;
  master: ReactNode;
  detail: ReactNode;
  detailLabel?: string;
  detailKey?: string | number | null;
  onCloseDetail?: () => void;
}

/**
 * 通用 iOS / iPadOS / 鸿蒙平行视界 Master-Detail 容器：
 * - 手机竖屏与可用舞台不足双栏舒适宽的窄折叠屏：iOS 26/27 Z 轴纵深推入全屏卡片，主列表常驻保留滚动位；
 * - 折叠屏横屏 / 书本态 / 悬停态 / 三折叠 / 大屏：主列表常驻，右侧详情弹簧滑入，并支持一键全屏展卷。
 */
export function XuanShiMasterDetailSplit({
  hasDetail,
  master,
  detail,
  detailLabel = "详情研读",
  detailKey,
  onCloseDetail,
}: XuanShiMasterDetailSplitProps) {
  const host = useContext(XuanShiSplitContext);
  if (!host.enabled) return <>{hasDetail ? detail : master}</>;
  return (
    <XuanShiPersistentSplit
      hasDetail={hasDetail}
      master={master}
      detail={detail}
      detailLabel={detailLabel}
      detailKey={detailKey}
      onCloseDetail={onCloseDetail}
    />
  );
}
