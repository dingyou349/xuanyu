import { useRef, useState, type ReactNode } from "react";
import {
  AstroChartSettings, AstroChartSettingsActions, type AstroChartSettingsMode,
} from "../astroSettings/AstroChartSettings";
import type { PdCustomTerms } from "../../direction/pdOriginalCustomTerms";
import { AstroWheel } from "../astro/AstroWheel";
import type { AstroRawObjectLike, AstroWheelSettings } from "../astro/astroTypes";
import type { ThemeId } from "../../theme";
import { toggleRelativeAspectLines } from "./useRelativeWheelSettings";

export type ReferenceWheelSettings = {
  values: Record<string, unknown>;
  onTermsSaved?: (table: PdCustomTerms) => void;
};

/** Reference single-chart wheel controls. Display and aspect selections use the
 * same stores as the sidebar; classical values are supplied by the workbench. */
export function ReferenceSingleWheel({
  chartData,
  theme,
  settings,
  wheelSettings,
  placeholder,
  interactive = false,
  selectedId,
  hoveredId,
  highlightedAspectPair,
  onSelectObject,
  onQuickAsk,
  ariaLabel,
}: {
  chartData?: unknown;
  theme?: ThemeId;
  settings: AstroWheelSettings;
  wheelSettings?: ReferenceWheelSettings;
  placeholder?: ReactNode;
  interactive?: boolean;
  selectedId?: string | null;
  hoveredId?: string | null;
  highlightedAspectPair?: [string, string] | null;
  onSelectObject?: (obj: AstroRawObjectLike, trigger: HTMLElement | SVGElement) => boolean | void;
  onQuickAsk?: () => void;
  ariaLabel?: string;
}) {
  const [drawer, setDrawer] = useState<AstroChartSettingsMode | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const actions = <AstroChartSettingsActions onOpen={(mode, trigger) => { triggerRef.current = trigger; setDrawer(mode); }} />;
  return <div className="reference-single-wheel">
    {(!interactive || !chartData) && <div className="reference-wheel-actions">{actions}</div>}
    {chartData ? <AstroWheel chartData={chartData} theme={theme} settings={settings}
      ariaLabel={ariaLabel}
      selectedId={selectedId}
      hoveredId={hoveredId}
      highlightedAspectPair={highlightedAspectPair}
      onSelectObject={onSelectObject}
      onQuickAsk={onQuickAsk}
      showToolbar={interactive} showLegend={false} panZoomEnabled
      toolbarActions={interactive ? actions : undefined} onToggleAspectLines={toggleRelativeAspectLines} /> : placeholder}
    <AstroChartSettings mode={drawer} onClose={() => setDrawer(null)} values={wheelSettings?.values}
      onTermsSaved={wheelSettings?.onTermsSaved} finalFocus={() => triggerRef.current} />
  </div>;
}
