type CanvasSize = { width: number; height: number };
export type TarotSpreadPoint = { x: number; y: number; crossed?: boolean };

const CARD_RATIO = 0.6;

export function fitTarotGrid(
  { width, height }: CanvasSize,
  count: number,
  matrix?: { columns: number; rows: number; columnLabels: boolean },
) {
  const safeWidth = Math.max(1, width - 8);
  const safeHeight = Math.max(1, height - 8);
  const gap = safeWidth < 480 ? 5 : 9;
  const rowHeader = matrix ? Math.min(88, Math.floor(safeWidth * 0.18)) : 0;
  const colHeader = matrix?.columnLabels ? 26 : 0;

  function fitColumns(columns: number) {
    const rows = matrix?.rows ?? Math.ceil(count / columns);
    const horizontalGaps = (columns - 1 + Number(Boolean(rowHeader))) * gap;
    const verticalGaps = (rows - 1 + Number(Boolean(colHeader))) * gap;
    const slotHeight = Math.max(1, Math.floor(Math.min(
      (safeWidth - rowHeader - horizontalGaps) / (columns * CARD_RATIO),
      (safeHeight - colHeader - verticalGaps) / rows,
    )));
    return { columns, slotHeight, slotWidth: Math.max(1, Math.floor(slotHeight * CARD_RATIO)), gap, rowHeader, colHeader };
  }

  if (matrix || count <= 3) return fitColumns(matrix?.columns ?? Math.max(count, 1));
  let best = fitColumns(2);
  for (let columns = 3; columns <= count; columns += 1) {
    const candidate = fitColumns(columns);
    if (candidate.slotHeight > best.slotHeight) best = candidate;
  }
  return best;
}

export function fitTarotGeometry({ width, height }: CanvasSize, points: TarotSpreadPoint[], spreadId: string) {
  const pad = width < 480 ? 4 : 6;
  const innerWidth = Math.max(1, width - pad * 2);
  let innerHeight = Math.max(1, height - pad * 2);
  const gap = innerWidth < 480 ? 4 : 8;
  const xMin = Math.min(...points.map(point => point.x));
  const yMin = Math.min(...points.map(point => point.y));
  const xSpan = Math.max(...points.map(point => point.x)) - xMin;
  const ySpan = Math.max(...points.map(point => point.y)) - yMin;
  const positions = points.map((point, index) => {
    const x = xSpan ? (point.x - xMin) / xSpan : 0.5;
    const y = ySpan ? (point.y - yMin) / ySpan : 0.5;
    const partner = points.findIndex((other, i) => i !== index && other.x === point.x && other.y === point.y);
    if (partner < 0 || point.crossed || points[partner].crossed) return { ...point, x, y };

    // With horizontal crossing disabled, show both center cards side by side.
    const rowDistances = points.filter(other => other.y === point.y && other.x !== point.x)
      .map(other => Math.abs(other.x - point.x) / xSpan);
    const offset = Math.min(x, 1 - x, ...rowDistances) / 3;
    return { ...point, x: x + (index < partner ? -offset : offset), y };
  });
  // The Grand Tableau is eight columns across. Keep its five rows tighter on
  // narrow screens so the tableau reads as a single group instead of strips.
  if (spreadId === "grand_tableau") innerHeight = Math.min(innerHeight, Math.round(innerWidth * 1.15));
  const maxWidthRatio = points.some(point => point.crossed) ? 1 : CARD_RATIO;
  let cardHeight = Math.min(innerHeight, innerWidth / maxWidthRatio);

  // Leave room around the outside of the source coordinates. Two cards need
  // separation along either axis, with a shared center for the crossing card.
  for (const [index, point] of positions.entries()) {
    for (const other of positions.slice(index + 1)) {
      const dx = Math.abs(point.x - other.x);
      const dy = Math.abs(point.y - other.y);
      if (dx === 0 && dy === 0) continue;
      const crossed = Number(Boolean(point.crossed)) + Number(Boolean(other.crossed));
      const halfWidths = (crossed + (2 - crossed) * CARD_RATIO) / 2;
      const halfHeights = (2 - crossed + crossed * CARD_RATIO) / 2;
      const widthLimit = (dx * innerWidth - gap) / (dx * maxWidthRatio + halfWidths);
      const heightLimit = (dy * innerHeight - gap) / (dy + halfHeights);
      cardHeight = Math.min(cardHeight, Math.max(widthLimit, heightLimit));
    }
  }

  const slotHeight = Math.max(1, Math.floor(cardHeight));
  return {
    boardHeight: height,
    positions,
    slotHeight,
    slotWidth: Math.max(1, Math.floor(slotHeight * CARD_RATIO)),
    horizontalInset: slotHeight * maxWidthRatio / 2 + pad,
    verticalInset: slotHeight / 2 + pad,
  };
}
