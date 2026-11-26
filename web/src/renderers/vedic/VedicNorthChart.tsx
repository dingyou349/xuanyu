import { ZodiacGlyph } from "../astro/ZodiacGlyph";
import React, { useMemo } from 'react';
import {
  SIGN_NAMES,
  INDIA_PLANET_LABELS,
  INDIA_PLANET_CN_NAMES,
  INDIA_PLANET_COLORS,
} from './vedicConstants';
import { normalizeDegree } from './vedicDashaHelper';
import { VedicPlanetAction } from './VedicPlanetAction';
import { formatIndiaDegree, indiaAspectedSigns, indiaHouseCusp, indiaObjectGlyph, resolveIndiaLagnaSign } from './vedicChartDisplay';
import type { IndiaOverlayPoint } from './vedicChartDisplay';

export interface VedicNorthChartProps {
  chartObj: any;
  referenceObjects?: any[];
  chartnum?: number;
  label?: string;
  lagnaRef?: string;
  degreeDisplayMode?: 'degree' | 'full';
  planetGlyphMode?: 'text' | 'glyph';
  aspectSourceId?: string | null;
  aspectParadigm?: string;
  overlayPoint?: IndiaOverlayPoint;
  onPlanetClick?: (planetId: string) => void;
  ayanamsaLabel?: string;
  hsysLabel?: string;
  direction?: 'anticlockwise' | 'clockwise';
  compact?: boolean;
}

interface NorthSlotGeometry {
  slotId: number; // 1 to 12
  polygon: string;
  outerHousePos: [number, number]; // [x%, y%]
  innerSignPos: [number, number];  // [x%, y%]
  planetCenterPos: [number, number]; // [x%, y%]
}

// 12 Physical Slots in North Indian Diamond Chart:
// Slot 1: Top diamond (Ascendant default)
// Slot 2: Top-left triangle
// Slot 3: Left-top triangle
// Slot 4: Left diamond
// Slot 5: Left-bottom triangle
// Slot 6: Bottom-left triangle
// Slot 7: Bottom diamond
// Slot 8: Bottom-right triangle
// Slot 9: Right-bottom triangle
// Slot 10: Right diamond
// Slot 11: Right-top triangle
// Slot 12: Top-right triangle
const NORTH_SLOTS: NorthSlotGeometry[] = [
  {
    slotId: 1,
    polygon: '50,0 75,25 50,50 25,25',
    outerHousePos: [50, 5],
    innerSignPos: [50, 44],
    planetCenterPos: [50, 24],
  },
  {
    slotId: 2,
    polygon: '0,0 50,0 25,25',
    outerHousePos: [30, 5],
    innerSignPos: [37, 29],
    planetCenterPos: [28, 17],
  },
  {
    slotId: 3,
    polygon: '0,0 25,25 0,50',
    outerHousePos: [5, 30],
    innerSignPos: [29, 37],
    planetCenterPos: [17, 28],
  },
  {
    slotId: 4,
    polygon: '0,50 25,25 50,50 25,75',
    outerHousePos: [5, 50],
    innerSignPos: [44, 50],
    planetCenterPos: [25, 50],
  },
  {
    slotId: 5,
    polygon: '0,50 25,75 0,100',
    outerHousePos: [5, 70],
    innerSignPos: [29, 63],
    planetCenterPos: [17, 72],
  },
  {
    slotId: 6,
    polygon: '0,100 25,75 50,100',
    outerHousePos: [30, 95],
    innerSignPos: [37, 71],
    planetCenterPos: [28, 83],
  },
  {
    slotId: 7,
    polygon: '50,100 25,75 50,50 75,75',
    outerHousePos: [50, 95],
    innerSignPos: [50, 56],
    planetCenterPos: [50, 75],
  },
  {
    slotId: 8,
    polygon: '50,100 75,75 100,100',
    outerHousePos: [70, 95],
    innerSignPos: [63, 71],
    planetCenterPos: [72, 83],
  },
  {
    slotId: 9,
    polygon: '100,100 75,75 100,50',
    outerHousePos: [95, 70],
    innerSignPos: [71, 63],
    planetCenterPos: [83, 72],
  },
  {
    slotId: 10,
    polygon: '100,50 75,75 50,50 75,25',
    outerHousePos: [95, 50],
    innerSignPos: [56, 50],
    planetCenterPos: [75, 50],
  },
  {
    slotId: 11,
    polygon: '100,50 75,25 100,0',
    outerHousePos: [95, 30],
    innerSignPos: [71, 37],
    planetCenterPos: [83, 28],
  },
  {
    slotId: 12,
    polygon: '100,0 75,25 50,0',
    outerHousePos: [70, 5],
    innerSignPos: [63, 29],
    planetCenterPos: [72, 17],
  },
];

// Reference IndiaNorthChart NORTH_COMPACT_* anchors keep each label inside its own polygon.
const NORTH_COMPACT_LABEL = [[50,5.5],[12,5],[5,12],[7.5,50],[5,88],[12,95],[50,94.5],[88,95],[95,88],[92.5,50],[95,12],[88,5]];
const NORTH_COMPACT_SIGN = [[50,40],[25,20],[20,25],[40,50],[20,75],[25,80],[50,60],[75,80],[80,75],[60,50],[80,25],[75,20]];
const NORTH_COMPACT_OBJECTS = [[50,22.5,24,19],[26,10,16,12],[10,26,12,16],[22,50,20,24],[10,74,12,16],[26,90,16,12],[50,77.5,24,19],[74,90,16,12],[90,74,12,16],[78,50,20,24],[90,26,12,16],[74,10,16,12]];

export const VedicNorthChart: React.FC<VedicNorthChartProps> = ({
  chartObj,
  referenceObjects,
  chartnum = 1,
  label = '命盘',
  lagnaRef = 'asc',
  degreeDisplayMode = 'degree',
  planetGlyphMode = 'text',
  aspectSourceId = null,
  aspectParadigm = 'graha',
  overlayPoint,
  onPlanetClick,
  ayanamsaLabel = 'Lahiri / Chitrapaksha',
  hsysLabel = '整宫制 Whole Sign',
  direction = 'anticlockwise',
  compact = false,
}) => {
  const { objects, houses, ascSignNumber } = useMemo(() => {
    const rawObjects = chartObj?.chart?.objects || chartObj?.objects || [];
    const rawLots = chartObj?.lots || [];
    const rawHouses = chartObj?.chart?.houses || chartObj?.houses || [];
    const combined: any[] = [];
    rawObjects.forEach((obj: any) => { if (obj && obj.id) combined.push(obj); });
    rawLots.forEach((lot: any) => { if (lot && (lot.id || lot.name)) combined.push(lot); });
    const reference = referenceObjects ?? combined;

    return { objects: combined, houses: rawHouses, ascSignNumber: resolveIndiaLagnaSign(reference, rawHouses, lagnaRef) };
  }, [chartObj, lagnaRef, referenceObjects]);

  const aspectedSigns = useMemo(() => indiaAspectedSigns(chartObj, referenceObjects ?? objects, aspectSourceId, aspectParadigm),
    [chartObj, referenceObjects, objects, aspectSourceId, aspectParadigm]);

  // House -> list of objects
  const objectsByHouse = useMemo(() => {
    const byHouse: Record<number, any[]> = {};
    for (let h = 1; h <= 12; h++) byHouse[h] = [];

    objects.forEach((obj) => {
      const lon = obj.lon !== undefined ? normalizeDegree(obj.lon) : null;
      if (lon === null) return;
      const signNum = Math.floor(lon / 30) + 1;
      const houseNum = ((signNum - ascSignNumber + 12) % 12) + 1;
      byHouse[houseNum].push(obj);
    });

    return byHouse;
  }, [objects, ascSignNumber]);

  return (
    <div className="horosa-india-square-shell xq-chart-renderer xq-chart-renderer-india">
      <div className="horosa-india-square-board horosa-india-north-board">
        {/* SVG diamond grid lines */}
        <svg
          viewBox="0 0 100 100"
          className="horosa-india-diagram-lines"
          preserveAspectRatio="none"
        >
          {/* External border */}
          <rect x="0" y="0" width="100" height="100" fill="none" stroke="#6e5837" strokeWidth="0.8" />
          {/* Main X diagonals */}
          <line x1="0" y1="0" x2="100" y2="100" stroke="#6e5837" strokeWidth="0.8" />
          <line x1="100" y1="0" x2="0" y2="100" stroke="#6e5837" strokeWidth="0.8" />
          {/* Inner Diamond */}
          <polygon points="50,0 100,50 50,100 0,50" fill="none" stroke="#6e5837" strokeWidth="0.8" />

          {/* House surfaces */}
          {NORTH_SLOTS.map((slot) => {
            const h = direction === 'clockwise'
              ? slot.slotId === 1 ? 1 : ((14 - slot.slotId - 1) % 12) + 1
              : slot.slotId;
            const isAsc = h === 1;
            const signNum = ((ascSignNumber + h - 2) % 12) + 1;
            const isAspected = aspectedSigns.has(signNum);
            return (
              <polygon
                key={`north_poly_${slot.slotId}`}
                className="horosa-india-diagram-house"
                data-india-asc={isAsc ? '' : undefined}
                data-india-aspected-sign={isAspected ? signNum : undefined}
                points={slot.polygon}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>

        {/* 12 House Layers */}
        {NORTH_SLOTS.map((slot) => {
          // If direction is clockwise, slot 2 is house 12, slot 3 is house 11, etc.
          const h = direction === 'clockwise'
            ? slot.slotId === 1 ? 1 : ((14 - slot.slotId - 1) % 12) + 1
            : slot.slotId;

          const signNum = ((ascSignNumber + h - 2) % 12) + 1;
          const objs = objectsByHouse[h] || [];
          const outer = compact ? NORTH_COMPACT_LABEL[slot.slotId - 1] : slot.outerHousePos;
          const sign = compact ? NORTH_COMPACT_SIGN[slot.slotId - 1] : slot.innerSignPos;
          const planet = compact ? NORTH_COMPACT_OBJECTS[slot.slotId - 1] : slot.planetCenterPos;

          return (
            <React.Fragment key={`nslot_${slot.slotId}`}>
              {/* Outer Edge House Number & Degree (e.g. 1 on top, 0° below) */}
              <div
                className="horosa-india-outer-house-tag"
                style={{
                  left: `${outer[0]}%`,
                  top: `${outer[1]}%`,
                  transform: 'translate(-50%, -50%)',
                  position: 'absolute',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  pointerEvents: 'none',
                  zIndex: 3,
                }}
              >
                <span style={{ fontSize: '12px', fontWeight: 600, color: '#e2c99a', lineHeight: 1.1 }}>
                  {h}
                </span>
                <span style={{ fontSize: '10px', color: '#9e855a', lineHeight: 1 }}>
                  {indiaHouseCusp(houses, h, signNum, degreeDisplayMode)}
                </span>
              </div>

              {/* Inner Edge Zodiac Symbol pointing toward center */}
              <div
                className="horosa-india-inner-sign-tag"
                style={{
                  left: `${sign[0]}%`,
                  top: `${sign[1]}%`,
                  transform: 'translate(-50%, -50%)',
                  position: 'absolute',
                  pointerEvents: 'none',
                  fontSize: '13px',
                  color: '#9e855a',
                  zIndex: 3,
                }}
              >
                <ZodiacGlyph sign={signNum} />
              </div>

              {/* Planets inside House */}
              <div
                className="horosa-india-house-planets"
                style={{
                  left: `${planet[0]}%`,
                  top: `${planet[1]}%`,
                  transform: 'translate(-50%, -50%)',
                  position: 'absolute',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '3px',
                  maxWidth: compact ? `${planet[2]}%` : '90px',
                  pointerEvents: 'auto',
                  zIndex: 4,
                }}
              >
                {objs.map((obj, idx) => {
                  const retro = Number(obj.lonspeed) < 0;
                  const labelStr = INDIA_PLANET_LABELS[obj.id] || obj.name || obj.id;
                  const glyph = indiaObjectGlyph(obj.id);
                  const color = INDIA_PLANET_COLORS[obj.id] || '#e7bd75';
                  const deg = formatIndiaDegree(obj.signlon ?? obj.lon, degreeDisplayMode);
                  const description = `${INDIA_PLANET_CN_NAMES[obj.id] || obj.name || obj.id} ${deg}${retro ? ' 逆行' : ''}`;
                  return (
                    <VedicPlanetAction
                      key={`${obj.id}_${idx}`}
                      planetId={obj.id} label={description}
                      selected={aspectSourceId === obj.id} onPlanetClick={onPlanetClick}
                      style={{
                        color,
                        fontSize: '12px',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        letterSpacing: '0.2px',
                      }}
                    >
                      {planetGlyphMode === 'glyph' && glyph ? <span style={{ fontFamily: 'ywastrochart' }}>{glyph}</span> : labelStr} {deg}{retro ? ' R' : ''}
                    </VedicPlanetAction>
                  );
                })}
                {overlayPoint?.signNumber === signNum && <span className="horosa-india-flag-badge is-good"
                  title={overlayPoint.title} data-india-overlay-sign={signNum}>{overlayPoint.label}</span>}
              </div>
            </React.Fragment>
          );
        })}

        {/* Center Emblem Badge */}
        <div
          className="horosa-india-diagram-center-emblem"
          style={{
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
            position: 'absolute',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            zIndex: 5,
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              background: 'var(--xy-surface-raised)',
              border: '1px solid var(--gold-primary)',
              borderRadius: '6px',
              padding: '2px 8px',
              color: 'var(--xy-accent)',
              fontSize: '12px',
              fontWeight: 'bold',
              marginBottom: '4px',
            }}
          >
            D{chartnum}
          </div>
          <div
            style={{
              color: 'var(--gold-primary)',
              fontSize: '13px',
              fontWeight: 'bold',
              marginBottom: '2px',
            }}
          >
            {label}
          </div>
          <div
            style={{
              color: 'rgba(212, 175, 55, 0.65)',
              fontSize: '9px',
              lineHeight: 1.3,
              maxWidth: '120px',
              wordBreak: 'break-word',
            }}
          >
            {ayanamsaLabel} · {hsysLabel}
          </div>
        </div>
      </div>
    </div>
  );
};
