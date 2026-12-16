import {
  BABYLON_SIGNS,
  babylonSign,
  julianDayIndex,
  lonToSignDeg,
  sexFormat,
} from "../../platform/babylon";

export interface BabylonPanelProps {
  chart?: unknown;
  sourceChart?: unknown;
  dateStr?: string;
  timeStr?: string;
  zone?: string;
  lon?: number | string;
  lat?: number | string;
  referenceLayout?: boolean;
  active?: boolean;
}

export interface BabylonSignItem {
  n: number;
  cn: string;
  cune?: string;
  body?: string;
  bodyAkk?: string;
  ingredient?: string;
  magic?: string;
  exaltOf?: string;
}

export interface BabylonPlanetItem {
  key: string;
  cn: string;
  note?: string;
}

export interface BabylonNormalStar {
  i: number;
  cn: string;
  star: string;
  manual: string;
  manualLon: number;
  anchor?: boolean;
  div?: boolean;
}

export interface BabylonHoroscopeRow {
  key: string;
  cn: string;
  lon: number;
  deg: number;
  missing?: boolean;
  combust?: boolean;
  inExalt?: boolean;
  inOwnTrip?: boolean;
  nature?: string;
  god?: string;
  number?: number | string;
  signInfo?: BabylonSignItem | null;
}

export interface BabylonDateInfo {
  seYear: number;
  cycleYear: number;
  day: number;
  month: { n: number; akk: string; cn: string };
}

export interface BabylonHoroscopeData {
  rows: BabylonHoroscopeRow[];
  babylonianDate: BabylonDateInfo;
  babylonianDateText: string;
  monthLen: number;
  uruk: {
    text: { ve: string; ss: string; ae: string; ws: string; siriusRise: string; siriusSet: string };
  };
  bitNisirti: {
    bySolsticeMonth?: { lordCn: string; cn: string } | null;
    byDaySegment?: { cn: string } | null;
  };
}

export interface BabylonEclipseItem {
  date: string;
  kind: string;
  sub?: string;
  digit?: number | string | null;
  before?: boolean;
}

export interface BabylonEphemDigest {
  fullBefore?: { date: string; sign: string } | null;
  newNear?: { date: string } | null;
  na?: number | string | null;
  kur?: number | string | null;
  eclipses?: BabylonEclipseItem[];
}

export interface BabylonResolvedOptions {
  era?: string;
  solstice: string;
  ephemerisSource?: string;
  dodecaVariant?: string;
  [key: string]: unknown;
}

export interface BabylonSchemeInfo {
  cn: string;
  desc: string;
}

export interface BabylonParamSpecItem {
  key: string;
  label: string;
  appliesTo: string[];
  options: Array<{ value: string | number; label: string }>;
}

export interface BabylonStepZone {
  from: number;
  to: number;
  w: string | number;
}

export interface BabylonZigzagParams {
  m: string | number;
  M: string | number;
  d: string | number;
  mu: string | number;
}

export interface BabylonSeriesPoint {
  lon: number;
  w?: number;
  months?: number;
  tithi?: number;
}

export interface BabylonZiqpuItem {
  r: string | number;
  cn: string;
  en: string;
  modern: string;
  us: number;
  at?: number;
}

export interface BabylonMonthItem {
  n: number;
  akk: string;
  cn: string;
}

export interface BabylonFourLandItem {
  dir: string;
  land: string;
  wind: string;
  months: number[];
}

export interface BabylonGoalYearItem {
  planet: string;
  cn: string;
  periods: number[];
  accuracy?: string;
  note?: string;
}

export interface BabylonChartEnvelope {
  chart: { objects: unknown[]; zodiacal?: unknown; siderealAyanamsa?: unknown; [key: string]: unknown };
  params?: Record<string, unknown>;
  [key: string]: unknown;
}

export const PLANET_CN: Record<string, string> = {
  moon: "月", sun: "日", jupiter: "木", venus: "金", mercury: "水", saturn: "土", mars: "火",
};
export const SIGN_CN: Record<string, string> = {
  Aries: "白羊", Taurus: "金牛", Gemini: "双子", Cancer: "巨蟹", Leo: "狮子", Virgo: "处女",
  Libra: "天秤", Scorpio: "天蝎", Sagittarius: "射手", Capricorn: "摩羯", Aquarius: "水瓶", Pisces: "双鱼",
};
export const PLANET_GLYPH: Record<string, string> = {
  moon: "☽", sun: "☉", jupiter: "♃", venus: "♀", mercury: "☿", saturn: "♄", mars: "♂",
};
export const PLANET_COLOR: Record<string, string> = {
  moon: "var(--babylon-planet-moon)", sun: "var(--babylon-planet-sun)", jupiter: "var(--babylon-planet-jupiter)",
  venus: "var(--babylon-planet-venus)", mercury: "var(--babylon-planet-mercury)",
  saturn: "var(--babylon-planet-saturn)", mars: "var(--babylon-planet-mars)",
};

export const paneStyle = {
  padding: 14, borderRadius: 14, display: "grid", gap: 10,
  border: "1px solid var(--xy-border,rgba(128,128,128,.22))",
  background: "var(--xy-surface,rgba(80,80,110,.08))",
} as const;
export const noteStyle = { fontSize: 12.5, lineHeight: 1.7, color: "var(--xy-text-secondary,rgba(100,100,110,.95))" } as const;
export const cellStyle = { padding: "4px 6px", borderTop: "1px dashed rgba(148,163,184,.25)" } as const;
export const CONTROL_STYLE = { padding: "6px 8px", borderRadius: 8, border: "1px solid var(--xy-border-strong)", background: "transparent", color: "inherit" } as const;

export const BABYLON_TABS: ReadonlyArray<readonly [string, string]> = [
  ["horoscope", "个人星盘"], ["ephemeris", "数理星历"], ["mulapin", "图式天文"], ["microzodiac", "微黄道"],
  ["melothesia", "医疗占星"], ["eae", "天象预兆"], ["almanac", "年历预测"], ["hemerology", "吉日历"],
];
export const BABYLON_TAB_KEY = "xuanyu.babylon.tab.v1";

export const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

export function babylonResultOf(chart: unknown): { result: BabylonChartEnvelope | null; sidereal: boolean; reason: string } {
  const c = asRecord(chart);
  if (!c) return { result: null, sidereal: false, reason: "暂无数据：未接入星盘" };
  const r = asRecord(c.result) || c;
  const ch = asRecord(r.chart);
  if (!ch || !Array.isArray(ch.objects)) return { result: null, sidereal: false, reason: "暂无数据：盘内缺少星体位置数据" };
  const zodiacal = String(ch.zodiacal || "");
  const rParams = asRecord(r.params);
  const ayan = String(ch.siderealAyanamsa || rParams?.siderealAyanamsa || "");
  const sidereal = zodiacal === "Sidereal" && ayan === "aldebaran_15tau";
  return {
    result: r as BabylonChartEnvelope,
    sidereal,
    reason: sidereal
      ? "恒星黄道 · 毕宿锚（Aldebaran=金牛15°）"
      : `本盘口径为${zodiacal || "未知"}${ayan ? ` / ${ayan}` : ""}，非「恒星黄道 · 毕宿锚」，巴比伦星盘位置类读数暂不显示。`,
  };
}

export function babylonJdnOf(result: unknown, dateStr?: string, ad?: unknown): number | null {
  const root = asRecord(result);
  const params = asRecord(root?.params);
  const raw = params?.date || params?.birth || dateStr || "";
  const m = /^\s*(-?\d{1,4})[-/](\d{1,2})[-/](\d{1,2})/.exec(String(raw));
  if (!m) return null;
  let y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  const d = parseInt(m[3], 10);
  const era = params?.ad ?? ad;
  if (y > 0 && era != null && Number(era) <= 0) y = -y;
  if (!y || !(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
  return julianDayIndex(y, mo, d);
}

export function loadBabylonTab(referenceLayout: boolean): string {
  if (!referenceLayout) return "horoscope";
  try {
    const saved = sessionStorage.getItem(BABYLON_TAB_KEY);
    return BABYLON_TABS.some(([key]) => key === saved) ? saved! : "horoscope";
  } catch { return "horoscope"; }
}

export function signDeg(lon: number): string {
  const { sign, deg } = lonToSignDeg(lon);
  const s = (BABYLON_SIGNS as BabylonSignItem[])[sign - 1];
  return `${s ? s.cn : sign} ${sexFormat(deg, { frac: 1 })}°`;
}

export function degMin(deg: number): string {
  const d = Math.floor(deg);
  const m = Math.round((deg - d) * 60);
  return m >= 60 ? `${d + 1}°0′` : `${d}°${m}′`;
}

export function fmtLonOut(lon: number): string {
  const r = lonToSignDeg(lon);
  const si = babylonSign(r.sign) as BabylonSignItem | null;
  return `${si ? si.cn : r.sign} ${sexFormat(r.deg, { frac: 1 })}°`;
}
