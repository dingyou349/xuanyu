// 主限天球 · 圈名标注落点：在圈上 24 个候选位置里挑离本盘各点与固定标点最远的一处。
// 默认位置够空（≥ 12°）就照旧（零回归），不够空才换到最空的候选处；纯函数，不碰场景。

export interface LabelSpotVec3 {
  x: number;
  y: number;
  z: number;
}

export interface PdLabelSpotPoint {
  kind?: string | null;
  ra?: number | string | null;
  decl?: number | string | null;
  raZ?: number | string | null;
  declZ?: number | string | null;
}

export type PdLabelPointsInput =
  | Record<string, PdLabelSpotPoint | null | undefined>
  | ReadonlyArray<PdLabelSpotPoint | null | undefined>
  | null
  | undefined;

const DEG = Math.PI / 180;

function unitOf(ra: number, decl: number): LabelSpotVec3 {
  const a = ra * DEG;
  const d = decl * DEG;
  return {
    x: Math.cos(d) * Math.cos(a),
    y: Math.sin(d),
    z: -Math.cos(d) * Math.sin(a),
  };
}

/** 两单位向量夹角（°） */
function angleBetween(a: LabelSpotVec3, b: LabelSpotVec3): number {
  const d = a.x * b.x + a.y * b.y + a.z * b.z;
  return Math.acos(Math.max(-1, Math.min(1, d))) / DEG;
}

// 界 / 映点虚点默认隐藏（仅在选中对应行时临时显影），不算障碍；相位点有开关且默认开，算障碍。
const HIDDEN_POINT_KINDS = new Set(["term", "antiscia"]);

/** 有限数值才算（null / 空串 / 非数一律不算 —— Number(null) === 0，避免凭空在春分点造障碍） */
function finiteNum(v: unknown): number | null {
  if (v === null || v === undefined || v === "") {
    return null;
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** 本盘各点在天球上的单位向量：画点用的位置（ra/decl）与黄道系位置（raZ/declZ）都算。 */
export function pointObstacles(points: PdLabelPointsInput): LabelSpotVec3[] {
  const out: LabelSpotVec3[] = [];
  if (!points) {
    return out;
  }
  const list = Array.isArray(points) ? points : Object.values(points);
  for (const p of list) {
    if (!p || (p.kind && HIDDEN_POINT_KINDS.has(p.kind))) {
      continue;
    }
    const ra = finiteNum(p.ra);
    const decl = finiteNum(p.decl);
    if (ra !== null && decl !== null) {
      out.push(unitOf(ra, decl));
    }
    const raZ = finiteNum(p.raZ);
    const declZ = finiteNum(p.declZ);
    if (raZ !== null && declZ !== null) {
      out.push(unitOf(raZ, declZ));
    }
  }
  return out;
}

/** 候选落点（°，沿圈参数：黄道为黄经、天赤道为赤经）：整 30° 加 10 / 20，避开 30° 刻度与中点星座字。 */
export const LABEL_SPOT_CANDIDATES: readonly number[] = (() => {
  const out: number[] = [];
  for (let k = 0; k < 12; k += 1) {
    out.push(k * 30 + 10, k * 30 + 20);
  }
  return out;
})();

/** 至少空出这么多度才算够空（圈名两字宽约 6°，再留余量） */
export const LABEL_SPOT_CLEAR = 12;

/**
 * 挑圈名落点。toVec(参数°) -> 该处单位向量；obstacles 为要避开的单位向量。
 * 默认处（prefer）离最近障碍 ≥ clear 就用默认；否则取「离最近障碍最远」的候选（同分取先出现的）。
 */
export function pickLabelSpot(
  toVec: (deg: number) => LabelSpotVec3,
  obstacles: ReadonlyArray<LabelSpotVec3> | null | undefined,
  prefer: number,
  clear: number = LABEL_SPOT_CLEAR,
  candidates: ReadonlyArray<number> = LABEL_SPOT_CANDIDATES,
): number {
  const obs = Array.isArray(obstacles) ? obstacles : [];
  if (!obs.length) {
    return prefer;
  }
  const gap = (deg: number): number => {
    const v = toVec(deg);
    let m = 180;
    for (const o of obs) {
      m = Math.min(m, angleBetween(v, o));
    }
    return m;
  };
  if (gap(prefer) >= clear) {
    return prefer;
  }
  let best = prefer;
  let bestGap = gap(prefer);
  for (const deg of candidates) {
    const g = gap(deg);
    if (g > bestGap + 1e-9) {
      best = deg;
      bestGap = g;
    }
  }
  return best;
}
