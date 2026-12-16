import React from "react";
import { CalendarCheck2, ChevronLeft, ChevronRight, Minus, Plus, RotateCcw } from "lucide-react";
import { Input } from "@/components/ui/input";

export type QiZhengKinTransitMode = "none" | "same" | "now" | "custom";

export interface QiZhengTransitStripProps {
  showTransitControls: boolean;
  isPickStyle?: boolean;
  staticHint?: string;
  kinTransitMode?: QiZhengKinTransitMode;
  onKinTransitModeChange?: (mode: QiZhengKinTransitMode) => void;
  transitActive: boolean;
  transitYear: number;
  transitYearDraft: string;
  validDraftYear: boolean;
  onTransitYearDraftChange: (val: string) => void;
  onApplyTransitYear: () => void;
  onStepTransitYear: (delta: number) => void;
  onToggleTransit: (nextActive: boolean) => void;
  onAlignToday: () => void;
  zoomLevel: number;
  hasPan?: boolean;
  onZoomDelta: (delta: number) => void;
  onResetZoom: () => void;
  metaSlot?: React.ReactNode;
}

const KIN_TRANSIT_OPTIONS: Array<{ value: QiZhengKinTransitMode; label: string }> = [
  { value: "none", label: "关闭" },
  { value: "same", label: "同刻" },
  { value: "now", label: "此刻" },
  { value: "custom", label: "自定" },
];

export const QiZhengTransitStrip: React.FC<QiZhengTransitStripProps> = ({
  showTransitControls,
  isPickStyle = false,
  staticHint = "本命星盘视图",
  kinTransitMode,
  onKinTransitModeChange,
  transitActive,
  transitYear,
  transitYearDraft,
  validDraftYear,
  onTransitYearDraftChange,
  onApplyTransitYear,
  onStepTransitYear,
  onToggleTransit,
  onAlignToday,
  zoomLevel,
  hasPan = false,
  onZoomDelta,
  onResetZoom,
  metaSlot,
}) => {
  const showReset = Math.abs(zoomLevel - 1) > 0.001 || hasPan;
  const showApply = transitYearDraft !== String(transitYear) || !validDraftYear;

  const commitDraftYearIfChanged = () => {
    if (!validDraftYear) {
      onTransitYearDraftChange(String(transitYear));
      return;
    }
    if (Number(transitYearDraft) !== transitYear) {
      onApplyTransitYear();
    }
  };

  return (
    <div
      className="qizheng-transit-strip"
      data-testid="qizheng-transit-strip"
      role="toolbar"
      aria-label="星盘流年与缩放控制"
    >
      {showTransitControls ? (
        <div
          className="qizheng-transit-strip-left"
          role="group"
          aria-label={isPickStyle ? "动盘年份" : "流年"}
        >
          <div className="qizheng-transit-mode-group">
            <button
              type="button"
              className={`qizheng-strip-pill ${!transitActive ? "is-active" : ""}`}
              aria-pressed={!transitActive}
              onClick={() => onToggleTransit(false)}
            >
              本命
            </button>
            <button
              type="button"
              className={`qizheng-strip-pill ${transitActive ? "is-active" : ""}`}
              aria-pressed={transitActive}
              aria-label={transitActive ? "流年开" : "开流年"}
              title={transitActive ? "关闭流年盘" : "按所选年份开启流年盘"}
              onClick={() => onToggleTransit(!transitActive)}
            >
              <span className="qizheng-transit-dot" aria-hidden="true" />
              <span>流年</span>
            </button>
          </div>

          <div className={`qizheng-year-stepper${!validDraftYear ? " is-invalid" : ""}`}>
            <button
              type="button"
              className="qizheng-step-icon-btn"
              aria-label="上一流年"
              title="减一年"
              onClick={() => onStepTransitYear(-1)}
            >
              <ChevronLeft size={14} aria-hidden="true" />
            </button>
            <Input
              unstyled
              type="number"
              className="qizheng-year-input"
              min={1}
              max={9999}
              step={1}
              aria-label="流年年份"
              aria-invalid={!validDraftYear || undefined}
              title="输入年份后回车或失焦自动生效"
              value={transitYearDraft}
              onChange={(event) => onTransitYearDraftChange(event.target.value)}
              onBlur={commitDraftYearIfChanged}
              onKeyDown={(event) => {
                if (event.key === "Enter" && validDraftYear) {
                  if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                  event.preventDefault();
                  onApplyTransitYear();
                } else if (event.key === "Escape") {
                  onTransitYearDraftChange(String(transitYear));
                  event.currentTarget.blur();
                }
              }}
            />
            <button
              type="button"
              className="qizheng-step-icon-btn"
              aria-label="下一流年"
              title="加一年"
              onClick={() => onStepTransitYear(1)}
            >
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>

          {showApply && (
            <button
              type="button"
              className="qizheng-strip-pill is-active"
              aria-label="应用流年"
              disabled={!validDraftYear}
              onMouseDown={(event) => event.preventDefault()}
              onClick={onApplyTransitYear}
            >
              应用
            </button>
          )}

          <button
            type="button"
            className="qizheng-strip-today-btn"
            onClick={onAlignToday}
            title="回到今年此刻流年"
          >
            <CalendarCheck2 size={12} aria-hidden="true" />
            <span>今时</span>
          </button>
        </div>
      ) : onKinTransitModeChange ? (
        <div className="qizheng-transit-strip-left" role="group" aria-label="坚七政流时模式">
          <span className="qizheng-kin-transit-label">流时</span>
          <div className="qizheng-kin-transit-pills">
            {KIN_TRANSIT_OPTIONS.map((opt) => {
              const active = (kinTransitMode || "none") === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  className={`qizheng-strip-pill ${active ? "is-active" : ""}`}
                  aria-pressed={active}
                  onClick={() => onKinTransitModeChange(opt.value)}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="qizheng-transit-strip-left">
          <span className="qizheng-strip-static-hint">{staticHint}</span>
        </div>
      )}

      <div className="qizheng-transit-strip-right">
        {metaSlot}

        <div className="qizheng-zoom-strip" role="group" aria-label="盘面缩放">
          <button
            type="button"
            className="qizheng-step-icon-btn"
            aria-label="缩小星盘"
            title="缩小星盘"
            onClick={() => onZoomDelta(-0.1)}
          >
            <Minus size={13} aria-hidden="true" />
          </button>
          <span className="qizheng-zoom-pct">{Math.round(zoomLevel * 100)}%</span>
          <button
            type="button"
            className="qizheng-step-icon-btn"
            aria-label="放大星盘"
            title="放大星盘（放大后可拖拽平移）"
            onClick={() => onZoomDelta(0.1)}
          >
            <Plus size={13} aria-hidden="true" />
          </button>
          {showReset && (
            <button
              type="button"
              className="qizheng-step-reset-btn"
              aria-label="重置缩放并回中"
              title="重置缩放并回中"
              onClick={onResetZoom}
            >
              <RotateCcw size={12} aria-hidden="true" />
              <span>重置</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
