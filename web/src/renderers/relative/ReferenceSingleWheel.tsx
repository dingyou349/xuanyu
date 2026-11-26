import { useRef, useState, type ReactNode } from "react";
import {
  AstroChartSettings, AstroChartSettingsActions, type AstroChartSettingsMode,
} from "../astroSettings/AstroChartSettings";
import type { PdCustomTerms } from "../../direction/pdOriginalCustomTerms";
import { AstroWheel } from "../AstroWheel";
import type { ThemeId } from "../../theme";
import { toggleRelativeAspectLines } from "./useRelativeWheelSettings";

export type ReferenceWheelSettings = {
  values: Record<string, unknown>;
  onTermsSaved?: (table: PdCustomTerms) => void;
};

/** Reference single-chart wheel controls. Display and aspect selections use the
 * same stores as the sidebar; classical values are supplied by the workbench. */
export function ReferenceSingleWheel({ chartData, theme, settings, wheelSettings, placeholder, interactive = false }: {
  chartData?: any; theme?: ThemeId; settings: any; wheelSettings?: ReferenceWheelSettings; placeholder?: ReactNode; interactive?: boolean;
}) {
  const [drawer, setDrawer] = useState<AstroChartSettingsMode | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const actions = <AstroChartSettingsActions onOpen={(mode, trigger) => { triggerRef.current = trigger; setDrawer(mode); }} />;
  return <div className="reference-single-wheel">
    {(!interactive || !chartData) && <div className="reference-wheel-actions">{actions}</div>}
    {chartData ? <AstroWheel chartData={chartData} theme={theme} settings={settings}
      showToolbar={interactive} showLegend={false} panZoomEnabled={interactive}
      toolbarActions={interactive ? actions : undefined} onToggleAspectLines={toggleRelativeAspectLines} /> : placeholder}
    <AstroChartSettings mode={drawer} onClose={() => setDrawer(null)} values={wheelSettings?.values}
      onTermsSaved={wheelSettings?.onTermsSaved} finalFocus={() => triggerRef.current} />
  </div>;
}
