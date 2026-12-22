import React, { useId } from "react";
import { DI_ZI, SI_HUA_COLORS, SI_HUA_MAP, SI_HUA_NAMES, ZI_GRID_POS, type ZiWeiHouseData } from "./ziweiConstants";
import type { SiHuaTable } from "./ziweiDisplayOverrides";

type Point = { x: number; y: number };
type OppositeHua = { from: number; to: number; hua: string; star: string };

// 十二宫与中宫相接的边或角。中宫自身是 SVG 的 0..100 坐标系。
function innerPoint(index: number): Point {
  const pos = ZI_GRID_POS[index];
  const clamp = (value: number) => Math.max(0, Math.min(100, value));
  return { x: clamp((pos.col - 0.5) * 50), y: clamp((pos.row - 0.5) * 50) };
}

function oppositeHuas(houses: Map<number, ZiWeiHouseData>, table: SiHuaTable): OppositeHua[] {
  const result: OppositeHua[] = [];
  for (let from = 0; from < 12; from += 1) {
    const to = (from + 6) % 12;
    const source = houses.get(from);
    const target = houses.get(to);
    const row = source && table[source.ganzi?.charAt(0)];
    if (!row || !target) continue;
    for (const star of [...(target.starsMain || []), ...(target.starsAssist || [])]) {
      const index = row.indexOf(star.name);
      if (index >= 0) result.push({ from, to, hua: SI_HUA_NAMES[index], star: star.name });
    }
  }
  return result;
}

function arrowPoints(arrow: OppositeHua, arrows: OppositeHua[]): { start: Point; end: Point } {
  // 同一对宫的双向和多颗化星分道，避免箭头重叠。
  const pair = arrows.filter((item) => item.from % 6 === arrow.from % 6);
  const lane = pair.indexOf(arrow) - (pair.length - 1) / 2;
  const first = innerPoint(arrow.from % 6);
  const second = innerPoint(arrow.from % 6 + 6);
  const length = Math.hypot(second.x - first.x, second.y - first.y);
  const dx = -(second.y - first.y) / length * lane * 2.5;
  const dy = (second.x - first.x) / length * lane * 2.5;
  const from = innerPoint(arrow.from);
  const to = innerPoint(arrow.to);
  const inset = (value: number) => Math.max(2, Math.min(98, value));
  return {
    start: { x: inset(from.x + dx), y: inset(from.y + dy) },
    end: { x: inset(to.x + dx), y: inset(to.y + dy) },
  };
}

export interface ZiWeiFlightLine {
  from: number;
  to: number;
  hua: string;
  star: string;
}

function flightPoints(
  flight: ZiWeiFlightLine,
  allFlights: ZiWeiFlightLine[],
): { start: Point; end: Point } {
  const samePair = allFlights.filter((item) => item.from === flight.from && item.to === flight.to);
  const lane = samePair.indexOf(flight) - (samePair.length - 1) / 2;
  const from = innerPoint(flight.from);
  const to = innerPoint(flight.to);
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const dx = (-(to.y - from.y) / length) * lane * 2.2;
  const dy = ((to.x - from.x) / length) * lane * 2.2;
  const inset = (value: number) => Math.max(2, Math.min(98, value));
  return {
    start: { x: inset(from.x + dx), y: inset(from.y + dy) },
    end: { x: inset(to.x + dx), y: inset(to.y + dy) },
  };
}

export function ZiWeiIndicatorLines({
  houses,
  selectedZi,
  hoveredZi = null,
  relations,
  chartType,
  showOpposite,
  sihuaMap = SI_HUA_MAP,
  houseNameByZi,
  flightTargets = [],
  plainMode = false,
}: {
  houses: Map<number, ZiWeiHouseData>;
  selectedZi: number;
  hoveredZi?: number | null;
  relations: { dui: number; san1: number; san2: number };
  chartType: 0 | 1;
  showOpposite: boolean;
  sihuaMap?: SiHuaTable;
  houseNameByZi?: Map<number, string>;
  flightTargets?: ZiWeiFlightLine[];
  plainMode?: boolean;
}) {
  const id = useId().replace(/:/g, "");
  const focusZi = hoveredZi ?? selectedZi;
  const activeRel =
    hoveredZi !== null && hoveredZi !== undefined
      ? {
          dui: (hoveredZi + 6) % 12,
          san1: (hoveredZi + 4) % 12,
          san2: (hoveredZi + 8) % 12,
        }
      : relations;
  const selected = houses.get(focusZi);
  const san1 = houses.get(activeRel.san1);
  const san2 = houses.get(activeRel.san2);
  const opposite = houses.get(activeRel.dui);
  const name = (index: number) => houseNameByZi?.get(index) || houses.get(index)?.name || DI_ZI[index];
  const trinePoints = [focusZi, activeRel.san1, activeRel.san2].map(innerPoint);
  const transformations = oppositeHuas(houses, sihuaMap);
  const description = transformations.map(({ from, to, hua, star }) =>
    `${houses.get(from)?.ganzi}化${hua}入${houses.get(to)?.ganzi}（${star}）`).join("；");
  const from = innerPoint(focusZi);
  const to = innerPoint(activeRel.dui);
  const externalFlights = flightTargets.filter((f) => f.from !== f.to);

  return (
    <div className="ziwei-lines-layer">
      {selected && san1 && san2 && (
        <svg className="ziwei-trine-lines-svg" viewBox="0 0 100 100" preserveAspectRatio="none"
          role="img" aria-label={`三合会照：${name(focusZi)}、${name(activeRel.san1)}、${name(activeRel.san2)}`}>
          <polygon
            points={trinePoints.map(({ x, y }) => `${x},${y}`).join(" ")}
            fill="none"
            stroke="var(--ziwei-center-halo, var(--ziwei-board-tray))"
            strokeOpacity="0.82"
            strokeWidth="3.2"
            vectorEffect="non-scaling-stroke"
          />
          <polygon
            points={trinePoints.map(({ x, y }) => `${x},${y}`).join(" ")}
            fill="var(--xy-accent)"
            fillOpacity="0.035"
            stroke="var(--xy-accent)"
            strokeOpacity="0.72"
            strokeWidth="1.45"
            strokeDasharray="4 3"
            vectorEffect="non-scaling-stroke"
          />
          {chartType === 1 && showOpposite && opposite && (
            <>
              <line
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke="var(--ziwei-center-halo, var(--ziwei-board-tray))"
                strokeOpacity="0.82"
                strokeWidth="3.2"
                vectorEffect="non-scaling-stroke"
              />
              <line
                className="ziwei-focus-opposite-line"
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke="var(--xy-seal)"
                strokeOpacity="0.7"
                strokeWidth="1.45"
                strokeDasharray="3.5 3"
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
          {/* Horological reticle anchor nodes at 三方四正 vertices */}
          <circle
            className="ziwei-anchor-halo"
            cx={trinePoints[0].x}
            cy={trinePoints[0].y}
            r="2.6"
            fill="none"
            stroke="var(--xy-accent)"
            strokeOpacity="0.72"
            strokeWidth="1.1"
            vectorEffect="non-scaling-stroke"
          />
          <circle
            className="ziwei-anchor-core"
            cx={trinePoints[0].x}
            cy={trinePoints[0].y}
            r="1.2"
            fill="var(--xy-seal)"
          />
          {trinePoints.slice(1).map((pt, idx) => (
            <circle
              key={`trine-node-${idx}`}
              className="ziwei-trine-node"
              cx={pt.x}
              cy={pt.y}
              r="1.2"
              fill="var(--xy-accent)"
              fillOpacity="0.88"
            />
          ))}
          {showOpposite && opposite && (
            <circle
              className="ziwei-opposite-node"
              cx={to.x}
              cy={to.y}
              r="1.3"
              fill="var(--xy-seal)"
              fillOpacity="0.85"
            />
          )}
        </svg>
      )}
      {chartType === 0 && showOpposite && selected && opposite && (
        <svg className="ziwei-aspect-lines-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="var(--ziwei-center-halo, var(--ziwei-board-tray))"
            strokeOpacity="0.82" strokeWidth="3.2" vectorEffect="non-scaling-stroke" />
          <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="var(--xy-seal)"
            strokeOpacity="0.72" strokeWidth="1.45" strokeDasharray="3.5 3" vectorEffect="non-scaling-stroke" />
          <circle cx={to.x} cy={to.y} r="1.45" fill="var(--xy-seal)" fillOpacity="0.92" />
        </svg>
      )}
      {!plainMode && externalFlights.length > 0 && (
        <svg className="ziwei-sihua-flight-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            {SI_HUA_NAMES.map((hua) => (
              <marker key={`fl-${hua}`} id={`${id}-fl-${hua}`} viewBox="0 0 10 10" refX="8.5" refY="5"
                markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 1.5 1.5 L 8.5 5 L 1.5 8.5" fill="none" stroke={SI_HUA_COLORS[hua].bg} strokeWidth="1.65" />
              </marker>
            ))}
          </defs>
          {externalFlights.map((flight, idx) => {
            const { start, end } = flightPoints(flight, externalFlights);
            const color = SI_HUA_COLORS[flight.hua]?.bg || "var(--xy-accent)";
            return (
              <g key={`flight-${flight.from}-${flight.to}-${flight.hua}-${idx}`}>
                <line
                  x1={start.x}
                  y1={start.y}
                  x2={end.x}
                  y2={end.y}
                  stroke="var(--ziwei-center-halo, var(--ziwei-board-tray))"
                  strokeOpacity="0.82"
                  strokeWidth="3.4"
                  vectorEffect="non-scaling-stroke"
                />
                <line
                  data-ziwei-flight-hua=""
                  data-hua={flight.hua}
                  data-star={flight.star}
                  x1={start.x}
                  y1={start.y}
                  x2={end.x}
                  y2={end.y}
                  stroke={color}
                  strokeOpacity="0.84"
                  strokeWidth="1.6"
                  vectorEffect="non-scaling-stroke"
                  markerEnd={`url(#${id}-fl-${flight.hua})`}
                />
              </g>
            );
          })}
        </svg>
      )}
      {!plainMode && transformations.length > 0 && (
        <svg className="ziwei-opposite-hua-svg" viewBox="0 0 100 100" preserveAspectRatio="none"
          role="img" aria-label={`对宫四化：${description}`}>
          <defs>
            {SI_HUA_NAMES.map((hua) => (
              <marker key={hua} id={`${id}-${hua}`} viewBox="0 0 10 10" refX="9" refY="5"
                markerWidth="5.5" markerHeight="5.5" orient="auto">
                <path d="M 1 1 L 9 5 L 1 9" fill="none" stroke={SI_HUA_COLORS[hua].bg} strokeWidth="1.5" />
              </marker>
            ))}
          </defs>
          {transformations.map((arrow, index) => {
            const { start, end } = arrowPoints(arrow, transformations);
            const touchesFocus = arrow.from === focusZi || arrow.to === focusZi;
            return <line key={`${arrow.from}-${arrow.to}-${arrow.hua}-${arrow.star}-${index}`}
              data-ziwei-opposite-hua="" data-from={DI_ZI[arrow.from]} data-to={DI_ZI[arrow.to]}
              data-hua={arrow.hua} data-star={arrow.star}
              x1={start.x} y1={start.y} x2={end.x} y2={end.y}
              stroke={SI_HUA_COLORS[arrow.hua].bg}
              strokeOpacity={touchesFocus ? "0.78" : "0.24"}
              strokeWidth={touchesFocus ? "1.4" : "0.95"}
              vectorEffect="non-scaling-stroke"
              markerEnd={`url(#${id}-${arrow.hua})`} />;
          })}
        </svg>
      )}
    </div>
  );
}
