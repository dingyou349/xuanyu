import React from "react";
import { WHEEL_ART_OPTIONS } from "../astroSettings/wheelArtStore";
import { useAstroWheelAppearance } from "./useAstroWheelAppearance";
import type { ThemeId } from "../../theme/index";
import type { AstroWheelSettings } from "./astroTypes";
import {
  getAscSignNumber,
  groupWheelArtObjectsBySign,
  type WheelArtPoint,
  type WheelArtType,
} from "./astroWheelArtGeometry";
import { WheelArtBoardContent } from "./AstroWheelArtBoards";

export type { WheelArtType };

export interface AstroWheelArtChartProps {
  chartData: unknown;
  wheelArt: WheelArtType;
  theme?: ThemeId;
  settings?: AstroWheelSettings;
  onPlanetHover?: (planetId: string, e: React.MouseEvent) => void;
  onPlanetMove?: (e: React.MouseEvent) => void;
  onPlanetLeave?: () => void;
  onPlanetClick?: (planetId: string, e: React.MouseEvent) => void;
  onSelectObject?: (obj: WheelArtPoint, trigger: HTMLElement) => unknown;
  selectedId?: string | null;
}

export function AstroWheelArtChart({
  chartData,
  wheelArt,
  theme = "ink",
  settings,
  onPlanetHover,
  onPlanetMove,
  onPlanetLeave,
  onPlanetClick,
  onSelectObject,
  selectedId,
}: AstroWheelArtChartProps) {
  const { visualStyle, palette: astrolabePalette, isAstrolabe, isCelestialDark } = useAstroWheelAppearance(theme);
  const referenceAppearance = settings?.referencePalette === true && !isAstrolabe;
  const artLabel = WHEEL_ART_OPTIONS.find((option) => option.value === wheelArt)?.label;
  const boardRef = React.useRef<HTMLDivElement>(null);
  const [boardSize, setBoardSize] = React.useState(360);

  React.useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board || (referenceAppearance && wheelArt !== "southIndian")) return;
    const measure = () => {
      const size = Math.min(board.clientWidth, board.clientHeight);
      if (!size) return;
      if (referenceAppearance) {
        const cell = size / 4;
        board.style.setProperty("--isq-cell", `${Math.round(cell * 10) / 10}px`);
        board.toggleAttribute("data-reference-compact", cell < 150);
      } else {
        setBoardSize(size);
      }
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(board);
    return () => observer.disconnect();
  }, [wheelArt, referenceAppearance]);

  const ascSignNumber = getAscSignNumber(chartData, referenceAppearance);
  const objectsBySign = groupWheelArtObjectsBySign(chartData, settings, referenceAppearance);

  const stageStyle: React.CSSProperties | undefined = isAstrolabe
    ? ({
        "--art-surface": astrolabePalette.discCenter,
        "--art-panel": astrolabePalette.innerSkyCenter,
        "--art-border": astrolabePalette.ringStroke,
        "--art-subtle-border": astrolabePalette.ringSubtle,
        "--art-text": astrolabePalette.textPrimary,
        "--art-soft": astrolabePalette.textMuted,
        "--art-gold": astrolabePalette.horizonAxis,
        "--art-accent": astrolabePalette.horizonAxis,
        "--art-retro": astrolabePalette.retroColor,
        "--wheelart-rule": astrolabePalette.ringStroke,
        "--wheelart-asc-fill": `color-mix(in srgb, ${astrolabePalette.horizonAxis} ${isCelestialDark ? "18%" : "11%"}, ${astrolabePalette.discCenter})`,
        ...(isCelestialDark
          ? {
              "--xy-surface": astrolabePalette.discCenter,
              "--xy-surface-raised": astrolabePalette.innerSkyCenter,
              "--xy-surface-sunken": astrolabePalette.discEdge,
              "--xy-text": astrolabePalette.textPrimary,
              "--xy-text-secondary": astrolabePalette.textMuted,
              "--xy-text-muted": astrolabePalette.textMuted,
              "--xy-accent": astrolabePalette.horizonAxis,
              "--xy-accent-ink": astrolabePalette.horizonAxis,
              "--xy-border": astrolabePalette.ringSubtle,
              "--xy-border-strong": astrolabePalette.ringStroke,
              "--xy-danger": astrolabePalette.retroColor,
            }
          : {}),
      } as React.CSSProperties)
    : undefined;

  return (
    <div
      className={`wheelart-stage-shell ${referenceAppearance ? "reference-wheelart" : "workspace-wheelart"}`}
      data-art={wheelArt}
      data-theme={theme}
      data-wheel-visual={visualStyle}
      data-astrolabe-palette={astrolabePalette.id}
      style={stageStyle}
      role="group"
      aria-label={artLabel}
    >
      <WheelArtBoardContent
        boardRef={boardRef}
        wheelArt={wheelArt}
        chartData={chartData}
        settings={settings}
        referenceAppearance={referenceAppearance}
        isAstrolabe={isAstrolabe}
        astrolabePalette={astrolabePalette}
        boardSize={boardSize}
        ascSignNumber={ascSignNumber}
        artLabel={artLabel}
        objectsBySign={objectsBySign}
        selectedId={selectedId}
        onPlanetHover={onPlanetHover}
        onPlanetMove={onPlanetMove}
        onPlanetLeave={onPlanetLeave}
        onPlanetClick={onPlanetClick}
        onSelectObject={onSelectObject}
      />
    </div>
  );
}
