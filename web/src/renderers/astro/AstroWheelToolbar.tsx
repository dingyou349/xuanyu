import type { ReactNode } from "react";
import { Check, Compass, GitBranch, Moon, MoonStar, Sun } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ASTRO_WHEEL_VISUAL_PRESETS,
  astroWheelVisualShortLabel,
  useAstroWheelVisualStyle,
  type MobileWheelDensity,
} from "./astroWheelVisualStore";
import type { WheelArtType } from "./AstroWheelArtChart";

const WHEEL_STYLE_CYCLE: WheelArtType[] = [
  "classic",
  "hellenistic",
  "medieval",
  "northIndian",
  "southIndian",
];

const WHEEL_ART_SHORT_LABELS: Record<WheelArtType, string> = {
  classic: "圆盘",
  hellenistic: "希腊盘",
  medieval: "中世纪盘",
  northIndian: "北印盘",
  southIndian: "南印盘",
};

export interface AstroWheelToolbarProps {
  compact?: boolean;
  /** Optional Day / Night sect toggle (single wheels & returns). */
  sect?: {
    isDiurnal: boolean;
    title: string;
    onToggle: () => void;
  };
  /** Optional aspect chord toggle button. */
  aspects?: {
    enabled: boolean;
    onToggle: () => void;
  };
  /** Optional geometric frame cycle button (classic / hellenistic / medieval / indian). */
  wheelArt?: {
    value: WheelArtType;
    onCycle?: (next: WheelArtType) => void;
  };
  zoomControl?: ReactNode;
  extraActions?: ReactNode;
  matrixToggle?: {
    active: boolean;
    onToggle: () => void;
  };
  mobileDensity?: {
    value: MobileWheelDensity;
    onChange: (next: MobileWheelDensity) => void;
  };
  ariaLabel?: string;
  className?: string;
}

/**
 * Unified floating precision toolbar shared across all Western single and double
 * astrological wheels (Natal, Fenzhi, Relative, Direction, Return, Horary, Mundane, Election).
 */
export function AstroWheelToolbar({
  compact = false,
  sect,
  aspects,
  wheelArt,
  zoomControl,
  extraActions,
  matrixToggle,
  mobileDensity,
  ariaLabel = "星盘视图控制",
  className = "",
}: AstroWheelToolbarProps) {
  const [visualStyle, setVisualStyle] = useAstroWheelVisualStyle();
  const currentStyleLabel = astroWheelVisualShortLabel(visualStyle);

  return (
    <div
      className={`astro-natal-wheel-tools astro-wheel-unified-tools${compact ? " is-compact-pill-dock" : ""}${className ? ` ${className}` : ""}`}
      role="group"
      aria-label={ariaLabel}
    >
      <DropdownMenu>
        <DropdownMenuTrigger
          className="astro-wheel-style-trigger"
          aria-label={`星盘样式：${currentStyleLabel}`}
          title={`星盘样式：${currentStyleLabel}（点击切换）`}
        >
          {visualStyle === "celestial_dark" ? (
            <MoonStar size={14} aria-hidden="true" />
          ) : (
            <Compass size={14} aria-hidden="true" />
          )}
          <span>{compact ? "样式" : currentStyleLabel}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent aria-label="选择星盘样式">
          {ASTRO_WHEEL_VISUAL_PRESETS.map((preset) => (
            <DropdownMenuItem
              nativeButton
              key={preset.key}
              render={<button type="button" />}
              onClick={() => setVisualStyle(preset.key)}
            >
              <span className="astro-wheel-style-option">
                <span className="astro-wheel-style-swatches" aria-hidden="true">
                  {preset.swatches.map((hex) => (
                    <i key={hex} style={{ backgroundColor: hex }} />
                  ))}
                </span>
                <span className="astro-wheel-style-copy">
                  <strong>{preset.label}</strong>
                  <small>{preset.hint}</small>
                </span>
                {visualStyle === preset.key && <Check size={14} aria-hidden="true" />}
              </span>
            </DropdownMenuItem>
          ))}
          {mobileDensity && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                nativeButton
                render={<button type="button" />}
                onClick={() => mobileDensity.onChange("clean")}
              >
                <span className="astro-wheel-style-option">
                  <span className="astro-wheel-style-copy">
                    <strong>极简大盘</strong>
                    <small>隐藏度数并放大相位区，手机浏览更清晰</small>
                  </span>
                  {mobileDensity.value === "clean" && <Check size={14} aria-hidden="true" />}
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem
                nativeButton
                render={<button type="button" />}
                onClick={() => mobileDensity.onChange("detailed")}
              >
                <span className="astro-wheel-style-option">
                  <span className="astro-wheel-style-copy">
                    <strong>详细刻度</strong>
                    <small>显示完整经度刻线与星体度数</small>
                  </span>
                  {mobileDensity.value === "detailed" && <Check size={14} aria-hidden="true" />}
                </span>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {sect && (
        <ShadcnButton
          size="icon-sm"
          variant="outline"
          type="button"
          aria-label="日夜盘切换"
          aria-pressed={!sect.isDiurnal}
          title={sect.title}
          onClick={sect.onToggle}
        >
          {sect.isDiurnal ? <Sun size={14} aria-hidden="true" /> : <Moon size={14} aria-hidden="true" />}
        </ShadcnButton>
      )}

      {aspects && (
        <ShadcnButton
          size={compact ? "icon-sm" : "xs"}
          variant="outline"
          type="button"
          aria-label="相位线切换"
          aria-pressed={aspects.enabled}
          title={aspects.enabled ? "当前已显示相位线，点击隐藏" : "当前已隐藏相位线，点击显示"}
          className={aspects.enabled ? "is-toolbar-active" : undefined}
          onClick={aspects.onToggle}
        >
          <GitBranch size={13} aria-hidden="true" />
          {!compact && <span>{aspects.enabled ? "相位" : "无相位"}</span>}
        </ShadcnButton>
      )}

      {wheelArt?.onCycle && (
        <ShadcnButton
          size="xs"
          variant="outline"
          type="button"
          aria-label="切换星盘美术样式"
          title="点击切换盘面构图形态（经典圆盘 / 希腊盘 / 中世纪盘 / 北印盘 / 南印盘）"
          onClick={() => {
            const idx = WHEEL_STYLE_CYCLE.indexOf(wheelArt.value);
            const next = WHEEL_STYLE_CYCLE[(idx + 1) % WHEEL_STYLE_CYCLE.length];
            wheelArt.onCycle?.(next);
          }}
        >
          <span>{WHEEL_ART_SHORT_LABELS[wheelArt.value] ?? "圆盘"}</span>
        </ShadcnButton>
      )}

      {matrixToggle && (
        <ShadcnButton
          size="xs"
          variant="outline"
          type="button"
          className={`rounded-full${matrixToggle.active ? " is-toolbar-active" : ""}`}
          aria-label="主要相位矩阵"
          aria-pressed={matrixToggle.active}
          title="切换至下三角主要相位矩阵"
          onClick={matrixToggle.onToggle}
        >
          <svg viewBox="0 0 24 24" width={14} height={14} fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
            <path d="M4 5h5v5H4zM4 10h5v5H4zM9 10h5v5H9zM4 15h5v5H4zM9 15h5v5H9zM14 15h5v5h-5z" />
          </svg>
          <span>矩阵</span>
        </ShadcnButton>
      )}

      {zoomControl}
      {extraActions}
    </div>
  );
}
