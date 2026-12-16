import React from 'react';
import { ZodiacGlyph } from "../astro/ZodiacGlyph";
import { SIGN_NAMES } from './vedicConstants';
import { indiaHouseCusp } from './vedicChartDisplay';
import {
  useVedicChartData,
  VedicPlanetBadge,
  type VedicChartBaseProps,
} from './vedicChartShared';

export interface VedicSouthChartProps extends VedicChartBaseProps {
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
  planetNotationMode,
  aspectSourceId = null,
  selectedHouseNumber = null,
  aspectParadigm = 'graha',
  overlayPoint,
  onPlanetClick,
  onHouseClick,
  ayanamsaLabel = 'Lahiri / Chitrapaksha',
  hsysLabel = '整宫制 Whole Sign',
}) => {
  const { effectiveNotation, houses, ascSignNumber, aspectedSigns, objectsBySign } = useVedicChartData(
    { chartObj, referenceObjects, lagnaRef, planetGlyphMode, planetNotationMode, aspectSourceId, aspectParadigm },
    { sortBySignLon: true },
  );

  const renderCell = (signNumber: number, rowIndex: number, colIndex: number) => {
    const houseNumber = ((signNumber - ascSignNumber + 12) % 12) + 1;
    const objs = objectsBySign[signNumber] || [];
    const signName = SIGN_NAMES[signNumber] || '';
    const shortSignName = signName.replace(/座$/, '');

    return (
      <div
        key={`india_sign_${signNumber}`}
        data-india-aspected-sign={aspectedSigns.has(signNumber) ? signNumber : undefined}
        data-india-asc={houseNumber === 1 ? '' : undefined}
        data-india-selected-house={selectedHouseNumber === houseNumber ? '' : undefined}
        className={`xuanyu-india-square-cell${onHouseClick ? ' is-house-clickable' : ''}`}
        style={{ gridColumn: colIndex + 1, gridRow: rowIndex + 1 }}
        role="group"
        aria-label={`${signName} · 第 ${houseNumber} 宫`}
        onClick={onHouseClick ? () => onHouseClick(houseNumber, signNumber) : undefined}
      >
        <div className="xuanyu-india-square-house">
          {onHouseClick ? (
            <button
              type="button"
              className="xuanyu-india-square-roman is-house-btn"
              aria-label={`查看第 ${houseNumber} 宫（${signName}）`}
              onClick={(e) => {
                e.stopPropagation();
                onHouseClick(houseNumber, signNumber);
              }}
            >
              {houseNumber}
            </button>
          ) : (
            <div className="xuanyu-india-square-roman">{houseNumber}</div>
          )}
          <div className="xuanyu-india-square-cusp">{indiaHouseCusp(houses, houseNumber, signNumber, degreeDisplayMode)}</div>
        </div>

        <div className="xuanyu-india-square-objects" data-planet-count={objs.length >= 4 ? 'crowded' : objs.length >= 2 ? 'multi' : 'single'}>
          {objs.map((obj, idx) => (
            <VedicPlanetBadge
              key={`${obj.id}_${idx}`}
              obj={obj}
              idx={idx}
              effectiveNotation={effectiveNotation}
              degreeDisplayMode={degreeDisplayMode}
              aspectSourceId={aspectSourceId}
              onPlanetClick={onPlanetClick}
              variant="square"
            />
          ))}
          {overlayPoint?.signNumber === signNumber && (
            <span className="xuanyu-india-square-object xuanyu-india-flag-badge is-good" title={overlayPoint.title} data-india-overlay-sign={signNumber}>
              {overlayPoint.label}
            </span>
          )}
        </div>

        <div className="xuanyu-india-square-sign" aria-hidden="true">
          <span className="xuanyu-india-square-sign-name">{shortSignName}</span>
          <ZodiacGlyph sign={signNumber} className="xuanyu-india-square-sign-symbol" />
        </div>
      </div>
    );
  };

  return (
    <div className="xuanyu-india-square-shell xq-chart-renderer xq-chart-renderer-india">
      <div className="xuanyu-india-square-board xq-india-board">
        {SOUTH_INDIAN_SIGN_GRID.map((row, rowIndex) =>
          row.map((signNumber, colIndex) => (signNumber ? renderCell(signNumber, rowIndex, colIndex) : null)),
        )}

        {/* Center 2x2 Emblem */}
        <div className="xuanyu-india-square-center">
          <div className="xuanyu-india-center-badge">
            <div className="xuanyu-india-square-center-d">D{chartnum}</div>
            <div className="xuanyu-india-square-center-label">{label}</div>
          </div>
          <div className="xuanyu-india-square-center-note">
            {ayanamsaLabel} · {hsysLabel}
          </div>
        </div>
      </div>
    </div>
  );
};
