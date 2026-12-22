import { createContext, useContext, useEffect, useRef, useState } from "react";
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

function isMajorTick(opt: string, index: number, total: number): boolean {
  return index === 0 || opt === "正刻" || opt === "正一刻" || index === Math.floor(total / 2);
}

/**
 * Apple Camera / Health inspired inline precision Ke vernier dial (`考时定刻精密游标尺`).
 * Displays calibrated vernier tick marks, optimistic immediate needle snap,
 * tactile circular glass step controls, and automatic centering of the active Ke capsule.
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
  const committed = value ?? ctx?.ke ?? "";
  const handleSelect = onChange ?? ctx?.onChangeKe;
  const isBusy = Boolean(disabled ?? ctx?.calculating);
  const [optimistic, setOptimistic] = useState<string | null>(null);
  const activeBtnRef = useRef<HTMLButtonElement | null>(null);
  const mountedRef = useRef(false);

  useEffect(() => {
    setOptimistic(null);
  }, [committed]);

  useEffect(() => {
    if (!isBusy) setOptimistic(null);
  }, [isBusy]);

  const current = optimistic && isBusy ? optimistic : committed;

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    const el = activeBtnRef.current;
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
    }
  }, [current]);

  if (!handleSelect) return null;

  const selectKe = (next: string) => {
    if (next === current) return;
    setOptimistic(next);
    handleSelect(next);
  };

  const activeIdx = options.indexOf(current);
  const canPrev = !isBusy && activeIdx > 0;
  const canNext = !isBusy && activeIdx >= 0 && activeIdx < options.length - 1;

  return (
    <section
      className="shusuan-ke-bar"
      aria-label={title}
      data-busy={isBusy ? "true" : undefined}
    >
      <div className="shusuan-ke-bar-head">
        <span className="shusuan-ke-bar-title">
          <Clock3 size={13} aria-hidden="true" />
          <span>{title}</span>
          {current ? <span className="shusuan-ke-bar-badge">{current}</span> : null}
        </span>
        {hint ? <p className="shusuan-ke-bar-hint">{hint}</p> : null}
      </div>

      <div className="shusuan-ke-vernier-row" role="group" aria-label={`${title}刻度选择`}>
        <button
          type="button"
          className="shusuan-ke-step-btn"
          aria-label="上一刻"
          title="切换至上一刻"
          disabled={!canPrev}
          onClick={() => canPrev && selectKe(options[activeIdx - 1])}
        >
          <ChevronLeft size={14} aria-hidden="true" />
        </button>

        <div className="shusuan-ke-strip">
          {options.map((opt, idx) => {
            const active = opt === current;
            const major = isMajorTick(opt, idx, options.length);
            return (
              <button
                key={opt}
                ref={active ? activeBtnRef : undefined}
                type="button"
                className="shusuan-ke-pill"
                aria-pressed={active}
                data-major={major ? "true" : undefined}
                disabled={isBusy}
                onClick={() => selectKe(opt)}
              >
                <span className="shusuan-ke-tick" aria-hidden="true" />
                <span className="shusuan-ke-label">{opt}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="shusuan-ke-step-btn"
          aria-label="下一刻"
          title="切换至下一刻"
          disabled={!canNext}
          onClick={() => canNext && selectKe(options[activeIdx + 1])}
        >
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
