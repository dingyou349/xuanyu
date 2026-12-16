import React from 'react';
import {
  useVedicChartData,
  VedicDiagramCenterEmblem,
  VedicDiagramHousePolygon,
  VedicDiagramSlotLayer,
  type VedicChartBaseProps,
} from './vedicChartShared';

export interface VedicEastChartProps extends VedicChartBaseProps {
  direction?: 'anticlockwise' | 'clockwise';
  compact?: boolean;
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
  { signNumber: 1, polygon: '0,33.333 33.333,33.333 33.333,66.667 0,66.667', outerHousePos: [5, 50], innerSignPos: [30, 50], planetCenterPos: [17, 50] },
  { signNumber: 2, polygon: '0,66.667 33.333,66.667 0,100', outerHousePos: [4.5, 73], innerSignPos: [22, 70], planetCenterPos: [10.5, 77.5] },
  { signNumber: 3, polygon: '0,100 33.333,66.667 33.333,100', outerHousePos: [26.5, 95.5], innerSignPos: [30, 77], planetCenterPos: [23.5, 87] },
  { signNumber: 4, polygon: '33.333,66.667 66.667,66.667 66.667,100 33.333,100', outerHousePos: [50, 95], innerSignPos: [50, 70], planetCenterPos: [50, 83] },
  { signNumber: 5, polygon: '66.667,100 66.667,66.667 100,100', outerHousePos: [73.5, 95.5], innerSignPos: [70, 77], planetCenterPos: [76.5, 87] },
  { signNumber: 6, polygon: '66.667,66.667 100,66.667 100,100', outerHousePos: [95.5, 73], innerSignPos: [78, 70], planetCenterPos: [89.5, 77.5] },
  { signNumber: 7, polygon: '66.667,33.333 100,33.333 100,66.667 66.667,66.667', outerHousePos: [95, 50], innerSignPos: [70, 50], planetCenterPos: [83, 50] },
  { signNumber: 8, polygon: '100,0 66.667,33.333 100,33.333', outerHousePos: [95.5, 27], innerSignPos: [78, 30], planetCenterPos: [89.5, 22.5] },
  { signNumber: 9, polygon: '66.667,0 100,0 66.667,33.333', outerHousePos: [73.5, 4.5], innerSignPos: [70, 23], planetCenterPos: [76.5, 13] },
  { signNumber: 10, polygon: '33.333,0 66.667,0 66.667,33.333 33.333,33.333', outerHousePos: [50, 5], innerSignPos: [50, 30], planetCenterPos: [50, 17] },
  { signNumber: 11, polygon: '0,0 33.333,0 33.333,33.333', outerHousePos: [26.5, 4.5], innerSignPos: [30, 23], planetCenterPos: [23.5, 13] },
  { signNumber: 12, polygon: '0,0 33.333,33.333 0,33.333', outerHousePos: [4.5, 27], innerSignPos: [22, 30], planetCenterPos: [10.5, 22.5] },
];

// Clockwise layout mirrors signs around the Aries (1) -> Libra (7) axis.
const EAST_CELLS_CLOCKWISE: EastCellConfig[] = EAST_CELLS_ANTICLOCKWISE.map((_, i) => ({
  ...EAST_CELLS_ANTICLOCKWISE[(12 - i) % 12],
  signNumber: i + 1,
}));

export const VedicEastChart: React.FC<VedicEastChartProps> = ({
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
  direction = 'anticlockwise',
  compact = false,
}) => {
  const { effectiveNotation, houses, ascSignNumber, aspectedSigns, objectsBySign } = useVedicChartData({
    chartObj, referenceObjects, lagnaRef, planetGlyphMode, planetNotationMode, aspectSourceId, aspectParadigm,
  });
  const cellConfigs = direction === 'clockwise' ? EAST_CELLS_CLOCKWISE : EAST_CELLS_ANTICLOCKWISE;

  return (
    <div className="xuanyu-india-square-shell xq-chart-renderer xq-chart-renderer-india">
      <div className="xuanyu-india-square-board xuanyu-india-east-board">
        {/* SVG 3x3 Grid & Corner Diagonals */}
        <svg viewBox="0 0 100 100" className="xuanyu-india-diagram-lines" preserveAspectRatio="none">
          {cellConfigs.map((cell) => {
            const houseNumber = ((cell.signNumber - ascSignNumber + 12) % 12) + 1;
            return (
              <VedicDiagramHousePolygon
                key={`east_poly_${cell.signNumber}`}
                polygon={cell.polygon}
                houseNumber={houseNumber}
                signNumber={cell.signNumber}
                aspectedSigns={aspectedSigns}
                selectedHouseNumber={selectedHouseNumber}
                onHouseClick={onHouseClick}
              />
            );
          })}
          <rect x="0.2" y="0.2" width="99.6" height="99.6" fill="none" className="xuanyu-india-diagram-frame" strokeWidth="0.9" />
          <line x1="33.333" y1="0" x2="33.333" y2="100" className="xuanyu-india-diagram-stroke" strokeWidth="0.65" />
          <line x1="66.667" y1="0" x2="66.667" y2="100" className="xuanyu-india-diagram-stroke" strokeWidth="0.65" />
          <line x1="0" y1="33.333" x2="100" y2="33.333" className="xuanyu-india-diagram-stroke" strokeWidth="0.65" />
          <line x1="0" y1="66.667" x2="100" y2="66.667" className="xuanyu-india-diagram-stroke" strokeWidth="0.65" />
          <line x1="0" y1="0" x2="33.333" y2="33.333" className="xuanyu-india-diagram-stroke" strokeWidth="0.65" />
          <line x1="100" y1="0" x2="66.667" y2="33.333" className="xuanyu-india-diagram-stroke" strokeWidth="0.65" />
          <line x1="100" y1="100" x2="66.667" y2="66.667" className="xuanyu-india-diagram-stroke" strokeWidth="0.65" />
          <line x1="0" y1="100" x2="33.333" y2="66.667" className="xuanyu-india-diagram-stroke" strokeWidth="0.65" />
        </svg>

        {cellConfigs.map((cell) => {
          const signNum = cell.signNumber;
          const houseNumber = ((signNum - ascSignNumber + 12) % 12) + 1;
          const isBox = signNum === 1 || signNum === 4 || signNum === 7 || signNum === 10;
          return (
            <React.Fragment key={`east_slot_${signNum}`}>
              <VedicDiagramSlotLayer
                houseNumber={houseNumber}
                signNumber={signNum}
                houses={houses}
                objs={objectsBySign[signNum] || []}
                outerPos={cell.outerHousePos}
                signPos={cell.innerSignPos}
                planetPos={cell.planetCenterPos}
                slotKind={isBox ? 'box' : 'tri-corner'}
                maxWidth={compact ? (isBox ? '26%' : '20%') : (isBox ? '28%' : '22%')}
                degreeDisplayMode={degreeDisplayMode}
                effectiveNotation={effectiveNotation}
                aspectSourceId={aspectSourceId}
                overlayPoint={overlayPoint}
                onPlanetClick={onPlanetClick}
              />
            </React.Fragment>
          );
        })}

        <VedicDiagramCenterEmblem chartnum={chartnum} label={label} ayanamsaLabel={ayanamsaLabel} hsysLabel={hsysLabel} />
      </div>
    </div>
  );
};
