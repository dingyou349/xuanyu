import { Button } from "@/components/ui/button";
import { Clock, RotateCcw } from "lucide-react";

export interface WorkbenchTimeStep {
  label: string;
  ariaLabel: string;
  onClick: () => void;
}

export interface WorkbenchTimeBarProps {
  ariaLabel?: string;
  currentLabel?: string;
  steps: readonly WorkbenchTimeStep[];
  onResetNow?: () => void;
  nowLabel?: string;
  disabled?: boolean;
}

/**
 * Canonical compact time-stepping bar shared across studios with guaranteed
 * 44pt touch target compliance on mobile viewports.
 */
export function WorkbenchTimeBar({
  ariaLabel = "时刻步进控制",
  currentLabel,
  steps,
  onResetNow,
  nowLabel = "此刻",
  disabled = false,
}: WorkbenchTimeBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={ariaLabel}>
      {currentLabel ? (
        <span className="inline-flex items-center gap-1 rounded-md border border-xy-border bg-xy-surface-sunken px-2 py-1 text-xs font-medium text-xy-text xy-telemetry-num">
          <Clock size={12} aria-hidden="true" />
          <span>{currentLabel}</span>
        </span>
      ) : null}
      {steps.map((step) => (
        <Button
          key={step.label}
          type="button"
          variant="outline"
          size="compact"
          disabled={disabled}
          aria-label={step.ariaLabel}
          className="max-md:min-h-(--xy-touch) max-md:px-3"
          onClick={step.onClick}
        >
          {step.label}
        </Button>
      ))}
      {onResetNow ? (
        <Button
          type="button"
          variant="ghost"
          size="compact"
          disabled={disabled}
          aria-label={`回到${nowLabel}`}
          className="max-md:min-h-(--xy-touch) max-md:px-3"
          onClick={onResetNow}
        >
          <RotateCcw size={12} aria-hidden="true" />
          <span>{nowLabel}</span>
        </Button>
      ) : null}
    </div>
  );
}
