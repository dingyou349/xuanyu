/**
 * 埃及页派生入口：全部取自 web/src/renderers/astroEgypt/ 下逐字随包的原版模块
 * （egyptianData.js / egyptianSchools.js / egyptianParans.js / egyptianDecanImages.js；
 *  众神与恒星表复用既有随包件 platform/zeri/egyptianGods.js 与 platform/election/fixedStars.js）。
 *
 * 单一真值源：各页签一律从这里取值，不再各自算（与原版 AstroEgypt.js 的 view() 同口径）。
 */
import * as Data from "./egyptianData.js";
import * as Schools from "./egyptianSchools.js";
import * as DecanImages from "./egyptianDecanImages.js";
import * as Parans from "./egyptianParans.js";

export interface EgyptSchoolAxisOption {
  value: string | number;
  label: string;
  note?: string;
}

export interface EgyptSchoolAxis {
  key: string;
  label: string;
  note?: string;
  options: EgyptSchoolAxisOption[];
}

export interface EgyptSchoolConfig {
  decanRuler: string;
  decanAnchor: string;
  decanNaming: string;
  godEdition: string;
  starClock: string;
  calendarAnchor: string;
  petosirisMod: number | string;
  [key: string]: unknown;
}

export interface EgyptDecan {
  greek: number;
  number: number;
  ancient: number;
  signId: string;
  decanInSign: number;
  range: string;
  ruler: string;
  primaryName: string;
  altNames: string[];
  egyptName: string;
  copticGreek: string;
  hermesName: string;
  tarotSuit: string;
  tarotPip: number | string;
  tarotTitle: string;
  tarotMeaning: string;
}

export interface EgyptPoint {
  id: string;
  lon: number;
  decan?: EgyptDecan | null;
}

export interface EgyptBirthDate {
  year: number;
  month: number;
  day: number;
}

export interface EgyptCivilDate {
  text: string;
  isEpagomenal?: boolean;
  decade?: number | null;
  dayOfYear?: number;
  year?: number | string;
}

export interface EgyptSothicInfo {
  position: number;
  percent: number;
  cycleIndex: number;
  driftDays: number;
}

export interface EgyptSiriusInfo {
  date?: string | null;
  deltaDays?: number | null;
}

export interface EgyptCalendarAnchor {
  label: string;
  civilYearLabel?: string;
  note?: string;
}

export interface EgyptStarClock {
  label: string;
  column: string;
  note: string;
}

export interface EgyptSchoolDiffItem {
  key: string;
  label: string;
  value: unknown;
  valueLabel: string;
}

export interface EgyptGodInfo {
  key: string;
  cn: string;
  name: string;
  keywords: string[];
  note?: string;
}

export interface EgyptView {
  decans: EgyptDecan[];
  points: EgyptPoint[];
  ascDecan: EgyptDecan | null;
  school: EgyptSchoolConfig;
  birth: EgyptBirthDate | null;
  civil: EgyptCivilDate | null;
  sothic: EgyptSothicInfo | null;
  sirius: EgyptSiriusInfo | null;
  anchor: EgyptCalendarAnchor;
  god: EgyptGodInfo | null;
  godKey: string | null;
  isDefault: boolean;
  diff: EgyptSchoolDiffItem[];
}

export interface EgyptDecanImage {
  image?: string;
  effect?: string;
}

export interface EgyptTalisman {
  secretName: string;
  bodyPart: string;
  stone: string;
  plant: string;
  disease: string;
  confirmed?: boolean;
}

export interface EgyptNamedItem {
  id?: string;
  cn: string;
  egyptName: string;
  literal: string;
  note: string;
}

export interface EgyptEpagomenalDay {
  day: number;
  deity: string;
}

export interface EgyptGreekLetter {
  letter: string;
  name: string;
  value: number;
}

export interface EgyptExtraFigure {
  en: string;
  cn: string;
  effect: string;
}

export interface EgyptParanKind {
  key: string;
  label: string;
}

export interface EgyptCivilMonth {
  index: number;
  season: string;
  seasonTranslit: string;
  name: string;
}

export interface EgyptPetosirisVerdict {
  label: string;
  note: string;
}

export interface EgyptParanStar {
  name_en: string;
  name_cn: string;
  isRoyal?: boolean;
  magnitude?: number | null;
}

export interface EgyptParanRow {
  key: string;
  point: string;
  decan: EgyptDecan | null | undefined;
  star: EgyptParanStar;
  kind: string;
  delta: number;
}

interface EgyptChorographyQuarter {
  signs?: string[];
  element?: string;
  quarter?: string;
}

export const EGYPT_SCHOOL_AXES: EgyptSchoolAxis[] = Schools.EGYPT_SCHOOL_AXES as EgyptSchoolAxis[];
export const normalizeEgyptSchool = (raw: unknown): EgyptSchoolConfig =>
  Schools.normalizeEgyptSchool(raw) as EgyptSchoolConfig;
export const persistEgyptSchool = (school: unknown): EgyptSchoolConfig => {
  const result = Schools.persistEgyptSchool(school) as EgyptSchoolConfig;
  if (typeof window !== "undefined") window.dispatchEvent(new Event("xuanyu:egypt-school-changed"));
  return result;
};
export const currentEgyptSchool = (): EgyptSchoolConfig =>
  Schools.currentEgyptSchool() as EgyptSchoolConfig;

export const EGYPT_PLANET_NAMES: EgyptNamedItem[] = Data.EGYPT_PLANET_NAMES as EgyptNamedItem[];
export const EGYPT_STAR_NAMES: EgyptNamedItem[] = Data.EGYPT_STAR_NAMES as EgyptNamedItem[];
export const EGYPT_EPAGOMENAL: EgyptEpagomenalDay[] = Data.EGYPT_EPAGOMENAL as EgyptEpagomenalDay[];
export const HEMEROLOGY_PARTS: string[] = Data.HEMEROLOGY_PARTS as string[];
export const HEMEROLOGY_MARKS: Record<string, string> = Data.HEMEROLOGY_MARKS as Record<string, string>;
export const HEMEROLOGY_NOTE: string = Data.HEMEROLOGY_NOTE as string;
const CHOROGRAPHY_QUARTERS: EgyptChorographyQuarter[] = Data.CHOROGRAPHY_QUARTERS as EgyptChorographyQuarter[];
const CHOROGRAPHY_REGIONS: Record<string, string> = Data.CHOROGRAPHY_REGIONS as Record<string, string>;
export const GREEK_ISOPSEPHY: EgyptGreekLetter[] = Data.GREEK_ISOPSEPHY as EgyptGreekLetter[];
export const TAROT_SUIT_CN: Record<string, string> = Data.TAROT_SUIT_CN as Record<string, string>;
export const TAROT_SUIT_ELEMENT: Record<string, string> = Data.TAROT_SUIT_ELEMENT as Record<string, string>;
export const EGYPT_STAR_CLOCKS: Record<string, EgyptStarClock> = Data.EGYPT_STAR_CLOCKS as Record<string, EgyptStarClock>;
export const EGYPT_CALENDAR_ANCHORS: Record<string, EgyptCalendarAnchor> = Data.EGYPT_CALENDAR_ANCHORS as Record<string, EgyptCalendarAnchor>;
export const SOTHIC_CYCLE_YEARS: number = Data.SOTHIC_CYCLE_YEARS as number;
const SIGN_ORDER: string[] = Data.SIGN_ORDER as string[];
export const DECAN_IMAGE_NOTE: string = DecanImages.DECAN_IMAGE_NOTE as string;
export const EXTRA_ZODIAC_FIGURES: EgyptExtraFigure[] = DecanImages.EXTRA_ZODIAC_FIGURES as EgyptExtraFigure[];
export const EXTRA_ZODIAC_NOTE: string = DecanImages.EXTRA_ZODIAC_NOTE as string;
export const PARAN_KINDS: EgyptParanKind[] = Parans.PARAN_KINDS as EgyptParanKind[];
export const PARAN_ORB_DEFAULT: number = Parans.PARAN_ORB_DEFAULT as number;
export const PARAN_NOTE: string = Parans.PARAN_NOTE as string;

export const egyptCivilMonths = (): EgyptCivilMonth[] => Data.egyptCivilMonths() as EgyptCivilMonth[];
export const starClockStar = (clock: string, decadeCol: number, nightHour: number): number =>
  Data.starClockStar(clock, decadeCol, nightHour) as number;
export const decanImageAt = (greek: number): EgyptDecanImage | null =>
  (DecanImages.decanImageAt(greek) as EgyptDecanImage | null) ?? null;
export const talismanByDecan = (greek: number): EgyptTalisman | null =>
  (Data.talismanByDecan(greek) as EgyptTalisman | null) ?? null;
export const decanBodyPart = (signId: string, decanInSign: number): string =>
  Data.decanBodyPart(signId, decanInSign) as string;
export const isopsephy = (name: string): number => Data.isopsephy(name) as number;
export const pythmen = (n: number): number => Data.pythmen(n) as number;
export const petosirisRemainder = (n: number, lunarDay: number, modulo: number): number =>
  Data.petosirisRemainder(n, lunarDay, modulo) as number;
export const petosirisVerdict = (remainder: number, modulo: number): EgyptPetosirisVerdict =>
  Data.petosirisVerdict(remainder, modulo) as EgyptPetosirisVerdict;
const paransForDegree = (
  lon: number, lat: number, year: number, orb: number,
): Array<{ star: EgyptParanStar; kind: string; delta: number }> =>
  Parans.paransForDegree(lon, lat, year, orb) as Array<{ star: EgyptParanStar; kind: string; delta: number }>;
const circumpolarSplit = (lat: number, year: number): { always: EgyptParanStar[]; never: EgyptParanStar[] } =>
  Parans.circumpolarSplit(lat, year) as { always: EgyptParanStar[]; never: EgyptParanStar[] };

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

function egyptChartCore(chartData: unknown): Record<string, unknown> | null {
  const root = asRecord(chartData);
  const res = asRecord(root?.result);
  return asRecord(res?.chart) || asRecord(root?.chart) || null;
}

export function egyptViewOf(chartData: unknown, school: unknown): EgyptView {
  const core = egyptChartCore(chartData);
  const root = asRecord(chartData);
  const res = asRecord(root?.result);
  const egyptianCalendar = res?.egyptianCalendar ?? root?.egyptianCalendar;
  return Schools.deriveEgyptView({ chart: core || {}, egyptianCalendar }, school) as EgyptView;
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

export function egyptDegreeRows(chartData: unknown, view: EgyptView | null | undefined): EgyptDegreeRow[] {
  const core = egyptChartCore(chartData) || {};
  const byId = new Map<string, Record<string, unknown>>();
  const addItems = (items: unknown) => {
    if (!Array.isArray(items)) return;
    for (const raw of items) {
      const item = asRecord(raw);
      if (item && typeof item.id === "string" && item.id) byId.set(item.id, item);
    }
  };
  addItems(core.objects);
  addItems(core.angles);
  return (view?.points || []).map((p) => {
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
      darijan: typeof o.darijan === "string" ? o.darijan : "",
      monomoiria: typeof o.monomoiria === "string" ? o.monomoiria : "",
      degreeQuality: typeof o.degreeQuality === "string" ? o.degreeQuality : "",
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
  rows: EgyptParanRow[];
  split: { always: EgyptParanStar[]; never: EgyptParanStar[] };
}

export function egyptParanRows(chartData: unknown, view: EgyptView | null | undefined, orb: number): EgyptParanResult {
  const core = egyptChartCore(chartData) || {};
  const geo = asRecord(core.geo);
  const lat = geo && geo.lat != null ? Number(geo.lat) : NaN;
  const year = view?.birth ? Number(view.birth.year) : NaN;
  const points = view?.points || [];
  const available = Number.isFinite(lat) && Number.isFinite(year) && points.length > 0;
  if (!available) {
    return { available: false, lat, year, rows: [], split: { always: [], never: [] } };
  }
  const rows: EgyptParanRow[] = [];
  points.forEach((p) => {
    paransForDegree(p.lon, lat, year, orb).forEach((hit) => {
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

export function egyptChorographyRows(chartData: unknown): EgyptChorographyRow[] {
  const points = (Schools.egyptPointsFrom({ chart: egyptChartCore(chartData) || {} }) as EgyptPoint[]) || [];
  return SIGN_ORDER.map((signId) => {
    const quarter = CHOROGRAPHY_QUARTERS.find((q) => (q.signs || []).indexOf(signId) >= 0) || {};
    const here = points
      .filter((p) => SIGN_ORDER[Math.floor(((p.lon % 360) + 360) % 360 / 30)] === signId)
      .map((p) => p.id);
    return { signId, element: quarter.element || "", quarter: quarter.quarter || "", region: CHOROGRAPHY_REGIONS[signId] || "", here };
  });
}
