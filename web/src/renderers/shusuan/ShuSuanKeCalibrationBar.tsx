import { createContext, useContext } from "react";
import { ChevronLeft, ChevronRight, Clock3 } from "lucide-react";

export const STANDARD_KE_OPTIONS: readonly string[] = [
  "初刻",
  "初一刻",
  "初二刻",
  "初三刻",
  "初四刻",
  "正刻",
  "正一刻",
  "正二刻",
  "正三刻",
  "正四刻",
];

export interface ShuSuanStageControlsValue {
  ke: string;
  onChangeKe: (nextKe: string) => void;
  calculating?: boolean;
  beijiKeMode: string;
  beijiKe: number;
  onChangeBeijiKe: (nextKe: number) => void;
  chunziKeMode: string;
  chunziKe: number;
  onChangeChunziKe: (nextKe: number) => void;
  fendjingManual: boolean;
  fendjingYearStem: string;
  fendjingHourStem: string;
  onChangeFendjingStems: (patch: { manual?: boolean; yearStem?: string; hourStem?: string }) => void;
  xinyiKe: string;
  xinyiGong: string;
  onChangeXinyiQuick: (patch: { ke?: string; gong?: string }) => void;
}

export const ShuSuanStageControlsContext = createContext<ShuSuanStageControlsValue | null>(null);

export function useShuSuanStageControls(): ShuSuanStageControlsValue | null {
  return useContext(ShuSuanStageControlsContext);
}

export interface ShuSuanKeCalibrationBarProps {
  /** Label shown in the header (e.g. "考时定刻 · 逐刻核对条文"). */
  title?: string;
  /** Optional custom Ke options (defaults to standard 10 Ke values). */
  options?: readonly string[];
  /** Controlled value (falls back to stage controls context when omitted). */
  value?: string;
  /** Controlled change handler (falls back to stage controls context when omitted). */
  onChange?: (next: string) => void;
  /** Helper caption explaining why Ke matters for this school. */
  hint?: string;
  /** Disable interactions while calculating. */
  disabled?: boolean;
}

/**
 * Inline stage birth-Ke calibration bar (`考时定刻刻度条`).
 * Lets users step through Ke intervals right above verses without opening the settings rail.
 */
export function ShuSuanKeCalibrationBar({
  title = "考时定刻",
  options = STANDARD_KE_OPTIONS,
  value,
  onChange,
  hint = "同辰异刻条文各异，可逐刻点选对照父母兄弟与早年经历定刻。",
  disabled,
}: ShuSuanKeCalibrationBarProps) {
  const ctx = useShuSuanStageControls();
  const current = value ?? ctx?.ke ?? "";
  const handleSelect = onChange ?? ctx?.onChangeKe;
  const isDisabled = disabled ?? Boolean(ctx?.calculating);

  if (!handleSelect) return null;

  const activeIdx = options.indexOf(current);
  const canPrev = !isDisabled && activeIdx > 0;
  const canNext = !isDisabled && activeIdx >= 0 && activeIdx < options.length - 1;

  return (
    <section className="shusuan-ke-bar" aria-label={title}>
      <div className="shusuan-ke-bar-head">
        <span className="shusuan-ke-bar-title">
          <Clock3 size={14} aria-hidden="true" />
          <span>{title}</span>
          {current ? <span className="shusuan-ke-bar-badge">{current}</span> : null}
        </span>
        <p className="shusuan-ke-bar-hint">{hint}</p>
      </div>

      <div className="shusuan-ke-strip" role="group" aria-label={`${title}刻度选择`}>
        <button
          type="button"
          className="shusuan-ke-step-btn"
          aria-label="上一刻"
          title="切换至上一刻"
          disabled={!canPrev}
          onClick={() => canPrev && handleSelect(options[activeIdx - 1])}
        >
          <ChevronLeft size={14} aria-hidden="true" />
        </button>

        {options.map((opt) => {
          const active = opt === current;
          return (
            <button
              key={opt}
              type="button"
              className="shusuan-ke-pill"
              aria-pressed={active}
              disabled={isDisabled}
              onClick={() => {
                if (!active) handleSelect(opt);
              }}
            >
              {opt}
            </button>
          );
        })}

        <button
          type="button"
          className="shusuan-ke-step-btn"
          aria-label="下一刻"
          title="切换至下一刻"
          disabled={!canNext}
          onClick={() => canNext && handleSelect(options[activeIdx + 1])}
        >
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
