import React from 'react';
import {
  useVedicChartData,
  VedicDiagramCenterEmblem,
  VedicDiagramHousePolygon,
  VedicDiagramSlotLayer,
  type VedicChartBaseProps,
} from './vedicChartShared';

export interface VedicNorthChartProps extends VedicChartBaseProps {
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

// 12 Physical Slots in North Indian Diamond Chart (slot 1 = top diamond, anticlockwise):
const NORTH_SLOTS: NorthSlotGeometry[] = [
  { slotId: 1, polygon: '50,0 75,25 50,50 25,25', outerHousePos: [50, 5], innerSignPos: [50, 41], planetCenterPos: [50, 23] },
  { slotId: 2, polygon: '0,0 50,0 25,25', outerHousePos: [13, 4.5], innerSignPos: [25, 20.5], planetCenterPos: [26, 10.5] },
  { slotId: 3, polygon: '0,0 25,25 0,50', outerHousePos: [4.5, 13], innerSignPos: [20.5, 25], planetCenterPos: [10.5, 26] },
  { slotId: 4, polygon: '0,50 25,25 50,50 25,75', outerHousePos: [5, 50], innerSignPos: [41, 50], planetCenterPos: [23, 50] },
  { slotId: 5, polygon: '0,50 25,75 0,100', outerHousePos: [4.5, 87], innerSignPos: [20.5, 75], planetCenterPos: [10.5, 74] },
  { slotId: 6, polygon: '0,100 25,75 50,100', outerHousePos: [13, 95.5], innerSignPos: [25, 79.5], planetCenterPos: [26, 89.5] },
  { slotId: 7, polygon: '50,100 25,75 50,50 75,75', outerHousePos: [50, 95], innerSignPos: [50, 59], planetCenterPos: [50, 77] },
  { slotId: 8, polygon: '50,100 75,75 100,100', outerHousePos: [87, 95.5], innerSignPos: [75, 79.5], planetCenterPos: [74, 89.5] },
  { slotId: 9, polygon: '100,100 75,75 100,50', outerHousePos: [95.5, 87], innerSignPos: [79.5, 75], planetCenterPos: [89.5, 74] },
  { slotId: 10, polygon: '100,50 75,75 50,50 75,25', outerHousePos: [95, 50], innerSignPos: [59, 50], planetCenterPos: [77, 50] },
  { slotId: 11, polygon: '100,50 75,25 100,0', outerHousePos: [95.5, 13], innerSignPos: [79.5, 25], planetCenterPos: [89.5, 26] },
  { slotId: 12, polygon: '100,0 75,25 50,0', outerHousePos: [87, 4.5], innerSignPos: [75, 20.5], planetCenterPos: [74, 10.5] },
];

// Reference IndiaNorthChart NORTH_COMPACT_* anchors keep each label inside its own polygon.
const NORTH_COMPACT_LABEL: [number, number][] = [[50,5.5],[12,5],[5,12],[7.5,50],[5,88],[12,95],[50,94.5],[88,95],[95,88],[92.5,50],[95,12],[88,5]];
const NORTH_COMPACT_SIGN: [number, number][] = [[50,40],[25,20],[20,25],[40,50],[20,75],[25,80],[50,60],[75,80],[80,75],[60,50],[80,25],[75,20]];
const NORTH_COMPACT_OBJECTS = [[50,22.5,24,19],[26,10,16,12],[10,26,12,16],[22,50,20,24],[10,74,12,16],[26,90,16,12],[50,77.5,24,19],[74,90,16,12],[90,74,12,16],[78,50,20,24],[90,26,12,16],[74,10,16,12]];

export const VedicNorthChart: React.FC<VedicNorthChartProps> = ({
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
  const { effectiveNotation, houses, ascSignNumber, aspectedSigns, objectsByHouse } = useVedicChartData({
    chartObj, referenceObjects, lagnaRef, planetGlyphMode, planetNotationMode, aspectSourceId, aspectParadigm,
  });

  const houseForSlot = (slotId: number) =>
    direction === 'clockwise' ? (slotId === 1 ? 1 : ((14 - slotId - 1) % 12) + 1) : slotId;

  return (
    <div className="xuanyu-india-square-shell xq-chart-renderer xq-chart-renderer-india">
      <div className="xuanyu-india-square-board xuanyu-india-north-board">
        {/* SVG diamond grid lines */}
        <svg viewBox="0 0 100 100" className="xuanyu-india-diagram-lines" preserveAspectRatio="none">
          {NORTH_SLOTS.map((slot) => {
            const h = houseForSlot(slot.slotId);
            const signNum = ((ascSignNumber + h - 2) % 12) + 1;
            return (
              <VedicDiagramHousePolygon
                key={`north_poly_${slot.slotId}`}
                polygon={slot.polygon}
                houseNumber={h}
                signNumber={signNum}
                aspectedSigns={aspectedSigns}
                selectedHouseNumber={selectedHouseNumber}
                onHouseClick={onHouseClick}
              />
            );
          })}
          <rect x="0.2" y="0.2" width="99.6" height="99.6" fill="none" className="xuanyu-india-diagram-frame" strokeWidth="0.9" />
          <line x1="0" y1="0" x2="100" y2="100" className="xuanyu-india-diagram-stroke" strokeWidth="0.65" />
          <line x1="100" y1="0" x2="0" y2="100" className="xuanyu-india-diagram-stroke" strokeWidth="0.65" />
          <polygon points="50,0 100,50 50,100 0,50" fill="none" className="xuanyu-india-diagram-stroke" strokeWidth="0.7" />
        </svg>

        {NORTH_SLOTS.map((slot) => {
          const h = houseForSlot(slot.slotId);
          const signNum = ((ascSignNumber + h - 2) % 12) + 1;
          const isDiamond = slot.slotId === 1 || slot.slotId === 4 || slot.slotId === 7 || slot.slotId === 10;
          const isHorizontalTri = slot.slotId === 2 || slot.slotId === 6 || slot.slotId === 8 || slot.slotId === 12;
          const planet = compact ? NORTH_COMPACT_OBJECTS[slot.slotId - 1] : slot.planetCenterPos;
          const maxWidthPct = compact ? `${planet[2]}%` : isDiamond ? '34%' : isHorizontalTri ? '30%' : '20%';
          return (
            <React.Fragment key={`nslot_${slot.slotId}`}>
              <VedicDiagramSlotLayer
                houseNumber={h}
                signNumber={signNum}
                houses={houses}
                objs={objectsByHouse[h] || []}
                outerPos={compact ? NORTH_COMPACT_LABEL[slot.slotId - 1] : slot.outerHousePos}
                signPos={compact ? NORTH_COMPACT_SIGN[slot.slotId - 1] : slot.innerSignPos}
                planetPos={planet}
                slotKind={isDiamond ? 'diamond' : isHorizontalTri ? 'tri-wide' : 'tri-tall'}
                maxWidth={maxWidthPct}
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
