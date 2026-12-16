import React from "react";
import { ZODIAC_SIGNS } from "./astroConstants";
import { ZodiacGlyph } from "./ZodiacGlyph";
import type { AstroElementKey, AstrolabePalette } from "./astroWheelPalettes";
import { AstroMsgCN } from "./astroClassicalBridge";
import type { AstroWheelSettings } from "./astroTypes";
import {
  HELLENISTIC_HOUSE_LABEL_POSITIONS,
  HELLENISTIC_OBJECT_ANCHOR_POSITIONS,
  HELLENISTIC_SIGN_BADGE_POSITIONS,
  HOUSE_CONTENT_AREAS,
  MEDIEVAL_HOUSE_LABEL_POSITIONS,
  MEDIEVAL_OBJECT_ANCHOR_POSITIONS,
  MEDIEVAL_SIGN_BADGE_POSITIONS,
  NORTHART_HOUSE_LABEL_POSITIONS,
  NORTHART_OBJECT_ANCHOR_POSITIONS,
  NORTHART_SIGN_BADGE_POSITIONS,
  SOUTHART_SIGN_GRID,
  getArtCuspParts,
  getHouseNumberForSign,
  signNumberForHouse,
  type AngularArt,
  type HouseArea,
  type WheelArtPoint,
  type WheelArtType,
} from "./astroWheelArtGeometry";
import { HousePointList, WheelArtObjectItem } from "./AstroWheelArtSlot";

export interface WheelArtBoardProps {
  boardRef: React.RefObject<HTMLDivElement | null>;
  wheelArt: WheelArtType;
  chartData: unknown;
  settings?: AstroWheelSettings;
  referenceAppearance: boolean;
  isAstrolabe: boolean;
  astrolabePalette: AstrolabePalette;
  boardSize: number;
  ascSignNumber: number;
  artLabel?: string;
  objectsBySign: Record<number, WheelArtPoint[]>;
  selectedId?: string | null;
  onPlanetHover?: (planetId: string, e: React.MouseEvent) => void;
  onPlanetMove?: (e: React.MouseEvent) => void;
  onPlanetLeave?: () => void;
  onPlanetClick?: (planetId: string, e: React.MouseEvent) => void;
  onSelectObject?: (obj: WheelArtPoint, trigger: HTMLElement) => unknown;
}

export function WheelArtBoardContent({
  boardRef,
  wheelArt,
  chartData,
  settings,
  referenceAppearance,
  isAstrolabe,
  astrolabePalette,
  boardSize,
  ascSignNumber,
  artLabel,
  objectsBySign,
  selectedId,
  onPlanetHover,
  onPlanetMove,
  onPlanetLeave,
  onPlanetClick,
  onSelectObject,
}: WheelArtBoardProps) {
  const showDegrees = settings?.showDegrees ?? true;

  const renderObjectItem = (obj: WheelArtPoint, key: string) => (
    <WheelArtObjectItem
      key={key}
      obj={obj}
      referenceAppearance={referenceAppearance}
      showDegrees={showDegrees}
      selectedId={selectedId}
      onSelectObject={onSelectObject}
      onPlanetHover={onPlanetHover}
      onPlanetMove={onPlanetMove}
      onPlanetLeave={onPlanetLeave}
      onPlanetClick={onPlanetClick}
    />
  );

  const renderObjectsGroup = (objects: WheelArtPoint[], slotKey: string) => (
    <div className={`wheelart-objects-grid${referenceAppearance && objects.length > 3 ? " is-very-dense" : ""}`}>
      {objects.map((obj, idx) => renderObjectItem(obj, `${slotKey}_${idx}`))}
    </div>
  );

  const renderHouseContent = (houseNumber: number, signNumber: number, area?: HouseArea) => {
    const sign = ZODIAC_SIGNS[signNumber - 1];
    const points = objectsBySign[signNumber];
    const cusp = settings?.showCuspDegrees !== false ? getArtCuspParts(chartData, houseNumber) : null;
    const cuspLabel = cusp ? `${cusp.deg}${cusp.min}` : "";
    const title = `第${houseNumber}宫 · ${sign.zh}座${cuspLabel ? ` · ${cuspLabel}` : ""}`;
    const rowHeight = Math.max(boardSize < 300 ? 12.5 : 14, Math.min(boardSize * 0.035, 23));
    const contentHeight = (boardSize * (area?.[3] ?? 25)) / 100 - (area ? 0 : 9);
    const stripWidth = area && area[3] < 13 ? (boardSize * area[2]) / 100 : 0;
    const columns = stripWidth >= 168 ? 3 : stripWidth >= 62 ? 2 : 1;
    const slots = Math.max(1, Math.floor(contentHeight / rowHeight) - 1) * columns;
    const overflow = points.length > slots;
    const inlineOverflow = overflow && slots === 1;
    const shown = points.slice(0, overflow && !inlineOverflow ? slots - 1 : slots);
    const signColor = isAstrolabe ? astrolabePalette.elements[sign.element as AstroElementKey] : sign.color;
    const style = {
      "--wheelart-sign-color": signColor,
      ...(area && { left: `${area[0]}%`, top: `${area[1]}%`, width: `${area[2]}%`, height: `${area[3]}%` }),
    } as React.CSSProperties;
    return (
      <div
        className={`wheelart-sector${area ? "" : " south-cell"}`}
        data-house={houseNumber}
        data-angular={houseNumber % 3 === 1 || undefined}
        data-asc={houseNumber === 1 || undefined}
        data-narrow={Boolean(area && area[2] <= 14) || undefined}
        data-point-count={points.length}
        style={style}
        role="group"
        aria-label={title}
        title={title}
      >
        <div className="wheelart-sector-header">
          <span className="wheelart-house-number" aria-hidden="true">
            {houseNumber}
          </span>
          <ZodiacGlyph sign={signNumber} className="wheelart-sector-sign" />
          {cusp && (
            <span className="wheelart-sector-cusp" aria-hidden="true">
              {cuspLabel}
            </span>
          )}
        </div>
        <div
          className="wheelart-sector-points"
          data-inline-overflow={inlineOverflow || undefined}
          data-columns={columns > 1 ? columns : undefined}
        >
          {shown.map((point, index) => renderObjectItem(point, `${point.id}-${index}`))}
          {overflow && (
            <HousePointList
              houseNumber={houseNumber}
              signName={sign.zh}
              points={points}
              hiddenCount={points.length - shown.length}
              onSelectObject={onSelectObject}
            />
          )}
        </div>
      </div>
    );
  };

  const renderHouseSlot = (
    art: AngularArt,
    houseNumber: number,
    tables: {
      house: Record<number, [number, number]>;
      sign: Record<number, [number, number]>;
      anchor: Record<number, [number, number, number, number]>;
    },
  ) => {
    const signNumber = signNumberForHouse(houseNumber, ascSignNumber);
    if (!referenceAppearance) {
      return (
        <React.Fragment key={houseNumber}>
          {renderHouseContent(houseNumber, signNumber, HOUSE_CONTENT_AREAS[art][houseNumber - 1])}
        </React.Fragment>
      );
    }
    const signObj = ZODIAC_SIGNS[signNumber - 1] || ZODIAC_SIGNS[0];
    const objects = objectsBySign[signNumber] || [];
    const labelPos = tables.house[houseNumber];
    const signPos = tables.sign[houseNumber];
    const anchorPos = tables.anchor[houseNumber];
    const cusp = getArtCuspParts(chartData, houseNumber, referenceAppearance);
    const isMedieval = art === "medieval";

    return (
      <div
        key={`${art}_house_${houseNumber}`}
        className="wheelart-slot-layer"
        title={`第${houseNumber}宫 · ${AstroMsgCN[signObj.id] || signObj.zh}`}
      >
        <div className="wheelart-house-label" style={{ left: `${labelPos[0]}%`, top: `${labelPos[1]}%` }}>
          <div className="wheelart-roman-num">{houseNumber}</div>
        </div>
        <div
          className={`wheelart-sign-badge ${isMedieval ? "is-boxed" : ""}`}
          style={{ left: `${signPos[0]}%`, top: `${signPos[1]}%` }}
          aria-label={`${signNumber} ${AstroMsgCN[signObj.id] || signObj.zh}`}
        >
          {cusp && <span className="wheelart-cusp-text">{cusp.deg}</span>}
          <ZodiacGlyph sign={signNumber} className="wheelart-sign-sym" />
          {cusp && <span className="wheelart-cusp-text">{cusp.min}</span>}
        </div>
        <div
          className="wheelart-anchor-box"
          data-house={houseNumber}
          style={{
            left: `${anchorPos[0]}%`,
            top: `${anchorPos[1]}%`,
            width: `${isMedieval ? anchorPos[2] - 2 : anchorPos[2]}%`,
            height: `${isMedieval && ![1, 7].includes(houseNumber) ? anchorPos[3] - 2 : anchorPos[3]}%`,
          }}
        >
          {renderObjectsGroup(objects, `${art}_${houseNumber}`)}
        </div>
      </div>
    );
  };

  const centerCaption = (
    <>
      <ZodiacGlyph sign={ascSignNumber} className="wheelart-center-sign" />
      <div className="wheelart-center-title">{artLabel}</div>
      <div className="wheelart-center-subtitle">上升{ZODIAC_SIGNS[ascSignNumber - 1].zh}</div>
    </>
  );

  if (wheelArt === "hellenistic") {
    return (
      <div ref={boardRef} className="wheelart-board wheelart-hellenistic">
        <svg className="wheelart-lines-svg" viewBox="0 0 100 100" aria-hidden="true">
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
        </svg>
        {!referenceAppearance && <div className="wheelart-center-box">{centerCaption}</div>}
        {Object.keys(HELLENISTIC_HOUSE_LABEL_POSITIONS).map((h) =>
          renderHouseSlot("hellenistic", Number(h), {
            house: HELLENISTIC_HOUSE_LABEL_POSITIONS,
            sign: HELLENISTIC_SIGN_BADGE_POSITIONS,
            anchor: HELLENISTIC_OBJECT_ANCHOR_POSITIONS,
          }),
        )}
      </div>
    );
  }

  if (wheelArt === "medieval") {
    return (
      <div ref={boardRef} className="wheelart-board wheelart-medieval">
        <svg className="wheelart-lines-svg" viewBox="0 0 100 100" aria-hidden="true">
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
        </svg>
        {!referenceAppearance && <div className="wheelart-center-box">{centerCaption}</div>}
        {Object.keys(MEDIEVAL_HOUSE_LABEL_POSITIONS).map((h) =>
          renderHouseSlot("medieval", Number(h), {
            house: MEDIEVAL_HOUSE_LABEL_POSITIONS,
            sign: MEDIEVAL_SIGN_BADGE_POSITIONS,
            anchor: MEDIEVAL_OBJECT_ANCHOR_POSITIONS,
          }),
        )}
      </div>
    );
  }

  if (wheelArt === "northIndian") {
    return (
      <div ref={boardRef} className="wheelart-board wheelart-north-indian">
        <svg className="wheelart-lines-svg" viewBox="0 0 100 100" aria-hidden="true">
          {!referenceAppearance && <polygon className="wheelart-rising-sector" points="50,0 75,25 50,50 25,25" />}
          <rect x="0" y="0" width="100" height="100" />
          <polygon points="50,0 100,50 50,100 0,50" />
          <line x1="0" y1="0" x2="50" y2="50" />
          <line x1="100" y1="0" x2="50" y2="50" />
          <line x1="0" y1="100" x2="50" y2="50" />
          <line x1="100" y1="100" x2="50" y2="50" />
        </svg>
        {Object.keys(NORTHART_HOUSE_LABEL_POSITIONS).map((h) =>
          renderHouseSlot("northIndian", Number(h), {
            house: NORTHART_HOUSE_LABEL_POSITIONS,
            sign: NORTHART_SIGN_BADGE_POSITIONS,
            anchor: NORTHART_OBJECT_ANCHOR_POSITIONS,
          }),
        )}
      </div>
    );
  }

  if (wheelArt === "southIndian") {
    return (
      <div className="wheelart-board wheelart-south-indian" ref={boardRef}>
        {SOUTHART_SIGN_GRID.map((row, rIdx) =>
          row.map((signNum, cIdx) => {
            if (!signNum) return null;
            const houseNumber = getHouseNumberForSign(signNum, ascSignNumber);
            const position = { gridRow: rIdx + 1, gridColumn: cIdx + 1 };
            if (!referenceAppearance) {
              return (
                <div className="wheelart-south-slot" key={signNum} style={position}>
                  {renderHouseContent(houseNumber, signNum)}
                </div>
              );
            }
            const signObj = ZODIAC_SIGNS[signNum - 1];
            const objects = objectsBySign[signNum] || [];
            const cusp = getArtCuspParts(chartData, houseNumber, referenceAppearance);
            return (
              <div
                key={`south_cell_${signNum}`}
                className={`south-cell ${houseNumber === 1 ? "is-asc" : ""}`}
                style={position}
                title={`${AstroMsgCN[signObj.id] || signObj.zh} · 第${houseNumber}宫`}
              >
                <div className="south-cell-header">
                  <div className="south-house-roman">{houseNumber}</div>
                  {cusp && <div className="south-cusp-deg">{`${cusp.deg}${cusp.min}`}</div>}
                </div>
                <div className="south-cell-objects">
                  {objects.map((obj, idx) => renderObjectItem(obj, `south_${signNum}_${idx}`))}
                </div>
                <ZodiacGlyph className="south-sign-sym" sign={signNum} />
              </div>
            );
          }),
        )}
        <div className="south-center-box">{referenceAppearance ? "命盘" : centerCaption}</div>
      </div>
    );
  }

  return null;
}
