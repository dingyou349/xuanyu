import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";

export interface MobileStepToggleBarProps {
  step: "input" | "result";
  hasChart: boolean;
  onSelectInput: () => void;
  onSelectResult: () => void;
  onOpenTechniques: () => void;
}

export function MobileStepToggleBar({
  step,
  hasChart,
  onSelectInput,
  onSelectResult,
  onOpenTechniques,
}: MobileStepToggleBarProps) {
  return (
    <div className="mobile-steps" role="group" aria-label="排盘步骤">
      <ShadcnButton unstyled
        type="button"
        className="mobile-switch-tech-btn"
        onClick={onOpenTechniques}
        title="切换至技法库二级页面"
        aria-label="打开技法库"
      >
        ‹ 全部技法
      </ShadcnButton>
      <ShadcnButton unstyled
        type="button"
        onClick={onSelectInput}
        aria-pressed={step === "input"}
      >
        1 · 输入
      </ShadcnButton>
      <ShadcnButton unstyled
        type="button"
        disabled={!hasChart}
        onClick={onSelectResult}
        aria-pressed={step === "result"}
      >
        2 · 结果
      </ShadcnButton>
    </div>
  );
}
