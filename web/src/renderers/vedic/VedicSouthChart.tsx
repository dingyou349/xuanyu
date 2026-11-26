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

export interface VedicSouthChartProps {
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
  height?: string | number;
}

// 4x4 Grid sign mapping (12 Pisces in top-left, 1 Aries next, 2 Taurus, 3 Gemini ...)
const SOUTH_INDIAN_SIGN_GRID = [
  [12, 1, 2, 3],
  [11, null, null, 4],
  [10, null, null, 5],
  [9, 8, 7, 6],
];

export const VedicSouthChart: React.FC<VedicSouthChartProps> = ({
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
}) => {
  // Extract objects and lots
  const { objects, houses, ascSignNumber } = useMemo(() => {
    const rawObjects = chartObj?.chart?.objects || chartObj?.objects || [];
    const rawLots = chartObj?.lots || [];
    const rawHouses = chartObj?.chart?.houses || chartObj?.houses || [];

    // Filter valid displayable celestial points
    const combined: any[] = [];
    rawObjects.forEach((obj: any) => {
      if (obj && obj.id) combined.push(obj);
    });
    rawLots.forEach((lot: any) => {
      if (lot && (lot.id || lot.name)) combined.push(lot);
    });
    const reference = referenceObjects ?? combined;

    return {
      objects: combined,
      houses: rawHouses,
      ascSignNumber: resolveIndiaLagnaSign(reference, rawHouses, lagnaRef),
    };
  }, [chartObj, lagnaRef, referenceObjects]);

  // Group objects by zodiac sign (1..12)
  const objectsBySign = useMemo(() => {
    const bySign: Record<number, any[]> = {};
    for (let i = 1; i <= 12; i++) bySign[i] = [];

    objects.forEach((obj) => {
      const lon = obj.lon !== undefined && obj.lon !== null ? normalizeDegree(obj.lon) : null;
      if (lon === null) return;
      const signNum = Math.floor(lon / 30) + 1;
      if (bySign[signNum]) {
        bySign[signNum].push(obj);
      }
    });

    // Sort objects in each sign by longitude
    Object.keys(bySign).forEach((key) => {
      const num = Number(key);
      bySign[num].sort((a, b) => {
        const aLon = normalizeDegree(a.lon || 0) % 30;
        const bLon = normalizeDegree(b.lon || 0) % 30;
        return aLon - bLon;
      });
    });

    return bySign;
  }, [objects]);

  const aspectedSigns = useMemo(() => indiaAspectedSigns(chartObj, referenceObjects ?? objects, aspectSourceId, aspectParadigm),
    [chartObj, referenceObjects, objects, aspectSourceId, aspectParadigm]);

  const renderObject = (obj: any, idx: number) => {
    const retro = Number(obj.lonspeed) < 0;
    const label = INDIA_PLANET_LABELS[obj.id] || obj.name || obj.id;
    const glyph = indiaObjectGlyph(obj.id);
    const degree = formatIndiaDegree(obj.signlon ?? obj.lon, degreeDisplayMode);
    const color = INDIA_PLANET_COLORS[obj.id] || '#e7bd75';
    const cnName = INDIA_PLANET_CN_NAMES[obj.id] || obj.name || obj.id;
    const description = `${cnName} ${degree}${retro ? ' 逆行' : ''}`;

    return (
      <VedicPlanetAction
        key={`${obj.id}_${idx}`}
        planetId={obj.id} label={description} selected={aspectSourceId === obj.id} onPlanetClick={onPlanetClick}
        className="horosa-india-square-object"
        style={{ '--india-object-color': color } as React.CSSProperties}
      >
        {planetGlyphMode === 'glyph' && glyph ? (
          <span className="horosa-india-square-object-name horosa-india-square-object-glyph" style={{ fontFamily: 'ywastrochart' }}>{glyph}</span>
        ) : (
          <span className="horosa-india-square-object-name">{label}</span>
        )}
        <span className="horosa-india-square-object-degree">{degree}</span>
        {retro && <span className="horosa-india-square-retro">R</span>}
      </VedicPlanetAction>
    );
  };

  const renderCell = (signNumber: number, rowIndex: number, colIndex: number) => {
    // House number relative to Lagna
    const houseNumber = ((signNumber - ascSignNumber + 12) % 12) + 1;
    const objs = objectsBySign[signNumber] || [];
    const isAscCell = houseNumber === 1;
    const isAspected = aspectedSigns.has(signNumber);
    const signName = SIGN_NAMES[signNumber] || '';

    return (
      <div
        key={`india_sign_${signNumber}`}
        data-india-aspected-sign={isAspected ? signNumber : undefined}
        data-india-asc={isAscCell ? '' : undefined}
        className="horosa-india-square-cell"
        style={{
          gridColumn: colIndex + 1,
          gridRow: rowIndex + 1,
        }}
        role="group"
        aria-label={`${signName} · 第 ${houseNumber} 宫`}
      >
        <div className="horosa-india-square-house">
          <div className="horosa-india-square-roman">{houseNumber}</div>
          <div className="horosa-india-square-cusp">{indiaHouseCusp(houses, houseNumber, signNumber, degreeDisplayMode)}</div>
        </div>

        <div className="horosa-india-square-objects">
          {objs.map((obj, idx) => renderObject(obj, idx))}
          {overlayPoint?.signNumber === signNumber && <span className="horosa-india-square-object horosa-india-flag-badge is-good"
            title={overlayPoint.title} data-india-overlay-sign={signNumber}>{overlayPoint.label}</span>}
        </div>

        <div className="horosa-india-square-sign" aria-hidden="true">
          <span className="horosa-india-square-sign-name">{signName}</span>
          <ZodiacGlyph sign={signNumber} className="horosa-india-square-sign-symbol" />
        </div>
      </div>
    );
  };

  return (
    <div className="horosa-india-square-shell xq-chart-renderer xq-chart-renderer-india">
      <div className="horosa-india-square-board xq-india-board">
        {SOUTH_INDIAN_SIGN_GRID.map((row, rowIndex) =>
          row.map((signNumber, colIndex) => {
            if (!signNumber) return null;
            return renderCell(signNumber, rowIndex, colIndex);
          })
        )}

        {/* Center 2x2 Emblem */}
        <div className="horosa-india-square-center">
          <div className="horosa-india-center-badge">
            <div className="horosa-india-square-center-d">D{chartnum}</div>
            <div className="horosa-india-square-center-label">{label}</div>
          </div>
          <div className="horosa-india-square-center-note">
            {ayanamsaLabel} · {hsysLabel}
          </div>
        </div>
      </div>
    </div>
  );
};
