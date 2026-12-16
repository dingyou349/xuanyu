import { DateTime } from './dateTime';
import { STAR_MAG_LIMIT_MAX } from './planetariumConstants';
import { observerFromFields, observerFromData } from './planetariumMath';
import type {
  DateFieldObject,
  NumericInput,
  PlanetariumFields,
  PlanetariumRequestParams,
  PlanetariumSceneData,
} from './planetariumTypes';

let planetariumStateCache: PlanetariumSceneData | null = null;

function isDateTimeLike(value: unknown): value is DateTime {
  return Boolean(value && typeof value === 'object' && typeof (value as DateTime).clone === 'function');
}

function isDateFieldObject(value: unknown): value is DateFieldObject {
  return Boolean(value && typeof value === 'object' && 'year' in value);
}

export function buildObservationTime(fields?: PlanetariumFields | null): DateTime {
  const timeVal = fields?.time?.value;
  const dt = isDateTimeLike(timeVal) ? timeVal.clone() : new DateTime();
  if (fields && fields.date && fields.date.value) {
    const d = fields.date.value;
    if (typeof d === 'string') {
      const parts = d.replace(/\//g, '-').split('-').map(Number);
      if (parts.length >= 3 && Number.isFinite(parts[0]) && Number.isFinite(parts[1]) && Number.isFinite(parts[2])) {
        dt.year = parts[0];
        dt.month = parts[1];
        dt.date = parts[2];
        dt.ad = 1;
      }
    } else if (isDateFieldObject(d)) {
      if (Number.isFinite(d.year)) dt.year = d.year;
      if (Number.isFinite(d.month)) dt.month = d.month;
      if (Number.isFinite(d.date)) dt.date = d.date;
      if (d.ad !== undefined && Number.isFinite(d.ad)) dt.ad = d.ad;
    }
  }
  if (typeof timeVal === 'string') {
    const tParts = timeVal.split(':').map(Number);
    if (tParts.length >= 2) {
      dt.hour = Number.isFinite(tParts[0]) ? tParts[0] : 12;
      dt.minute = Number.isFinite(tParts[1]) ? tParts[1] : 0;
      dt.second = tParts[2] && Number.isFinite(tParts[2]) ? tParts[2] : 0;
    }
  }
  if (fields && fields.zone) {
    dt.zone = typeof fields.zone.value === 'string' ? fields.zone.value : (fields.zone.value || '+08:00');
  }
  dt.calcJdn();
  return dt;
}

export function starLimitForMag(magLimit: NumericInput): number {
  const m = Number(magLimit);
  if (!Number.isFinite(m) || m >= STAR_MAG_LIMIT_MAX) { return 9000; }
  if (m <= 4) { return 800; }
  if (m <= 4.5) { return 1300; }
  if (m <= 5) { return 2200; }
  if (m <= 5.5) { return 3800; }
  if (m <= 6) { return 6000; }
  return 9000;
}

export function buildRequestParams(
  fields: PlanetariumFields,
  time: DateTime,
  extras?: Partial<PlanetariumRequestParams>,
): PlanetariumRequestParams {
  return {
    // DateTime.format 只识别 YYYY-MM-DD；传 YYYY/MM/DD 会落到默认格式并带上时间，
    // 后端按非法日期 400，导致星历、宫位、宿度与交点数据加载失败。
    date: time.format('YYYY-MM-DD'),
    time: time.format('HH:mm:ss'),
    ad: time.ad,
    zone: time.zone,
    lat: fields?.lat?.value,
    lon: fields?.lon?.value,
    gpsLat: fields?.gpsLat?.value,
    gpsLon: fields?.gpsLon?.value,
    name: fields?.name ? fields.name.value : null,
    pos: fields?.pos ? fields.pos.value : null,
    hsys: fields?.hsys ? fields.hsys.value : 1,
    zodiacal: 0,
    siderealAyanamsa: '',
    doubingSu28: 0,
    southchart: 0,
    starLimit: 9000,
    ...(extras || {}),
  };
}

export function buildInitialSceneParams(
  fields: PlanetariumFields,
  time: DateTime,
  extras?: Partial<PlanetariumRequestParams>,
): PlanetariumRequestParams {
  return {
    ...buildRequestParams(fields, time, extras),
    starLimit: 0,
    includeOverlays: false,
    includeTraditions: false,
  };
}

export function buildPlaybackSyncParams(
  fields: PlanetariumFields,
  time: DateTime,
  extras?: Partial<PlanetariumRequestParams>,
): PlanetariumRequestParams {
  return {
    ...buildRequestParams(fields, time, extras),
    starLimit: 0,
    includeOverlays: false,
    includeTraditions: false,
  };
}

export function buildSceneSyncParams(
  fields: PlanetariumFields,
  time: DateTime,
  extras?: Partial<PlanetariumRequestParams>,
): PlanetariumRequestParams {
  return {
    ...buildRequestParams(fields, time, extras),
    starLimit: 0,
    includeOverlays: true,
    includeTraditions: true,
  };
}

export interface SceneRequestSignature {
  scene: string;
  base: string;
  time: string;
}

// 场景里的数据已知与当前时刻 / 地点不符（跳过时刻、本地快速换了地点、只校准过天象）：谁都对不上，
// 「只补轨迹 / 只换星表」快路径一律不走，整场落地（null 则是「来源不明但一致」，如缓存刚上屏）
export const STALE_SCENE_SIG: Readonly<{ stale: true }> = Object.freeze({ stale: true });

// 一次全量请求「问的是哪片天」的指纹：scene = 除星表条数、时刻外的全部参数（观测点 / 时区 / 宫制 / 附带项…），
// time = 时刻。后台补全星表的回包拿它和「场景里现有数据」的指纹比：场景没变 → 只换星表、不整场重建。
export function sceneRequestSignature(params: Record<string, unknown> | null | undefined): SceneRequestSignature {
  const src: Record<string, unknown> = params || {};
  const timeKeys = ['date', 'time', 'ad'];
  const scene: Record<string, unknown> = {};
  Object.keys(src).sort().forEach((key) => {
    if (key === 'starLimit' || timeKeys.indexOf(key) >= 0) {
      return;
    }
    scene[key] = src[key];
  });
  // base：去掉「带不带轨迹」后的那片天（只补轨迹的回包与现有场景比这个）
  const base: Record<string, unknown> = { ...scene };
  delete base.includeTrails;
  return {
    scene: JSON.stringify(scene),
    base: JSON.stringify(base),
    time: timeKeys.map((key) => `${src[key]}`).join('|'),
  };
}

// 时刻的指纹（与 sceneRequestSignature 的 time 及 buildRequestParams 同一口径）：判回包是不是这一刻的
export function sceneTimeKey(time: Pick<DateTime, 'format' | 'ad'> | null | undefined): string | null {
  return time && typeof time.format === 'function'
    ? `${time.format('YYYY-MM-DD')}|${time.format('HH:mm:ss')}|${time.ad}`
    : null;
}

// 「只为补全星表」的那类全量请求（场景别的都不该变）。
export function isStarOnlyReason(reason: unknown): boolean {
  return reason === 'star-complete' || reason === 'star-complete-cache';
}

export function clonePlanetariumState<T>(data: T | null | undefined): T | null {
  if (!data) return null;
  try {
    return structuredClone(data);
  } catch {
    return data;
  }
}

export function cachePlanetariumState(data: PlanetariumSceneData | null | undefined): void {
  if (!data || data.err) return;
  const rendered = data.meta && Number(data.meta.renderedCatalogCount || 0);
  if (!rendered || rendered <= 0) return;
  planetariumStateCache = clonePlanetariumState(data);
}

export function getCachedPlanetariumState(): PlanetariumSceneData | null {
  return clonePlanetariumState(planetariumStateCache);
}

export function cachedStateMatches(
  cached: PlanetariumSceneData | null | undefined,
  time: DateTime | null | undefined,
  fields: PlanetariumFields | null | undefined,
): boolean {
  if (!cached || !cached.observer) return false;
  const jdNow = time ? (time.jdn || (typeof time.calcJdn === 'function' ? time.calcJdn() : Number.NaN)) : Number.NaN;
  const jdCached = Number(cached.observer.jd);
  if (!Number.isFinite(jdNow) || !Number.isFinite(jdCached) || Math.abs(jdNow - jdCached) > (1 / 1440)) {
    return false;
  }
  const want = observerFromFields(fields, null);
  const have = observerFromData(cached.observer);
  return Math.abs((want.lat || 0) - (have.lat || 0)) < 0.01 && Math.abs((want.lon || 0) - (have.lon || 0)) < 0.01;
}
