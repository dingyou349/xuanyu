import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/design/cn";
import { Icon } from "@/design/icons";

export type CanvasFloatCorner = "bottom-right" | "bottom-left" | "top-right" | "top-left";

export interface CanvasFloatControlsProps {
  /** Whether the canvas viewport is zoomed past 1x (reveals the `回正` recenter capsule). */
  zoomed?: boolean;
  /** Current zoom scale (e.g. 1.5 renders `150% · 回正` inside the reset capsule). */
  scale?: number;
  /** Reset zoom & pan back to 1x center. */
  onResetZoom?: () => void;
  /** Jump chart time to now (`此刻`). */
  onNow?: () => void;
  nowLabel?: string;
  /** Open contextual QuickAskSheet (`✦ 问此盘`). */
  onQuickAsk?: () => void;
  quickAskLabel?: string;
  /** Placement corner on the graphical canvas stage. */
  corner?: CanvasFloatCorner;
  /** Lift bottom-corner controls above the persistent map-sheet Peek bar on phones. */
  aboveSheet?: boolean;
  /** Optional custom buttons rendered inside the same glass capsule group. */
  children?: ReactNode;
  className?: string;
  ariaLabel?: string;
}

const CORNER_CLASS: Record<CanvasFloatCorner, string> = {
  "bottom-right": "right-3 bottom-3",
  "bottom-left": "left-3 bottom-3",
  "top-right": "right-3 top-3",
  "top-left": "left-3 top-3",
};

/**
 * Reusable canvas-corner floating controls capsule (`[data-canvas-glass]`).
 * Complies with DESIGN.md Rule 4 (glass allowed exclusively over live canvas corners)
 * and guarantees >= 44px touch targets with 999px capsule radii.
 */
export function CanvasFloatControls({
  zoomed = false,
  scale,
  onResetZoom,
  onNow,
  nowLabel = "此刻",
  onQuickAsk,
  quickAskLabel = "问此盘",
  corner = "bottom-right",
  aboveSheet = false,
  children,
  className,
  ariaLabel = "画布快捷控制",
}: CanvasFloatControlsProps) {
  const showReset = Boolean(zoomed && onResetZoom);
  if (!showReset && !onNow && !onQuickAsk && !children) return null;
  const scalePercent = typeof scale === "number" && Number.isFinite(scale) && scale > 1.005 ? Math.round(scale * 100) : null;

  const hasLeading = showReset;
  const hasMiddle = Boolean(onNow);
  const hasAsk = Boolean(onQuickAsk);

  return (
    <div
      data-canvas-glass="dense"
      data-canvas-float-controls=""
      data-corner={corner}
      data-above-sheet={aboveSheet ? "true" : undefined}
      role="toolbar"
      aria-label={ariaLabel}
      className={cn(
        "xy-canvas-float-controls pointer-events-auto absolute z-(--xy-z-dock) inline-flex max-w-[calc(100%-24px)] flex-wrap items-center gap-0.5 rounded-full border p-1",
        CORNER_CLASS[corner],
        className,
      )}
    >
      {showReset ? (
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className="xy-canvas-float-btn xy-canvas-float-reset min-h-(--xy-touch) min-w-(--xy-touch) rounded-full px-3 text-xs font-medium tabular-nums"
          aria-label="回正"
          title={scalePercent ? `当前缩放 ${scalePercent}%，点击回正` : "回正画布"}
          onClick={onResetZoom}
        >
          <Icon name="refresh" size={15} className="xy-canvas-float-reset-icon" aria-hidden="true" />
          <span className="xy-telemetry-num">{scalePercent ? `${scalePercent}% · 回正` : "回正"}</span>
        </Button>
      ) : null}
      {hasLeading && (hasMiddle || hasAsk || children) ? (
        <span className="xy-canvas-float-divider" aria-hidden="true" />
      ) : null}
      {onNow ? (
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className="xy-canvas-float-btn min-h-(--xy-touch) min-w-(--xy-touch) rounded-full px-3 text-xs font-medium"
          onClick={onNow}
        >
          <Icon name="clock" size={15} aria-hidden="true" />
          <span>{nowLabel}</span>
        </Button>
      ) : null}
      {hasMiddle && (hasAsk || children) ? (
        <span className="xy-canvas-float-divider" aria-hidden="true" />
      ) : null}
      {onQuickAsk ? (
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className="xy-canvas-float-btn xy-canvas-float-ask min-h-(--xy-touch) min-w-(--xy-touch) rounded-full px-3 text-xs font-semibold"
          aria-label={`✦ ${quickAskLabel}`}
          onClick={onQuickAsk}
        >
          <Icon name="sparkle" size={15} className="xy-canvas-float-ask-icon" aria-hidden="true" />
          <span>{quickAskLabel}</span>
        </Button>
      ) : null}
      {hasAsk && children ? (
        <span className="xy-canvas-float-divider" aria-hidden="true" />
      ) : null}
      {children}
    </div>
  );
}
