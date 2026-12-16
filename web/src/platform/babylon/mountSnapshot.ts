import { coordinateMinutes, dateTimeParts } from '../../ai/mountSourceValidation';
import { classicalBackendOverrides, classicalGlobalValue } from '../../renderers/astroClassical/classicalChartGlobals';
import { julianDayIndex } from './julianDayIndex.js';
import { jdnToDateStr } from './calendar.js';
import { buildHoroscope } from './horoscope.js';
import {
  buildBabylonSnapshotText,
  chartToLons,
  digestBabylonEphemeris,
  EPHEM_MIN_JDN,
  fetchBabylonEphemeris,
  usBetween,
} from './babylonSnapshot.js';
import request from './shims/requestUnavailable.js';
import { resolveBabylonOptions } from './babylonPageSettings';
import { babylonSettingsFingerprint } from '../../ai/babylonFingerprint';
import { buildBabylonSkyRequest } from './babylonSkyData';
import { loadBabylonSky } from './babylonSkyStore';
import { buildBabylonSkySection } from './babylonSkyText';
import { tableSource } from '../mundane/tableValidation';

export { babylonSettingsFingerprint };

type Data = Record<string, unknown>;

function asRecord(value: unknown): Data {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};
}

const PLANETS = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];

function classicalOverrides(params: Data): Data {
  return classicalBackendOverrides((key: string) => params[key] ?? classicalGlobalValue(key));
}

export interface BabylonMountParams extends Data {
  date: string;
  time: string;
  ad: number;
  zone: string;
  lat: string | number;
  lon: string | number;
}

/** The reference requests its own sidereal, Aldebaran-anchored chart. */
export function babylonMountParams(params: Data): BabylonMountParams {
  const physical = tableSource(params);
  const match = /^(-?\d+)\/(\d+)\/(\d+)$/.exec(physical.date)!;
  const year = Number(match[1]);
  const date = `${year}/${match[2]}/${match[3]}`;
  return {
    date,
    time: physical.time,
    ad: year < 0 ? -1 : 1,
    zone: physical.zone,
    lat: physical.lat,
    lon: physical.lon,
    gpsLat: params.gpsLat ?? 0,
    gpsLon: params.gpsLon ?? 0,
    hsys: params.hsys ?? 1,
    zodiacal: 1,
    siderealAyanamsa: 'aldebaran_15tau',
    tradition: 1,
    strongRecption: params.strongRecption ?? 0,
    simpleAsp: params.simpleAsp ?? 0,
    virtualPointReceiveAsp: params.virtualPointReceiveAsp ?? 0,
    predictive: 0,
    name: params.name ?? '',
    pos: params.pos ?? '',
    ...classicalOverrides(params),
  };
}

function checkChart(result: Data, params: Data): void {
  const requested = babylonMountParams(params);
  const actual = asRecord(result.params);
  const expectedTime = dateTimeParts(`${requested.date} ${requested.time}`);
  const returnedTime = dateTimeParts(
    typeof actual.birth === 'string' && actual.birth
      ? actual.birth
      : `${String(actual.date ?? '')} ${String(actual.time ?? '')}`,
  );
  if (!expectedTime || !returnedTime || expectedTime.some((part, index) => part !== returnedTime[index]) || actual.zone !== requested.zone) {
    throw Error('巴比伦盘面时间或时区与当前命盘不一致');
  }
  for (const axis of ['lat', 'lon'] as const) {
    const expected = coordinateMinutes(requested[axis], axis);
    const returned = coordinateMinutes(actual[axis], axis);
    if (expected === null || returned === null || Math.abs(expected - returned) > 1e-6) {
      throw Error('巴比伦盘面经纬度与当前命盘不一致');
    }
    const gpsKey = axis === 'lat' ? 'gpsLat' : 'gpsLon';
    if (requested[gpsKey] && Number(actual[gpsKey]) !== Number(requested[gpsKey])) {
      throw Error('巴比伦盘面精确经纬度与当前命盘不一致');
    }
  }
  if (actual.hsys === null || actual.hsys === undefined || actual.hsys === '' || Number(actual.hsys) !== Number(requested.hsys)) {
    throw Error('巴比伦盘面的宫制与当前请求不一致');
  }
  if (Number(actual.topocentricMoon ?? 0) !== Number(requested.topocentricMoon ?? 0)) {
    throw Error('巴比伦盘面月亮视差口径与当前请求不一致');
  }
  const chart = asRecord(result.chart);
  const ayanamsa = chart.siderealAyanamsa || actual.siderealAyanamsa;
  if (
    chart.zodiacal !== 'Sidereal'
    || ayanamsa !== 'aldebaran_15tau'
    || (chart.siderealAyanamsa && chart.siderealAyanamsa !== 'aldebaran_15tau')
    || (actual.siderealAyanamsa && actual.siderealAyanamsa !== 'aldebaran_15tau')
  ) {
    throw Error('巴比伦盘不是恒星黄道毕宿锚口径');
  }
  const rows = chart.objects;
  if (
    !Array.isArray(rows)
    || PLANETS.some((id) => {
      const found = rows.filter((row) => asRecord(row).id === id);
      const value = found.length ? asRecord(found[0]).lon : undefined;
      return found.length !== 1 || value === null || value === undefined || value === ''
        || !Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 360;
    })
  ) {
    throw Error('巴比伦盘缺少可核验的七曜位置');
  }
}

interface RiseSetEntry {
  body?: string;
  rise?: { jd?: number };
  set?: { jd?: number };
}

async function dailyRiseSet(
  fields: Record<string, { value: unknown }>,
  date: string,
): Promise<{ sun: RiseSetEntry; moon: RiseSetEntry }> {
  try {
    const response = (await request('/astroextra/ephemeris', {
      body: JSON.stringify({
        date,
        time: '12:00:00',
        endDate: date,
        zone: fields.zone.value,
        lat: fields.lat.value,
        lon: fields.lon.value,
        planets: ['Sun', 'Moon'],
        includeTransits: false,
      }),
      silent: true,
    })) as { Result?: { riseSet?: RiseSetEntry[] } } | null;
    if (!Array.isArray(response?.Result?.riseSet)) throw Error('missing riseSet');
    return {
      sun: response.Result.riseSet.find((row) => row.body === 'Sun') || {},
      moon: response.Result.riseSet.find((row) => row.body === 'Moon') || {},
    };
  } catch {
    throw Error('巴比伦逐日升落未取到，不能生成完整快照');
  }
}

/** Rebuild the original full body from the validated chart and real ephemeris. */
export async function buildBabylonMountSnapshot(chart: Data, params: Data, signal?: AbortSignal): Promise<string> {
  if (signal?.aborted) throw Error('计算已取消');
  const result = asRecord(chart?.result || chart);
  checkChart(result, params);
  const req = babylonMountParams(params);
  const parts = /^(-?\d+)\/(\d+)\/(\d+)$/.exec(req.date)!;
  const jdn = julianDayIndex(Number(parts[1]), Number(parts[2]), Number(parts[3]));
  const lons = chartToLons(result);
  const fingerprint = babylonSettingsFingerprint(params);
  const opts = resolveBabylonOptions(params);
  const fields: Record<string, { value: unknown }> = Object.fromEntries(
    (['zone', 'lat', 'lon'] as const).map((key) => [key, { value: req[key] }]),
  );
  const ephemeris = (await fetchBabylonEphemeris(fields, jdn)) as { lunarPhases?: unknown[]; eclipses?: unknown[] } | null;
  if (signal?.aborted) throw Error('计算已取消');
  if (jdn >= EPHEM_MIN_JDN && (!Array.isArray(ephemeris?.lunarPhases) || !Array.isArray(ephemeris?.eclipses))) {
    throw Error('巴比伦实算历象未取到，不能生成完整快照');
  }
  const ephemDigest = digestBabylonEphemeris(ephemeris, jdn) as {
    fullBefore?: { date?: string };
    newNear?: { date?: string; jd?: number };
    na?: unknown;
    kur?: unknown;
  } | null;
  if (jdn >= EPHEM_MIN_JDN) {
    if (!ephemDigest?.fullBefore?.date || !ephemDigest?.newNear?.date || !Number.isFinite(Number(ephemDigest.newNear.jd))) {
      throw Error('巴比伦实算历象缺少朔望，不能生成完整快照');
    }
    const full = await dailyRiseSet(fields, String(ephemDigest.fullBefore.date).replace(/-/g, '/'));
    if (signal?.aborted) throw Error('计算已取消');
    if (full.sun.rise && full.moon.set) ephemDigest.na = usBetween(full.sun.rise.jd, full.moon.set.jd);
    const nearNew = await dailyRiseSet(fields, jdnToDateStr(Math.round(ephemDigest.newNear.jd!) - 2));
    if (nearNew.moon.rise && nearNew.sun.rise) ephemDigest.kur = usBetween(nearNew.moon.rise.jd, nearNew.sun.rise.jd);
  }
  if (signal?.aborted) throw Error('计算已取消');
  const bab = buildHoroscope(lons, jdn, opts);
  const sky = await loadBabylonSky(buildBabylonSkyRequest(params));
  if (signal?.aborted) throw Error('计算已取消');
  if (fingerprint !== babylonSettingsFingerprint(params)) throw Error('巴比伦设置已改变，请重新计算');
  const text = [
    buildBabylonSnapshotText(bab, { ...opts, ephemDigest, lons }),
    ...buildBabylonSkySection(sky.result),
  ].filter(Boolean).join('\n');
  if (!text?.trim()) throw Error('巴比伦占星快照为空');
  return text;
}
