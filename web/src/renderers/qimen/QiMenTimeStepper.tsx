import React from "react";
import { ChevronLeft, ChevronRight, Clock3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { haptic } from "../../mobile/mobileHaptics";
import { DUNJIA_LEGEND_ITEMS } from "./qimenConstants";
import type { AstroCivilStep } from "../shared/civilTime";

export function qimenStepSpecForPaiPan(paiPanType: number): { step: AstroCivilStep; unitLabel: string } {
  switch (paiPanType) {
    case 0:
      return { step: "1y", unitLabel: "一年" };
    case 1:
      return { step: "1mo", unitLabel: "一月" };
    case 2:
    case 6:
      return { step: "1d", unitLabel: "一日" };
    case 4:
      return { step: "15m", unitLabel: "一刻" };
    default:
      return { step: "2h", unitLabel: "一时辰" };
  }
}

export interface QiMenTimeStepperProps {
  paiPanType: number;
  juText: string;
  dateTimeLabel: string;
  calculating?: boolean;
  canStep: boolean;
  onStep: (direction: -1 | 1) => void;
  onPlotNow: () => void;
  showJianChu: boolean;
  onToggleJianChu?: () => void;
  showLegend?: boolean;
}

export const QiMenTimeStepper: React.FC<QiMenTimeStepperProps> = ({
  paiPanType,
  juText,
  dateTimeLabel,
  calculating = false,
  canStep,
  onStep,
  onPlotNow,
  showJianChu,
  onToggleJianChu,
  showLegend = true,
}) => {
  const { unitLabel } = qimenStepSpecForPaiPan(paiPanType);

  return (
    <div className="qimen-stage-footer">
      <div className="qimen-time-stepper" role="region" aria-label="奇门时辰快步进">
        <div className="qimen-stepper-controls">
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={!canStep || calculating}
            onClick={() => { haptic("light"); onStep(-1); }}
            aria-label={`退${unitLabel}`}
          >
            <ChevronLeft size={13} aria-hidden="true" />
            <span>上{unitLabel}</span>
          </Button>
          <span className="qimen-stepper-readout" title={`${juText} · ${dateTimeLabel}`}>
            <strong>{juText}</strong>
            <span className="qimen-stepper-clock">{dateTimeLabel}</span>
          </span>
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={!canStep || calculating}
            onClick={() => { haptic("light"); onStep(1); }}
            aria-label={`进${unitLabel}`}
          >
            <span>下{unitLabel}</span>
            <ChevronRight size={13} aria-hidden="true" />
          </Button>
        </div>

        <div className="qimen-stepper-right">
          {canStep && (
            <Button
              type="button"
              size="xs"
              variant="ghost"
              disabled={calculating}
              onClick={() => { haptic("light"); onPlotNow(); }}
              aria-label="以当前时刻起局"
            >
              <Clock3 size={12} aria-hidden="true" />
              <span>此刻</span>
            </Button>
          )}
          {onToggleJianChu && (
            <Button
              type="button"
              size="xs"
              variant={showJianChu ? "secondary" : "outline"}
              aria-pressed={showJianChu}
              disabled={calculating}
              onClick={() => { haptic("selection"); onToggleJianChu(); }}
            >
              十二建星
            </Button>
          )}
        </div>
      </div>

      {showLegend && (
        <div className="qimen-legend-strip" aria-label="奇门盘面图例">
          {DUNJIA_LEGEND_ITEMS.map((item) => (
            <span key={item.key} className="qimen-legend-tag" data-qimen-mark={item.key}>
              {item.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
