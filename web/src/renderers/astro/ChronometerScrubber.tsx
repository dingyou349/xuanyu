import { useId, useState, type CSSProperties, type JSX } from "react";
import { Pause, Play, Save, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/design/cn";
import { Icon } from "@/design/icons";
import "./chronometer-scrubber.css";

export type ScrubberUnit = "minute" | "hour" | "day" | "month" | "year" | "decade";

export interface ChronometerScrubberProps {
  label: string;
  subLabel?: string;
  /** Live offset or status pill displayed next to timestamp (e.g. "+3日", "此刻", "已保存"). */
  deltaBadge?: string | null;
  units?: readonly ScrubberUnit[];
  activeUnit?: ScrubberUnit;
  onUnitChange?: (unit: ScrubberUnit) => void;
  onStep: (delta: number, unit: ScrubberUnit) => void;
  value?: number;
  min?: number;
  max?: number;
  onScrub?: (value: number) => void;
  /** Fired on pointer/touch/keyboard release to guarantee exact final recalculation. */
  onScrubEnd?: (value: number) => void;
  onReset?: () => void;
  onNow?: () => void;
  onSaveToProfile?: () => void;
  savingToProfile?: boolean;
  savedNotice?: boolean;
  isPlaying?: boolean;
  onTogglePlay?: () => void;
  busy?: boolean;
  isModified?: boolean;
  compact?: boolean;
  className?: string;
}

const UNIT_LABELS: Record<ScrubberUnit, string> = {
  minute: "分",
  hour: "时",
  day: "日",
  month: "月",
  year: "年",
  decade: "运",
};

const UNIT_ACCESSIBLE_LABELS: Record<ScrubberUnit, string> = {
  minute: "分钟",
  hour: "小时",
  day: "日",
  month: "月",
  year: "年",
  decade: "大运",
};

/**
 * Horological vernier chronometer scrubber strip (精密游标校时条).
 * Provides 0ms live readout preview, tactile −/+ micro-steps, play/pause animation,
 * unit selection pills, graduated tick-mark range scrubbing, `此刻` jump,
 * `回正` reset, and optional `保存到档案` persistence.
 */
export function ChronometerScrubber({
  label,
  subLabel,
  deltaBadge,
  units,
  activeUnit,
  onUnitChange,
  onStep,
  value,
  min,
  max,
  onScrub,
  onScrubEnd,
  onReset,
  onNow,
  onSaveToProfile,
  savingToProfile = false,
  savedNotice = false,
  isPlaying = false,
  onTogglePlay,
  busy = false,
  isModified = false,
  compact = false,
  className,
}: ChronometerScrubberProps): JSX.Element {
  const sliderId = useId();
  const [internalUnit, setInternalUnit] = useState<ScrubberUnit>(
    () => activeUnit ?? units?.[0] ?? "day",
  );

  const resolvedUnit: ScrubberUnit =
    activeUnit ??
    (units && units.length > 0 && !units.includes(internalUnit) ? units[0] : internalUnit);

  const hasVernier =
    Boolean(onScrub) &&
    typeof value === "number" &&
    typeof min === "number" &&
    typeof max === "number" &&
    Number.isFinite(value) &&
    Number.isFinite(min) &&
    Number.isFinite(max) &&
    max > min;

  const clampedValue = hasVernier ? Math.min(max!, Math.max(min!, value!)) : 0;
  const progressPercent = hasVernier ? ((clampedValue - min!) / (max! - min!)) * 100 : 0;
  const unitDisplay = UNIT_ACCESSIBLE_LABELS[resolvedUnit];

  const handleUnitSelect = (unit: ScrubberUnit) => {
    setInternalUnit(unit);
    onUnitChange?.(unit);
  };

  return (
    <div
      role="group"
      aria-label={`校时游标 · ${label}`}
      data-compact={compact ? "true" : undefined}
      data-modified={isModified ? "true" : undefined}
      data-playing={isPlaying ? "true" : undefined}
      data-busy={busy ? "true" : undefined}
      className={cn("xy-chronometer-scrubber", className)}
    >
      <div className="xy-chronometer-head">
        <div className="xy-chronometer-readout">
          <span className="xy-chronometer-pip" aria-hidden="true" />
          <div className="xy-chronometer-readout-copy">
            <span className="xy-chronometer-label xy-telemetry-num">{label}</span>
            {deltaBadge ? (
              <span className="xy-chronometer-delta xy-telemetry-num" aria-live="polite">
                {deltaBadge}
              </span>
            ) : null}
            {savedNotice ? (
              <span className="xy-chronometer-saved" role="status">
                已写入档案
              </span>
            ) : null}
            {subLabel ? (
              <span className="xy-chronometer-sublabel xy-telemetry-num">{subLabel}</span>
            ) : null}
          </div>
        </div>

        <div className="xy-chronometer-controls">
          <div className="xy-chronometer-transport">
            {onTogglePlay ? (
              <Button
                variant={isPlaying ? "secondary" : "outline"}
                size="icon-sm"
                type="button"
                className="xy-chronometer-play-btn"
                aria-label={isPlaying ? "暂停推演动画" : "播放动态推演"}
                aria-pressed={isPlaying}
                title={isPlaying ? `暂停按${unitDisplay}自动推演` : `按${unitDisplay}自动连续推演星盘`}
                onClick={onTogglePlay}
              >
                {isPlaying ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
              </Button>
            ) : null}

            {units && units.length > 0 ? (
              <div className="xy-chronometer-units" role="group" aria-label="步进单位">
                {units.map((unit) => {
                  const selected = unit === resolvedUnit;
                  return (
                    <button
                      key={unit}
                      type="button"
                      aria-pressed={selected}
                      aria-label={`按${UNIT_ACCESSIBLE_LABELS[unit]}步进`}
                      data-active={selected ? "true" : undefined}
                      className="xy-chronometer-unit-pill"
                      onClick={() => handleUnitSelect(unit)}
                    >
                      {UNIT_LABELS[unit]}
                    </button>
                  );
                })}
              </div>
            ) : null}

            <div className="xy-chronometer-stepper" role="group" aria-label="微调步进">
              <Button
                variant="ghost"
                size="icon-sm"
                type="button"
                className="xy-chronometer-step-btn"
                aria-label={`减少 1 ${unitDisplay}`}
                title={`减少 1 ${unitDisplay}`}
                onClick={() => onStep(-1, resolvedUnit)}
              >
                <Icon name="minus" size={14} aria-hidden="true" />
              </Button>
              <span className="xy-chronometer-step-divider" aria-hidden="true" />
              <Button
                variant="ghost"
                size="icon-sm"
                type="button"
                className="xy-chronometer-step-btn"
                aria-label={`增加 1 ${unitDisplay}`}
                title={`增加 1 ${unitDisplay}`}
                onClick={() => onStep(1, resolvedUnit)}
              >
                <Icon name="plus" size={14} aria-hidden="true" />
              </Button>
            </div>
          </div>

          {onNow || (isModified && onReset) || (isModified && onSaveToProfile) ? (
            <div className="xy-chronometer-actions">
              {onNow ? (
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className="xy-chronometer-now"
                  aria-label="跳转此刻实时天象"
                  title="跳至当前实时天象"
                  onClick={onNow}
                >
                  <Clock size={12} aria-hidden="true" />
                  <span>此刻</span>
                </Button>
              ) : null}

              {isModified && onReset ? (
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  className="xy-chronometer-reset"
                  aria-label="回正"
                  title="恢复原命盘基准时刻"
                  onClick={onReset}
                >
                  <Icon name="refresh" size={13} aria-hidden="true" />
                  <span>回正</span>
                </Button>
              ) : null}

              {isModified && onSaveToProfile ? (
                <Button
                  variant="secondary"
                  size="sm"
                  type="button"
                  className="xy-chronometer-save"
                  aria-label="保存到档案"
                  title="将当前校正后的日期时间写回当前档案"
                  disabled={savingToProfile}
                  onClick={onSaveToProfile}
                >
                  <Save size={12} aria-hidden="true" />
                  <span>{savingToProfile ? "保存中…" : "存至档案"}</span>
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {hasVernier ? (
        <div
          className="xy-chronometer-vernier"
          style={{ "--xy-scrubber-pct": `${progressPercent.toFixed(2)}%` } as CSSProperties}
        >
          <div className="xy-chronometer-scale" aria-hidden="true">
            <span className="xy-chronometer-scale-fill" />
            <span className="xy-chronometer-scale-ticks" />
          </div>
          <input
            id={sliderId}
            type="range"
            min={min}
            max={max}
            step={1}
            value={clampedValue}
            aria-label={`${label} 刻度游标`}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={clampedValue}
            className="xy-chronometer-range"
            onChange={(event) => {
              const next = Number(event.currentTarget.value);
              if (Number.isFinite(next)) onScrub?.(next);
            }}
            onPointerUp={(event) => {
              const next = Number(event.currentTarget.value);
              if (Number.isFinite(next)) onScrubEnd?.(next);
            }}
            onPointerCancel={(event) => {
              const next = Number(event.currentTarget.value);
              if (Number.isFinite(next)) onScrubEnd?.(next);
            }}
            onKeyUp={(event) => {
              if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(event.key)) {
                const next = Number(event.currentTarget.value);
                if (Number.isFinite(next)) onScrubEnd?.(next);
              }
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
