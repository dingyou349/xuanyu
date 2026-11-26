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

export interface VedicEastChartProps {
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
}

interface EastCellConfig {
  signNumber: number; // 1 = Aries, 2 = Taurus, ...
  polygon: string;
  outerHousePos: [number, number]; // [x%, y%]
  innerSignPos: [number, number];  // [x%, y%]
  planetCenterPos: [number, number]; // [x%, y%]
}

// 12 Cells in East Indian (Bengali/Odia) layout (Anticlockwise from Aries at left-middle)
const EAST_CELLS_ANTICLOCKWISE: EastCellConfig[] = [
  // Aries (Sign 1): Left-Middle box
  {
    signNumber: 1,
    polygon: '0,33.333 33.333,33.333 33.333,66.667 0,66.667',
    outerHousePos: [5, 50],
    innerSignPos: [31, 50],
    planetCenterPos: [17, 50],
  },
  // Taurus (Sign 2): Bottom-Left box, upper triangle
  {
    signNumber: 2,
    polygon: '0,66.667 33.333,66.667 0,100',
    outerHousePos: [5, 83.3],
    innerSignPos: [29, 70],
    planetCenterPos: [17, 73],
  },
  // Gemini (Sign 3): Bottom-Left box, lower triangle
  {
    signNumber: 3,
    polygon: '0,100 33.333,66.667 33.333,100',
    outerHousePos: [16.7, 95],
    innerSignPos: [31, 74],
    planetCenterPos: [20, 87],
  },
  // Cancer (Sign 4): Bottom-Middle box
  {
    signNumber: 4,
    polygon: '33.333,66.667 66.667,66.667 66.667,100 33.333,100',
    outerHousePos: [50, 95],
    innerSignPos: [50, 69],
    planetCenterPos: [50, 83],
  },
  // Leo (Sign 5): Bottom-Right box, lower triangle
  {
    signNumber: 5,
    polygon: '66.667,100 66.667,66.667 100,100',
    outerHousePos: [83.3, 95],
    innerSignPos: [69, 74],
    planetCenterPos: [80, 87],
  },
  // Virgo (Sign 6): Bottom-Right box, upper triangle
  {
    signNumber: 6,
    polygon: '66.667,66.667 100,66.667 100,100',
    outerHousePos: [95, 83.3],
    innerSignPos: [71, 70],
    planetCenterPos: [83, 73],
  },
  // Libra (Sign 7): Right-Middle box
  {
    signNumber: 7,
    polygon: '66.667,33.333 100,33.333 100,66.667 66.667,66.667',
    outerHousePos: [95, 50],
    innerSignPos: [69, 50],
    planetCenterPos: [83, 50],
  },
  // Scorpio (Sign 8): Top-Right box, lower triangle
  {
    signNumber: 8,
    polygon: '100,0 66.667,33.333 100,33.333',
    outerHousePos: [95, 16.7],
    innerSignPos: [71, 30],
    planetCenterPos: [82, 30],
  },
  // Sagittarius (Sign 9): Top-Right box, upper triangle
  {
    signNumber: 9,
    polygon: '66.667,0 100,0 66.667,33.333',
    outerHousePos: [83.3, 5],
    innerSignPos: [69, 26],
    planetCenterPos: [80, 13],
  },
  // Capricorn (Sign 10): Top-Middle box
  {
    signNumber: 10,
    polygon: '33.333,0 66.667,0 66.667,33.333 33.333,33.333',
    outerHousePos: [50, 5],
    innerSignPos: [50, 31],
    planetCenterPos: [50, 17],
  },
  // Aquarius (Sign 11): Top-Left box, upper triangle
  {
    signNumber: 11,
    polygon: '0,0 33.333,0 33.333,33.333',
    outerHousePos: [16.7, 5],
    innerSignPos: [31, 26],
    planetCenterPos: [20, 13],
  },
  // Pisces (Sign 12): Top-Left box, lower triangle
  {
    signNumber: 12,
    polygon: '0,0 33.333,33.333 0,33.333',
    outerHousePos: [5, 16.7],
    innerSignPos: [29, 30],
    planetCenterPos: [17, 28],
  },
];

// Clockwise layout variant (Signs cycle clockwise from Aries at left-middle)
const EAST_CELLS_CLOCKWISE: EastCellConfig[] = [
  // Aries (Sign 1): Left-Middle box
  {
    signNumber: 1,
    polygon: '0,33.333 33.333,33.333 33.333,66.667 0,66.667',
    outerHousePos: [5, 50],
    innerSignPos: [31, 50],
    planetCenterPos: [17, 50],
  },
  // Taurus (Sign 2): Top-Left box, lower triangle
  {
    signNumber: 2,
    polygon: '0,0 33.333,33.333 0,33.333',
    outerHousePos: [5, 16.7],
    innerSignPos: [29, 30],
    planetCenterPos: [17, 28],
  },
  // Gemini (Sign 3): Top-Left box, upper triangle
  {
    signNumber: 3,
    polygon: '0,0 33.333,0 33.333,33.333',
    outerHousePos: [16.7, 5],
    innerSignPos: [31, 26],
    planetCenterPos: [20, 13],
  },
  // Cancer (Sign 4): Top-Middle box
  {
    signNumber: 4,
    polygon: '33.333,0 66.667,0 66.667,33.333 33.333,33.333',
    outerHousePos: [50, 5],
    innerSignPos: [50, 31],
    planetCenterPos: [50, 17],
  },
  // Leo (Sign 5): Top-Right box, upper triangle
  {
    signNumber: 5,
    polygon: '66.667,0 100,0 66.667,33.333',
    outerHousePos: [83.3, 5],
    innerSignPos: [69, 26],
    planetCenterPos: [80, 13],
  },
  // Virgo (Sign 6): Top-Right box, lower triangle
  {
    signNumber: 6,
    polygon: '100,0 66.667,33.333 100,33.333',
    outerHousePos: [95, 16.7],
    innerSignPos: [71, 30],
    planetCenterPos: [82, 30],
  },
  // Libra (Sign 7): Right-Middle box
  {
    signNumber: 7,
    polygon: '66.667,33.333 100,33.333 100,66.667 66.667,66.667',
    outerHousePos: [95, 50],
    innerSignPos: [69, 50],
    planetCenterPos: [83, 50],
  },
  // Scorpio (Sign 8): Bottom-Right box, upper triangle
  {
    signNumber: 8,
    polygon: '66.667,66.667 100,66.667 100,100',
    outerHousePos: [95, 83.3],
    innerSignPos: [71, 70],
    planetCenterPos: [83, 73],
  },
  // Sagittarius (Sign 9): Bottom-Right box, lower triangle
  {
    signNumber: 9,
    polygon: '66.667,100 66.667,66.667 100,100',
    outerHousePos: [83.3, 95],
    innerSignPos: [69, 74],
    planetCenterPos: [80, 87],
  },
  // Capricorn (Sign 10): Bottom-Middle box
  {
    signNumber: 10,
    polygon: '33.333,66.667 66.667,66.667 66.667,100 33.333,100',
    outerHousePos: [50, 95],
    innerSignPos: [50, 69],
    planetCenterPos: [50, 83],
  },
  // Aquarius (Sign 11): Bottom-Left box, lower triangle
  {
    signNumber: 11,
    polygon: '0,100 33.333,66.667 33.333,100',
    outerHousePos: [16.7, 95],
    innerSignPos: [31, 74],
    planetCenterPos: [20, 87],
  },
  // Pisces (Sign 12): Bottom-Left box, upper triangle
  {
    signNumber: 12,
    polygon: '0,66.667 33.333,66.667 0,100',
    outerHousePos: [5, 83.3],
    innerSignPos: [29, 70],
    planetCenterPos: [17, 73],
  },
];

export const VedicEastChart: React.FC<VedicEastChartProps> = ({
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

  // Map objects by Zodiac Sign (1..12)
  const objectsBySign = useMemo(() => {
    const bySign: Record<number, any[]> = {};
    for (let s = 1; s <= 12; s++) bySign[s] = [];

    objects.forEach((obj) => {
      const lon = obj.lon !== undefined ? normalizeDegree(obj.lon) : null;
      if (lon === null) return;
      const signNum = Math.floor(lon / 30) + 1;
      if (bySign[signNum]) {
        bySign[signNum].push(obj);
      }
    });

    return bySign;
  }, [objects]);

  const cellConfigs = direction === 'clockwise' ? EAST_CELLS_CLOCKWISE : EAST_CELLS_ANTICLOCKWISE;

  return (
    <div className="horosa-india-square-shell xq-chart-renderer xq-chart-renderer-india">
      <div className="horosa-india-square-board horosa-india-east-board">
        {/* SVG 3x3 Grid & Corner Diagonals */}
        <svg
          viewBox="0 0 100 100"
          className="horosa-india-diagram-lines"
          preserveAspectRatio="none"
        >
          {/* External Border */}
          <rect x="0" y="0" width="100" height="100" fill="none" stroke="#6e5837" strokeWidth="0.8" />
          
          {/* 3x3 Grid Lines */}
          <line x1="33.333" y1="0" x2="33.333" y2="100" stroke="#6e5837" strokeWidth="0.8" />
          <line x1="66.667" y1="0" x2="66.667" y2="100" stroke="#6e5837" strokeWidth="0.8" />
          <line x1="0" y1="33.333" x2="100" y2="33.333" stroke="#6e5837" strokeWidth="0.8" />
          <line x1="0" y1="66.667" x2="100" y2="66.667" stroke="#6e5837" strokeWidth="0.8" />

          {/* Corner Diagonals */}
          <line x1="0" y1="0" x2="33.333" y2="33.333" stroke="#6e5837" strokeWidth="0.8" />
          <line x1="100" y1="0" x2="66.667" y2="33.333" stroke="#6e5837" strokeWidth="0.8" />
          <line x1="100" y1="100" x2="66.667" y2="66.667" stroke="#6e5837" strokeWidth="0.8" />
          <line x1="0" y1="100" x2="33.333" y2="66.667" stroke="#6e5837" strokeWidth="0.8" />

          {/* House surfaces */}
          {cellConfigs.map((cell) => {
            const houseNumber = ((cell.signNumber - ascSignNumber + 12) % 12) + 1;
            const isAsc = houseNumber === 1;
            const isAspected = aspectedSigns.has(cell.signNumber);
            return (
              <polygon
                key={`east_poly_${cell.signNumber}`}
                className="horosa-india-diagram-house"
                data-india-asc={isAsc ? '' : undefined}
                data-india-aspected-sign={isAspected ? cell.signNumber : undefined}
                points={cell.polygon}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>

        {/* 12 House & Planet Layers */}
        {cellConfigs.map((cell) => {
          const signNum = cell.signNumber;
          const houseNumber = ((signNum - ascSignNumber + 12) % 12) + 1;
          const objs = objectsBySign[signNum] || [];

          return (
            <React.Fragment key={`east_slot_${signNum}`}>
              {/* Outer Edge House Number & Degree */}
              <div
                className="horosa-india-outer-house-tag"
                style={{
                  left: `${cell.outerHousePos[0]}%`,
                  top: `${cell.outerHousePos[1]}%`,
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
                  {houseNumber}
                </span>
                <span style={{ fontSize: '10px', color: '#9e855a', lineHeight: 1 }}>
                  {indiaHouseCusp(houses, houseNumber, signNum, degreeDisplayMode)}
                </span>
              </div>

              {/* Inner Edge Zodiac Symbol */}
              <div
                className="horosa-india-inner-sign-tag"
                style={{
                  left: `${cell.innerSignPos[0]}%`,
                  top: `${cell.innerSignPos[1]}%`,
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
                  left: `${cell.planetCenterPos[0]}%`,
                  top: `${cell.planetCenterPos[1]}%`,
                  transform: 'translate(-50%, -50%)',
                  position: 'absolute',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '3px',
                  maxWidth: '90px',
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

        {/* Central Emblem Badge (Inside Middle 33.3% Box) */}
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
