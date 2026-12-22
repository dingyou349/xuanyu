import { useLayoutEffect } from "react";
import { m, useMotionValue, useTransform, type MotionValue } from "motion/react";
import { BookOpen, Compass, MessageCircle, ScrollText } from "lucide-react";
import { prefetchRouteChunk } from "../routes/routePrefetch";
import type { SpatialMode } from "./PrecisionTopRail";

export interface IosTabItem {
  id: SpatialMode;
  label: string;
  targetPage: string;
  icon: typeof MessageCircle;
}

export type DockFoldForm = "default" | "cover-square" | "compact-landscape";

export const IOS_ROOT_TABS: readonly IosTabItem[] = [
  { id: "home", label: "问策", targetPage: "home", icon: MessageCircle },
  { id: "chart", label: "排盘", targetPage: "techniques", icon: Compass },
  { id: "dianji", label: "典籍", targetPage: "dianji", icon: BookOpen },
  { id: "xuanshi", label: "玄学史", targetPage: "xuanshi", icon: ScrollText },
];

export const FALLBACK_STAGE_WIDTH = 294;

export function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function readDockFoldForm(): DockFoldForm {
  if (typeof document === "undefined") return "default";
  const form = document.documentElement.dataset.foldForm;
  if (form === "cover-square" || form === "compact-landscape") return form;
  return "default";
}

export function computeDockMetrics(stageWidth: number, labelLength: number, foldForm: DockFoldForm) {
  const safeStageW = Math.max(180, stageWidth);
  const pad = foldForm === "cover-square" ? 3 : 5;
  const fullHeight = foldForm === "compact-landscape" ? 44 : foldForm === "cover-square" ? 48 : 60;
  const minHeight = foldForm === "compact-landscape" ? 42 : foldForm === "cover-square" ? 46 : 54;
  const minWidth =
    foldForm === "cover-square"
      ? 52
      : foldForm === "compact-landscape"
        ? labelLength >= 3
          ? 116
          : 104
        : labelLength >= 3
          ? 126
          : 114;
  const slotWidth = Math.max(40, (safeStageW - pad * 2) / IOS_ROOT_TABS.length);
  return { safeStageW, pad, fullHeight, minHeight, minWidth, slotWidth };
}

export interface DockTabButtonProps {
  tab: IosTabItem;
  index: number;
  active: boolean;
  visualActive: boolean;
  minimized: boolean;
  foldForm: DockFoldForm;
  morph: MotionValue<number>;
  stageWidthMV: MotionValue<number>;
  minWidthMV: MotionValue<number>;
  onSelect: (tab: IosTabItem) => void;
}

/**
 * 单个悬浮液态底栏标签按钮：
 * 绝对定位槽位 + 图标/文字独立 GPU 轨迹，彻底消除 flex-direction 跳变与文字挤压截断。
 */
export function DockTabButton({
  tab,
  index,
  active,
  visualActive,
  minimized,
  foldForm,
  morph,
  stageWidthMV,
  minWidthMV,
  onSelect,
}: DockTabButtonProps) {
  const TabIcon = tab.icon;
  const isCompactLandscape = foldForm === "compact-landscape";
  const isCoverSquare = foldForm === "cover-square";
  const pad = isCoverSquare ? 3 : 5;
  const fullHeight = isCompactLandscape ? 44 : isCoverSquare ? 48 : 60;
  const minHeight = isCompactLandscape ? 42 : isCoverSquare ? 46 : 54;
  const fullBtnHeight = fullHeight - pad * 2;
  const minBtnHeight = minHeight - 4;
  const minTopY = (fullHeight - minHeight) / 2 + 2 + 2;

  const isThreeChars = tab.label.length >= 3;
  // 展开态原生字号 13px，通过 scale(0.846) 呈现高清 11px；最小化态舒展至 1.0（满血 13px）
  const iconRowX = isCoverSquare ? 0 : isThreeChars ? -22.5 : -16;
  const labelRowX = isCompactLandscape ? 12.5 : 13.5;

  const activeFlagMV = useMotionValue(visualActive ? 1 : 0);
  useLayoutEffect(() => {
    activeFlagMV.set(visualActive ? 1 : 0);
  }, [visualActive, activeFlagMV]);

  const btnX = useTransform([morph, stageWidthMV, activeFlagMV], ([p, sw, act]) => {
    const prog = p as number;
    const slotW = Math.max(40, ((sw as number) - pad * 2) / IOS_ROOT_TABS.length);
    const baseLeft = pad + index * slotW;
    if ((act as number) > 0.5) {
      const c = clamp01(prog);
      // 温和前置加速：既锁定收缩中玻璃胶囊的视觉中心，又让非激活邻项在被飞越前彻底清场
      const pull = prog <= 1 ? c + 0.36 * c * (1 - c) : prog;
      return baseLeft * (1 - pull);
    }
    const fadeWindow = Math.max(0.12, 0.18 - index * 0.02);
    const t = clamp01(prog / fadeWindow);
    return baseLeft - 6 * t;
  });

  const btnY = useTransform([morph, activeFlagMV], ([p, act]) => {
    if ((act as number) <= 0.5) return pad;
    return pad + (minTopY - pad) * (p as number);
  });

  const btnWidth = useTransform([morph, stageWidthMV, minWidthMV, activeFlagMV], ([p, sw, mw, act]) => {
    const slotW = Math.max(40, ((sw as number) - pad * 2) / IOS_ROOT_TABS.length);
    if ((act as number) <= 0.5) return slotW;
    return Math.max(44, slotW + ((mw as number) - slotW) * (p as number));
  });

  const btnHeight = useTransform([morph, activeFlagMV], ([p, act]) => {
    if ((act as number) <= 0.5) return fullBtnHeight;
    return fullBtnHeight + (minBtnHeight - fullBtnHeight) * (p as number);
  });

  // 非激活项在起势前 12%~18% 即干脆溶散，比激活项飞越邻槽更早清场，彻底消除中段串影叠压；展开时在尾段舞台铺满后轻盈浮现
  const fadeEnd = Math.max(0.12, 0.18 - index * 0.02);
  const btnOpacity = useTransform([morph, activeFlagMV], ([p, act]) => {
    if ((act as number) > 0.5) return 1;
    const remain = clamp01(1 - clamp01(p as number) / fadeEnd);
    return Math.pow(remain, 1.35);
  });

  const btnScale = useTransform([morph, activeFlagMV], ([p, act]) => {
    if ((act as number) > 0.5) return 1;
    return 1 - 0.16 * clamp01((p as number) / fadeEnd);
  });

  // 图标独立轨迹：展开态居上 (0, -7.5)，沿平滑椭圆弧率先横向让位再落回水平中轴，全程绝不与文字边角碰擦
  const iconX = useTransform([morph, activeFlagMV], ([p, act]) => {
    if (isCoverSquare) return 0;
    if (isCompactLandscape) return iconRowX * 0.88;
    if ((act as number) <= 0.5) return 0;
    const prog = p as number;
    if (prog <= 0) return 0;
    const xEase = prog <= 1 ? 1 - Math.pow(1 - prog, 2.6) : 1 + (prog - 1) * 0.35;
    return iconRowX * xEase;
  });

  const iconY = useTransform([morph, activeFlagMV], ([p, act]) => {
    if (isCoverSquare || isCompactLandscape) return 0;
    if ((act as number) <= 0.5) return -7.5;
    const prog = p as number;
    if (prog >= 1) return 0;
    const yEase = prog >= 0 ? Math.pow(1 - prog * prog, 1.35) : 1 - prog * 0.2;
    return -7.5 * yEase;
  });

  const iconScale = useTransform([morph, activeFlagMV], ([p, act]) => {
    if (isCoverSquare || isCompactLandscape) return 0.94;
    if ((act as number) <= 0.5) return 1;
    return 1 - 0.04 * clamp01(p as number);
  });

  // 标签独立轨迹：展开态居下 (0, +11.5, scale 0.846)，与图标沿对称椭圆弧错位归中，全程零重叠
  const labelX = useTransform([morph, activeFlagMV], ([p, act]) => {
    if (isCoverSquare) return 0;
    if (isCompactLandscape) return labelRowX;
    if ((act as number) <= 0.5) return 0;
    const prog = p as number;
    if (prog <= 0) return 0;
    const xEase = prog <= 1 ? 1 - Math.pow(1 - prog, 2.6) : 1 + (prog - 1) * 0.35;
    return labelRowX * xEase;
  });

  const labelY = useTransform([morph, activeFlagMV], ([p, act]) => {
    if (isCoverSquare || isCompactLandscape) return 0;
    if ((act as number) <= 0.5) return 11.5;
    const prog = p as number;
    if (prog >= 1) return 0;
    const yEase = prog >= 0 ? Math.pow(1 - prog * prog, 1.35) : 1 - prog * 0.2;
    return 11.5 * yEase;
  });

  const labelScale = useTransform([morph, activeFlagMV], ([p, act]) => {
    if (isCompactLandscape) return 0.92;
    if ((act as number) <= 0.5) return 0.846;
    return 0.846 + 0.154 * clamp01(p as number);
  });

  const hiddenWhenMinimized = minimized && !visualActive;

  return (
    <m.button
      type="button"
      className={`xy-ios-dock-tab${visualActive ? " is-active" : ""}`}
      aria-current={active ? "page" : undefined}
      aria-label={tab.label}
      aria-expanded={visualActive ? !minimized : undefined}
      aria-hidden={hiddenWhenMinimized || undefined}
      tabIndex={hiddenWhenMinimized ? -1 : 0}
      style={{
        x: btnX,
        y: btnY,
        width: btnWidth,
        height: btnHeight,
        opacity: btnOpacity,
        scale: btnScale,
      }}
      onPointerEnter={() => prefetchRouteChunk(tab.targetPage)}
      onClick={() => onSelect(tab)}
    >
      <m.span className="xy-ios-dock-icon-layer" style={{ x: iconX, y: iconY, scale: iconScale }}>
        <TabIcon
          className="xy-ios-dock-icon"
          size={21}
          strokeWidth={visualActive ? 2.15 : 1.75}
          aria-hidden="true"
        />
      </m.span>
      {!isCoverSquare && (
        <span className="xy-ios-dock-label-anchor">
          <m.span className="xy-ios-dock-label" style={{ x: labelX, y: labelY, scale: labelScale }}>
            {tab.label}
          </m.span>
        </span>
      )}
    </m.button>
  );
}
