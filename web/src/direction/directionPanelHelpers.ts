import { natalChatObjFrom } from '../ai/original/predictive/panelAdapters';
import { astroYear, civilLastDayOfMonth, displayYear, formatCivilDate, parseCivilInputDate } from '../platform/calendar/civilCalendar';
import { calculateChartNative } from '../platform/tauriBridge';
import { shiftAstroCivilTime, type AstroCivilStep } from '../renderers/astroSettings/astroCivilStep';
import {
  DISPLAY_ANGULAR_TRIAD, DISPLAY_ASPECTS, DISPLAY_CENTER_HOURS, DISPLAY_CENTER_RAMC,
  DISPLAY_OUTER_ASPECTS, DISPLAY_PLANETS, DISPLAY_SU27, DISPLAY_SU28_TEXT, showChartDegrees,
} from '../renderers/astroSettings/chartDisplayStore';
import { invokeAstroPredictiveNative } from './astroPredictiveNativeRpc';
import { loadDirectionCalculation } from './directionCalculationCache';
import { effectivePdAspectLatitude, type PdAspectLatitude } from './pdAspectLatitude';
import { effectivePdAspectSide, type PdAspectSide } from './pdAspectSide';
import { pdPointOptionParams, supportsPdPointOptions, type PdPointOptions } from './pdPointOptions';
import { type PdGeometry } from './pdProjectionChoices';
import { effectivePdTradConverse } from './pdTradConverse';
import { type PdQueryParams } from './primaryDirectionEngine';
import { hasCompleteProgressionResult } from './progressionResult';
import { coordinateParts, RETURN_ORBS } from './returnInputs';
import {
  asRecord,
  extractRawChart,
  isRecord,
  type DirectionChartData,
  type DirectionChartLike,
  type DirectionDisplaySettings,
  type DirectionParamsLike,
} from './directionTypes';

export const PROGRESSION_CN: Record<string, string> = {
  Sun: '太阳', Moon: '月亮', Mercury: '水星', Venus: '金星', Mars: '火星', Jupiter: '木星', Saturn: '土星',
  Uranus: '天王星', Neptune: '海王星', Pluto: '冥王星', Chiron: '凯龙星', 'North Node': '北交点', 'South Node': '南交点',
  Node: '北交点', Syzygy: '朔望点', 'Pars Fortuna': '福点', 'Dark Moon': '暗月', 'Purple Clouds': '紫气',
  Pholus: '福卢斯', Ceres: '谷神星', Pallas: '智神星', Juno: '婚神星', Vesta: '灶神星',
  Intp_Apog: '月远点', Intp_Perg: '月近点', Asc: '上升点', Desc: '下降点', MC: '中天', IC: '天底',
};

export const numericValue = (v: unknown): boolean =>
  v !== undefined && v !== null && String(v).trim() !== '' && Number.isFinite(Number(v));

export const validLonPosition = (point: unknown, signs: readonly string[]): boolean => {
  if (!isRecord(point)) return false;
  return numericValue(point.lon) || (typeof point.sign === 'string' && signs.includes(point.sign) && numericValue(point.signlon));
};

export function natalWithBirthFallback(chart: DirectionChartLike, slashToDash = false) {
  const source = natalChatObjFrom(chart), p = source.params;
  if (p.birth || !p.date) return source;
  const date = slashToDash ? String(p.date).replace(/\//g, '-') : p.date;
  return { ...source, params: { ...p, birth: `${date} ${p.time || ''}`.trim() } };
}

export function traditionalNatalWithPositions(chart: DirectionChartLike, ids: readonly string[], signs: readonly string[]) {
  const source = natalWithBirthFallback(chart);
  const raw = Array.isArray(source.chart.objects) ? source.chart.objects : [];
  const objects = raw
    .filter((o: unknown) => {
      const rec = asRecord(o);
      return !(typeof rec.id === 'string' && ids.includes(rec.id)) || validLonPosition(o, signs);
    })
    .map((o: unknown) => {
      const rec = asRecord(o);
      return typeof rec.id === 'string' && ids.includes(rec.id) && !numericValue(rec.lon)
        ? { ...rec, lon: undefined }
        : o;
    });
  const natal = { ...source, chart: { ...source.chart, objects } };
  return {
    natal,
    hasPositions: objects.some((o: unknown) => {
      const rec = asRecord(o);
      return typeof rec.id === 'string' && ids.includes(rec.id) && validLonPosition(o, signs);
    }),
  };
}

export function hasCompleteWheelChart(raw: unknown): boolean {
  const rec = asRecord(raw);
  const objects = Array.isArray(rec.objects) ? rec.objects : [];
  const houses = Array.isArray(rec.houses) ? rec.houses : [];
  return (
    objects.some((o) => isRecord(o) && typeof o.lon === 'number' && Number.isFinite(o.lon)) &&
    houses.length >= 12 &&
    houses.every((h) => isRecord(h) && typeof h.lon === 'number' && Number.isFinite(h.lon))
  );
}

export function hasRealChartObjects(full: unknown): boolean {
  const raw = extractRawChart(full);
  return Array.isArray(raw?.objects) && raw.objects.length > 0;
}

export type DisplayState = DirectionDisplaySettings;

export function buildAstroWheelSettings(display: DisplayState, overrides: Record<string, unknown> = {}) {
  const f = display.flags;
  return {
    referencePalette: true, showPlanets: f.includes(1), showHouses: true, showAngles: true,
    showCuspDegrees: f.includes(32), referenceAngleLines: f.includes(1) && f.includes(128),
    showBounds: f.includes(1024), boundsColorWithSign: f.includes(16),
    referencePointStyle: { colorWithSign: f.includes(16), textForward: f.includes(256) },
    outerDegreeTicks: f.includes(2048), innerDegreeTicks: f.includes(1) && f.includes(4096),
    showDegrees: showChartDegrees(f), showSu27: f.includes(DISPLAY_SU27), showSu28Text: f.includes(DISPLAY_SU28_TEXT),
    showAngularTriad: f.includes(DISPLAY_ANGULAR_TRIAD), showCenterHours: f.includes(DISPLAY_CENTER_HOURS),
    showCenterRamc: f.includes(DISPLAY_CENTER_RAMC), showAspectLines: f.includes(DISPLAY_ASPECTS),
    referenceAspects: { enabled: display.aspects, includeOuter: f.includes(DISPLAY_OUTER_ASPECTS) },
    visibleStars: display.planets, visibleLots: display.lots, ...overrides,
  };
}

export function buildComparisonWheelSettings(display: DisplayState) {
  return {
    showDerivedPoints: true, includeLots: true, referenceGlyphs: true, referenceLayout: true,
    chartFlags: display.flags, visibleObjects: [...display.planets, ...display.lots],
    showPointDegrees: showChartDegrees(display.flags), showNatalAspects: true,
    showAspectLines: display.flags.includes(DISPLAY_ASPECTS),
    includeOuterAspects: display.flags.includes(DISPLAY_OUTER_ASPECTS),
  };
}

/** Shift civil date/time while matching the reference month/year overflow roll-over (and optional 1582-10 reform gap). */
export function shiftDirectionCivilTime(
  date: string, time: string, step: AstroCivilStep, direction: 1 | -1, options?: { leap1582?: boolean },
): { date: string; time: string } {
  let next = shiftAstroCivilTime(date, time, step, direction);
  const parsed = parseCivilInputDate(date);
  if (parsed && (step === '1mo' || step === '1y')) {
    const total = astroYear(parsed.year) * 12 + parsed.month - 1 + (step === '1mo' ? direction : direction * 12);
    const year = displayYear(Math.floor(total / 12)), month = ((total % 12) + 12) % 12 + 1;
    if (parsed.day > civilLastDayOfMonth(year, month)) {
      const following = total + 1, ny = displayYear(Math.floor(following / 12)), nm = ((following % 12) + 12) % 12 + 1;
      next = { ...next, date: formatCivilDate(astroYear(ny), nm, 1) };
    } else if (options?.leap1582 && step === '1y' && year === 1582 && month === 10 && parsed.day >= 5 && parsed.day <= 14) {
      next = { ...next, date: formatCivilDate(astroYear(year), month, parsed.day + 10) };
    }
  }
  return next;
}

export function stepLocationCoordinate(raw: string, lat: boolean, patch: Partial<{ direction: string; degree: number; minute: number }>): string {
  const p = { ...coordinateParts(raw, lat), ...patch }, maximum = lat ? 90 : 180;
  const degree = Math.max(0, Math.min(maximum, Math.trunc(p.degree)));
  const minute = degree === maximum ? 0 : Math.max(0, Math.min(59, Math.trunc(p.minute)));
  return `${degree}${p.direction}${String(minute).padStart(2, '0')}`;
}

export function returnOrbOptions(orb: number, orbs: readonly number[] = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5], allowed: readonly number[] = RETURN_ORBS) {
  return [
    ...(!allowed.includes(orb) ? [{ value: String(orb), label: `${orb}度`, disabled: true }] : []),
    { value: '-1', label: '双星容许度相加除以2' },
    ...orbs.map((value) => ({ value: String(value), label: `${value}度` })),
  ];
}

export async function loadVerifiedProgressions<T>(
  sourceId: string | undefined, params: Record<string, unknown>, bypass: boolean,
): Promise<T> {
  const request = { method: 'progressions', params };
  const res = await loadDirectionCalculation(
    sourceId, 'predictive:progressions', request,
    () => invokeAstroPredictiveNative<T>('astro_predictive_native', request),
    { bypass, cacheable: hasCompleteProgressionResult },
  );
  if (!hasCompleteProgressionResult(res)) throw new Error('推运结果不完整，请重试');
  return res;
}

export async function loadVerifiedNativeChart(
  sourceId: string | null | undefined,
  params: Record<string, unknown>,
  name: string,
  options?: { channel?: string; emptyError?: string },
): Promise<DirectionChartData | null> {
  const request = { kind: 'astrology', fullAstrology: true, name, params };
  const chart = await loadDirectionCalculation(
    sourceId ?? undefined,
    options?.channel ?? `progression-full:${name}`,
    request,
    () => calculateChartNative<DirectionChartData>(request),
    { cacheable: hasRealChartObjects },
  );
  if (options?.emptyError && !hasRealChartObjects(chart)) throw new Error(options.emptyError);
  return hasRealChartObjects(chart) ? chart : null;
}

export function mobileDisplayProps(display: DisplayState) {
  return {
    showPlanets: display.flags.includes(DISPLAY_PLANETS),
    showDegrees: showChartDegrees(display.flags),
    planets: display.planets,
    lots: display.lots,
  };
}

export function readBooleanStorage(key: string, evaluate: (raw: string | null) => boolean, fallback: boolean): boolean {
  try { return evaluate(localStorage.getItem(key)); } catch { return fallback; }
}

export function readJsonObjectStorage<T extends Record<string, unknown>>(key: string, defaults: T): T {
  const out = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (isRecord(saved)) {
      for (const k of Object.keys(defaults) as Array<keyof T>) {
        const candidate = saved[k as string];
        if (typeof candidate === typeof defaults[k]) out[k] = candidate as T[keyof T];
      }
    }
  } catch {}
  return out;
}

export function writeStorage(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch {}
}

export interface PdQueryOptions {
  pdMethod: string; pdProjection: string; pdGeometry: PdGeometry; pdFrame: string;
  pdAspectSide: PdAspectSide; pdTradConverse: boolean; pdPromAspectLat: PdAspectLatitude;
  pdPointOptions: PdPointOptions; pdFramework: string; pdTimeKey: string;
  pdYearDays: 0 | 1; pdSolarArcRegressive: boolean; pdTimeKeyCustom: number | null;
  pdtype: number; pdDirect: boolean; pdConverse: boolean; pdAntiscia: boolean;
  pdTerms: boolean; pdParallel: boolean; pdRaptParallel: boolean; pdYears: number;
  pdSignificators: string[]; pdPromissorTypes: string[]; termsVariant: number;
}

export function pdEffectiveOptions(
  s: { pdAspectSide: PdAspectSide; pdTradConverse: boolean; pdPromAspectLat: PdAspectLatitude; pdPointOptions: PdPointOptions; pdtype: number; pdFramework: string },
  projection: string, frame: string,
) {
  return {
    pdAspectSide: effectivePdAspectSide(s.pdAspectSide, s.pdtype, s.pdFramework, projection, frame),
    pdTradConverse: effectivePdTradConverse(s.pdTradConverse, s.pdtype, s.pdFramework, projection, frame),
    pdPromAspectLat: effectivePdAspectLatitude(s.pdPromAspectLat, s.pdtype, s.pdFramework, projection),
    ...pdPointOptionParams(s.pdPointOptions, supportsPdPointOptions(s.pdtype, s.pdFramework, projection, frame)),
  };
}

export function buildPdQueryBase(params: DirectionParamsLike, pd: PdQueryOptions, pointOptionsSupported?: boolean): PdQueryParams {
  const p = asRecord(params);
  const optsSupported = pointOptionsSupported ?? supportsPdPointOptions(pd.pdtype, pd.pdFramework, pd.pdProjection, pd.pdFrame);
  return {
    ...p,
    date: String(p.date ?? ''), time: String(p.time ?? ''), zone: String(p.zone ?? ''),
    lat: p.lat as string | number, lon: p.lon as string | number,
    pdMethod: pd.pdMethod, pdProjection: pd.pdProjection, pdGeometry: pd.pdGeometry, pdFrame: pd.pdFrame,
    ...pdEffectiveOptions(pd, pd.pdProjection, pd.pdFrame),
    ...(optsSupported ? {} : { ...pdPointOptionParams(pd.pdPointOptions, false) }),
    pdFramework: pd.pdFramework, pdTimeKey: pd.pdTimeKey, pdYearDays: pd.pdYearDays,
    pdSolarArcRegressive: pd.pdSolarArcRegressive ? 1 : 0,
    ...(pd.pdTimeKey === 'User' && pd.pdTimeKeyCustom != null ? { pdTimeKeyCustom: pd.pdTimeKeyCustom } : {}),
    pdtype: pd.pdtype, pdDirect: pd.pdDirect ? 1 : 0, pdConverse: pd.pdConverse ? 1 : 0,
    pdAntiscia: pd.pdAntiscia ? 1 : 0, pdTerms: pd.pdTerms ? 1 : 0,
    pdParallel: pd.pdParallel ? 1 : 0, pdRaptParallel: pd.pdRaptParallel ? 1 : 0,
    pdYears: pd.pdYears, pdSignificators: pd.pdSignificators, pdPromissorTypes: pd.pdPromissorTypes,
    termsVariant: pd.termsVariant,
  };
}
