import React from "react";
import { ASTRO_WHEEL_TEXT_FONT } from "./astroWheelPresentation";
import { AstrolabeAspectGlyph } from "./astroGlyphVectors";
import type { AstrolabePalette } from "./astroWheelPalettes";
import type { AstrolabeAspectItem, SelectedAspectDetail } from "./astrolabeWheelGeometry";

export function AstrolabeAspectsLayer({
  palette,
  astrolabeAspects,
  activeAspectFilter,
  pairFocus,
  activeSingleAspectKey,
  focusPlanetId,
  hasAspectFocus,
  mobileClean,
  compact,
  glowId,
  selectedAspectKey,
  onHoverAspectKey,
  onSelectAspect,
}: {
  palette: AstrolabePalette;
  astrolabeAspects: readonly AstrolabeAspectItem[];
  activeAspectFilter: number | null;
  pairFocus: [string, string] | null;
  activeSingleAspectKey: string | null;
  focusPlanetId: string | null;
  hasAspectFocus: boolean;
  mobileClean: boolean;
  compact: boolean;
  glowId: string;
  selectedAspectKey: string | null;
  onHoverAspectKey: React.Dispatch<React.SetStateAction<string | null>>;
  onSelectAspect?: (aspect: SelectedAspectDetail | null) => void;
}) {
  return (
    <g className="astrolabe-aspect-web">
      {astrolabeAspects.map((asp) => {
        const isFilterMatch = activeAspectFilter === null || asp.aspDeg === activeAspectFilter;
        const isPairMatch = Boolean(
          pairFocus &&
            ((asp.p1.id === pairFocus[0] && asp.p2.id === pairFocus[1]) ||
              (asp.p1.id === pairFocus[1] && asp.p2.id === pairFocus[0])),
        );
        const isExactKeyMatch = activeSingleAspectKey === asp.key;
        const isPlanetMatch = Boolean(
          focusPlanetId && (asp.p1.id === focusPlanetId || asp.p2.id === focusPlanetId),
        );
        const isActive = activeSingleAspectKey
          ? isExactKeyMatch
          : pairFocus
            ? isPairMatch
            : focusPlanetId
              ? isPlanetMatch
              : activeAspectFilter !== null
                ? isFilterMatch
                : false;

        const orbVal = typeof asp.orb === "number" ? Math.abs(asp.orb) : null;
        const isTight = orbVal !== null && orbVal <= (mobileClean ? 1.5 : 1.0);
        const isWide = orbVal !== null && orbVal > (mobileClean ? 4.0 : 3.5);
        const isMinor = asp.aspDeg === 30 || asp.aspDeg === 45 || asp.aspDeg === 150;
        const isHard = asp.aspDeg === 90 || asp.aspDeg === 180 || asp.aspDeg === 45;

        const idleOpacity = isMinor
          ? 0.42
          : mobileClean
            ? isTight
              ? 0.98
              : isWide
                ? 0.5
                : 0.8
            : isTight
              ? 0.96
              : isWide
                ? 0.48
                : 0.78;
        const opacity = hasAspectFocus ? (isActive ? 1 : 0.08) : idleOpacity;
        const strokeW = isExactKeyMatch
          ? 3.1
          : isActive
            ? 2.85
            : isMinor
              ? 0.95
              : isTight
                ? mobileClean
                  ? 2.35
                  : 2.4
                : isWide
                  ? mobileClean
                    ? 1.15
                    : 1.2
                  : mobileClean
                    ? 1.65
                    : 1.7;
        const dash = isMinor && !isActive
          ? "3 3"
          : mobileClean
            ? undefined
            : isHard && !isTight && !isActive
              ? "5 3"
              : isWide && !isActive
                ? "2.5 2.5"
                : undefined;
        const aspectState = hasAspectFocus ? (isActive ? "active" : "dimmed") : "idle";
        const p1Zh = asp.p1.zh || asp.p1.id;
        const p2Zh = asp.p2.zh || asp.p2.id;
        const aspectLabel = `${p1Zh} ${asp.sym} ${p2Zh}${orbVal !== null ? ` · 误差 ${orbVal.toFixed(1)}°` : ""}`;

        return (
          <g
            key={asp.key}
            className={`aspect-chord-group${isActive ? " is-active" : hasAspectFocus ? " is-dimmed" : ""}`}
            data-single-aspect={asp.key}
            data-mobile-aspect={compact ? asp.key : undefined}
            data-aspect-state={aspectState}
            opacity={opacity}
            onMouseEnter={() => onHoverAspectKey(asp.key)}
            onMouseLeave={() => onHoverAspectKey((prev) => (prev === asp.key ? null : prev))}
            onClick={(e) => {
              e.stopPropagation();
              if (selectedAspectKey === asp.key) {
                onSelectAspect?.(null);
              } else {
                onSelectAspect?.({
                  p1Id: asp.p1.id,
                  p1Zh,
                  p2Id: asp.p2.id,
                  p2Zh,
                  aspDeg: asp.aspDeg,
                  orb: orbVal ?? undefined,
                  color: asp.color,
                });
              }
            }}
          >
            <line
              x1={asp.c1.x}
              y1={asp.c1.y}
              x2={asp.c2.x}
              y2={asp.c2.y}
              stroke="transparent"
              strokeWidth={compact ? 18 : 13}
              style={{ cursor: "pointer" }}
            >
              <title>{aspectLabel}</title>
            </line>
            <line
              className="aspect-chord-line"
              x1={asp.c1.x}
              y1={asp.c1.y}
              x2={asp.c2.x}
              y2={asp.c2.y}
              stroke={asp.color}
              strokeWidth={strokeW}
              strokeLinecap="round"
              strokeDasharray={dash}
              filter={isActive || isTight ? `url(#${glowId})` : undefined}
              pointerEvents="none"
            />
            <circle cx={asp.c1.x} cy={asp.c1.y} r={isActive ? 3.6 : isTight ? 2.5 : 1.9} fill={asp.color} pointerEvents="none" />
            <circle cx={asp.c2.x} cy={asp.c2.y} r={isActive ? 3.6 : isTight ? 2.5 : 1.9} fill={asp.color} pointerEvents="none" />

            {isActive && (
              <g transform={`translate(${asp.mid.x} ${asp.mid.y})`} pointerEvents="none">
                <rect
                  x={orbVal !== null ? -24 : -11}
                  y={-10}
                  width={orbVal !== null ? 48 : 22}
                  height={20}
                  rx={10}
                  fill={palette.pillBg}
                  stroke={asp.color}
                  strokeWidth="1.3"
                />
                <AstrolabeAspectGlyph
                  degree={asp.aspDeg}
                  x={orbVal !== null ? -13 : 0}
                  y={0}
                  size={12}
                  color={asp.color}
                  strokeWidth={2.1}
                />
                {orbVal !== null && (
                  <text
                    className="wheel-tabular-num"
                    x={9}
                    y={0.5}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={palette.textPrimary}
                    fontSize="10"
                    fontWeight="600"
                    fontFamily={ASTRO_WHEEL_TEXT_FONT}
                  >
                    {orbVal.toFixed(1)}°
                  </text>
                )}
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}
