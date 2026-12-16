import React, { type CSSProperties, type ReactNode } from "react";
import type { SourceSpread, SourceSpreadMatrix } from "./starqueNativeContract";
import type { TarotDraw } from "./tarotTypes";

export interface TarotStageBoardGridProps {
  contentRef: React.Ref<HTMLDivElement>;
  boardStyle: CSSProperties;
  dense: boolean;
  isAltarView: boolean;
  spreadId: string;
  spreadDef: SourceSpread | undefined;
  matrixDef: SourceSpreadMatrix | undefined;
  hasFixedCenter: boolean;
  fixedCenterNode: ReactNode;
  draws: TarotDraw[];
  renderCard: (entry: TarotDraw, index: number, inCarousel?: boolean) => ReactNode;
}

export function TarotStageBoardGrid({
  contentRef,
  boardStyle,
  dense,
  isAltarView,
  spreadId,
  spreadDef,
  matrixDef,
  hasFixedCenter,
  fixedCenterNode,
  draws,
  renderCard,
}: TarotStageBoardGridProps) {
  return (
    <div
      ref={contentRef}
      style={boardStyle}
      data-dense={dense || undefined}
      data-orbit={(isAltarView && spreadId === "year_wheel13") || undefined}
      className={
        matrixDef
          ? "tarot-matrix-grid xuanyu-tarot-matrix"
          : `tarot-native-card-row ${isAltarView ? "is-altar-canvas" : "is-adaptive-flow"}${hasFixedCenter ? " has-fixed-center" : ""}`
      }
    >
      {matrixDef && spreadDef ? (
        <>
          {Boolean(matrixDef.colLabels?.length) && (
            <>
              <div className="tarot-matrix-corner" />
              {matrixDef.colLabels?.map((label, index) => (
                <div key={index} className="tarot-matrix-col-label">{label}</div>
              ))}
            </>
          )}
          {matrixDef.rowLabels.map((label, row) => (
            <React.Fragment key={row}>
              <div className="tarot-matrix-row-label">{label}</div>
              {Array.from({ length: matrixDef.cols }, (_, col) => {
                const index = spreadDef.positions.findIndex(
                  (position) => position.row === row && position.col === col,
                );
                const draw = draws[index];
                return (
                  <div key={col} className={`tarot-matrix-cell${draw ? " has-card" : ""}`}>
                    {draw ? renderCard(draw, index) : <span className="tarot-matrix-empty" aria-hidden="true">·</span>}
                  </div>
                );
              })}
            </React.Fragment>
          ))}
        </>
      ) : (
        <>
          {isAltarView && fixedCenterNode}
          {draws.map((entry, idx) => renderCard(entry, idx))}
        </>
      )}
    </div>
  );
}
