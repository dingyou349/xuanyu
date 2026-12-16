export interface LabelInput {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  priority: number;
}

export interface ViewportBounds {
  width: number;
  height: number;
  padding?: number;
}

export interface ResolvedLabel {
  id: string;
  anchorX: number;
  anchorY: number;
  labelX: number;
  labelY: number;
  displaced: boolean;
  leaderLength: number;
}

interface PlacedBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const DEFAULT_PADDING = 8;
const BOX_GAP = 4;
const GOLDEN_ANGLE = 2.399963229728653;
const RADIAL_ANGLES = [
  0,
  Math.PI / 8,
  -Math.PI / 8,
  Math.PI / 4,
  -Math.PI / 4,
  (3 * Math.PI) / 8,
  (-3 * Math.PI) / 8,
  Math.PI / 2,
  -Math.PI / 2,
  (5 * Math.PI) / 8,
  (-5 * Math.PI) / 8,
  (3 * Math.PI) / 4,
  (-3 * Math.PI) / 4,
  (7 * Math.PI) / 8,
  (-7 * Math.PI) / 8,
  Math.PI,
];

function boxOf(cx: number, cy: number, width: number, height: number): PlacedBox {
  const halfW = width / 2;
  const halfH = height / 2;
  return {
    left: cx - halfW,
    right: cx + halfW,
    top: cy - halfH,
    bottom: cy + halfH,
  };
}

function overlapArea(a: PlacedBox, b: PlacedBox, gap: number): number {
  const ox = Math.min(a.right + gap / 2, b.right + gap / 2) - Math.max(a.left - gap / 2, b.left - gap / 2);
  if (ox <= 0) return 0;
  const oy = Math.min(a.bottom + gap / 2, b.bottom + gap / 2) - Math.max(a.top - gap / 2, b.top - gap / 2);
  return oy > 0 ? ox * oy : 0;
}

function clampCenter(
  cx: number,
  cy: number,
  width: number,
  height: number,
  bounds: ViewportBounds,
): { x: number; y: number } {
  const pad = Math.max(0, bounds.padding ?? DEFAULT_PADDING);
  const minX = pad + width / 2;
  const maxX = bounds.width - pad - width / 2;
  const minY = pad + height / 2;
  const maxY = bounds.height - pad - height / 2;

  const x = minX <= maxX ? Math.min(maxX, Math.max(minX, cx)) : bounds.width / 2;
  const y = minY <= maxY ? Math.min(maxY, Math.max(minY, cy)) : bounds.height / 2;
  return { x, y };
}

function clusterOutwardAngle(
  item: LabelInput,
  all: LabelInput[],
  orderIndex: number,
): number {
  const neighborRadius = Math.max(48, Math.max(item.width, item.height) * 2.2);
  let sumX = 0;
  let sumY = 0;
  let count = 0;

  for (const other of all) {
    if (other.id === item.id) continue;
    if (Math.hypot(other.x - item.x, other.y - item.y) <= neighborRadius) {
      sumX += other.x;
      sumY += other.y;
      count += 1;
    }
  }

  if (count > 0) {
    const cx = sumX / count;
    const cy = sumY / count;
    const dx = item.x - cx;
    const dy = item.y - cy;
    if (Math.hypot(dx, dy) >= 1) {
      return Math.atan2(dy, dx);
    }
  }

  // Co-located or isolated fallback: distribute deterministically using golden angle.
  return (orderIndex * GOLDEN_ANGLE) % (Math.PI * 2);
}

/**
 * Deterministic screen-space anti-collision label solver.
 * Higher-priority labels keep their anchor positions while lower-priority
 * colliding labels fan radially outward away from cluster centroids.
 */
export function resolveCollisionFreeLabels(
  labels: ReadonlyArray<LabelInput>,
  bounds: ViewportBounds,
): ResolvedLabel[] {
  if (!labels.length) return [];

  const sanitized = labels.map((item, index) => ({
    index,
    id: item.id,
    x: Number.isFinite(item.x) ? item.x : 0,
    y: Number.isFinite(item.y) ? item.y : 0,
    width: Math.max(1, Number.isFinite(item.width) ? item.width : 1),
    height: Math.max(1, Number.isFinite(item.height) ? item.height : 1),
    priority: Number.isFinite(item.priority) ? item.priority : 0,
  }));

  const sorted = sanitized.toSorted((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    const idOrder = a.id.localeCompare(b.id);
    return idOrder !== 0 ? idOrder : a.index - b.index;
  });

  const placed: PlacedBox[] = [];
  const results = new Array<ResolvedLabel>(labels.length);
  const maxReach = Math.max(80, Math.hypot(bounds.width, bounds.height) * 0.5);

  for (let i = 0; i < sorted.length; i += 1) {
    const item = sorted[i];
    const base = clampCenter(item.x, item.y, item.width, item.height, bounds);
    const baseBox = boxOf(base.x, base.y, item.width, item.height);

    const hasCollision = (candidate: PlacedBox) =>
      placed.some((other) => overlapArea(candidate, other, BOX_GAP) > 0);

    let chosenX = base.x;
    let chosenY = base.y;
    let chosenBox = baseBox;

    if (hasCollision(baseBox)) {
      const outwardAngle = clusterOutwardAngle(item, sanitized, i);
      const ringStep = Math.max(12, Math.min(item.width, item.height) * 0.65);
      let foundFree = false;
      let bestScore = Number.POSITIVE_INFINITY;

      for (let radius = ringStep; radius <= maxReach && !foundFree; radius += ringStep) {
        for (const offset of RADIAL_ANGLES) {
          const angle = outwardAngle + offset;
          const candidate = clampCenter(
            item.x + Math.cos(angle) * radius,
            item.y + Math.sin(angle) * radius,
            item.width,
            item.height,
            bounds,
          );
          const candidateBox = boxOf(candidate.x, candidate.y, item.width, item.height);

          let totalOverlap = 0;
          for (const other of placed) {
            totalOverlap += overlapArea(candidateBox, other, BOX_GAP);
          }

          if (totalOverlap === 0) {
            chosenX = candidate.x;
            chosenY = candidate.y;
            chosenBox = candidateBox;
            foundFree = true;
            break;
          }

          const dist = Math.hypot(candidate.x - item.x, candidate.y - item.y);
          const score = totalOverlap * 1000 + dist;
          if (score < bestScore) {
            bestScore = score;
            chosenX = candidate.x;
            chosenY = candidate.y;
            chosenBox = candidateBox;
          }
        }
      }
    }

    placed.push(chosenBox);
    const leaderLength = Math.hypot(chosenX - item.x, chosenY - item.y);
    results[item.index] = {
      id: item.id,
      anchorX: item.x,
      anchorY: item.y,
      labelX: chosenX,
      labelY: chosenY,
      displaced: leaderLength >= 1,
      leaderLength,
    };
  }

  return results;
}
