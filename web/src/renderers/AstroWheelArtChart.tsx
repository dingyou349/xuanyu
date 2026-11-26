import React from "react";
import { Button } from "../components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "../components/ui/popover";
import {
  ASTRO_GLYPHS,
  UNICODE_FALLBACK,
  ZODIAC_SIGNS,
  PLANET_ZH,
  splitReferenceDegree,
} from "./astro/astroConstants";
import { ZodiacGlyph } from "./astro/ZodiacGlyph";
import { isStarSelected } from "./AstroSettingsSidebar";
import { WHEEL_ART_OPTIONS, type SharedWheelArt } from "./astroSettings/wheelArtStore";
import type { ThemeId } from "../theme";
// @ts-expect-error The reference label and glyph tables are JavaScript modules.
import {AstroMsg, AstroMsgCN} from './astroClassical/astroText';

export type WheelArtType = SharedWheelArt;

// ─────────────────────────────────────────────────────────────────────────────
// PC Edition AstroWheelArtChart Geometry Constants & Data Structures
// ─────────────────────────────────────────────────────────────────────────────

// 希腊盘 (井字 3×3): 槽位=宫号, 1 宫恒左中, 逆时针排列
const HELLENISTIC_HOUSE_LABEL_POSITIONS: Record<number, [number, number]> = {
  1: [5, 50],
  2: [5, 88],
  3: [12, 95],
  4: [50, 95],
  5: [88, 95],
  6: [95, 88],
  7: [95, 50],
  8: [95, 12],
  9: [88, 5],
  10: [50, 5],
  11: [12, 5],
  12: [5, 12],
};

const HELLENISTIC_SIGN_BADGE_POSITIONS: Record<number, [number, number]> = {
  1: [29, 50],
  2: [27, 70],
  3: [30, 73],
  4: [50, 71],
  5: [70, 73],
  6: [73, 70],
  7: [71, 50],
  8: [73, 30],
  9: [70, 27],
  10: [50, 29],
  11: [30, 27],
  12: [27, 30],
};

const HELLENISTIC_OBJECT_ANCHOR_POSITIONS: Record<number, [number, number, number, number]> = {
  1: [16.7, 50, 18, 16],
  2: [11.5, 77.5, 14, 14],
  3: [22.5, 88.5, 14, 14],
  4: [50, 83.5, 18, 16],
  5: [77.5, 88.5, 14, 14],
  6: [88.5, 77.5, 14, 14],
  7: [83.5, 50, 18, 16],
  8: [88.5, 22.5, 14, 14],
  9: [77.5, 11.5, 14, 14],
  10: [50, 16.5, 18, 16],
  11: [22.5, 11.5, 14, 14],
  12: [11.5, 22.5, 14, 14],
};

// 北印度盘 (North Indian Lagna Kundali): 1 宫恒顶中菱形
const NORTHART_HOUSE_LABEL_POSITIONS: Record<number, [number, number]> = {
  1: [50, 5],
  2: [12, 5],
  3: [5, 12],
  4: [8, 50],
  5: [5, 88],
  6: [12, 95],
  7: [50, 95],
  8: [88, 95],
  9: [95, 88],
  10: [92, 50],
  11: [95, 12],
  12: [88, 5],
};

const NORTHART_SIGN_BADGE_POSITIONS: Record<number, [number, number]> = {
  1: [50, 39],
  2: [25, 20],
  3: [20, 25],
  4: [40, 50],
  5: [20, 75],
  6: [25, 80],
  7: [50, 61],
  8: [75, 80],
  9: [80, 75],
  10: [60, 50],
  11: [80, 25],
  12: [75, 20],
};

const NORTHART_OBJECT_ANCHOR_POSITIONS: Record<number, [number, number, number, number]> = {
  1: [50, 25, 18, 16],
  2: [25, 12, 14, 14],
  3: [12, 25, 13, 16],
  4: [25, 50, 16, 17],
  5: [12, 75, 13, 16],
  6: [25, 88, 14, 14],
  7: [50, 75, 18, 16],
  8: [75, 88, 14, 14],
  9: [88, 75, 13, 16],
  10: [75, 50, 16, 17],
  11: [88, 25, 13, 16],
  12: [75, 12, 14, 14],
};

// 中世纪盘 (Medieval Square Chart): 12 三角逆时针, 1 宫恒左中
const MEDIEVAL_HOUSE_LABEL_POSITIONS: Record<number, [number, number]> = {
  1: [22.5, 50],
  2: [20, 76.5],
  3: [23.5, 80],
  4: [50, 77.5],
  5: [76.5, 80],
  6: [80, 76.5],
  7: [77.5, 50],
  8: [80, 23.5],
  9: [76.5, 20],
  10: [50, 22.5],
  11: [23.5, 20],
  12: [20, 23.5],
};

const MEDIEVAL_SIGN_BADGE_POSITIONS: Record<number, [number, number]> = {
  1: [12.5, 37.5],
  2: [12.5, 62.5],
  3: [12.5, 87.5],
  4: [37.5, 87.5],
  5: [62.5, 87.5],
  6: [87.5, 87.5],
  7: [87.5, 62.5],
  8: [87.5, 37.5],
  9: [87.5, 12.5],
  10: [62.5, 12.5],
  11: [37.5, 12.5],
  12: [12.5, 12.5],
};

const MEDIEVAL_OBJECT_ANCHOR_POSITIONS: Record<number, [number, number, number, number]> = {
  1: [16.5, 50, 11, 16],
  2: [8.3, 75, 10, 14],
  3: [25, 91.7, 14, 10],
  4: [50, 83.5, 14, 10],
  5: [75, 91.7, 14, 10],
  6: [91.7, 75, 10, 14],
  7: [83.5, 50, 11, 16],
  8: [91.7, 25, 10, 14],
  9: [75, 8.3, 14, 10],
  10: [50, 16.5, 14, 10],
  11: [25, 8.3, 14, 10],
  12: [8.3, 25, 10, 14],
};

// 南印度盘 (South Indian 4×4 Grid): 星座固定, 宫号随 ASC 旋转
const SOUTHART_SIGN_GRID = [
  [12, 1, 2, 3],
  [11, null, null, 4],
  [10, null, null, 5],
  [9, 8, 7, 6],
];

type HouseArea = readonly [left: number, top: number, width: number, height: number];
type AngularArt = Exclude<WheelArtType, "classic" | "southIndian">;

// Inscribed rectangles keep the header and point list within each house's outline.
// Coordinates are percentages following the fixed house order of each geometry.
const HOUSE_CONTENT_AREAS: Record<AngularArt, readonly HouseArea[]> = {
  hellenistic: [
    [3, 36, 27, 28], [2, 69, 12, 15], [16, 85, 14, 13], [36, 69, 28, 28],
    [70, 85, 14, 13], [86, 69, 12, 15], [70, 36, 27, 28], [86, 16, 12, 15],
    [70, 2, 14, 13], [36, 3, 28, 28], [16, 2, 14, 13], [2, 16, 12, 15],
  ],
  medieval: [
    [3, 41, 13, 18], [2, 66.5, 14, 17], [13, 87.5, 24, 11], [38, 77, 24, 10.5],
    [63, 87.5, 24, 11], [84, 66.5, 14, 17], [84, 41, 13, 18], [84, 16.5, 14, 17],
    [63, 1.5, 24, 11], [38, 12.5, 24, 10.5], [13, 1.5, 24, 11], [2, 16.5, 14, 17],
  ],
  northIndian: [
    [38, 13, 24, 24], [12, 2, 26, 9.5], [2, 17, 14, 16], [13, 38, 24, 24],
    [2, 67, 14, 16], [12, 88.5, 26, 9.5], [38, 63, 24, 24], [62, 88.5, 26, 9.5],
    [84, 67, 14, 16], [63, 38, 24, 24], [84, 17, 14, 16], [62, 2, 26, 9.5],
  ],
};

type WheelArtPoint = {
  id: string;
  zh: string;
  glyph: string;
  deg: number;
  min: number;
  signDeg: number;
  isRetrograde: boolean;
  isAngle: boolean;
};

function pointLabel(point: WheelArtPoint): string {
  return `${point.zh || point.id} ${point.deg}°${String(point.min).padStart(2, "0")}′${point.isRetrograde ? " 逆行" : ""}`;
}

function HousePointList({
  houseNumber, signName, points, hiddenCount, onSelectObject,
}: {
  houseNumber: number;
  signName: string;
  points: WheelArtPoint[];
  hiddenCount: number;
  onSelectObject?: AstroWheelArtChartProps["onSelectObject"];
}) {
  const trigger = React.useRef<HTMLButtonElement>(null);
  const transferredFocus = React.useRef(false);
  const [open, setOpen] = React.useState(false);
  return <Popover open={open} onOpenChange={(next) => {
    if (next) transferredFocus.current = false;
    setOpen(next);
  }}>
    <PopoverTrigger
      ref={trigger}
      render={<Button variant="ghost" size="xs" />}
      className="wheelart-more-points"
      aria-label={`第${houseNumber}宫：查看全部${points.length}颗星体`}
    >+{hiddenCount}</PopoverTrigger>
    <PopoverContent className="max-h-[min(45dvh,24rem)] w-52 overflow-y-auto"
      finalFocus={() => transferredFocus.current ? false : trigger.current}>
      <PopoverTitle>第{houseNumber}宫 · {signName}座</PopoverTitle>
      <ul className="m-0 list-none space-y-0.5 p-0">
        {points.map((point, index) => <li key={`${point.id}-${index}`}>
          {onSelectObject
            ? <Button type="button" variant="ghost" size="field" className="w-full justify-start px-2 text-left tabular-nums"
                onClick={(event) => {
                  transferredFocus.current = onSelectObject(point, trigger.current ?? event.currentTarget) === true;
                  setOpen(false);
                }}>{pointLabel(point)}</Button>
            : <span className="block px-2 py-1 tabular-nums">{pointLabel(point)}</span>}
        </li>)}
      </ul>
    </PopoverContent>
  </Popover>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function normalizeDegree(lon: number): number {
  const num = Number(lon);
  if (!Number.isFinite(num)) return 0;
  return ((num % 360) + 360) % 360;
}

function splitDegree(deg: number): [number, number] {
  const d = Math.floor(deg);
  const m = Math.floor((deg - d) * 60);
  return [d, m];
}

function getObjectSignNumber(obj: any): number | null {
  const byName = ZODIAC_SIGNS.findIndex(sign => sign.id === obj?.sign);
  if (byName >= 0) return byName + 1;
  return obj?.lon !== undefined && obj?.lon !== null
    ? Math.floor(normalizeDegree(obj.lon) / 30) + 1 : null;
}

function getAscSignNumber(chartObj: any, referenceAppearance = false): number {
  const r = chartObj?.result || chartObj || {};
  const c = r.chart || {};
  if (referenceAppearance) {
    const asc = Array.isArray(c.objects) ? c.objects.find((o: any) => o?.id === 'Asc') : null;
    const sign = getObjectSignNumber(asc);
    if (sign) return sign;
  }
  const houses = Array.isArray(c.houses) ? c.houses : [];
  const house1 = houses.find((h: any) => h.id === "House1") || houses[0];
  if (referenceAppearance) {
    const sign = getObjectSignNumber(house1);
    if (sign) return sign;
  }
  if (house1 && house1.lon !== undefined && house1.lon !== null) {
    return Math.floor(normalizeDegree(house1.lon) / 30) + 1;
  }
  return 1;
}

function signNumberForHouse(houseNumber: number, ascSignNumber: number): number {
  return ((ascSignNumber + houseNumber - 2) % 12) + 1;
}

function getHouseNumberForSign(signNumber: number, ascSignNumber: number): number {
  return ((signNumber - ascSignNumber + 12) % 12) + 1;
}

function getArtCuspParts(chartObj: any, houseNumber: number, referenceAppearance = false) {
  const r = chartObj?.result || chartObj || {};
  const c = r.chart || {};
  const houses = Array.isArray(c.houses) ? c.houses : [];
  const house = houses.find((item: any) => item && item.id === `House${houseNumber}`);
  if (!house || house.lon === undefined || house.lon === null) return null;

  const lon = normalizeDegree(house.lon);
  const inSign = lon % 30;
  const [deg, min] = referenceAppearance ? splitReferenceDegree(inSign) : splitDegree(inSign);
  if (referenceAppearance && deg === 0 && min === 0) return null;
  return {
    deg: `${deg}°`,
    min: `${String(min).padStart(2, "0")}′`,
  };
}

export interface AstroWheelArtChartProps {
  chartData: any;
  wheelArt: WheelArtType;
  theme?: ThemeId;
  settings?: any;
  onPlanetHover?: (planetId: string, e: React.MouseEvent) => void;
  onPlanetMove?: (e: React.MouseEvent) => void;
  onPlanetLeave?: () => void;
  onSelectObject?: (obj: any, trigger: HTMLElement) => boolean | void;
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
  onSelectObject,
  selectedId,
}: AstroWheelArtChartProps) {
  const r = chartData?.result || chartData || {};
  const c = r.chart || {};
  const referenceAppearance = settings?.referencePalette === true;
  const artLabel = WHEEL_ART_OPTIONS.find(option => option.value === wheelArt)?.label;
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

  let rawObjects: any[] = Array.isArray(c.objects)
    ? c.objects
    : typeof r.planets === "object" && r.planets
    ? Object.values(r.planets)
    : [];
  if (referenceAppearance) {
    const lots = Array.isArray(r.lots) ? r.lots : Array.isArray(chartData?.lots) ? chartData.lots : [];
    rawObjects = rawObjects.concat(lots);
  }

  const showDegrees = settings?.showDegrees ?? true;
  const showPlanets = settings?.showPlanets ?? true;

  // Group planets by sign
  const objectsBySign: Record<number, WheelArtPoint[]> = {};
  for (let i = 1; i <= 12; i++) {
    objectsBySign[i] = [];
  }

  if (showPlanets || referenceAppearance) {
    const selected = new Set<string>();
    if (referenceAppearance) {
      const stars = Array.isArray(settings?.visibleStars) ? settings.visibleStars : [];
      const lots = Array.isArray(settings?.visibleLots) ? settings.visibleLots : [];
      stars.forEach((id: string) => selected.add(id));
      lots.forEach((id: string) => selected.add(id));
      if (stars.length) { selected.add('Asc'); selected.add('MC'); }
    }
    rawObjects.forEach((obj: any) => {
      if (!obj || (!referenceAppearance && (typeof obj.lon !== "number" || isNaN(obj.lon)))) return;
      const id = obj.id || obj.name || "";
      if (referenceAppearance ? (!obj.id || (selected.size > 0 && !selected.has(obj.id)))
        : (settings?.visibleStars && !isStarSelected(id, settings.visibleStars))) return;
      const signIdx = referenceAppearance ? getObjectSignNumber(obj) : Math.floor(normalizeDegree(obj.lon) / 30) + 1;
      if (!signIdx) return;
      const signDegRaw = obj.signlon !== undefined && obj.signlon !== null ? Number(obj.signlon) : normalizeDegree(obj.lon) % 30;
      const signDeg = referenceAppearance ? ((signDegRaw % 30) + 30) % 30 : signDegRaw;
      const [deg, min] = referenceAppearance ? splitReferenceDegree(signDeg) : splitDegree(signDeg);
      const isRetrograde = referenceAppearance ? Number(obj.lonspeed) < 0 :
        obj.movedir === "Retrograde" || (typeof obj.lonspeed === "number" && obj.lonspeed < 0);
      const glyph =
        ASTRO_GLYPHS.planets[obj.id] ||
        UNICODE_FALLBACK.planets[obj.id] ||
        (obj.id ? obj.id.slice(0, 2) : "");
      const zh = referenceAppearance ? (AstroMsgCN[obj.id] || obj.name || obj.id || '') : (PLANET_ZH[obj.id] || obj.id || "");
      const isAngle = obj.id === "Asc" || obj.id === "MC" || (!referenceAppearance && (obj.id === "Desc" || obj.id === "IC"));
      if (!referenceAppearance && isAngle && settings?.showAngles === false) return;

      objectsBySign[signIdx].push({
        ...obj,
        id,
        zh,
        glyph,
        deg,
        min,
        signDeg,
        isRetrograde,
        isAngle,
      });
    });

    // Sort objects by longitude in sign
    Object.keys(objectsBySign).forEach((key) => {
      objectsBySign[Number(key)].sort((a, b) => a.signDeg - b.signDeg);
    });
  }

  // Render an individual planet within a cell/anchor
  const renderObjectItem = (obj: WheelArtPoint, key: string) => {
    const label = pointLabel(obj);
    const pointAction = onSelectObject ? {
      role: "button",
      tabIndex: 0,
      "aria-label": label,
      "aria-pressed": selectedId === obj.id,
      "data-wheelart-point": obj.id,
      onClick: (event: React.MouseEvent<HTMLElement>) => onSelectObject(obj, event.currentTarget),
      onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelectObject(obj, event.currentTarget);
        }
      },
    } : undefined;
    if (referenceAppearance) {
      const glyph = AstroMsg[obj.id] || '';
      return <span key={key} className={`wheelart-obj-item ${obj.isAngle ? 'is-angle' : ''}`}
        title={label} {...pointAction}>
        <span className={`wheelart-obj-glyph${glyph ? ' is-glyph' : ''}`}>{glyph || String(obj.zh).slice(0,2)}</span>
        <span className="wheelart-obj-degree">{obj.deg}°{String(obj.min).padStart(2,'0')}′</span>
        {obj.isRetrograde && <span className="wheelart-obj-retro">R</span>}
      </span>;
    }
    const glyph = obj.isAngle ? "" : ASTRO_GLYPHS.planets[obj.id];
    const contents = <>
      <span className={`wheelart-obj-glyph${glyph ? " is-glyph" : ""}`}>
        {glyph || (obj.isAngle ? (obj.id === "Desc" ? "DSC" : obj.id.toUpperCase()) : obj.zh.slice(0, 2))}
      </span>
      {showDegrees && <span className="wheelart-obj-degree">{obj.deg}°<span className="wheelart-point-minute">{String(obj.min).padStart(2, "0")}′</span></span>}
      {obj.isRetrograde && <span className="wheelart-obj-retro" aria-hidden="true">R</span>}
    </>;
    const className = `wheelart-obj-item${obj.isAngle ? " is-angle" : ""}`;
    const hoverHandlers = {
      onMouseEnter: (event: React.MouseEvent) => onPlanetHover?.(obj.id, event),
      onMouseMove: onPlanetMove,
      onMouseLeave: onPlanetLeave,
    };
    return onSelectObject
      ? <Button key={key} variant="ghost" size="xs" type="button" className={className} title={label} aria-label={label}
          aria-pressed={selectedId === obj.id} data-wheelart-point={obj.id}
          onClick={(event) => onSelectObject(obj, event.currentTarget)} {...hoverHandlers}>{contents}</Button>
      : <span key={key} className={className} title={label} {...hoverHandlers}>{contents}</span>;
  };

  // Render objects group in an anchor slot
  const renderObjectsGroup = (objects: WheelArtPoint[], slotKey: string) => {
    return (
      <div className={`wheelart-objects-grid${referenceAppearance && objects.length > 3 ? ' is-very-dense' : ''}`}>
        {objects.map((obj, idx) => renderObjectItem(obj, `${slotKey}_${idx}`))}
      </div>
    );
  };

  const renderHouseContent = (houseNumber: number, signNumber: number, area?: HouseArea) => {
    const sign = ZODIAC_SIGNS[signNumber - 1];
    const points = objectsBySign[signNumber];
    const cusp = settings?.showCuspDegrees !== false ? getArtCuspParts(chartData, houseNumber) : null;
    const cuspLabel = cusp ? `${cusp.deg}${cusp.min}` : "";
    const title = `第${houseNumber}宫 · ${sign.zh}座${cuspLabel ? ` · ${cuspLabel}` : ""}`;
    const rowHeight = Math.max(boardSize < 300 ? 12.5 : 14, Math.min(boardSize * 0.035, 23));
    const contentHeight = boardSize * (area?.[3] ?? 25) / 100 - (area ? 0 : 9);
    const stripWidth = area && area[3] < 13 ? boardSize * area[2] / 100 : 0;
    const columns = stripWidth >= 168 ? 3 : stripWidth >= 62 ? 2 : 1;
    const slots = Math.max(1, Math.floor(contentHeight / rowHeight) - 1) * columns;
    const overflow = points.length > slots;
    const inlineOverflow = overflow && slots === 1;
    const shown = points.slice(0, overflow && !inlineOverflow ? slots - 1 : slots);
    const style = {
      "--wheelart-sign-color": sign.color,
      ...(area && {left: `${area[0]}%`, top: `${area[1]}%`, width: `${area[2]}%`, height: `${area[3]}%`}),
    } as React.CSSProperties;
    return <div className={`wheelart-sector${area ? "" : " south-cell"}`} data-house={houseNumber}
      data-angular={houseNumber % 3 === 1 || undefined} data-asc={houseNumber === 1 || undefined}
      data-narrow={Boolean(area && area[2] <= 14) || undefined} data-point-count={points.length}
      style={style} role="group" aria-label={title} title={title}>
      <div className="wheelart-sector-header">
        <span className="wheelart-house-number" aria-hidden="true">{houseNumber}</span>
        <ZodiacGlyph sign={signNumber} className="wheelart-sector-sign" />
        {cusp && <span className="wheelart-sector-cusp" aria-hidden="true">{cuspLabel}</span>}
      </div>
      <div className="wheelart-sector-points" data-inline-overflow={inlineOverflow || undefined} data-columns={columns > 1 ? columns : undefined}>
        {shown.map((point, index) => renderObjectItem(point, `${point.id}-${index}`))}
        {overflow && <HousePointList houseNumber={houseNumber} signName={sign.zh} points={points}
          hiddenCount={points.length - shown.length} onSelectObject={onSelectObject} />}
      </div>
    </div>;
  };

  const renderHouseSlot = (
    art: AngularArt,
    houseNumber: number,
    tables: {
      house: Record<number, [number, number]>;
      sign: Record<number, [number, number]>;
      anchor: Record<number, [number, number, number, number]>;
    }
  ) => {
    const signNumber = signNumberForHouse(houseNumber, ascSignNumber);
    if (!referenceAppearance) return <React.Fragment key={houseNumber}>
      {renderHouseContent(houseNumber, signNumber, HOUSE_CONTENT_AREAS[art][houseNumber - 1])}
    </React.Fragment>;
    const signObj = ZODIAC_SIGNS[signNumber - 1] || ZODIAC_SIGNS[0];
    const objects = objectsBySign[signNumber] || [];
    const labelPos = tables.house[houseNumber];
    const signPos = tables.sign[houseNumber];
    const anchorPos = tables.anchor[houseNumber];
    const cusp = getArtCuspParts(chartData, houseNumber, referenceAppearance);
    const isMedieval = art === "medieval";

    return (
      <div key={`${art}_house_${houseNumber}`} className="wheelart-slot-layer" title={`第${houseNumber}宫 · ${AstroMsgCN[signObj.id] || signObj.zh}`}>
        {/* House Roman Numeral Label */}
        <div
          className="wheelart-house-label"
          style={{ left: `${labelPos[0]}%`, top: `${labelPos[1]}%` }}
        >
          <div className="wheelart-roman-num">{houseNumber}</div>
        </div>

        {/* Zodiac Sign Badge */}
        <div
          className={`wheelart-sign-badge ${isMedieval ? "is-boxed" : ""}`}
          style={{ left: `${signPos[0]}%`, top: `${signPos[1]}%` }}
          aria-label={`${signNumber} ${AstroMsgCN[signObj.id] || signObj.zh}`}
        >
          {cusp && <span className="wheelart-cusp-text">{cusp.deg}</span>}
          <ZodiacGlyph sign={signNumber} className="wheelart-sign-sym" />
          {cusp && <span className="wheelart-cusp-text">{cusp.min}</span>}
        </div>

        {/* Planets Anchor Box */}
        <div
          className="wheelart-anchor-box"
          data-house={houseNumber}
          style={{
            left: `${anchorPos[0]}%`,
            top: `${anchorPos[1]}%`,
            width: `${isMedieval ? anchorPos[2] - 2 : anchorPos[2]}%`,
            height: `${isMedieval && ![1,7].includes(houseNumber) ? anchorPos[3] - 2 : anchorPos[3]}%`,
          }}
        >
          {renderObjectsGroup(objects, `${art}_${houseNumber}`)}
        </div>
      </div>
    );
  };

  const centerCaption = <>
    <ZodiacGlyph sign={ascSignNumber} className="wheelart-center-sign" />
    <div className="wheelart-center-title">{artLabel}</div>
    <div className="wheelart-center-subtitle">上升{ZODIAC_SIGNS[ascSignNumber - 1].zh}</div>
  </>;

  // 1. Hellenistic (希腊盘 · 3x3 井字方盘)
  const renderHellenistic = () => {
    const lines = (
      <>
        {!referenceAppearance && <rect className="wheelart-rising-sector" x="0" y="33.333" width="33.333" height="33.334" />}
        <rect x="0" y="0" width="100" height="100" />
        <line x1="33.333" y1="0" x2="33.333" y2="33.333" />
        <line x1="66.667" y1="0" x2="66.667" y2="33.333" />
        <line x1="33.333" y1="66.667" x2="33.333" y2="100" />
        <line x1="66.667" y1="66.667" x2="66.667" y2="100" />
        <line x1="0" y1="33.333" x2="33.333" y2="33.333" />
        <line x1="66.667" y1="33.333" x2="100" y2="33.333" />
        <line x1="0" y1="66.667" x2="33.333" y2="66.667" />
        <line x1="66.667" y1="66.667" x2="100" y2="66.667" />
        <line x1="0" y1="0" x2="33.333" y2="33.333" />
        <line x1="100" y1="0" x2="66.667" y2="33.333" />
        <line x1="0" y1="100" x2="33.333" y2="66.667" />
        <line x1="100" y1="100" x2="66.667" y2="66.667" />
        <rect x="33.333" y="33.333" width="33.334" height="33.334" className="wheelart-central-field" />
      </>
    );

    return (
      <div ref={boardRef} className="wheelart-board wheelart-hellenistic">
        <svg className="wheelart-lines-svg" viewBox="0 0 100 100" aria-hidden="true">
          {lines}
        </svg>
        {!referenceAppearance && <div className="wheelart-center-box">{centerCaption}</div>}
        {Object.keys(HELLENISTIC_HOUSE_LABEL_POSITIONS).map((h) =>
          renderHouseSlot("hellenistic", Number(h), {
            house: HELLENISTIC_HOUSE_LABEL_POSITIONS,
            sign: HELLENISTIC_SIGN_BADGE_POSITIONS,
            anchor: HELLENISTIC_OBJECT_ANCHOR_POSITIONS,
          })
        )}
      </div>
    );
  };

  // 2. Medieval (中世纪盘 · 12 三角方形盘)
  const renderMedieval = () => {
    const lines = (
      <>
        {!referenceAppearance && <polygon className="wheelart-rising-sector" points="0,50 25,25 25,75" />}
        <rect x="0" y="0" width="100" height="100" />
        <rect x="25" y="25" width="50" height="50" className="wheelart-central-field" />
        <line x1="0" y1="0" x2="25" y2="25" />
        <line x1="100" y1="0" x2="75" y2="25" />
        <line x1="100" y1="100" x2="75" y2="75" />
        <line x1="0" y1="100" x2="25" y2="75" />
        <line x1="50" y1="0" x2="25" y2="25" />
        <line x1="50" y1="0" x2="75" y2="25" />
        <line x1="100" y1="50" x2="75" y2="25" />
        <line x1="100" y1="50" x2="75" y2="75" />
        <line x1="50" y1="100" x2="25" y2="75" />
        <line x1="50" y1="100" x2="75" y2="75" />
        <line x1="0" y1="50" x2="25" y2="25" />
        <line x1="0" y1="50" x2="25" y2="75" />
      </>
    );

    return (
      <div ref={boardRef} className="wheelart-board wheelart-medieval">
        <svg className="wheelart-lines-svg" viewBox="0 0 100 100" aria-hidden="true">
          {lines}
        </svg>
        {!referenceAppearance && <div className="wheelart-center-box">{centerCaption}</div>}
        {Object.keys(MEDIEVAL_HOUSE_LABEL_POSITIONS).map((h) =>
          renderHouseSlot("medieval", Number(h), {
            house: MEDIEVAL_HOUSE_LABEL_POSITIONS,
            sign: MEDIEVAL_SIGN_BADGE_POSITIONS,
            anchor: MEDIEVAL_OBJECT_ANCHOR_POSITIONS,
          })
        )}
      </div>
    );
  };

  // 3. North Indian (北印度盘 · 菱形本命盘)
  const renderNorthIndian = () => {
    const lines = (
      <>
        {!referenceAppearance && <polygon className="wheelart-rising-sector" points="50,0 75,25 50,50 25,25" />}
        <rect x="0" y="0" width="100" height="100" />
        <polygon points="50,0 100,50 50,100 0,50" />
        <line x1="0" y1="0" x2="50" y2="50" />
        <line x1="100" y1="0" x2="50" y2="50" />
        <line x1="0" y1="100" x2="50" y2="50" />
        <line x1="100" y1="100" x2="50" y2="50" />
      </>
    );

    return (
      <div ref={boardRef} className="wheelart-board wheelart-north-indian">
        <svg className="wheelart-lines-svg" viewBox="0 0 100 100" aria-hidden="true">
          {lines}
        </svg>
        {Object.keys(NORTHART_HOUSE_LABEL_POSITIONS).map((h) =>
          renderHouseSlot("northIndian", Number(h), {
            house: NORTHART_HOUSE_LABEL_POSITIONS,
            sign: NORTHART_SIGN_BADGE_POSITIONS,
            anchor: NORTHART_OBJECT_ANCHOR_POSITIONS,
          })
        )}
      </div>
    );
  };

  // 4. South Indian (南印度盘 · 4×4 十二方格盘)
  const renderSouthIndian = () => {
    return (
      <div className="wheelart-board wheelart-south-indian" ref={boardRef}>
        {SOUTHART_SIGN_GRID.map((row, rIdx) =>
          row.map((signNum, cIdx) => {
            if (!signNum) return null;
            const houseNumber = getHouseNumberForSign(signNum, ascSignNumber);
            const position = { gridRow: rIdx + 1, gridColumn: cIdx + 1 };
            if (!referenceAppearance) return <div className="wheelart-south-slot" key={signNum} style={position}>
              {renderHouseContent(houseNumber, signNum)}
            </div>;
            const signObj = ZODIAC_SIGNS[signNum - 1];
            const objects = objectsBySign[signNum] || [];
            const cusp = getArtCuspParts(chartData, houseNumber, referenceAppearance);
            const isAscCell = houseNumber === 1;

            return (
              <div
                key={`south_cell_${signNum}`}
                className={`south-cell ${isAscCell ? "is-asc" : ""}`}
                style={position}
                title={`${AstroMsgCN[signObj.id] || signObj.zh} · 第${houseNumber}宫`}
              >
                <div className="south-cell-header"><div className="south-house-roman">{houseNumber}</div>{cusp && <div className="south-cusp-deg">{`${cusp.deg}${cusp.min}`}</div>}</div>
                <div className="south-cell-objects">
                  {objects.map((obj, idx) => renderObjectItem(obj, `south_${signNum}_${idx}`))}
                </div>
                <ZodiacGlyph className="south-sign-sym" sign={signNum} />
              </div>
            );
          })
        )}

        {/* Center 2×2 Box */}
        <div className="south-center-box">
          {referenceAppearance ? "命盘" : centerCaption}
        </div>
      </div>
    );
  };

  return (
    <div className={`wheelart-stage-shell ${referenceAppearance ? "reference-wheelart" : "workspace-wheelart"}`}
      data-art={wheelArt} data-theme={theme} role="group" aria-label={artLabel}>
      {wheelArt === "hellenistic" && renderHellenistic()}
      {wheelArt === "medieval" && renderMedieval()}
      {wheelArt === "northIndian" && renderNorthIndian()}
      {wheelArt === "southIndian" && renderSouthIndian()}
    </div>
  );
}
