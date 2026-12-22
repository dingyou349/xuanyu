import { Button as ShadcnButton } from "@/components/ui/button";
import {
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import React from "react";
import { StudioSegmentedControl } from "../../components/workbench";
import type { ScrubberUnit } from "./ChronometerScrubber";
import { MOBILE_UNIT_OPTIONS, SCRUBBER_MAX, SCRUBBER_MIN } from "./astroStudioHelpers";

export interface AstroMobileChronometerProps {
  scrubberLabel: string;
  scrubberSubLabel?: string;
  deltaBadge?: string;
  isMomentModified: boolean;
  scrubberUnit: ScrubberUnit;
  scrubValue: number;
  isPlaying: boolean;
  busy?: boolean;
  savingToProfile?: boolean;
  savedNotice?: string | null;
  onUnitChange: (unit: ScrubberUnit) => void;
  onStep: (delta: number, unit: ScrubberUnit) => void;
  onScrub: (value: number) => void;
  onScrubEnd: (value: number) => void;
  onTogglePlay: () => void;
  onNow: () => void;
  onReset: () => void;
  onSaveToProfile?: () => void;
}

export function AstroMobileChronometer({
  scrubberLabel,
  scrubberSubLabel,
  deltaBadge,
  isMomentModified,
  scrubberUnit,
  scrubValue,
  isPlaying,
  busy = false,
  savingToProfile = false,
  savedNotice,
  onUnitChange,
  onStep,
  onScrub,
  onScrubEnd,
  onTogglePlay,
  onNow,
  onReset,
  onSaveToProfile,
}: AstroMobileChronometerProps) {
  return (
    <section
      className="astro-mobile-chronometer"
      aria-label="移动端快捷校时步进"
      data-modified={isMomentModified ? "true" : undefined}
    >
      <div className="astro-mobile-chrono-top">
        <div className="astro-mobile-chrono-time">
          <div className="astro-mobile-chrono-headline">
            <strong className="xy-telemetry-num">{scrubberLabel}</strong>
            {deltaBadge && (
              <span className="astro-mobile-chrono-delta xy-telemetry-num">{deltaBadge}</span>
            )}
          </div>
          {scrubberSubLabel && <small>{scrubberSubLabel}</small>}
        </div>

        <div className="astro-mobile-chrono-quick-actions">
          <ShadcnButton
            type="button"
            size="xs"
            variant={isPlaying ? "default" : "outline"}
            className="astro-mobile-chrono-action"
            aria-label={isPlaying ? "暂停推演" : "连续推演"}
            aria-pressed={isPlaying}
            onClick={onTogglePlay}
          >
            {isPlaying ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
            <span>{isPlaying ? "暂停" : "播放"}</span>
          </ShadcnButton>
          <ShadcnButton
            type="button"
            size="xs"
            variant="outline"
            className="astro-mobile-chrono-action"
            disabled={busy}
            onClick={onNow}
          >
            <Clock size={13} aria-hidden="true" />
            <span>此刻</span>
          </ShadcnButton>
          {isMomentModified && (
            <ShadcnButton
              type="button"
              size="xs"
              variant="ghost"
              className="astro-mobile-chrono-reset"
              disabled={busy}
              onClick={onReset}
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>重置</span>
            </ShadcnButton>
          )}
        </div>
      </div>

      <div className="astro-mobile-chrono-controls">
        <ShadcnButton
          type="button"
          size="sm"
          variant="outline"
          className="astro-mobile-chrono-step"
          aria-label="后退一个步长"
          disabled={busy}
          onClick={() => onStep(-1, scrubberUnit)}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </ShadcnButton>
        <StudioSegmentedControl<ScrubberUnit>
          ariaLabel="时间步长单位"
          value={scrubberUnit}
          onValueChange={onUnitChange}
          options={MOBILE_UNIT_OPTIONS}
          className="astro-mobile-chrono-units"
        />
        <ShadcnButton
          type="button"
          size="sm"
          variant="outline"
          className="astro-mobile-chrono-step"
          aria-label="前进一个步长"
          disabled={busy}
          onClick={() => onStep(1, scrubberUnit)}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </ShadcnButton>
      </div>

      <div className="astro-mobile-chrono-slider-row">
        <span className="astro-mobile-chrono-bound xy-telemetry-num" aria-hidden="true">
          {SCRUBBER_MIN}
        </span>
        <input
          type="range"
          className="astro-mobile-chrono-range"
          min={SCRUBBER_MIN}
          max={SCRUBBER_MAX}
          step={1}
          value={scrubValue}
          aria-label="拖动游标微调时间"
          onChange={(event) => onScrub(Number(event.currentTarget.value))}
          onPointerUp={(event) => onScrubEnd(Number(event.currentTarget.value))}
          onTouchEnd={(event) => onScrubEnd(Number(event.currentTarget.value))}
          onKeyUp={(event) => onScrubEnd(Number(event.currentTarget.value))}
        />
        <span className="astro-mobile-chrono-bound xy-telemetry-num" aria-hidden="true">
          +{SCRUBBER_MAX}
        </span>
      </div>

      {(isMomentModified || savedNotice) && onSaveToProfile && (
        <div className="astro-mobile-chrono-save-row">
          {savedNotice ? (
            <span className="astro-mobile-chrono-saved" role="status">
              {savedNotice}
            </span>
          ) : (
            <span className="astro-mobile-chrono-save-hint">已调整盘面时刻，可保存为新档案</span>
          )}
          <ShadcnButton
            type="button"
            size="xs"
            variant="secondary"
            className="astro-mobile-chrono-save-btn"
            disabled={savingToProfile || busy}
            onClick={onSaveToProfile}
          >
            <BookmarkPlus size={13} aria-hidden="true" />
            <span>{savingToProfile ? "保存中…" : "存入档案"}</span>
          </ShadcnButton>
        </div>
      )}
    </section>
  );
}
