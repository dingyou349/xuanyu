import { DateTime } from './dateTime';
import { STAR_MAG_LIMIT_MAX } from './planetariumConstants';
import { observerFromFields, observerFromData } from './planetariumMath';

let planetariumStateCache: any = null;

export function buildObservationTime(fields: any): any {
  let dt = fields && fields.time && fields.time.value && typeof fields.time.value.clone === 'function'
    ? fields.time.value.clone()
    : new DateTime();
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
    } else if (typeof d === 'object') {
      if (Number.isFinite(d.year)) dt.year = d.year;
      if (Number.isFinite(d.month)) dt.month = d.month;
      if (Number.isFinite(d.date)) dt.date = d.date;
      if (Number.isFinite(d.ad)) dt.ad = d.ad;
    }
  }
  if (fields && fields.time && fields.time.value && typeof fields.time.value === 'string') {
    const tParts = fields.time.value.split(':').map(Number);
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

export function starLimitForMag(magLimit: any): number {
  const m = Number(magLimit);
  if (!Number.isFinite(m) || m >= STAR_MAG_LIMIT_MAX) { return 9000; }
  if (m <= 4) { return 800; }
  if (m <= 4.5) { return 1300; }
  if (m <= 5) { return 2200; }
  if (m <= 5.5) { return 3800; }
  if (m <= 6) { return 6000; }
  return 9000;
}

export function buildRequestParams(fields: any, time: any, extras?: any): any {
  return {
    // DateTime.format 只识别 YYYY-MM-DD；传 YYYY/MM/DD 会落到默认格式并带上时间，
    // 后端按非法日期 400，导致 chart3d/宫位/宿度/交点整条链未取数。
    date: time.format('YYYY-MM-DD'),
    time: time.format('HH:mm:ss'),
    ad: time.ad,
    zone: time.zone,
    lat: fields.lat.value,
    lon: fields.lon.value,
    gpsLat: fields.gpsLat.value,
    gpsLon: fields.gpsLon.value,
    name: fields.name ? fields.name.value : null,
    pos: fields.pos ? fields.pos.value : null,
    hsys: fields.hsys ? fields.hsys.value : 1,
    zodiacal: 0,
    siderealAyanamsa: '',
    doubingSu28: 0,
    southchart: 0,
    starLimit: 9000,
    ...(extras || {}),
  };
}

export function buildInitialSceneParams(fields: any, time: any, extras?: any): any {
  return {
    ...buildRequestParams(fields, time, extras),
    starLimit: 0,
    includeOverlays: false,
    includeTraditions: false,
  };
}

export function buildPlaybackSyncParams(fields: any, time: any, extras?: any): any {
  return {
    ...buildRequestParams(fields, time, extras),
    starLimit: 0,
    includeOverlays: false,
    includeTraditions: false,
  };
}

export function buildSceneSyncParams(fields: any, time: any, extras?: any): any {
  return {
    ...buildRequestParams(fields, time, extras),
    starLimit: 0,
    includeOverlays: true,
    includeTraditions: true,
  };
}

export function clonePlanetariumState(data: any): any {
  if (!data) return null;
  try {
    return JSON.parse(JSON.stringify(data));
  } catch (err) {
    return data;
  }
}

export function cachePlanetariumState(data: any): void {
  if (!data || data.err) return;
  const rendered = data.meta && Number(data.meta.renderedCatalogCount || 0);
  if (rendered <= 0) return;
  planetariumStateCache = clonePlanetariumState(data);
}

export function getCachedPlanetariumState(): any {
  return clonePlanetariumState(planetariumStateCache);
}

export function cachedStateMatches(cached: any, time: any, fields: any): boolean {
  if (!cached || !cached.observer) return false;
  const jdNow = time ? (time.jdn || (time.calcJdn && time.calcJdn())) : null;
  const jdCached = Number(cached.observer.jd);
  if (!Number.isFinite(jdNow) || !Number.isFinite(jdCached) || Math.abs(jdNow - jdCached) > (1 / 1440)) {
    return false;
  }
  const want = observerFromFields(fields, null);
  const have = observerFromData(cached.observer);
  return Math.abs((want.lat || 0) - (have.lat || 0)) < 0.01 && Math.abs((want.lon || 0) - (have.lon || 0)) < 0.01;
}
