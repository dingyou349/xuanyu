import type { Chart, Params as AppChartParams } from '../types';

export type UnknownRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is UnknownRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function asRecord(value: unknown): UnknownRecord {
  return isRecord(value) ? value : {};
}

export function asOptionalRecord(value: unknown): UnknownRecord | undefined {
  return isRecord(value) ? value : undefined;
}

export function asUnknownArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function asRecordArray(value: unknown): UnknownRecord[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord);
}

export function asString(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return fallback;
}

export function asNumber(value: unknown, fallback = Number.NaN): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function asFiniteNumber(value: unknown): number | undefined {
  const parsed = asNumber(value, Number.NaN);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function asBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'true' || lower === '1') return true;
    if (lower === 'false' || lower === '0') return false;
  }
  return fallback;
}

export function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

export function errorMessage(error: unknown, fallback = '未知错误'): string {
  if (error instanceof Error) return error.message || fallback;
  if (typeof error === 'string' && error) return error;
  return String(error ?? fallback);
}

export interface AstroPointObject {
  id?: string;
  name?: string;
  symbol?: string;
  lon?: number | string;
  lat?: number | string;
  sign?: string;
  signlon?: number | string;
  speed?: number | string;
  lonspeed?: number | string;
  house?: string | number;
  ra?: number | string;
  decl?: number | string;
  declination?: number | string;
  retrograde?: boolean;
  isRetrograde?: boolean;
  kind?: string;
  [key: string]: unknown;
}

export interface AstroHouseCusp {
  id?: string;
  lon?: number;
  sign?: string;
  signlon?: number;
  size?: number;
  [key: string]: unknown;
}

export interface AstroAspectTarget {
  natalId?: string;
  id?: string;
  aspect?: number;
  delta?: number;
  orb?: number;
  applying?: boolean;
  separating?: boolean;
  [key: string]: unknown;
}

export interface AstroAspectGroup {
  directId?: string;
  id?: string;
  objects?: AstroAspectTarget[];
  [key: string]: unknown;
}

export interface AstroChartBody {
  objects?: AstroPointObject[];
  houses?: AstroHouseCusp[];
  aspects?: unknown;
  lots?: AstroPointObject[];
  angles?: AstroPointObject[];
  fixedStars?: AstroPointObject[];
  fixed_stars?: AstroPointObject[];
  natal?: AstroChartBody;
  params?: DirectionParams;
  [key: string]: unknown;
}

export interface DirectionParams {
  date?: string;
  time?: string;
  zone?: string;
  lat?: string | number;
  lon?: string | number;
  latitude?: number;
  longitude?: number;
  hsys?: number | string;
  zodiacal?: number | string;
  siderealAyanamsa?: string;
  ayanamsa?: string;
  ayanT0?: string;
  ayanDeg?: string;
  gender?: string;
  cityName?: string;
  place?: string;
  birth?: string;
  ad?: number;
  options?: UnknownRecord;
  [key: string]: unknown;
}

export interface DirectionSourceCoordinates {
  lat?: string | number;
  lon?: string | number;
}

export interface DirectionChartData {
  kind?: string;
  name?: string;
  calculationId?: string;
  params?: DirectionParams;
  chart?: AstroChartBody;
  result?: {
    chart?: AstroChartBody;
    params?: DirectionParams;
    natal?: AstroChartBody;
    [key: string]: unknown;
  };
  sourceCoordinates?: DirectionSourceCoordinates;
  [key: string]: unknown;
}

export type DirectionChartLike = Chart | DirectionChartData | UnknownRecord | object | null | undefined;

export type DirectionParamsLike = AppChartParams | DirectionParams | UnknownRecord | object | null | undefined;

export interface DirectionDisplaySettings {
  flags: number[];
  aspects: string[];
  planets: string[];
  lots: string[];
}

export interface NativeRpcEnvelope<T = unknown> {
  ResultCode?: number | string | null;
  Result?: T;
  message?: string;
  code?: string | number;
}

export function extractRawChart(source: unknown): AstroChartBody | undefined {
  if (!isRecord(source)) return undefined;
  const result = asOptionalRecord(source.result);
  if (result && isRecord(result.chart)) return result.chart as AstroChartBody;
  if (isRecord(source.chart)) return source.chart as AstroChartBody;
  if (Array.isArray(source.objects) || Array.isArray(source.houses)) {
    return source as AstroChartBody;
  }
  return undefined;
}

export interface PdPresetSyncOverrides {
  pdProjection?: string;
  pdFrame?: string;
  pdtype?: number;
  pdDirect?: number;
  pdConverse?: number;
  pdTimeKey?: string;
  pdFramework?: string;
  pdParallel?: number;
  pdPromAspectLat?: number;
}

export function extractChartParams(source: unknown): DirectionParams {
  if (!isRecord(source)) return {};
  if (isRecord(source.params)) return source.params as DirectionParams;
  const result = asOptionalRecord(source.result);
  if (result && isRecord(result.params)) return result.params as DirectionParams;
  return {};
}
