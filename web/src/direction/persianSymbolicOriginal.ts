import { civilBirthLocalDate, civilDateAfterBirthDays } from "../platform/calendar/civilBirthMoment";
import { asOptionalRecord, asRecord, extractRawChart, isRecord, type AstroPointObject, type DirectionChartLike } from "./directionTypes";
/** Desktop's natal request defaults guolaoLifeMode to asc. Older local
 * calculate-contract charts omit the setting and contain the backend's
 * different default. Preserve explicit modes and never mutate the source. */
export function persianReferenceNatal<T extends DirectionChartLike>(chartObj: T): T {
  const rec = asRecord(chartObj);
  const resRec = asOptionalRecord(rec.result);
  const ownParams = asRecord(rec.params);
  const params = asOptionalRecord(resRec?.params) || ownParams;
  const mode = ownParams.guolaoLifeMode ?? asRecord(ownParams.options).guolaoLifeMode ?? params.guolaoLifeMode;
  if (mode !== undefined && mode !== null && mode !== '') return chartObj;
  const chart = extractRawChart(chartObj);
  const rows = chart?.objects;
  if (!Array.isArray(rows) || !rows.some((o) => o?.id === 'LifeMasterDeg74')) return chartObj;
  const asc = rows.find((o) => o?.id === 'Asc');
  if (!asc || !Number.isFinite(Number(asc.lon))) return chartObj;
  const objects = rows.filter((o) => o?.id !== 'LifeMasterDeg74');
  const master: AstroPointObject = { ...asc, id: 'LifeMasterDeg74', type: 'GenericCN' };
  const index = objects.findIndex((o) => Number(o?.lon) > Number(asc.lon));
  objects.splice(index < 0 ? objects.length : index, 0, master);
  const replacement = { ...chart, objects };
  return (resRec?.chart ? { ...rec, result: { ...resRec, chart: replacement } } : { ...rec, chart: replacement }) as T;
}
/**
 * Exact Windows astropy/astrostudy/symbolicdir.py:9–94.
 * Persian / Profected / Naibod direct or converse fixed-degree symbolic arcs.
 * True longitude rotations; natal house cusps/axes never rotate; all aspects
 * compare against natal planets and unchanged natal angles.
 */
const RATES={persian:1,prophected:30,naibod:.9856473} as const;
export const PERSIAN_PERIODIC_YEARS:Record<string,number>={Moon:4,Mercury:10,Venus:8,Sun:19,Mars:15,Jupiter:12,Saturn:30,Uranus:84,Neptune:165,Pluto:248};
export const PERSIAN_YEAR_TYPES={
 solar:{days:365.2421904,label:'回归年（365.2422 日）'},sidereal:{days:365.256363,label:'恒星年（365.2564 日）'},
 hellenistic:{days:360,label:'埃及 / 希腊化年（360 日）'},bija:{days:365.258756,label:'Bija 年（365.2588 日）'},
 bijaClassic:{days:366.256399,label:'Bija 年 · 经典（366.2564 日）'},
} as const;
export type PersianYear=keyof typeof PERSIAN_YEAR_TYPES;
export function persianYearDays(key:unknown):number {
 return PERSIAN_YEAR_TYPES[key as PersianYear]?.days??PERSIAN_YEAR_TYPES.solar.days;
}
export type PersianArcRate=keyof typeof RATES|'periodic';
export type PersianArcDirection="direct"|"converse";
const persianNorm=(lon:number)=>((lon%360)+360)%360;
export interface PersianPoint {id:string;lon:number;[key:string]:unknown}
export interface PersianAspectHit {natalId:string;aspect:number;delta:number}
export interface PersianResult {arc:number|null;rate:PersianArcRate;direction:PersianArcDirection;
 objects:PersianPoint[];aspects:Array<{directId:string;objects:PersianAspectHit[]}>;
 natal:PersianPoint[];axes:PersianPoint[]}
export function originalPersianDirection(chartObj: DirectionChartLike, opts: {
  age: number; rate: PersianArcRate; direction: PersianArcDirection;
  orb: number; nodeRetrograde: boolean;
}): PersianResult | null {
  const c = extractRawChart(chartObj);
  if (!c || !Array.isArray(c.objects) || !Array.isArray(c.angles)) return null;
  const n = opts.age;
  if (!Number.isFinite(n) || n < 0 || n > 140 || !Number.isFinite(opts.orb) || opts.orb < 0 || opts.orb > 15) return null;
  const ownParams = asRecord(asRecord(chartObj).params);
  const birth = ownParams.date || ownParams.birth;
  if (!birth) return null;
  const toPoint = (o: AstroPointObject): PersianPoint | null =>
    typeof o?.id === 'string' && o.id && o.lon !== null && o.lon !== undefined && Number.isFinite(Number(o.lon))
      ? { ...o, id: o.id, lon: Number(o.lon) }
      : null;
  const objs = c.objects.map(toPoint).filter((p): p is PersianPoint => p !== null);
  if (objs.length === 0) return null;
  const anglePts = c.angles.map(toPoint).filter((p): p is PersianPoint => p !== null);
  const natal: PersianPoint[] = [...objs, ...anglePts];
  const sign = opts.direction === "converse" ? -1 : 1;
  const arc = opts.rate === 'periodic' ? null : n * RATES[opts.rate] * sign;
  const directed: PersianPoint[] = objs
    .filter((o) => opts.rate !== 'periodic' || PERSIAN_PERIODIC_YEARS[o.id] !== undefined)
    .map((o) => ({
      ...o,
      lon: persianNorm(
        o.lon +
          (arc === null
            ? (n * 360) / PERSIAN_PERIODIC_YEARS[o.id] * sign
            : opts.nodeRetrograde && ["North Node", "South Node", "NorthNode", "SouthNode"].includes(o.id)
              ? -arc
              : arc),
      ),
    }));
  const aspects = directed.map((o) => {
    const matches = natal.flatMap((p) => {
      const delta = Math.abs(o.lon - persianNorm(p.lon));
      for (const angle of [0, 45, 90, 135, 180]) {
        const error = angle === 0 ? Math.min(delta, 360 - delta)
          : angle === 180 ? Math.abs(delta - 180)
          : Math.min(Math.abs(delta - angle), Math.abs(delta - (360 - angle)));
        const orb = opts.orb < 0 ? 1 : opts.orb;
        if (error < orb) return [{ natalId: p.id, aspect: angle, delta: error }];
      }
      return [];
    });
    return { directId: o.id, objects: matches };
  });
  return { arc, rate: opts.rate, direction: opts.direction, objects: directed, aspects, natal, axes: anglePts };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 应期年表层：忠实移植原版 components/astro/AstroPersianDirected.js:32,56-101
 * （buildPersianHits）。与上面的位置/相位层（astropy/astrostudy/symbolicdir.py）
 * 是同一技法的两层输出：Python 出「向运盘+相位」，JS 出「向运星触及本命的应期」。
 * 差异要点（必须保持）：
 *  - 相位集为 [0,60,90,120,180]（与位置层的 45/135 口径不同，原版即如此）；
 *  - 移动星仅七政(MOVERS)，本命对象=全部星体 + 各宫头；
 *  - 速率>1°/年时按 arc+360k 逐周取应期直至上限；速率≤1 只取第一周；
 *  - 日期 = 出生民用日 + 四舍五入后的 age × 365.2421904 天。
 * ──────────────────────────────────────────────────────────────────────────── */
const MOVERS = ["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn"];
const PERSIAN_HIT_ASPECTS = [0, 60, 90, 120, 180] as const;
export const PERSIAN_MAX_YEARS_OPTIONS = [50, 90, 120, 150, 200] as const;

export interface PersianHit {
  age: number;
  promittor: string;
  aspect: number;
  significator: string;
  date: string;
}

function birthMoment(chartObj: DirectionChartLike): Date | null {
  const p = asRecord(asRecord(chartObj).params);
  const raw = p.birth || (p.date ? `${p.date} ${p.time || "12:00:00"}` : null);
  if (!raw) return null;
  const ad = (p.ad ?? asRecord(p.options).ad) as string | number | null | undefined;
  return civilBirthLocalDate({ params: { birth: String(raw), ad } });
}

/** 原版 buildPersianHits(chartObj, rateKey, maxAge, direction) 的完整移植。 */
export function buildPersianHits(
  chartObj: DirectionChartLike,
  opts: { rateKey: PersianArcRate; maxYears?: number; direction: PersianArcDirection; persianYear?: PersianYear },
): PersianHit[] {
  const chart = extractRawChart(chartObj);
  if (!chart || !Array.isArray(chart.objects)) return [];
  const periodic=opts.rateKey==='periodic';
  const baseRate=opts.rateKey==='periodic'?1:RATES[opts.rateKey]??1;
  const yearDays=persianYearDays(opts.persianYear);
  const cap = Number(opts.maxYears) > 0 ? Number(opts.maxYears) : 90;
  const converse = opts.direction === "converse";

  const byId: Record<string, number> = {};
  for (const o of chart.objects) {
    if (o?.id && o.lon !== undefined && o.lon !== null && Number.isFinite(Number(o.lon))) {
      byId[o.id] = Number(o.lon);
    }
  }
  const targets: Array<{ id: string; lon: number }> = Object.keys(byId).map((id) => ({ id, lon: byId[id] }));
  (Array.isArray(chart.houses) ? chart.houses : []).forEach((h, i: number) => {
    const lon = isRecord(h) ? Number(h.lon) : NaN;
    if (Number.isFinite(lon)) targets.push({ id: `${i + 1}宫头`, lon });
  });

  const birth = birthMoment(chartObj);
  const hits: PersianHit[] = [];

  for (const mover of periodic?[...MOVERS,'Uranus','Neptune','Pluto']:MOVERS) {
    const p = byId[mover];
    if (p === undefined) continue;
    const rate=periodic?360/PERSIAN_PERIODIC_YEARS[mover]:baseRate;
    for (const t of targets) {
      if (t.id === mover) continue;
      for (const aspect of PERSIAN_HIT_ASPECTS) {
        for (const sign of [1, -1]) {
          if ((aspect === 0 || aspect === 180) && sign === -1) continue;
          const targetLon = persianNorm(t.lon + sign * aspect);
          const arc = converse ? persianNorm(p - targetLon) : persianNorm(targetLon - p);
          for (let k = 0; k < 400; k++) {
            const age = (arc + 360 * k) / rate;
            if (age > cap) break;
            if (age > 0) {
              hits.push({
                age: Math.round(age * 100) / 100,
                promittor: mover,
                aspect,
                significator: t.id,
                date: birth !== null ? civilDateAfterBirthDays(birth, age * yearDays) : "",
              });
            }
            if (rate <= 1.0) break;
          }
        }
      }
    }
  }
  hits.sort((a, b) => a.age - b.age);
  return hits;
}
