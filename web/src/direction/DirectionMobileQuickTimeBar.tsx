import { ChevronLeft, ChevronRight, Clock } from "lucide-react";
import type { ReactNode } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import type { AstroCivilStep } from "../renderers/astroSettings/astroCivilStep";

const STEP_SHORT_LABELS: Partial<Record<AstroCivilStep, string>> = {
  "1m": "1分",
  "4m": "4分",
  "10m": "10分",
  "1h": "1时",
  "1d": "1日",
  "1mo": "1月",
  "1y": "1年",
};

const CYCLE_STEPS: readonly AstroCivilStep[] = ["1d", "1mo", "1y"];

export interface DirectionMobileQuickTimeBarProps {
  label: string;
  valueText: string;
  step?: AstroCivilStep;
  stepOptions?: readonly AstroCivilStep[];
  badge?: ReactNode;
  busy?: boolean;
  onMove: (direction: 1 | -1) => void;
  onNow: () => void;
  onStepChange?: (next: AstroCivilStep) => void;
}

/**
 * Inline thumb-zone time stepper rendered directly beneath the wheel on phone
 * viewports so users can scrub predictive dates live without reopening the
 * Settings drawer.
 */
export function DirectionMobileQuickTimeBar({
  label,
  valueText,
  step,
  stepOptions = CYCLE_STEPS,
  badge,
  busy = false,
  onMove,
  onNow,
  onStepChange,
}: DirectionMobileQuickTimeBarProps) {
  const stepLabel = step ? STEP_SHORT_LABELS[step] || step : undefined;
  const canCycleStep = Boolean(onStepChange && step && stepOptions.length > 1);

  const cycleStep = () => {
    if (!onStepChange || !step || stepOptions.length <= 1) return;
    const idx = stepOptions.indexOf(step);
    const next = stepOptions[(idx + 1) % stepOptions.length];
    if (next) onStepChange(next);
  };

  return (
    <div className="direction-mobile-quick-timebar" role="region" aria-label={`${label}快捷时间步进`}>
      {badge && <div className="direction-mobile-quick-timebar-badge">{badge}</div>}
      <div className="direction-mobile-quick-timebar-row">
        <ShadcnButton
          type="button"
          size="icon-sm"
          variant="outline"
          className="direction-mobile-qt-step"
          aria-label={`${label}快捷后退`}
          disabled={busy}
          onClick={() => onMove(-1)}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </ShadcnButton>

        <div className="direction-mobile-qt-readout xy-telemetry-num">
          <strong>{valueText}</strong>
          {stepLabel && (
            canCycleStep ? (
              <button
                type="button"
                className="direction-mobile-qt-step-pill"
                aria-label={`切换${label}步长，当前${stepLabel}`}
                onClick={cycleStep}
              >
                步长 {stepLabel}
              </button>
            ) : (
              <span className="direction-mobile-qt-step-static">步长 {stepLabel}</span>
            )
          )}
        </div>

        <ShadcnButton
          type="button"
          size="icon-sm"
          variant="outline"
          className="direction-mobile-qt-step"
          aria-label={`${label}快捷前进`}
          disabled={busy}
          onClick={() => onMove(1)}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </ShadcnButton>

        <ShadcnButton
          type="button"
          size="xs"
          variant="outline"
          className="direction-mobile-qt-now"
          aria-label={`${label}快捷回到此刻`}
          disabled={busy}
          onClick={onNow}
        >
          <Clock size={13} aria-hidden="true" />
          <span>此刻</span>
        </ShadcnButton>
      </div>
    </div>
  );
}
