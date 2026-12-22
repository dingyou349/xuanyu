import React, { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, animate, m, useIsPresent, useMotionValue } from "motion/react";
import {
  IOS_LIQUID_PILL_SPRING,
  IOS_SHEET_SPRING,
  IOS_SMOOTH_SPRING,
  IOS_SNAPPY_SPRING,
  REDUCED_MOTION,
  STUDY_CONTENT_EASE,
  toMotionSpring,
} from "../../design/motion";
import { useBodyScrollLock } from "../../hooks/useBodyScrollLock";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { MotionSideDrawerSurface, type MotionSideDrawerProps } from "./MotionSideDrawer";
import { useInterruptiblePresence } from "./useInterruptiblePresence";
import "./motion-primitives.css";

export type { MotionSideDrawerProps } from "./MotionSideDrawer";

const DRAWER_TRANSITION = toMotionSpring(IOS_SHEET_SPRING);
const PANEL_TRANSITION = toMotionSpring(IOS_SMOOTH_SPRING);
const SWAP_SMOOTH_SPRING = toMotionSpring(IOS_SMOOTH_SPRING);
const SWAP_SNAPPY_SPRING = toMotionSpring(IOS_SNAPPY_SPRING);
const PILL_TRANSITION = toMotionSpring(IOS_LIQUID_PILL_SPRING);
const REDUCED_FADE = { duration: 0.14, ease: "easeOut" as const };

/** 复用统一的 body Portal 出口，供抽屉与移动端纵深推入层共享。 */
export function renderMotionBodyPortal(node: ReactNode) {
  if (typeof document === "undefined") return node;
  return createPortal(node, document.body);
}

/** 苹果书房可打断全高侧滑抽屉（解析弹簧 + 原生 WAAPI + 双向半途抓回）。 */
export function MotionSideDrawer(props: MotionSideDrawerProps) {
  return <MotionSideDrawerSurface {...props} renderPortal={renderMotionBodyPortal} />;
}

export interface MotionDockedRailProps {
  open: boolean;
  width: number;
  side: "left" | "right";
  children: ReactNode;
}

/**
 * 桌面端定宽侧栏可打断平滑收放（退场期保活，快速连点随时带速度半途折返，严格不挤压内部文字）。
 */
export function MotionDockedRail({ open, width, side, children }: MotionDockedRailProps) {
  const reduced = useMediaQuery(REDUCED_MOTION);
  const { mounted, active, onExitSettled } = useInterruptiblePresence(open, { reduced, fallbackMs: 420 });
  const slideOffset = side === "left" ? -16 : 16;

  if (!mounted) return null;

  return (
    <m.div
      className="xy-motion-rail-clip"
      aria-hidden={!active || undefined}
      inert={!active ? true : undefined}
      initial={reduced ? { opacity: 0, width } : { width: 0, opacity: 0 }}
      animate={active ? { width, opacity: 1 } : reduced ? { opacity: 0, width } : { width: 0, opacity: 0 }}
      transition={reduced ? REDUCED_FADE : PANEL_TRANSITION}
      onAnimationComplete={() => { if (!active) onExitSettled(); }}
    >
      <m.div
        className="xy-motion-rail-inner"
        style={{ width }}
        initial={reduced ? false : { x: slideOffset }}
        animate={{ x: active || reduced ? 0 : slideOffset }}
        transition={reduced ? REDUCED_FADE : PANEL_TRANSITION}
      >
        {children}
      </m.div>
    </m.div>
  );
}

export interface MotionOverlaySheetProps {
  open: boolean;
  ariaLabel: string;
  testId?: string;
  className?: string;
  onClose?: () => void;
  children: ReactNode;
}

/**
 * 移动端全屏搜索 / 沉浸浮层的可打断双向弹簧进出场容器（退场保活，快开快关无缝折返）。
 */
export function MotionOverlaySheet({
  open,
  ariaLabel,
  testId,
  className = "",
  onClose,
  children,
}: MotionOverlaySheetProps) {
  const reduced = useMediaQuery(REDUCED_MOTION);
  const { mounted, active, onExitSettled } = useInterruptiblePresence(open, { reduced, fallbackMs: 440 });
  useBodyScrollLock(open);

  useEffect(() => {
    if (!open || !onClose) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!mounted) return null;

  return (
    <m.div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      data-testid={testId}
      className={className}
      style={!active ? { pointerEvents: "none" } : undefined}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 20 }}
      animate={active ? (reduced ? { opacity: 1 } : { opacity: 1, y: 0 }) : (reduced ? { opacity: 0 } : { opacity: 0, y: 16 })}
      transition={reduced ? REDUCED_FADE : DRAWER_TRANSITION}
      onAnimationComplete={() => { if (!active) onExitSettled(); }}
    >
      {children}
    </m.div>
  );
}

export interface MotionCollapseProps {
  open: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * 临界阻尼可打断高度展开/折叠容器：退场收拢中途再次点开直接从当前高度与速度平滑反转弹开。
 */
export function MotionCollapse({ open, className = "", children }: MotionCollapseProps) {
  const reduced = useMediaQuery(REDUCED_MOTION);
  const { mounted, active, onExitSettled } = useInterruptiblePresence(open, { reduced, fallbackMs: 420 });

  if (!mounted) return null;

  return (
    <m.div
      className={`xy-motion-collapse-clip${className ? ` ${className}` : ""}`}
      aria-hidden={!active || undefined}
      inert={!active ? true : undefined}
      initial={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
      animate={active ? (reduced ? { opacity: 1 } : { height: "auto", opacity: 1 }) : (reduced ? { opacity: 0 } : { height: 0, opacity: 0 })}
      transition={reduced ? REDUCED_FADE : { height: PANEL_TRANSITION, opacity: { duration: 0.2, ease: STUDY_CONTENT_EASE } }}
      onAnimationComplete={() => { if (!active) onExitSettled(); }}
    >
      {children}
    </m.div>
  );
}

export interface MotionContentSwapProps {
  contentKey: string | number;
  className?: string;
  offsetY?: number;
  children: ReactNode;
}

/**
 * 频道、页签与章节切换时的可打断柔和追焦过渡（连续切页不卸载容器，保留平滑速度回正）。
 */
export function MotionContentSwap({
  contentKey,
  className = "",
  offsetY = 6,
  children,
}: MotionContentSwapProps) {
  const reduced = useMediaQuery(REDUCED_MOTION);
  const prevKeyRef = useRef(contentKey);
  const y = useMotionValue(0);
  const opacity = useMotionValue(1);

  useLayoutEffect(() => {
    if (prevKeyRef.current === contentKey) return;
    prevKeyRef.current = contentKey;
    if (reduced) {
      y.jump(0);
      opacity.jump(0.92);
      animate(opacity, 1, { duration: 0.1, ease: "easeOut" });
      return;
    }
    // 叠加温和脉冲偏移而非强制清零，连续快切时视觉连贯不闪白
    const nextY = Math.min(offsetY * 1.4, Math.max(2, y.get() * 0.35 + offsetY));
    y.set(nextY);
    opacity.set(Math.max(0.55, opacity.get() * 0.72));
    animate(y, 0, SWAP_SNAPPY_SPRING);
    animate(opacity, 1, { duration: 0.2, ease: STUDY_CONTENT_EASE });
  }, [contentKey, offsetY, reduced, y, opacity]);

  return (
    <m.div className={className || undefined} style={{ y, opacity }}>
      {children}
    </m.div>
  );
}

export interface MotionDirectionalSwapProps {
  contentKey: string | number;
  /** 1 = 前进/向右（新内容自右轻滑入），-1 = 后退/向左（新内容自左轻滑入），0 = 原地柔和溶隐。 */
  direction?: -1 | 0 | 1;
  distance?: number;
  /** smooth = Apple 页面级温润平滑阻尼（大面积列表），snappy = 轻快紧凑交叉过渡（子轨与摘要）。 */
  feel?: "smooth" | "snappy";
  /** 为卡片圆角与轻投影预留左右过渡缓冲区，避免横滑时贴边硬裁切。 */
  bleed?: boolean;
  /** 单层模式：常驻容器连续弹簧重定位，连切朝代/分类/门派不闪白、零多余合成层。 */
  singleLayer?: boolean;
  className?: string;
  paneClassName?: string;
  children: ReactNode;
}

function SingleLayerInterruptibleSwap({
  contentKey,
  direction,
  distance,
  feel,
  reduced,
  stageCls,
  paneClassName,
  children,
}: {
  contentKey: string | number;
  direction: -1 | 0 | 1;
  distance: number;
  feel: "smooth" | "snappy";
  reduced: boolean;
  stageCls: string;
  paneClassName: string;
  children: ReactNode;
}) {
  const prevKeyRef = useRef(contentKey);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const opacity = useMotionValue(1);

  useLayoutEffect(() => {
    if (prevKeyRef.current === contentKey) return;
    prevKeyRef.current = contentKey;
    const isSmooth = feel === "smooth";
    const spring = isSmooth ? SWAP_SMOOTH_SPRING : SWAP_SNAPPY_SPRING;

    if (reduced) {
      x.jump(0);
      y.jump(0);
      opacity.jump(0.92);
      animate(opacity, 1, REDUCED_FADE);
      return;
    }

    if (direction === 0) {
      x.set(x.get() * 0.25);
      y.set(distance === 0 ? 0 : Math.min(8, y.get() * 0.3 + 4));
      opacity.set(Math.max(0.52, opacity.get() * 0.68));
    } else {
      // 保留当前偏移与速度的阻尼叠加：同向连切轻度延续，反向连切自然抵消拐弯
      const clampedX = Math.max(-distance * 1.35, Math.min(distance * 1.35, x.get() * 0.35 + direction * distance));
      x.set(clampedX);
      y.set(0);
      opacity.set(Math.max(0.46, opacity.get() * 0.62));
    }

    animate(x, 0, spring);
    animate(y, 0, spring);
    animate(opacity, 1, { duration: isSmooth ? 0.22 : 0.16, ease: STUDY_CONTENT_EASE });
  }, [contentKey, direction, distance, feel, reduced, x, y, opacity]);

  return (
    <div className={stageCls}>
      <m.div
        className={`xy-motion-dir-pane${paneClassName ? ` ${paneClassName}` : ""}`}
        style={{ x, y, opacity }}
      >
        {children}
      </m.div>
    </div>
  );
}

function DirectionalSwapPane({
  ref,
  direction,
  distance,
  feel,
  reduced,
  className,
  children,
}: {
  ref?: React.Ref<HTMLDivElement>;
  direction: -1 | 0 | 1;
  distance: number;
  feel: "smooth" | "snappy";
  reduced: boolean;
  className?: string;
  children: ReactNode;
}) {
  const isPresent = useIsPresent();
  const isSmooth = feel === "smooth";
  const spring = isSmooth ? SWAP_SMOOTH_SPRING : SWAP_SNAPPY_SPRING;
  const enterOpacityDuration = isSmooth ? 0.24 : 0.17;
  const exitDuration = isSmooth ? 0.2 : 0.14;
  const exitDistance = Math.round(distance * (isSmooth ? 0.56 : 0.65));

  return (
    <m.div
      ref={ref}
      custom={direction}
      aria-hidden={!isPresent || undefined}
      inert={!isPresent ? true : undefined}
      className={`xy-motion-dir-pane${!isPresent ? " is-exiting" : ""}${className ? ` ${className}` : ""}`}
      variants={{
        enter: (dir: number) =>
          reduced || (dir === 0 && distance === 0)
            ? { opacity: 0 }
            : dir === 0
              ? { opacity: 0, y: isSmooth ? 5 : 2 }
              : { opacity: 0, x: dir * distance },
        center: {
          opacity: 1,
          x: 0,
          y: 0,
          transition: reduced
            ? REDUCED_FADE
            : { x: spring, y: spring, opacity: { duration: enterOpacityDuration, ease: STUDY_CONTENT_EASE } },
        },
        exit: (dir: number) =>
          reduced
            ? { opacity: 0, transition: { duration: 0.1 } }
            : dir === 0 && distance === 0
              ? { opacity: 0, transition: { duration: exitDuration, ease: STUDY_CONTENT_EASE } }
              : dir === 0
                ? { opacity: 0, y: isSmooth ? -4 : -2, transition: { duration: exitDuration, ease: STUDY_CONTENT_EASE } }
                : {
                    opacity: 0,
                    x: -dir * exitDistance,
                    transition: { duration: exitDuration, ease: STUDY_CONTENT_EASE },
                  },
      }}
      initial="enter"
      animate="center"
      exit="exit"
    >
      {children}
    </m.div>
  );
}

/** iOS 27 方向感知内容交叉过渡容器（默认双层纯 CSS 退场叠层；singleLayer 采用可打断单层连续弹簧重定位）。 */
export function MotionDirectionalSwap({
  contentKey,
  direction = 0,
  distance = 30,
  feel = "smooth",
  bleed = false,
  singleLayer = false,
  className = "",
  paneClassName = "",
  children,
}: MotionDirectionalSwapProps) {
  const reduced = useMediaQuery(REDUCED_MOTION);
  const stageCls = `xy-motion-dir-stage${bleed ? " is-bleed" : ""}${className ? ` ${className}` : ""}`;
  if (singleLayer) {
    return (
      <SingleLayerInterruptibleSwap
        contentKey={contentKey}
        direction={direction}
        distance={distance}
        feel={feel}
        reduced={reduced}
        stageCls={stageCls}
        paneClassName={paneClassName}
      >
        {children}
      </SingleLayerInterruptibleSwap>
    );
  }
  return (
    <div className={stageCls}>
      <AnimatePresence mode="sync" initial={false} custom={direction}>
        <DirectionalSwapPane key={contentKey} direction={direction} distance={distance} feel={feel} reduced={reduced} className={paneClassName}>
          {children}
        </DirectionalSwapPane>
      </AnimatePresence>
    </div>
  );
}

export interface MotionSharedPillProps {
  layoutId: string;
  layoutDependency?: unknown;
  variant?: "surface" | "nav" | "dock" | "tab";
  className?: string;
}

const SHARED_PILL_VARIANT_CLS: Record<NonNullable<MotionSharedPillProps["variant"]>, string> = {
  dock: "xy-motion-pill-dock",
  tab: "xy-motion-pill-tab",
  nav: "xy-motion-pill-layer xy-motion-pill-nav",
  surface: "xy-motion-pill-layer xy-motion-pill-surface",
};

/** 共享元素物理滑块（layoutId）：让导航、底栏、子标签与工作台页签选中态丝滑跟随。 */
export function MotionSharedPill({ layoutId, layoutDependency, variant = "surface", className = "" }: MotionSharedPillProps) {
  return (
    <m.span
      layoutId={layoutId}
      layoutDependency={layoutDependency}
      aria-hidden="true"
      className={`${SHARED_PILL_VARIANT_CLS[variant]}${className ? ` ${className}` : ""}`}
      transition={PILL_TRANSITION}
    />
  );
}
