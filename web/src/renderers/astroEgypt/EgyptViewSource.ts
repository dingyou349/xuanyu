/**
 * 埃及页派生入口：全部取自 web/src/renderers/astroEgypt/ 下逐字随包的原版模块
 * （egyptianData.js / egyptianSchools.js / egyptianParans.js / egyptianDecanImages.js；
 *  众神与恒星表复用既有随包件 platform/zeri/egyptianGods.js 与 platform/election/fixedStars.js）。
 *
 * 单一真值源：各页签一律从这里取值，不再各自算（与原版 AstroEgypt.js 的 view() 同口径）。
 * 缺数据一律显式「—/待核/需后端」，绝不代算、绝不补洞。
 */
import * as Data from "./egyptianData.js";
import * as Schools from "./egyptianSchools.js";
import * as DecanImages from "./egyptianDecanImages.js";
import * as Parans from "./egyptianParans.js";

export const EGYPT_SCHOOL_AXES: any[] = Schools.EGYPT_SCHOOL_AXES;
export const EGYPT_SCHOOL_DEFAULT: Record<string, any> = Schools.EGYPT_SCHOOL_DEFAULT;
export const normalizeEgyptSchool = (raw: unknown): any => Schools.normalizeEgyptSchool(raw);
export const persistEgyptSchool = (school: unknown): any => {
  const result = Schools.persistEgyptSchool(school);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('horosa:egypt-school-changed'));
  return result;
};
export const currentEgyptSchool = (): any => Schools.currentEgyptSchool();

export const EGYPT_DECANS: any[] = Data.EGYPT_DECANS;
export const EGYPT_PLANET_NAMES: any[] = Data.EGYPT_PLANET_NAMES;
export const EGYPT_STAR_NAMES: any[] = Data.EGYPT_STAR_NAMES;
export const EGYPT_EPAGOMENAL: any[] = Data.EGYPT_EPAGOMENAL;
export const HEMEROLOGY_PARTS: string[] = Data.HEMEROLOGY_PARTS;
export const HEMEROLOGY_MARKS: Record<string, string> = Data.HEMEROLOGY_MARKS;
export const HEMEROLOGY_NOTE: string = Data.HEMEROLOGY_NOTE;
export const CHOROGRAPHY_QUARTERS: any[] = Data.CHOROGRAPHY_QUARTERS;
export const CHOROGRAPHY_REGIONS: Record<string, string> = Data.CHOROGRAPHY_REGIONS;
export const GREEK_ISOPSEPHY: any[] = Data.GREEK_ISOPSEPHY;
export const TAROT_SUIT_CN: Record<string, string> = Data.TAROT_SUIT_CN;
export const TAROT_SUIT_ELEMENT: Record<string, string> = Data.TAROT_SUIT_ELEMENT;
export const EGYPT_STAR_CLOCKS: Record<string, any> = Data.EGYPT_STAR_CLOCKS;
export const EGYPT_CALENDAR_ANCHORS: Record<string, any> = Data.EGYPT_CALENDAR_ANCHORS;
export const EGYPT_CIVIL_SEASONS: any[] = Data.EGYPT_CIVIL_SEASONS;
export const SOTHIC_CYCLE_YEARS: number = Data.SOTHIC_CYCLE_YEARS;
export const SIGN_ORDER: string[] = Data.SIGN_ORDER;
export const DECAN_IMAGE_NOTE: string = DecanImages.DECAN_IMAGE_NOTE;
export const EXTRA_ZODIAC_FIGURES: any[] = DecanImages.EXTRA_ZODIAC_FIGURES;
export const EXTRA_ZODIAC_NOTE: string = DecanImages.EXTRA_ZODIAC_NOTE;
export const PARAN_KINDS: any[] = Parans.PARAN_KINDS;
export const PARAN_ORB_DEFAULT: number = Parans.PARAN_ORB_DEFAULT;
export const PARAN_NOTE: string = Parans.PARAN_NOTE;

export const egyptCivilMonths = (): any[] => Data.egyptCivilMonths();
export const starClockStar = (clock: string, decadeCol: number, nightHour: number): number =>
  Data.starClockStar(clock, decadeCol, nightHour);
export const decanImageAt = (greek: number): any => DecanImages.decanImageAt(greek);
export const talismanByDecan = (greek: number): any => Data.talismanByDecan(greek);
/** 旬级身体部位（宫 melothesia × 上/中/下段）——原版 AstroEgypt.js:891 当前上升旬卡同源。 */
export const decanBodyPart = (signId: string, decanInSign: number): string =>
  Data.decanBodyPart(signId, decanInSign);
export const isopsephy = (name: string): number => Data.isopsephy(name);
export const pythmen = (n: number): number => Data.pythmen(n);
export const petosirisRemainder = (n: number, lunarDay: number, modulo: number): number =>
  Data.petosirisRemainder(n, lunarDay, modulo);
export const petosirisVerdict = (remainder: number, modulo: number): any =>
  Data.petosirisVerdict(remainder, modulo);
export const paransForDegree = (
  lon: number, lat: number, year: number, orb: number,
): any[] => Parans.paransForDegree(lon, lat, year, orb);
export const circumpolarSplit = (lat: number, year: number): any => Parans.circumpolarSplit(lat, year);

/** 排盘结果核（本盘 chart 面）→ 原版函数入参形状 { chart: ... }。 */
export function egyptChartCore(chartData: any): any {
  return chartData?.result?.chart || chartData?.chart || null;
}

export function egyptViewOf(chartData: any, school: any): any {
  const core = egyptChartCore(chartData);
  const egyptianCalendar = chartData?.result?.egyptianCalendar ?? chartData?.egyptianCalendar;
  return Schools.deriveEgyptView({ chart: core || {}, egyptianCalendar }, school);
}

export interface EgyptDegreeRow {
  id: string;
  decanNumber: number | null;
  decanLabel: string;
  signId: string;
  decanInSign: number;
  decanRuler: string;
  darijan: string;
  monomoiria: string;
  degreeQuality: string;
  special: string;
}

/**
 * E10 度数细分：只读回显排盘时已算的古典字段（后端未给则留空 → 页面显式说明）。
 * 「所落旬/旬主」随流派口径（view），其余列与埃及流派轴无关。
 */
export function egyptDegreeRows(chartData: any, view: any): EgyptDegreeRow[] {
  const core = egyptChartCore(chartData) || {};
  const byId = new Map<string, any>();
  (Array.isArray(core.objects) ? core.objects : []).forEach((o: any) => { if (o?.id) byId.set(o.id, o); });
  (Array.isArray(core.angles) ? core.angles : []).forEach((a: any) => { if (a?.id) byId.set(a.id, a); });
  return (view?.points || []).map((p: any) => {
    const o = byId.get(p.id) || {};
    const decan = p.decan || null;
    const special = [
      o.pitted ? "陷度" : "",
      o.azemene ? "慢病度" : "",
      o.increasingFortune ? "增福度" : "",
    ].filter(Boolean).join("·");
    return {
      id: p.id,
      decanNumber: decan ? decan.number : null,
      decanLabel: decan ? `${decan.signId}${decan.decanInSign}` : "—",
      signId: decan ? decan.signId : "",
      decanInSign: decan ? decan.decanInSign : 0,
      decanRuler: decan ? decan.ruler : "—",
      darijan: o.darijan || "",
      monomoiria: o.monomoiria || "",
      degreeQuality: o.degreeQuality || "",
      special,
    };
  });
}

export function egyptDegreeAny(rows: EgyptDegreeRow[]): boolean {
  return rows.some((r) => r.darijan || r.monomoiria || r.degreeQuality || r.special);
}

export interface EgyptParanResult {
  available: boolean;
  lat: number;
  year: number;
  rows: any[];
  split: { always: any[]; never: any[] };
}

/** E12 共升星：纬度取本盘地理纬度、年份取本盘出生年；缺一即不可实算（不猜）。 */
export function egyptParanRows(chartData: any, view: any, orb: number): EgyptParanResult {
  const core = egyptChartCore(chartData) || {};
  const geo = core.geo || null;
  const lat = geo && geo.lat != null ? Number(geo.lat) : NaN;
  const year = view?.birth ? Number(view.birth.year) : NaN;
  const points = view?.points || [];
  const available = Number.isFinite(lat) && Number.isFinite(year) && points.length > 0;
  if (!available) {
    return { available: false, lat, year, rows: [], split: { always: [], never: [] } };
  }
  const rows: any[] = [];
  points.forEach((p: any) => {
    paransForDegree(p.lon, lat, year, orb).forEach((hit: any) => {
      rows.push({
        key: `${p.id}-${hit.star.name_en}-${hit.kind}`,
        point: p.id, decan: p.decan, star: hit.star, kind: hit.kind, delta: hit.delta,
      });
    });
  });
  return { available: true, lat, year, rows, split: circumpolarSplit(lat, year) };
}

export interface EgyptChorographyRow {
  signId: string;
  element: string;
  quarter: string;
  region: string;
  here: string[];
}

/** E3 占星地理：四象限(三分性) + 地域举要 + 本盘落此座之点。 */
export function egyptChorographyRows(chartData: any): EgyptChorographyRow[] {
  const points = Schools.egyptPointsFrom({ chart: egyptChartCore(chartData) || {} });
  return SIGN_ORDER.map((signId) => {
    const quarter = CHOROGRAPHY_QUARTERS.find((q) => (q.signs || []).indexOf(signId) >= 0) || {};
    const here = (points || [])
      .filter((p: any) => SIGN_ORDER[Math.floor(((p.lon % 360) + 360) % 360 / 30)] === signId)
      .map((p: any) => p.id);
    return { signId, element: quarter.element || "", quarter: quarter.quarter || "", region: CHOROGRAPHY_REGIONS[signId] || "", here };
  });
}
