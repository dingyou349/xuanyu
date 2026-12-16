import type { ReactNode } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Minus, Plus, RotateCcw } from "lucide-react";

interface SuZhanWorkbenchStageProps {
  className: string;
  optionControls: ReactNode;
  boardOk: boolean;
  boardStatus: ReactNode;
  boardGraphic: ReactNode;
  phone: boolean;
  zoomed: boolean;
  onToggleZoom: () => void;
  boardScale: number;
  onStepScale: (delta: number) => void;
  onResetScale: () => void;
}

export function SuZhanWorkbenchStage({
  className,
  optionControls,
  boardOk,
  boardStatus,
  boardGraphic,
  phone,
  zoomed,
  onToggleZoom,
  boardScale,
  onStepScale,
  onResetScale,
}: SuZhanWorkbenchStageProps): ReactNode {
  return (
    <section className={`suzhan-stage-workbench ${className}`.trim()} aria-label="宿盘（宿占）">
      <div className="suzhan-stage-toolbar" role="toolbar" aria-label="宿盘选项">
        <div className="suzhan-stage-selects">{optionControls}</div>
        {boardOk && (
          <div className="suzhan-stage-zoom-actions">
            {phone ? (
              <ShadcnButton
                type="button"
                size="sm"
                variant={zoomed ? "secondary" : "outline"}
                aria-pressed={zoomed}
                onClick={onToggleZoom}
              >
                {zoomed ? "适合屏幕" : "放大盘面"}
              </ShadcnButton>
            ) : (
              <div className="suzhan-zoom-stepper" role="group" aria-label="宿盘缩放">
                <ShadcnButton
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label="缩小宿盘"
                  disabled={boardScale <= 0.8}
                  onClick={() => onStepScale(-0.1)}
                >
                  <Minus size={13} aria-hidden="true" />
                </ShadcnButton>
                <span className="suzhan-zoom-val xy-telemetry-num">{Math.round(boardScale * 100)}%</span>
                <ShadcnButton
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label="放大宿盘"
                  disabled={boardScale >= 1.45}
                  onClick={() => onStepScale(0.1)}
                >
                  <Plus size={13} aria-hidden="true" />
                </ShadcnButton>
                {boardScale !== 1 && (
                  <ShadcnButton
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    aria-label="重置宿盘缩放"
                    onClick={onResetScale}
                  >
                    <RotateCcw size={12} aria-hidden="true" />
                  </ShadcnButton>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {!boardOk && boardStatus}
      <div
        className={`suzhan-workbench-viewport${phone && zoomed ? " is-zoomed" : ""}${!phone && boardScale > 1 ? " is-scaled" : ""}`}
        role="region"
        aria-label="宿盘盘面，可横向查看"
        tabIndex={(phone && zoomed) || (!phone && boardScale > 1) ? 0 : undefined}
      >
        <div
          className="suzhan-workbench-canvas"
          style={!phone && boardScale !== 1 ? { transform: `scale(${boardScale})`, transformOrigin: "center center" } : undefined}
        >
          {boardGraphic}
        </div>
      </div>
    </section>
  );
}
