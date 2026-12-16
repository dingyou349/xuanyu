import {CLASSICAL_CN,SIGNS,norm360,natalChart,realLon}
 from "./astroClassicalTimeLordsOriginal";
import {asOptionalRecord, asRecord, isRecord, type AstroPointObject, type DirectionChartLike, type UnknownRecord} from "./directionTypes";
import {civilPartsFromWallMs,civilWallMs,civilInputMomentWallMs,astroYear,displayYear} from "../platform/calendar/civilCalendar";
import {
  deriveDerivedHouseRows,
  buildBands,
  parseLat,
  readLatDeg,
  currentBandIndex,
  obliqueAscensions,
  toSiderealHour,
  computeEminence,
  computePredominator,
  computeSevenRays,
  themaPositions,
  THEMA_MUNDI_BULLETS,
  OBLIQUITY,
} from "../renderers/astroClassical/astroClassicalDerived.js";
import { termRulerForVariant } from "../renderers/astroClassical/almuten.js";
const DOMICILE=["Mars","Venus","Mercury","Moon","Sun","Mercury","Venus",
 "Mars","Jupiter","Saturn","Saturn","Jupiter"];
const ASPECT_PLANETS=["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn"];
const MINOR:Record<string,number>={Saturn:3,Mercury:8,Sun:18,Venus:5,
 Mars:7,Jupiter:9,Moon:13};
const BANDS=[
 {planet:"Moon",from:0,to:4},{planet:"Mercury",from:4,to:14},
 {planet:"Venus",from:14,to:22},{planet:"Sun",from:22,to:41},
 {planet:"Mars",from:41,to:56},{planet:"Jupiter",from:56,to:68},
 {planet:"Saturn",from:68,to:Infinity}
];
export function originalPlanetaryAges(chartObj: DirectionChartLike, asOf = new Date()) {
  const n = natalChart(chartObj); if (!n) return null;
  const birth = civilPartsFromWallMs(n.birthDay)!; const now = new Date(asOf).getTime();
  const current = civilPartsFromWallMs(now); if (!current) return null;
  let whole = astroYear(current.year) - astroYear(birth.year);
  const anniversary = (years: number) => civilWallMs(displayYear(astroYear(birth.year) + years),
    birth.month, birth.day, birth.hour, birth.minute, birth.second);
  if (anniversary(whole) > now) whole--;
  const bday = anniversary(whole), next = anniversary(whole + 1);
  const age = whole + (now - bday) / (next - bday);
  return {
    curAge: age,
    bands: BANDS.map((b) => {
      const o = n.c.objects.find((x) => x?.id === b.planet);
      return { ...b, active: age >= b.from && age < b.to, sign: o?.sign || null, signlon: o?.signlon ?? null };
    }),
  };
}
export function originalKeypoints(chartObj: DirectionChartLike, opts: { mode?: "soul" | "body"; maxAge?: number } = {}) {
 const n=natalChart(chartObj);if(!n)return null;
 const mode=opts.mode||"soul";
 const release=realLon(n.c,mode==="body"?"Asc":"Moon");
 if(release===null)return null;
 const start=Math.floor(release/30);
 const positions=ASPECT_PLANETS.flatMap(p=>{
  const lon=realLon(n.c,p);if(lon===null)return [];
  const k=((Math.floor(lon/30)-start+12)%12)+1;
  return [{planet:p,planetCn:CLASSICAL_CN[p],k,period:MINOR[p]}];
 });
 if(positions.length!==7)return null;
 const rows=[];
 for(let age=1;age<=Math.min(120,opts.maxAge||120);age++){
  const posActive=positions.filter(p=>age%p.k===0);
  const tableActive=ASPECT_PLANETS.filter(p=>age%MINOR[p]===0)
   .map(planet=>({planet,planetCn:CLASSICAL_CN[planet],period:MINOR[planet]}));
  if(!posActive.length&&!tableActive.length)continue;
  const factors:number[][]=[];
  for(let a=2;a*a<=age;a++)if(age%a===0)factors.push([a,age/a]);
  rows.push({age,house:(age-1)%12+1,factors,posActive,tableActive});
 }
 return {mode,releaseSignIdx:start,positions,rows};
}
const SOURCE_VALUES=["asc","sect","fortune","moon","mc"] as const;
export type ProfectionStart=typeof SOURCE_VALUES[number];
export type ProfectionGrain="y"|"m"|"d";
export function originalProfection(chartObj: DirectionChartLike, target: string, grain: ProfectionGrain = "y", start: ProfectionStart = "asc") {
 const n=natalChart(chartObj);if(!n)return null;
 let id="Asc";
 if(start==="mc")id="MC";
 else if(start==="moon")id="Moon";
 else if(start==="fortune")id="Pars Fortuna";
 else if(start==="sect")id=n.sect?"Sun":"Moon";
 const lon=realLon(n.c,id);
 if(lon===null)return null;
 const startSignIdx=Math.floor(lon/30);
 const targetDate=civilInputMomentWallMs(target+" 12:00:00");
 if(!Number.isFinite(targetDate))return null;
 const days=Math.max(0,(targetDate-n.birthDay)/86400000),YEAR_DAYS=365.2422;
 const ageYears=Math.floor(days/YEAR_DAYS),
 yearSignIdx=(startSignIdx+ageYears)%12,yearHouse=ageYears%12+1;
 const elapsed=days-ageYears*YEAR_DAYS,MONTH_DAYS=YEAR_DAYS/12;
 const monthsIntoYear=Math.min(11,Math.max(0,Math.floor(elapsed/MONTH_DAYS)));
 const monthSignIdx=(yearSignIdx+monthsIntoYear)%12;
 const dayAdvance=Math.min(11,Math.max(0,Math.floor(
   (elapsed-monthsIntoYear*MONTH_DAYS)/2.5)));
 const daySignIdx=(monthSignIdx+dayAdvance)%12;
 const signIdx=grain==="y"?yearSignIdx:grain==="m"?monthSignIdx:daySignIdx;
 const house=grain==="y"?yearHouse:(signIdx-startSignIdx+12)%12+1;
 const rotation = grain === "y"
  ? norm360(30 * ageYears + 30 * (elapsed / YEAR_DAYS))
  : grain === "m"
  ? norm360(30 * ageYears + 30 * monthsIntoYear)
  : norm360(30 * ageYears + 30 * monthsIntoYear + 30 * dayAdvance);

  const profObjects = (n.c.objects || []).map((o) => {
    const baseLon = typeof o.id === "string" ? realLon(n.c, o.id) : null;
    if (baseLon === null) return o;
    const newLon = norm360(baseLon + rotation);
    const sIdx = Math.floor(newLon / 30);
    return { ...o, lon: newLon, sign: SIGNS[sIdx], signlon: newLon % 30, natalLon: baseLon };
  });

  const profHouses = (n.c.houses || []).map((h) => {
    const baseLon = Number(h.lon);
    if (!Number.isFinite(baseLon)) return h;
    return { ...h, lon: norm360(baseLon + rotation) };
  });

  const profAngles = (n.c.angles || []).map((a) => {
    const baseLon = Number(a.lon);
    if (!Number.isFinite(baseLon)) return a;
    return { ...a, lon: norm360(baseLon + rotation) };
  });

  const aspects: Array<{ a: string; b: string; aspect: number; orb: number }> = [];
  const majorAspects = [0, 60, 90, 120, 180];
  for (const pObj of profObjects) {
    if (typeof pObj.id !== "string" || typeof pObj.lon !== "number") continue;
    for (const nObj of n.c.objects || []) {
      if (typeof nObj.id !== "string") continue;
      const nLon = realLon(n.c, nObj.id);
      if (nLon === null) continue;
      const diff = Math.abs(norm360(pObj.lon - nLon + 180) - 180);
      for (const asp of majorAspects) {
        const orb = Math.abs(diff - asp);
        if (orb <= 3.0) aspects.push({ a: pObj.id, b: nObj.id, aspect: asp, orb });
      }
    }
  }

 return {
  ageYears,startSignIdx,yearSignIdx,yearHouse,signIdx,house,
  rulerId:DOMICILE[signIdx],sign:SIGNS[signIdx],
  monthsIntoYear,rotation,
  profObjects,profHouses,profAngles,aspects,
 };
}

export { OBLIQUITY,  };

export interface DerivedHouseRow {
  k: number;
  origin: number;
  sign: string | null;
  planets: string[];
  ruler: string | null;
  topic: string;
}

export function originalDerivedHouses(chartObj: DirectionChartLike, base = 1) {
  const n = natalChart(chartObj);
  if (!n || !n.c?.houses?.length) return null;
  const rec = asRecord(chartObj);
  const wrapped = {
    chart: n.c,
    params: asOptionalRecord(rec.params) || asOptionalRecord(asRecord(rec.result).params) || {},
  };
  const res = deriveDerivedHouseRows(wrapped, base);
  if (!res || !res.rows || !res.rows.length) return null;
  return {
    base,
    isWhole: res.isWhole,
    rows: res.rows as DerivedHouseRow[],
  };
}

export interface KlimataBand {
  n: number;
  cityEn: string;
  cityCn: string;
  latStr: string;
  lat: number;
  longestDay: number;
  valens: number;
  isCurrent?: boolean;
}

export interface ObliqueAscensionRow {
  idx: number;
  signCn: string;
  signEn: string;
  ascDeg: number;
  siderealHour: number;
}

const SIGN_CN_NAMES = ["白羊", "金牛", "双子", "巨蟹", "狮子", "处女", "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼"];

export function originalKlimata(chartObj: DirectionChartLike, fields?: UnknownRecord) {
  const n = natalChart(chartObj);
  const rec = asRecord(chartObj);
  let latDeg = readLatDeg(chartObj, fields);
  if (latDeg === null && n?.c) {
    const p = asOptionalRecord(rec.params) || asOptionalRecord(asRecord(rec.result).params);
    if (p?.lat) latDeg = parseLat(p.lat);
  }
  if (latDeg === null || !Number.isFinite(latDeg)) return null;

  const bands = buildBands() as KlimataBand[];
  const curIdx = currentBandIndex(bands, latDeg);
  const ascs = obliqueAscensions(latDeg);

  const signRows: ObliqueAscensionRow[] = ascs.map((asc: number, idx: number) => ({
    idx,
    signCn: SIGN_CN_NAMES[idx],
    signEn: SIGNS[idx],
    ascDeg: asc,
    siderealHour: toSiderealHour(asc),
  }));

  return {
    latDeg,
    bands: bands.map((b, i) => ({ ...b, isCurrent: i === curIdx })),
    currentBandIndex: curIdx,
    currentBand: bands[curIdx] || null,
    obliqueAscensions: signRows,
  };
}

export function originalEminence(chartObj: DirectionChartLike, predOpts?: UnknownRecord) {
  const n = natalChart(chartObj);
  if (!n) return null;
  const sun = realLon(n.c, "Sun");
  const moon = realLon(n.c, "Moon");
  if (sun === null || moon === null) return null;

  const rec = asRecord(chartObj);
  const wrapped = rec.result ? rec.result : rec.chart ? rec : { chart: n.c, params: rec.params || {} };
  const em = computeEminence(wrapped);
  if (!em || !em.ok) return null;

  let pred = null;
  try {
    pred = computePredominator(wrapped, predOpts);
  } catch {
    pred = null;
  }

  let rays = null;
  const rw = predOpts?.rayWeighting;
  if (rw === "equal" || rw === "weighted") {
    try {
      rays = computeSevenRays(wrapped, rw);
    } catch {
      rays = null;
    }
  }

  return {
    ...em,
    predominator: pred,
    sevenRays: rays,
  };
}

export function originalThemaMundi() {
  const pos = themaPositions();
  return {
    ascendant: { lon: 105, sign: "Cancer", deg: 15 },
    positions: pos,
    bullets: THEMA_MUNDI_BULLETS,
  };
}

export interface HellenisticLotRow {
  id: string;
  nameCn: string;
  symbol: string;
  lon: number;
  sign: string;
  signlon: number;
  house: number;
  termRuler: string;
}

export function originalHellenisticLots(chartObj: DirectionChartLike) {
  const n = natalChart(chartObj);
  if (!n) return null;
  const asc = realLon(n.c, "Asc");
  const sun = realLon(n.c, "Sun");
  const moon = realLon(n.c, "Moon");
  if (asc === null || sun === null || moon === null) return null;

  const rec = asRecord(chartObj);
  const resRec = asRecord(rec.result);
  const paramsRec = asRecord(rec.params);
  const resParamsRec = asRecord(resRec.params);
  const merc = realLon(n.c, "Mercury");
  const ven = realLon(n.c, "Venus");
  const mars = realLon(n.c, "Mars");
  const jup = realLon(n.c, "Jupiter");
  const sat = realLon(n.c, "Saturn");
  const isDay = !!n.sect;

  const fortune = isDay ? norm360(asc + moon - sun) : norm360(asc + sun - moon);
  const spirit = isDay ? norm360(asc + sun - moon) : norm360(asc + moon - sun);
  const requestedLots = resRec.lots ?? rec.lots;
  const serverEros = Array.isArray(requestedLots)
    ? requestedLots.find((lot): lot is AstroPointObject & { lon: number } => isRecord(lot) && lot.id === "Pars Eros" && typeof lot.lon === "number" && Number.isFinite(lot.lon))?.lon
    : undefined;
  const erosConstruction = paramsRec.erosConstruction ?? resParamsRec.erosConstruction;
  const eros = serverEros !== undefined ? norm360(serverEros)
    : erosConstruction === "valens"
      ? (isDay ? norm360(asc + spirit - fortune) : norm360(asc + fortune - spirit))
      : ven !== null
        ? (isDay ? norm360(asc + ven - spirit) : norm360(asc + spirit - ven))
        : null;
  const necessity = merc !== null ? (isDay ? norm360(asc + fortune - merc) : norm360(asc + merc - fortune)) : null;
  const courage = mars !== null ? (isDay ? norm360(asc + fortune - mars) : norm360(asc + mars - fortune)) : null;
  const victory = jup !== null ? (isDay ? norm360(asc + jup - spirit) : norm360(asc + spirit - jup)) : null;
  const nemesis = sat !== null ? (isDay ? norm360(asc + fortune - sat) : norm360(asc + sat - fortune)) : null;

  let arc = Math.abs(norm360(fortune - spirit));
  if (arc > 180) arc = 360 - arc;
  const basis = norm360(asc + arc);
  const exaltation = isDay ? norm360(asc + 19 - sun) : norm360(asc + 33 - moon);
  const wedMale = ven !== null && sat !== null ? (isDay ? norm360(asc + ven - sat) : norm360(asc + sat - ven)) : null;
  const wedFemale = ven !== null && sat !== null ? (isDay ? norm360(asc + sat - ven) : norm360(asc + ven - sat)) : null;

  const rawLots = [
    { id: "Pars Fortuna", nameCn: "幸运福点", sym: "⨁", lon: fortune },
    { id: "Pars Spirit", nameCn: "精神点", sym: "", lon: spirit },
    { id: "Pars Eros", nameCn: "爱欲点", sym: "♥", lon: eros },
    { id: "Pars Necessity", nameCn: "必然点", sym: "☊", lon: necessity },
    { id: "Pars Courage", nameCn: "勇气点", sym: "⚔", lon: courage },
    { id: "Pars Victory", nameCn: "胜利点", sym: "", lon: victory },
    { id: "Pars Nemesis", nameCn: "报应点", sym: "⚖", lon: nemesis },
    { id: "Pars Basis", nameCn: "根基点", sym: "", lon: basis },
    { id: "Pars Exaltation", nameCn: "擢升点", sym: "", lon: exaltation },
    { id: "Pars Wedding [Male]", nameCn: "婚姻点（男）", sym: "⚭", lon: wedMale },
    { id: "Pars Wedding [Female]", nameCn: "婚姻点（女）", sym: "⚭", lon: wedFemale },
  ];

  const ascSignIdx = Math.floor(asc / 30);
  const pTerms = Number(paramsRec.termsVariant ?? 0);

  const lots: HellenisticLotRow[] = [];
  for (const r of rawLots) {
    if (r.lon === null || !Number.isFinite(r.lon)) continue;
    const l = norm360(r.lon);
    const sIdx = Math.floor(l / 30);
    const signlon = l % 30;
    const house = ((sIdx - ascSignIdx + 12) % 12) + 1;
    let tr = "";
    try {
      tr = termRulerForVariant(l, { termsVariant: pTerms, isDiurnal: isDay });
    } catch {
      tr = "";
    }
    lots.push({
      id: r.id,
      nameCn: r.nameCn,
      symbol: r.sym,
      lon: l,
      sign: SIGNS[sIdx],
      signlon,
      house,
      termRuler: CLASSICAL_CN[tr.charAt(0).toUpperCase() + tr.slice(1)] || tr || "—",
    });
  }

  return {
    isDiurnal: isDay,
    ascLon: asc,
    lots,
  };
}
