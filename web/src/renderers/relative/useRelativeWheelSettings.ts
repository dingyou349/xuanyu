import { useAstroChartDisplay } from "../../direction/useAstroChartDisplay";
import { useRingStyle, useWheelArt } from "../astroSettings/wheelArtStore";
import { DISPLAY_ASPECTS, DISPLAY_OUTER_ASPECTS, DISPLAY_SU27, DISPLAY_SU28_TEXT,
  DISPLAY_ANGULAR_TRIAD, DISPLAY_CENTER_HOURS, DISPLAY_CENTER_RAMC, showChartDegrees, updateChartDisplay } from "../astroSettings/chartDisplayStore";

export function useRelativeWheelSettings() {
  const display = useAstroChartDisplay();
  const ringStyle = useRingStyle();
  const wheelStyle = useWheelArt();
  return {
    ringStyle, wheelStyle, referencePalette: true,
    showPlanets: display.flags.includes(1), showHouses: true, showAngles: true,
    showCuspDegrees: display.flags.includes(32), showBounds: display.flags.includes(1024),
    referenceAngleLines: display.flags.includes(1) && display.flags.includes(128),
    boundsColorWithSign: display.flags.includes(16),
    referencePointStyle: { colorWithSign: display.flags.includes(16), textForward: display.flags.includes(256) },
    outerDegreeTicks: display.flags.includes(2048), innerDegreeTicks: display.flags.includes(1) && display.flags.includes(4096),
    showDegrees: showChartDegrees(display.flags), showSu27: display.flags.includes(DISPLAY_SU27),
    showSu28Text: display.flags.includes(DISPLAY_SU28_TEXT), showAngularTriad: display.flags.includes(DISPLAY_ANGULAR_TRIAD),
    showCenterHours: display.flags.includes(DISPLAY_CENTER_HOURS), showCenterRamc: display.flags.includes(DISPLAY_CENTER_RAMC),
    showAspectLines: display.flags.includes(DISPLAY_ASPECTS),
    referenceAspects: { enabled: display.aspects, includeOuter: display.flags.includes(DISPLAY_OUTER_ASPECTS) },
    visibleStars: display.planets, visibleLots: display.lots,
  };
}

/** Keep the wheel toolbar and all chart display controls on the same setting. */
export function toggleRelativeAspectLines(enabled: boolean) { updateChartDisplay(DISPLAY_ASPECTS, enabled); }
