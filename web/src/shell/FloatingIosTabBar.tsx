import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { m, useMotionValue, useSpring, useTransform } from "motion/react";
import { Search } from "lucide-react";
import { armSharedMorphOrigin } from "../design/sharedElementMorph";
import {
  IOS_DOCK_MORPH_SPRING,
  IOS_LIQUID_PILL_SPRING,
  REDUCED_MOTION,
  preferredScrollBehavior,
  toMotionSpring,
} from "../design/motion";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { haptic } from "../mobile/mobileHaptics";
import {
  DockTabButton,
  FALLBACK_STAGE_WIDTH,
  IOS_ROOT_TABS,
  clamp01,
  computeDockMetrics,
  readDockFoldForm,
  type DockFoldForm,
  type IosTabItem,
} from "./DockTabButton";
import { spatialModeForPage } from "./PrecisionTopRail";
import { scrollShellTo } from "./shellScroll";
import { useDockMinimizeScroll } from "./useDockMinimizeScroll";
import "./floating-ios-tabbar.css";

const MORPH_SPRING = toMotionSpring(IOS_DOCK_MORPH_SPRING);
const LENS_SPRING = toMotionSpring(IOS_LIQUID_PILL_SPRING);

export interface FloatingIosTabBarProps {
  page: string;
  onNavigate: (page: string) => void;
  onOpenSearch?: () => void;
}

/**
 * 移动端 iOS 27 悬浮液态玻璃胶囊底栏 + 独立圆形搜索球（< 1024px 根页显示）。
 * 单一连续物理弹簧驱动零重排液态融并：向下滚动顺滑收拢为单胶囊，上滑或轻点随时反向丝滑展开。
 */
export function FloatingIosTabBar({ page, onNavigate, onOpenSearch }: FloatingIosTabBarProps) {
  const activeMode = spatialModeForPage(page);
  const reducedMotion = useMediaQuery(REDUCED_MOTION);
  const { minimized, expandWithCooldown } = useDockMinimizeScroll(page);
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);
  const [foldForm, setFoldForm] = useState<DockFoldForm>(() => readDockFoldForm());
  const barRef = useRef<HTMLElement | null>(null);
  const scrubRef = useRef<{ startX: number; moved: boolean; lastIdx: number } | null>(null);
  const suppressClickRef = useRef(false);

  const visualActiveMode = scrubIndex !== null ? IOS_ROOT_TABS[scrubIndex]?.id ?? activeMode : activeMode;
  const visualActiveIndex = Math.max(
    0,
    IOS_ROOT_TABS.findIndex((t) => t.id === visualActiveMode),
  );
  const activeTab = IOS_ROOT_TABS[visualActiveIndex] ?? IOS_ROOT_TABS[0];

  const initialMetrics = computeDockMetrics(FALLBACK_STAGE_WIDTH, activeTab.label.length, foldForm);
  const stageWidthMV = useMotionValue(initialMetrics.safeStageW);
  const minWidthMV = useMotionValue(initialMetrics.minWidth);

  const morphTarget = useMotionValue(0);
  const morph = useSpring(morphTarget, MORPH_SPRING);
  const lensIdxTarget = useMotionValue(visualActiveIndex);
  const lensIdx = useSpring(lensIdxTarget, LENS_SPRING);

  useEffect(() => {
    const target = minimized ? 1 : 0;
    morphTarget.set(target);
    if (reducedMotion) morph.jump(target);
  }, [minimized, reducedMotion, morphTarget, morph]);

  useEffect(() => {
    lensIdxTarget.set(visualActiveIndex);
    if (reducedMotion) lensIdx.jump(visualActiveIndex);
  }, [visualActiveIndex, reducedMotion, lensIdxTarget, lensIdx]);

  useLayoutEffect(() => {
    const nextFold = readDockFoldForm();
    if (nextFold !== foldForm) setFoldForm(nextFold);
    const bar = barRef.current;
    const measuredW = bar?.getBoundingClientRect().width || FALLBACK_STAGE_WIDTH;
    const metrics = computeDockMetrics(measuredW, activeTab.label.length, nextFold);
    stageWidthMV.set(metrics.safeStageW);
    minWidthMV.set(metrics.minWidth);
  }, [activeTab.label.length, foldForm, stageWidthMV, minWidthMV]);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar || typeof ResizeObserver === "undefined") return;
    const syncStage = () => {
      const nextFold = readDockFoldForm();
      setFoldForm((prev) => (prev === nextFold ? prev : nextFold));
      const measuredW = bar.getBoundingClientRect().width || FALLBACK_STAGE_WIDTH;
      const metrics = computeDockMetrics(measuredW, activeTab.label.length, nextFold);
      stageWidthMV.set(metrics.safeStageW);
      minWidthMV.set(metrics.minWidth);
    };
    const ro = new ResizeObserver(syncStage);
    ro.observe(bar);
    return () => ro.disconnect();
  }, [activeTab.label.length, stageWidthMV, minWidthMV]);

  const { pad, fullHeight, minHeight } = computeDockMetrics(
    FALLBACK_STAGE_WIDTH,
    activeTab.label.length,
    foldForm,
  );
  const minShellY = (fullHeight - minHeight) / 2 + 2;

  // 外层空液态玻璃壳（0 子节点，保持 360° 完美圆角与菲涅尔细边，零兄弟重排）
  const shellWidth = useTransform([morph, stageWidthMV, minWidthMV], ([p, sw, mw]) => {
    const fullW = sw as number;
    const targetW = mw as number;
    return Math.max(48, fullW + (targetW - fullW) * (p as number));
  });
  const shellHeight = useTransform(morph, (p) => fullHeight + (minHeight - fullHeight) * p);
  const shellY = useTransform(morph, (p) => minShellY * p);

  // 内层液态选中透镜：展开态弹性滑槽，收拢前段与激活项同频左移并迅速融化进外层玻璃壳，消除双层叠影
  const lensX = useTransform([morph, lensIdx, stageWidthMV], ([p, idx, sw]) => {
    const prog = p as number;
    const c = clamp01(prog);
    const pull = prog <= 1 ? c + 0.36 * c * (1 - c) : prog;
    const slotW = Math.max(40, ((sw as number) - pad * 2) / IOS_ROOT_TABS.length);
    const expandedLeft = pad + (idx as number) * slotW;
    return expandedLeft + (4 - expandedLeft) * pull;
  });
  const lensY = useTransform(morph, (p) => {
    const mergedTop = minShellY + 4;
    return pad + (mergedTop - pad) * p;
  });
  const lensWidth = useTransform([morph, stageWidthMV, minWidthMV], ([p, sw, mw]) => {
    const slotW = Math.max(40, ((sw as number) - pad * 2) / IOS_ROOT_TABS.length);
    const c = clamp01(p as number);
    const bloom = 2.5 * Math.sin(Math.PI * Math.min(1, c / 0.52));
    return Math.max(36, slotW + ((mw as number) - 8 - slotW) * (p as number) + bloom);
  });
  const lensHeight = useTransform(morph, (p) => {
    const expandedH = fullHeight - pad * 2;
    const mergedH = minHeight - 8;
    return expandedH + (mergedH - expandedH) * p;
  });
  const lensOpacity = useTransform(morph, (p) => clamp01(1 - clamp01(p) / 0.34));

  // 右侧圆形搜索球：跟随同一物理弹簧轻柔微缩至 92% 并微沉 2px，与单胶囊重心完全同轴
  const searchScale = useTransform(morph, (p) => 1 - 0.08 * p);
  const searchY = useTransform(morph, (p) => 2 * p);

  const scrollToTop = useCallback(() => {
    const behavior = preferredScrollBehavior();
    scrollShellTo({ top: 0, behavior });
    window.scrollTo?.({ top: 0, behavior });
    const main = document.getElementById("xy-main");
    if (main && main.scrollTop > 0) main.scrollTo?.({ top: 0, behavior });
  }, []);

  const handleSelect = useCallback(
    (tab: IosTabItem) => {
      if (suppressClickRef.current) {
        suppressClickRef.current = false;
        return;
      }
      haptic("selection");
      if (minimized) {
        expandWithCooldown();
        if (activeMode === tab.id) return;
      }
      if (activeMode === tab.id) {
        scrollToTop();
        return;
      }
      onNavigate(tab.targetPage);
    },
    [activeMode, expandWithCooldown, minimized, onNavigate, scrollToTop],
  );

  const indexFromClientX = (clientX: number): number => {
    const bar = barRef.current;
    if (!bar) return 0;
    const rect = bar.getBoundingClientRect();
    const frac = Math.max(0, Math.min(0.999, (clientX - rect.left) / Math.max(1, rect.width)));
    return Math.floor(frac * IOS_ROOT_TABS.length);
  };

  const handleBarPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (minimized || e.button > 0) return;
    scrubRef.current = { startX: e.clientX, moved: false, lastIdx: indexFromClientX(e.clientX) };
  };

  const handleBarPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const s = scrubRef.current;
    if (!s || minimized) return;
    if (!s.moved && Math.abs(e.clientX - s.startX) < 8) return;
    if (!s.moved) {
      s.moved = true;
      barRef.current?.setPointerCapture?.(e.pointerId);
    }
    const idx = indexFromClientX(e.clientX);
    if (idx !== s.lastIdx) {
      s.lastIdx = idx;
      haptic("selection");
    }
    setScrubIndex(idx);
  };

  const handleBarPointerEnd = () => {
    const s = scrubRef.current;
    scrubRef.current = null;
    if (!s || !s.moved) {
      setScrubIndex(null);
      return;
    }
    suppressClickRef.current = true;
    const chosen = IOS_ROOT_TABS[s.lastIdx];
    setScrubIndex(null);
    if (chosen && chosen.id !== activeMode) {
      onNavigate(chosen.targetPage);
    } else if (chosen) {
      scrollToTop();
    }
  };

  return (
    <>
      <div className="xy-ios-edge-bottom" aria-hidden="true" />
      <div className={`xy-ios-dock-wrap${minimized ? " is-minimized" : ""}`}>
        <nav
          ref={barRef}
          className={`xy-ios-dock-bar${scrubIndex !== null ? " is-scrubbing" : ""}`}
          aria-label="主底部导航"
          data-testid="ios-floating-tabbar"
          onPointerDown={handleBarPointerDown}
          onPointerMove={handleBarPointerMove}
          onPointerUp={handleBarPointerEnd}
          onPointerCancel={handleBarPointerEnd}
        >
          <m.div
            className="xy-ios-dock-shell xy-ios-glass-pill"
            aria-hidden="true"
            style={{ width: shellWidth, height: shellHeight, y: shellY }}
          />
          <m.div
            className="xy-ios-dock-lens"
            aria-hidden="true"
            style={{
              x: lensX,
              y: lensY,
              width: lensWidth,
              height: lensHeight,
              opacity: lensOpacity,
            }}
          />
          {IOS_ROOT_TABS.map((tab, index) => (
            <DockTabButton
              key={tab.id}
              tab={tab}
              index={index}
              active={activeMode === tab.id}
              visualActive={visualActiveMode === tab.id}
              minimized={minimized}
              foldForm={foldForm}
              morph={morph}
              stageWidthMV={stageWidthMV}
              minWidthMV={minWidthMV}
              onSelect={handleSelect}
            />
          ))}
        </nav>

        <m.div className="xy-ios-dock-search-slot" style={{ scale: searchScale, y: searchY }}>
          <button
            type="button"
            className="xy-ios-dock-search xy-ios-glass-orb"
            aria-label="搜索典籍、技法与档案"
            data-testid="ios-floating-search"
            onClick={(event) => {
              haptic("selection");
              armSharedMorphOrigin(event.currentTarget, ".xy-cmd-dialog");
              if (onOpenSearch) onOpenSearch();
              else onNavigate("techniques");
            }}
          >
            <Search size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        </m.div>
      </div>
    </>
  );
}
