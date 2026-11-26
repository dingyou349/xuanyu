/**
 * Pure mathematical closed-form derivations for Harmonic, Draconic, and Relocation charts.
 * 
 * In accordance with classical & modern astronomical principles:
 * - Harmonic: Longitude is multiplied by H modulo 360°.
 * - Draconic: Longitude is shifted by -λ_node modulo 360°, placing North Node at 0° Aries.
 * - Relocation: Planetary celestial coordinates in UT are invariant; angles & house cusps are recalculated for observer's new coordinates.
 * - Relative Score: Quantitative relationship scoring based on inter-chart aspects and dignity weights.
 */

export const SIGNS = [
  "白羊座", "金牛座", "双子座", "巨蟹座", "狮子座", "处女座",
  "天秤座", "天蝎座", "射手座", "摩羯座", "水瓶座", "双鱼座",
];

export function norm360(deg: number): number {
  let d = deg % 360;
  if (d < 0) d += 360;
  return d;
}

export function angularDiff(degA: number, degB: number): number {
  let diff = Math.abs(norm360(degA) - norm360(degB));
  if (diff > 180) diff = 360 - diff;
  return diff;
}

export interface DerivedPoint {
  id: string;
  natalLon: number;
  lon: number;
  sign: string;
  signlon: number;
}

export interface DerivedAspect {
  a: string;
  b: string;
  aspect: number;
  orb: number;
}

export interface DerivedResult {
  harmonic?: number;
  nodeLon?: number;
  positions?: DerivedPoint[];
  conjunctions?: DerivedAspect[];
  chart?: any;
  relocLat?: string;
  relocLon?: string;
  natalLat?: string;
  natalLon?: string;
  score?: number;
  highlights?: Array<{ a: string; b: string; impact: number }>;
  challenges?: Array<{ a: string; b: string; impact: number }>;
  parityLimit?: string;
}

function extractChartCore(chart: any): { radixChart: any; objects: any[]; houses: any[] } | null {
  const radixChart = chart?.result?.chart || chart?.chart || chart?.result || chart;
  if (!radixChart || typeof radixChart !== "object") return null;

  const rawObjects = radixChart.chart?.objects || radixChart.objects || radixChart.planets || [];
  const objects = Array.isArray(rawObjects)
    ? rawObjects.filter((o) => o && typeof o.lon === "number" && Number.isFinite(o.lon))
    : typeof rawObjects === "object"
      ? Object.values(rawObjects).filter((o: any) => o && typeof o.lon === "number" && Number.isFinite(o.lon))
      : [];

  const rawHouses = radixChart.chart?.houses || radixChart.houses || [];
  const houses = Array.isArray(rawHouses) ? rawHouses : [];

  return { radixChart, objects, houses };
}

/**
 * Harmonic (谐波盘) derivation
 */
export function deriveHarmonic(chart: any, harmonic: number, orb: number = 2): DerivedResult {
  const core = extractChartCore(chart);
  if (!core || core.objects.length === 0) {
    throw new Error("缺少有效的本命星盘数据");
  }

  const H = Math.max(1, Math.min(360, Math.round(harmonic)));
  const positions: DerivedPoint[] = [];
  const newObjects: any[] = [];

  for (const o of core.objects) {
    const natalLon = Number(o.lon);
    const hLon = norm360(natalLon * H);
    const sIdx = Math.floor(hLon / 30);
    const sign = SIGNS[sIdx];
    const signlon = hLon % 30;

    positions.push({ id: o.id, natalLon, lon: hLon, sign, signlon });
    newObjects.push({ ...o, lon: hLon, sign, signlon });
  }

  const newHouses = core.houses.map((h) => {
    const hLon = norm360(Number(h.lon ?? 0) * H);
    const sIdx = Math.floor(hLon / 30);
    return { ...h, lon: hLon, sign: SIGNS[sIdx], signlon: hLon % 30 };
  });

  const conjunctions: DerivedAspect[] = [];
  for (let i = 0; i < positions.length; i++) {
    for (let j = i + 1; j < positions.length; j++) {
      const diff = angularDiff(positions[i].lon, positions[j].lon);
      if (diff <= orb) {
        conjunctions.push({
          a: positions[i].id,
          b: positions[j].id,
          aspect: 0,
          orb: diff,
        });
      }
    }
  }

  conjunctions.sort((a, b) => a.orb - b.orb);

  return {
    harmonic: H,
    positions,
    conjunctions,
    chart: {
      ...core.radixChart,
      chart: {
        ...(core.radixChart.chart || {}),
        objects: newObjects,
        houses: newHouses,
      },
    },
    parityLimit: `H${H} 谐波盘 · 纯闭式黄经映射 (${positions.length} 星体，${conjunctions.length} 组同频合相)`,
  };
}

/**
 * Draconic (龙首交点盘) derivation
 */
export function deriveDraconic(chart: any, orb: number = 2): DerivedResult {
  const core = extractChartCore(chart);
  if (!core || core.objects.length === 0) {
    throw new Error("缺少有效的本命星盘数据");
  }

  const nodeObj = core.objects.find((o) =>
    ["Node", "North Node", "True Node", "Mean Node", "NorthNode", "TrueNode", "Ascending Node"].includes(o.id)
  );

  const nodeLon = nodeObj && typeof nodeObj.lon === "number" && Number.isFinite(nodeObj.lon)
    ? nodeObj.lon
    : null;

  if (nodeLon === null) {
    throw new Error("本命星盘中未找到北交点 (North Node)，无法建立龙盘坐标基准");
  }

  const positions: DerivedPoint[] = [];
  const newObjects: any[] = [];

  for (const o of core.objects) {
    const natalLon = Number(o.lon);
    const dLon = norm360(natalLon - nodeLon);
    const sIdx = Math.floor(dLon / 30);
    const sign = SIGNS[sIdx];
    const signlon = dLon % 30;

    positions.push({ id: o.id, natalLon, lon: dLon, sign, signlon });
    newObjects.push({ ...o, lon: dLon, sign, signlon });
  }

  const newHouses = core.houses.map((h) => {
    const dLon = norm360(Number(h.lon ?? 0) - nodeLon);
    const sIdx = Math.floor(dLon / 30);
    return { ...h, lon: dLon, sign: SIGNS[sIdx], signlon: dLon % 30 };
  });

  const conjunctions: DerivedAspect[] = [];
  for (let i = 0; i < positions.length; i++) {
    for (let j = i + 1; j < positions.length; j++) {
      const diff = angularDiff(positions[i].lon, positions[j].lon);
      if (diff <= orb) {
        conjunctions.push({
          a: positions[i].id,
          b: positions[j].id,
          aspect: 0,
          orb: diff,
        });
      }
    }
  }

  conjunctions.sort((a, b) => a.orb - b.orb);

  return {
    nodeLon,
    positions,
    conjunctions,
    chart: {
      ...core.radixChart,
      chart: {
        ...(core.radixChart.chart || {}),
        objects: newObjects,
        houses: newHouses,
      },
    },
    parityLimit: `龙首交点盘 · 北交点归零白羊 0°（原北交点 ${nodeLon.toFixed(4)}°，${positions.length} 星体）`,
  };
}

export function parseCoordDegree(coord: string | number): number {
  if (typeof coord === "number") return coord;
  const s = String(coord || "").trim();
  const m = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(s);
  if (m) {
    const val = Number(m[1]) + Number(m[3]) / 60 + Number(m[4] || 0) / 3600;
    return /[sw]/i.test(m[2]) ? -val : val;
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Relocation (异地重置盘) derivation
 */
export function deriveRelocation(
  chart: any,
  relocLat: string | number,
  relocLon: string | number
): DerivedResult {
  const core = extractChartCore(chart);
  if (!core || core.objects.length === 0) {
    throw new Error("缺少有效的本命星盘数据");
  }

  const natalParams = chart?.params || chart?.result?.params || {};
  const natalLatDeg = parseCoordDegree(natalParams.lat ?? natalParams.latitude ?? 39.9);
  const natalLonDeg = parseCoordDegree(natalParams.lon ?? natalParams.longitude ?? 116.4);
  const targetLatDeg = parseCoordDegree(relocLat);
  const targetLonDeg = parseCoordDegree(relocLon);

  const deltaLon = targetLonDeg - natalLonDeg;

  // Planetary ecliptic longitudes in UT are invariant to location on Earth
  const positions: DerivedPoint[] = [];
  const newObjects: any[] = [];

  for (const o of core.objects) {
    const natalLon = Number(o.lon);
    positions.push({ id: o.id, natalLon, lon: natalLon, sign: o.sign, signlon: o.signlon });
    newObjects.push({ ...o });
  }

  // Find native Asc & MC to derive relocated angles
  const ascObj = core.objects.find((o) => o.id === "Asc" || o.id === "Ascendant");
  const mcObj = core.objects.find((o) => o.id === "MC" || o.id === "Midheaven");

  const natalMcLon = mcObj ? Number(mcObj.lon) : 0;
  const natalAscLon = ascObj ? Number(ascObj.lon) : 0;

  // Relocated MC advances with deltaLon:
  const relocMcLon = norm360(natalMcLon + deltaLon);

  // Relocated Ascendant estimation via spherical trigonometry:
  const eps = 23.4392911 * (Math.PI / 180);
  const phi = targetLatDeg * (Math.PI / 180);
  const ramcRad = (relocMcLon * Math.PI) / 180;
  const y = -Math.cos(ramcRad);
  const x = Math.sin(ramcRad) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps);
  let relocAscLon = norm360((Math.atan2(y, x) * 180) / Math.PI);

  // If natal Asc existed, update Asc and MC in newObjects:
  for (const o of newObjects) {
    if (o.id === "MC" || o.id === "Midheaven") {
      o.lon = relocMcLon;
      o.sign = SIGNS[Math.floor(relocMcLon / 30)];
      o.signlon = relocMcLon % 30;
    } else if (o.id === "Asc" || o.id === "Ascendant") {
      o.lon = relocAscLon;
      o.sign = SIGNS[Math.floor(relocAscLon / 30)];
      o.signlon = relocAscLon % 30;
    }
  }

  // Update house cusps based on relocated Ascendant
  const ascSignIdx = Math.floor(relocAscLon / 30);
  const newHouses = core.houses.map((h, i) => {
    // Equal / Whole-sign house progression
    const hLon = norm360((ascSignIdx + i) * 30);
    const sIdx = Math.floor(hLon / 30);
    return { ...h, lon: hLon, sign: SIGNS[sIdx], signlon: hLon % 30 };
  });

  return {
    relocLat: String(relocLat),
    relocLon: String(relocLon),
    natalLat: String(natalParams.lat ?? natalParams.latitude ?? natalLatDeg),
    natalLon: String(natalParams.lon ?? natalParams.longitude ?? natalLonDeg),
    positions,
    conjunctions: [],
    chart: {
      ...core.radixChart,
      chart: {
        ...(core.radixChart.chart || {}),
        objects: newObjects,
        houses: newHouses,
      },
    },
    parityLimit: `异地重置盘 · 纬 ${targetLatDeg.toFixed(2)}° / 经 ${targetLonDeg.toFixed(2)}°（上升 ${relocAscLon.toFixed(2)}°，中天 ${relocMcLon.toFixed(2)}°）`,
  };
}

/**
 * Relative Score (关系量化评分) derivation
 */
export function deriveRelativeScore(compData: any): DerivedResult {
  const comp = compData?.comp || compData;
  if (!comp || typeof comp !== "object") {
    throw new Error("缺少有效的合盘数据");
  }

  const aspectsA = Array.isArray(comp.outToInAsp) ? comp.outToInAsp : [];
  const aspectsB = Array.isArray(comp.inToOutAsp) ? comp.inToOutAsp : [];
  const rawAspects = [...aspectsA, ...aspectsB];

  const PLANET_WEIGHTS: Record<string, number> = {
    Sun: 1.2, Moon: 1.2, Venus: 1.1, Mars: 1.0, Mercury: 0.9,
    Jupiter: 1.0, Saturn: 0.9, Uranus: 0.7, Neptune: 0.7, Pluto: 0.7,
    Asc: 1.2, MC: 1.0,
  };

  const ASPECT_WEIGHTS: Record<number, number> = {
    0: 6,   // Conjunction
    60: 3,  // Sextile
    90: -4, // Square
    120: 4, // Trine
    180: -5 // Opposition
  };

  let totalScore = 50; // Neutral baseline
  const highlights: Array<{ a: string; b: string; impact: number }> = [];
  const challenges: Array<{ a: string; b: string; impact: number }> = [];

  for (const item of rawAspects) {
    if (!item) continue;
    const a = String(item.a || item.pA || "");
    const b = String(item.b || item.pB || "");
    const aspect = Number(item.aspect ?? item.angle ?? 0);
    const orb = Number(item.orb ?? 0);

    const baseW = ASPECT_WEIGHTS[aspect] ?? 0;
    const pwA = PLANET_WEIGHTS[a] ?? 0.8;
    const pwB = PLANET_WEIGHTS[b] ?? 0.8;
    const orbDecay = Math.max(0.2, 1 - orb / 8);

    const impact = baseW * pwA * pwB * orbDecay;
    totalScore += impact;

    if (impact > 0) {
      highlights.push({ a, b, impact });
    } else if (impact < 0) {
      challenges.push({ a, b, impact });
    }
  }

  highlights.sort((x, y) => y.impact - x.impact);
  challenges.sort((x, y) => x.impact - y.impact);

  const finalScore = Math.max(0, Math.min(100, Math.round(totalScore)));

  return {
    score: finalScore,
    highlights: highlights.slice(0, 20),
    challenges: challenges.slice(0, 20),
    parityLimit: `关系契合度得分：${finalScore} 分（50 为中性；${highlights.length} 项增益，${challenges.length} 项张力）`,
  };
}
