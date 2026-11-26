import React from "react";
import { vi } from "vitest";
import { AstroDirectBoard } from "../../src/direction/AstroDirectBoard";
import type { DirectionRadixController } from "../../src/direction/useDirectionRadix";
import type { Chart } from "../../src/types";

/** Inject the exact test fixture as the already computed source; no calculator is involved. */
export function readyDirectionRadix(chart: Chart): DirectionRadixController {
  return {
    profileKey: "fixture",
    requestId: 1,
    status: "ready",
    chart,
    params: (chart?.params || {}) as unknown as Record<string, unknown>,
    error: "",
    recalculate: vi.fn().mockResolvedValue(true),
  };
}

export function loadingDirectionRadix(): DirectionRadixController {
  return { ...readyDirectionRadix(null as unknown as Chart), requestId: 2, status: "loading", chart: null };
}

/** Compatibility at the test boundary only, for fixture-driven presentation tests. */
export function TestDirectionBoard({ chart, ...props }: {
  chart: any;
  initialTechnique?: string;
  onActiveTechniqueChange?: (tab: string) => void;
  onSwitchProfile?: () => void;
  onNavigateBack?: () => void;
}) {
  const [currentTab, setCurrentTab] = React.useState(props.initialTechnique || "primarydirect");
  return <AstroDirectBoard radix={chart ? readyDirectionRadix(chart as Chart) : loadingDirectionRadix()}
    currentTab={currentTab} onActiveTechniqueChange={tab => { setCurrentTab(tab); props.onActiveTechniqueChange?.(tab); }}
    onSwitchProfile={props.onSwitchProfile} onNavigateBack={props.onNavigateBack} />;
}
