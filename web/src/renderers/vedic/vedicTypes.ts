import type { Chart, Params } from '../../types';

export type VedicRecord = Record<string, unknown>;
export type VedicFields = Record<string, unknown>;
export type VedicRecalculateHandler = (patch: VedicFields) => void;

export interface VedicChartPoint {
  id?: string;
  name?: string;
  sign?: string;
  signLabel?: string;
  lon?: number | string | null;
  signlon?: number | string | null;
  lonspeed?: number | string | null;
  ruler?: string;
  planets?: unknown[];
  [key: string]: unknown;
}

export interface VedicChartDate {
  year?: number;
  month?: number;
  day?: number;
  date?: number;
  hour?: number;
  minute?: number;
  second?: number;
  [key: string]: unknown;
}

export interface VedicChartBody {
  objects?: VedicChartPoint[];
  houses?: VedicChartPoint[];
  zodiacal?: unknown;
  date?: VedicChartDate;
  [key: string]: unknown;
}

export interface VedicChartParams {
  birth?: string;
  zone?: unknown;
  ad?: number | string;
  date?: string;
  time?: string;
  lon?: unknown;
  lat?: unknown;
  longitude?: unknown;
  latitude?: unknown;
  cityName?: string;
  engine?: string;
  zodiacal?: unknown;
  ayanamsaLabel?: string;
  hsysLabel?: string;
  chartnum?: number | string;
  indiaAyanamsa?: string;
  siderealMode?: string;
  indiaHsys?: number | string;
  hsys?: number | string;
  indiaSchool?: string;
  indiaNodeType?: string;
  indiaLagnaRef?: string;
  indiaAspectParadigm?: string;
  indiaDirection?: string;
  indiaChartStyle?: string;
  dashaSystem?: string;
  dashaSeed?: string;
  dashaYearLength?: number | string;
  dashaVariants?: unknown;
  vargaVariant?: unknown;
  transitDate?: string;
  tajakaYear?: number | string;
  annualChartType?: string;
  sthiraStart?: string;
  indiaNakScheme?: string;
  options?: VedicRecord;
  varga?: { label?: string; name?: string; [key: string]: unknown };
  [key: string]: unknown;
}

export interface VedicChartObject {
  chart?: VedicChartBody;
  objects?: VedicChartPoint[];
  houses?: VedicChartPoint[];
  lots?: VedicChartPoint[];
  params?: VedicChartParams;
  jyotish?: VedicRecord;
  india?: VedicChartObject;
  vedic?: VedicChartObject;
  [key: string]: unknown;
}

export interface VedicStudioChartInput {
  kind?: string;
  name?: string;
  params?: Params | VedicRecord;
  result?: unknown;
  [key: string]: unknown;
}

export type VedicStudioChartProp = Chart | VedicStudioChartInput | null | undefined;

export interface VedicRpcEnvelope<T = unknown> {
  ResultCode?: number;
  Result?: T;
  completePrashnaAvailable?: boolean;
  [key: string]: unknown;
}

export interface VedicNakshatraInfo {
  index?: number;
  name?: string;
  label?: string;
  pada?: number;
  lord?: string;
  isAbhijit?: boolean;
  number28?: number;
  nak28Index?: number;
  detail?: VedicRecord;
  [key: string]: unknown;
}

export interface VedicPlanetaryState {
  id?: string;
  sign?: string;
  signLabel?: string;
  lon?: number;
  signlon?: number;
  house?: number;
  dignity?: string;
  retrograde?: boolean;
  combust?: boolean;
  vargottama?: boolean;
  motion?: string;
  nakshatra?: VedicNakshatraInfo;
  [key: string]: unknown;
}

export interface VedicCharaKarakaRow {
  planet?: string;
  label?: string;
  sign?: string;
  karaka?: string;
  karakaLabel?: string;
  karakaDegree?: number;
  [key: string]: unknown;
}

export interface VedicShadbalaRow {
  sthana?: { virupa?: number; [key: string]: unknown };
  dig?: number;
  kala?: { virupa?: number; [key: string]: unknown };
  cheshta?: { virupa?: number; [key: string]: unknown };
  naisargika?: number;
  drik?: { virupa?: number; [key: string]: unknown };
  totalVirupa?: number;
  rupas?: number;
  sufficient?: boolean;
  pending?: boolean;
  vimsopaka?: Record<string, VedicVimsopakaGroup | undefined>;
  [key: string]: unknown;
}

export interface VedicVimsopakaChartEntry {
  dignity?: string;
  contribution?: number;
  [key: string]: unknown;
}

export interface VedicVimsopakaGroup {
  total?: number;
  max?: number;
  perChart?: Record<string, VedicVimsopakaChartEntry | undefined>;
  [key: string]: unknown;
}

export interface VedicDashaLordRef {
  key?: string;
  en?: string;
  label?: string;
  years?: number;
  [key: string]: unknown;
}

export interface VedicRawDashaPeriod {
  lord?: string | VedicDashaLordRef;
  lordLabel?: string;
  planet?: string;
  planetCN?: string;
  rasi?: string;
  rasiLabel?: string;
  years?: number;
  fullYears?: number;
  periodYears?: number;
  start?: string;
  end?: string;
  startIso?: string;
  endIso?: string;
  startAge?: number | null;
  endAge?: number | null;
  active?: boolean;
  birthBalance?: boolean;
  balance?: unknown;
  antardashas?: VedicRawDashaPeriod[];
  pratyantardashas?: VedicRawDashaPeriod[];
  [key: string]: unknown;
}

export interface VedicNormalizedDashaPeriod {
  lord: { key: string; label: string; en: string };
  lordYears?: number;
  years: number;
  startStr: string;
  endStr: string;
  startIso: string;
  endIso: string;
  startAge: number | null;
  endAge: number | null;
  active: boolean;
  isBirthBalance: boolean;
  antardashas?: VedicNormalizedDashaPeriod[];
  pratyantardashas?: VedicNormalizedDashaPeriod[];
}

export function isVedicRecord(value: unknown): value is VedicRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function asRecord(value: unknown): VedicRecord | null {
  return isVedicRecord(value) ? value : null;
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function asRecordArray(value: unknown): VedicRecord[] {
  return Array.isArray(value) ? value.filter(isVedicRecord) : [];
}

export function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

export function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

export function asBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

export function asChartObject(value: unknown): VedicChartObject {
  return isVedicRecord(value) ? (value as VedicChartObject) : {};
}

export function asChartPoints(value: unknown): VedicChartPoint[] {
  return Array.isArray(value) ? (value.filter(isVedicRecord) as VedicChartPoint[]) : [];
}

export function extractVedicChartObjects(chartObj: unknown): VedicChartPoint[] {
  const root = asChartObject(chartObj);
  if (Array.isArray(root.chart?.objects)) return asChartPoints(root.chart.objects);
  if (Array.isArray(root.objects)) return asChartPoints(root.objects);
  return [];
}

export function extractVedicChartHouses(chartObj: unknown): VedicChartPoint[] {
  const root = asChartObject(chartObj);
  if (Array.isArray(root.chart?.houses)) return asChartPoints(root.chart.houses);
  if (Array.isArray(root.houses)) return asChartPoints(root.houses);
  return [];
}

export function extractVedicChartLots(chartObj: unknown): VedicChartPoint[] {
  const root = asChartObject(chartObj);
  return asChartPoints(root.lots);
}
