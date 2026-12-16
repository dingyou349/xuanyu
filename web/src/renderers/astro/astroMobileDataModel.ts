import {
  HOUSE_ZH_NAMES,
  PLANET_ZH,
  UNICODE_FALLBACK,
  ZODIAC_SIGNS,
  formatRulership,
} from "./astroConstants";
import { formatDms, splitLongitudeDms } from "../shared/angleFormat";
import { ZH_NAMES, ZH_SYMBOLS } from "../deck/astroDeckConstants";
import {
  asArray,
  asNullableRecord,
  asRecord,
  asString,
  extractAstroEnvelope,
  extractRawHouses,
  extractRawObjects,
} from "./astroTypes";

const EXTRA_POINT_NAMES: Record<string, string> = {
  Ceres: "谷神星",
  Pallas: "智神星",
  Juno: "婚神星",
  Vesta: "灶神星",
  Pholus: "福洛斯",
  "Purple Clouds": "紫气",
  Intp_Apog: "月远地点",
  Intp_Perg: "月近地点",
  LifeMasterDeg74: "命度",
};

const PLANET_ORDER_PRIORITY: Record<string, number> = {
  Sun: 1, Moon: 2, Mercury: 3, Venus: 4, Mars: 5,
  Jupiter: 6, Saturn: 7, Uranus: 8, Neptune: 9, Pluto: 10,
  Asc: 11, Ascendant: 11, MC: 12, Midheaven: 12,
  Dsc: 13, Descendant: 13, IC: 14,
  TrueNode: 15, NorthNode: 15, SouthNode: 16,
  Lilith: 17, Chiron: 18, Ceres: 19, Pallas: 20, Juno: 21, Vesta: 22,
  Fortune: 23, LotOfFortune: 23,
};

const ASPECT_ANGLE_BY_NAME: Record<string, number> = {
  Conjunction: 0,
  Sextile: 60,
  Square: 90,
  Trine: 120,
  Opposition: 180,
};

export interface MobilePlanetRow {
  id: string;
  zh: string;
  glyph: string;
  signId: string;
  signZh: string;
  signColor: string;
  deg: number;
  min: number;
  sec: number;
  lon: number;
  isRetrograde: boolean;
  house: number | null;
  dignity?: string;
  speed?: string;
}

export interface MobileAspectRow {
  id: string;
  p1Id: string;
  p1Zh: string;
  p1Glyph: string;
  p2Id: string;
  p2Zh: string;
  p2Glyph: string;
  type: string;
  deg: number | null;
  glyph: string;
  nature: "harmonic" | "tense" | "neutral";
  orb: number | null;
  orbText: string | null;
}

export interface MobileHouseRow {
  houseNum: number | null;
  nameZh: string;
  lon: number | null;
  signZh: string | null;
  signId?: string;
  signColor?: string;
  cuspText: string | null;
  occupants: MobilePlanetRow[];
}

export interface MobileElementalBalance {
  totalScore: number;
  includedCount: number;
  firePct: number;
  earthPct: number;
  airPct: number;
  waterPct: number;
  fireCount: number;
  earthCount: number;
  airCount: number;
  waterCount: number;
  cardinalPct: number;
  fixedPct: number;
  mutablePct: number;
  cardinalCount: number;
  fixedCount: number;
  mutableCount: number;
}

export interface MobileClassicalItem {
  tag: string;
  label: string;
  desc: string;
}

export interface MobileDeckViewModel {
  rawAspectMap: unknown;
  planetsList: MobilePlanetRow[];
  aspectsList: MobileAspectRow[];
  housesList: MobileHouseRow[];
  elementalBalance: MobileElementalBalance;
  classicalData: MobileClassicalItem[];
}

export function planetName(id: string): string {
  return PLANET_ZH[id] || ZH_NAMES[id] || EXTRA_POINT_NAMES[id] || id;
}

export function planetGlyph(id: string): string {
  return UNICODE_FALLBACK.planets[id] || ZH_SYMBOLS[id] || "";
}

function finiteNumber(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseHouseNum(h: unknown): number | null {
  const m = typeof h === "string" ? h.match(/\d+/) : null;
  const value = typeof h === "number" ? h : m ? Number(m[0]) : NaN;
  return Number.isInteger(value) && value >= 1 && value <= 12 ? value : null;
}

export function hasAstroDataPoint(chartData: unknown, id: string): boolean {
  const { result, chart } = extractAstroEnvelope(chartData);
  return extractRawObjects(result, chart).some(
    (point) => (point.id || point.name) === id && typeof point.lon === "number" && Number.isFinite(point.lon),
  );
}

export function resolveMobileAspectPhase(
  rawAspectMap: unknown,
  body: string,
  target: string,
): string | null {
  if (!rawAspectMap || Array.isArray(rawAspectMap)) return null;
  const mapRec = asNullableRecord(rawAspectMap);
  const group = asNullableRecord(mapRec?.[body]);
  if (!group) return null;
  for (const [bucket, label] of [
    ["Exact", "正合"],
    ["Applicative", "入相"],
    ["Separative", "离相"],
  ] as const) {
    const items = asArray(group[bucket]);
    if (
      items.some((rawItem) => {
        const item = asRecord(rawItem);
        return (item.id || item.target || item.p2) === target;
      })
    ) {
      return label;
    }
  }
  return null;
}

export function buildMobileDataDeckModel(chartData: unknown): MobileDeckViewModel {
  const { result: r, chart: c } = extractAstroEnvelope(chartData);
  const cAspects = asNullableRecord(c.aspects);
  const rAspectsObj = asNullableRecord(r.aspects);
  const rawAspectMap: unknown =
    c.normalAsp ??
    r.normalAsp ??
    cAspects?.normalAsp ??
    rAspectsObj?.normalAsp ??
    (typeof r.aspects === "object" ? r.aspects : null);

  const diurnalValue = c.isDiurnal ?? r.isDiurnal;
  const isDiurnal = typeof diurnalValue === "boolean" ? diurnalValue : null;
  const rawHouseList = extractRawHouses(r, c);
  const rawObjects = extractRawObjects(r, c);

  const planetsList: MobilePlanetRow[] = rawObjects
    .filter((o): o is typeof o & { lon: number } => typeof o.lon === "number" && Number.isFinite(o.lon))
    .map((o) => {
      const id = o.id || o.name || "";
      const dms = splitLongitudeDms(o.lon);
      const signObj = ZODIAC_SIGNS[dms.signIndex] || ZODIAC_SIGNS[0];
      const isRetrograde =
        o.movedir === "Retrograde" || (typeof o.lonspeed === "number" && o.lonspeed < 0);
      const dignity = o.dignity ?? o.rulership ?? o.essentialDignity;

      return {
        id,
        zh: planetName(id),
        glyph: planetGlyph(id),
        signId: signObj.id,
        signZh: `${signObj.zh || ""}座`,
        signColor: signObj.color,
        deg: dms.deg,
        min: dms.min,
        sec: dms.sec,
        lon: o.lon,
        isRetrograde,
        house: parseHouseNum(o.house),
        dignity: dignity ? formatRulership(dignity) : undefined,
        speed: typeof o.lonspeed === "number" ? o.lonspeed.toFixed(4) : undefined,
      };
    })
    .sort((a, b) => {
      const pA = PLANET_ORDER_PRIORITY[a.id] ?? 99;
      const pB = PLANET_ORDER_PRIORITY[b.id] ?? 99;
      if (pA !== pB) return pA - pB;
      return a.lon - b.lon;
    });

  const aspectsList: MobileAspectRow[] = [];
  const processedPairs = new Set<string>();

  if (rawAspectMap && typeof rawAspectMap === "object" && !Array.isArray(rawAspectMap)) {
    for (const [p1Key, rawP1Obj] of Object.entries(asRecord(rawAspectMap))) {
      const p1Obj = asNullableRecord(rawP1Obj);
      if (!p1Obj) continue;
      const allP1Asp = [
        ...asArray(p1Obj.Exact),
        ...asArray(p1Obj.Applicative),
        ...asArray(p1Obj.Separative),
        ...asArray(p1Obj.None),
        ...asArray(p1Obj.Obvious),
      ];
      for (const rawAsp of allP1Asp) {
        const asp = asRecord(rawAsp);
        const p2Key = asString(asp.id) || asString(asp.target) || asString(asp.p2);
        if (!p2Key) continue;
        const pairKey = [p1Key, p2Key].sort().join("-");
        if (processedPairs.has(pairKey)) continue;
        processedPairs.add(pairKey);

        const deg = finiteNumber(asp.asp ?? asp.deg);
        const rawOrb = finiteNumber(asp.orb);
        const orb = rawOrb === null ? null : Math.abs(rawOrb);

        let glyph = "✦";
        let nature: "harmonic" | "tense" | "neutral" = "neutral";
        if (deg === 0) { glyph = "☌"; nature = "neutral"; }
        else if (deg === 60) { glyph = "⚹"; nature = "harmonic"; }
        else if (deg === 90) { glyph = "□"; nature = "tense"; }
        else if (deg === 120) { glyph = "△"; nature = "harmonic"; }
        else if (deg === 180) { glyph = "☍"; nature = "tense"; }

        aspectsList.push({
          id: `asp-${p1Key}-${p2Key}`,
          p1Id: p1Key,
          p1Zh: planetName(p1Key),
          p1Glyph: planetGlyph(p1Key),
          p2Id: p2Key,
          p2Zh: planetName(p2Key),
          p2Glyph: planetGlyph(p2Key),
          type: deg === null ? "相位角度未提供" : `${deg}°`,
          deg,
          glyph,
          nature,
          orb,
          orbText: orb === null ? null : formatDms(orb),
        });
      }
    }
  } else if (Array.isArray(rawAspectMap)) {
    rawAspectMap.forEach((rawAsp, idx) => {
      const asp = asRecord(rawAsp);
      const p1 = asString(asp.p1) || asString(asp.planet1) || "P1";
      const p2 = asString(asp.p2) || asString(asp.planet2) || "P2";
      const type = asString(asp.type) || asString(asp.aspect) || "Aspect";
      const deg = finiteNumber(asp.aspectDeg ?? asp.deg ?? asp.asp) ?? ASPECT_ANGLE_BY_NAME[type] ?? null;
      const rawOrb = finiteNumber(asp.orb);
      const orb = rawOrb === null ? null : Math.abs(rawOrb);

      let glyph = "✦";
      let nature: "harmonic" | "tense" | "neutral" = "neutral";
      if (deg === 0 || type === "Conjunction") { glyph = "☌"; nature = "neutral"; }
      else if (deg === 60 || type === "Sextile") { glyph = "⚹"; nature = "harmonic"; }
      else if (deg === 90 || type === "Square") { glyph = "□"; nature = "tense"; }
      else if (deg === 120 || type === "Trine") { glyph = "△"; nature = "harmonic"; }
      else if (deg === 180 || type === "Opposition") { glyph = "☍"; nature = "tense"; }

      aspectsList.push({
        id: `asp-${idx}`,
        p1Id: p1,
        p1Zh: planetName(p1),
        p1Glyph: planetGlyph(p1),
        p2Id: p2,
        p2Zh: planetName(p2),
        p2Glyph: planetGlyph(p2),
        type,
        deg,
        glyph,
        nature,
        orb,
        orbText: orb === null ? null : formatDms(orb),
      });
    });
  }
  aspectsList.sort((a, b) => (a.orb ?? Infinity) - (b.orb ?? Infinity));

  const housesList: MobileHouseRow[] = rawHouseList.slice(0, 12).map((h) => {
    const houseNum = parseHouseNum(h.house ?? h.num ?? h.id);
    const lon = typeof h.lon === "number" && Number.isFinite(h.lon) ? h.lon : null;
    const dms = lon === null ? null : splitLongitudeDms(lon);
    const signObj = dms ? ZODIAC_SIGNS[dms.signIndex] : ZODIAC_SIGNS.find((sign) => sign.id === h.sign);
    const occupants = houseNum === null ? [] : planetsList.filter((p) => p.house === houseNum);

    return {
      houseNum,
      nameZh: houseNum === null ? "宫位编号未提供" : HOUSE_ZH_NAMES[houseNum] || `第${houseNum}宫`,
      lon,
      signZh: signObj ? `${signObj.zh}座` : null,
      signId: signObj?.id,
      signColor: signObj?.color,
      cuspText: dms === null ? null : `${dms.deg}°${String(dms.min).padStart(2, "0")}′${String(dms.sec).padStart(2, "0")}″`,
      occupants,
    };
  });

  const counts = { fire: 0, earth: 0, air: 0, water: 0, cardinal: 0, fixed: 0, mutable: 0 };
  const CORE_STARS = new Set(["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Asc", "MC"]);
  const countedStars = new Set<string>();
  let totalScore = 0;
  let includedCount = 0;

  planetsList.forEach((p) => {
    if (!CORE_STARS.has(p.id) || countedStars.has(p.id)) return;
    countedStars.add(p.id);
    const weight = p.id === "Sun" || p.id === "Moon" || p.id === "Asc" ? 2 : 1;
    totalScore += weight;
    includedCount += 1;

    const signIdx = Math.floor((((p.lon % 360) + 360) % 360) / 30);
    const elemIdx = signIdx % 4;
    if (elemIdx === 0) counts.fire += weight;
    else if (elemIdx === 1) counts.earth += weight;
    else if (elemIdx === 2) counts.air += weight;
    else if (elemIdx === 3) counts.water += weight;

    const modIdx = signIdx % 3;
    if (modIdx === 0) counts.cardinal += weight;
    else if (modIdx === 1) counts.fixed += weight;
    else if (modIdx === 2) counts.mutable += weight;
  });

  const safeTotal = totalScore || 1;
  const elementalBalance: MobileElementalBalance = {
    totalScore,
    includedCount,
    firePct: Math.round((counts.fire / safeTotal) * 100),
    earthPct: Math.round((counts.earth / safeTotal) * 100),
    airPct: Math.round((counts.air / safeTotal) * 100),
    waterPct: Math.round((counts.water / safeTotal) * 100),
    fireCount: counts.fire,
    earthCount: counts.earth,
    airCount: counts.air,
    waterCount: counts.water,
    cardinalPct: Math.round((counts.cardinal / safeTotal) * 100),
    fixedPct: Math.round((counts.fixed / safeTotal) * 100),
    mutablePct: Math.round((counts.mutable / safeTotal) * 100),
    cardinalCount: counts.cardinal,
    fixedCount: counts.fixed,
    mutableCount: counts.mutable,
  };

  const configurations = asRecord(r.configurations);
  const mutuals = asRecord(r.mutualReceptions ?? configurations.mutual);
  const receptions = asRecord(r.receptions ?? configurations.receptions);
  const classicalData: MobileClassicalItem[] = [];

  classicalData.push(
    isDiurnal === null
      ? { tag: "昼夜", label: "昼夜状态未提供", desc: "当前盘未提供昼夜状态。" }
      : {
          tag: "宗派",
          label: isDiurnal ? "日间星盘 (Diurnal)" : "夜间星盘 (Nocturnal)",
          desc: isDiurnal
            ? "太阳位于地平线上方，以太阳、木星、土星为发光尊者"
            : "太阳位于地平线下方，以月亮、金星、火星为发光夜曜",
        },
  );

  for (const rawM of asArray(mutuals.normal)) {
    const m = asRecord(rawM);
    const idA = asString(m.p1) || asString(m.idA) || "星体A";
    const idB = asString(m.p2) || asString(m.idB) || "星体B";
    classicalData.push({
      tag: "互容",
      label: `${PLANET_ZH[idA] || idA} ⇄ ${PLANET_ZH[idB] || idB}`,
      desc: "双曜互居彼此庙旺界道之位，彼此帮扶共振",
    });
  }

  for (const rawRc of asArray(receptions.normal)) {
    const rc = asRecord(rawRc);
    const b = asString(rc.beneficiary) || asString(rc.p1) || "星体";
    const s = asString(rc.supplier) || asString(rc.p2) || "星体";
    classicalData.push({
      tag: "接纳",
      label: `${PLANET_ZH[s] || s} 接纳 ${PLANET_ZH[b] || b}`,
      desc: "定位主星提供能量庇护与接纳赋能",
    });
  }

  return { rawAspectMap, planetsList, aspectsList, housesList, elementalBalance, classicalData };
}
