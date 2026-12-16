import type { CSSProperties } from "react";
import { fitTarotGeometry, fitTarotGrid, type TarotSpreadPoint } from "./tarotSpreadLayout";
import type { SourceSpread, SourceSpreadMatrix } from "./starqueNativeContract";
import type { TarotCardRecord, TarotDraw } from "./tarotTypes";

export interface TarotStageLayoutResult {
  points: TarotSpreadPoint[];
  canChooseGeometry: boolean;
  isAltarView: boolean;
  coordinates: TarotSpreadPoint[];
  slotWidth: number | undefined;
  boardStyle: CSSProperties;
  dense: boolean;
  centerPoint: TarotSpreadPoint;
}

export function positionStyleOf({ x, y }: TarotSpreadPoint): CSSProperties {
  return {
    left: `calc(${100 * x}% + ${1 - 2 * x} * var(--tarot-inset-x))`,
    top: `calc(${100 * y}% + ${1 - 2 * y} * var(--tarot-inset-y))`,
  };
}

export function computeTarotStageLayout(params: {
  draws: TarotDraw[];
  spreadDef: SourceSpread | undefined;
  spreadId: string;
  matrixDef: SourceSpreadMatrix | undefined;
  fixedCenter: TarotCardRecord | null;
  layoutMode: "auto" | "altar" | "grid" | "carousel";
  isCarousel: boolean;
  isNarrowMobile: boolean;
  canvasSize: { width: number; height: number };
}): TarotStageLayoutResult {
  const {
    draws,
    spreadDef,
    spreadId,
    matrixDef,
    fixedCenter,
    layoutMode,
    isCarousel,
    isNarrowMobile,
    canvasSize,
  } = params;

  const points: TarotSpreadPoint[] = draws.flatMap((draw, index) => {
    const position = spreadDef?.positions[index];
    if (typeof position?.x !== "number" || typeof position.y !== "number") return [];
    return [{ x: position.x, y: position.y, crossed: draw.crossed === true }];
  });
  const canChooseGeometry = !matrixDef && draws.length >= 4 && points.length === draws.length;
  const isAltarView =
    !isCarousel &&
    canChooseGeometry &&
    (layoutMode === "altar" || (layoutMode === "auto" && (!isNarrowMobile || draws.length <= 4)));
  const centerPoint: TarotSpreadPoint = { x: 0.5, y: 0.5 };
  const sizeKnown = canvasSize.width > 0 && canvasSize.height > 0;
  const geometry =
    isAltarView && sizeKnown
      ? fitTarotGeometry(canvasSize, fixedCenter ? [...points, centerPoint] : points, spreadId)
      : undefined;
  const grid =
    !isAltarView && !isCarousel && sizeKnown
      ? fitTarotGrid(
          canvasSize,
          draws.length,
          matrixDef && {
            columns: matrixDef.cols,
            rows: matrixDef.rowLabels.length,
            columnLabels: Boolean(matrixDef.colLabels?.length),
          },
        )
      : undefined;
  const coordinates = geometry?.positions ?? points;
  const layout = geometry || grid;
  const boardStyle = {
    "--tarot-columns": grid?.columns ?? (matrixDef?.cols || Math.min(3, Math.max(1, draws.length))),
    "--tarot-slot-width": layout && `${layout.slotWidth}px`,
    "--tarot-slot-height": layout && `${layout.slotHeight}px`,
    "--tarot-slot-gap": grid && `${grid.gap}px`,
    "--tarot-axis-width": grid && `${grid.rowHeader}px`,
    "--tarot-axis-height": grid && `${grid.colHeader}px`,
    "--tarot-board-width": isAltarView && sizeKnown ? `${canvasSize.width}px` : undefined,
    "--tarot-board-height": geometry && `${geometry.boardHeight}px`,
    "--tarot-inset-x": geometry && `${geometry.horizontalInset}px`,
    "--tarot-inset-y": geometry && `${geometry.verticalInset}px`,
  } as CSSProperties;
  const dense = Boolean(!isCarousel && layout && layout.slotWidth < 78);

  return {
    points,
    canChooseGeometry,
    isAltarView,
    coordinates,
    slotWidth: layout?.slotWidth,
    boardStyle,
    dense,
    centerPoint,
  };
}
