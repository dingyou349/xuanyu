import { civilInputDateToSlash, civilYmdExists, parseCivilInputDate } from '../calendar/civilCalendar';
import { chartZoneCurrentCivil } from '../astro/astroOriginalRadixParams';
import { normalizeIndiaAyanamsa, normalizeIndiaHouseSystem } from './vedicConstants';
import { resolveIndiaTransitSelection, type IndiaTransitSelection } from './indiaTableSettings';

type Data = Record<string, unknown>;

export type IndiaTransitRequest = IndiaTransitSelection & {
  date: string;
  time: string;
  ad?: number;
  zone: string;
  lat: number | string;
  lon: number | string;
  hsys: number;
  zodiacal: 1;
  siderealAyanamsa: string;
  transitStart: string;
};

export type IndiaTransitRow = {
  jd: number;
  planet: string;
  kind: string;
  number: number;
  lon: number;
  sign: number;
  retrograde: boolean;
  date: string;
  time: string;
  lord?: string;
  relation: string;
};

export type IndiaTransitResult = {
  rows: IndiaTransitRow[];
  total: number;
  truncated: boolean;
  days: number;
};

const PLANETS = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
const LORDS = ['Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter'];
const KAKSHYA = ['Saturn', 'Jupiter', 'Mars', 'Sun', 'Venus', 'Mercury', 'Moon', 'Asc'];
const KIND_SPECS: Record<string, [number, number]> = {
  sign: [30, 12],
  nakshatra: [360 / 27, 27],
  pada: [10 / 3, 108],
  kakshya: [3.75, 96],
};
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;

function coordinate(raw: unknown, axis: 'lat' | 'lon'): number {
  const maximum = axis === 'lat' ? 90 : 180;
  const text = String(raw ?? '').trim();
  const dms = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(text);
  let value: number;
  if (dms) {
    if (!(axis === 'lat' ? /[ns]/i : /[ew]/i).test(dms[2]!) || Number(dms[3]) >= 60 || Number(dms[4] || 0) >= 60) {
      throw Error('穿界表的出生地点无效');
    }
    value = (Number(dms[1]) + Number(dms[3]) / 60 + Number(dms[4] || 0) / 3600) * (/[sw]/i.test(dms[2]!) ? -1 : 1);
  } else if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) {
    value = Number(text);
  } else {
    throw Error('穿界表缺少有效的出生地点');
  }
  if (!Number.isFinite(value) || Math.abs(value) > maximum) throw Error('穿界表的出生地点超出范围');
  return value;
}

function date(value: unknown, ad?: unknown): string {
  const raw = String(value ?? '').trim();
  if (!/^-?\d{1,5}[/-]\d{1,2}[/-]\d{1,2}$/.test(raw)) throw Error('穿界表日期无效');
  const parsed = parseCivilInputDate(raw);
  const year = parsed && (parsed.year < 0 || ad === 0 || ad === -1 ? -Math.abs(parsed.year) : parsed.year);
  if (!parsed || !year || !civilYmdExists(year, parsed.month, parsed.day)) throw Error('穿界表日期无效或不存在');
  return civilInputDateToSlash(raw);
}

/** Request only what changes this scan, retaining the actual source clock. */
export function buildIndiaTransitRequest(input: Data, start?: string, now = Date.now()): IndiaTransitRequest {
  const options = input.options && typeof input.options === 'object' && !Array.isArray(input.options)
    ? (input.options as Data)
    : {};
  const p: Data = { ...options, ...input };
  const birth = String(p.birth ?? '').trim().split(/[ T]/);
  const birthDate = date(p.date ?? birth[0], p.ad);
  const time = String(p.time ?? birth[1] ?? '');
  const zone = String(p.zone ?? '');
  const z = /^([+-])(\d{2}):(\d{2})$/.exec(zone);
  if (!TIME.test(time) || !z || Number(z[2]) > 14 || Number(z[3]) > 59 || (Number(z[2]) === 14 && Number(z[3]) !== 0)) {
    throw Error('穿界表缺少有效的出生时间或时区');
  }
  const latRaw = p.latitude ?? p.lat;
  const lonRaw = p.longitude ?? p.lon;
  coordinate(latRaw, 'lat');
  coordinate(lonRaw, 'lon');
  const lat = typeof latRaw === 'number' ? latRaw : String(latRaw);
  const lon = typeof lonRaw === 'number' ? lonRaw : String(lonRaw);
  const transitStart = date(start ?? p.transitDate ?? p.indiaTransitDate ?? chartZoneCurrentCivil(new Date(now), zone).date);
  const request: IndiaTransitRequest = {
    date: birthDate,
    time: time.length === 5 ? `${time}:00` : time,
    zone,
    lat,
    lon,
    hsys: normalizeIndiaHouseSystem(p.indiaHsys ?? p.hsys),
    zodiacal: 1,
    siderealAyanamsa: normalizeIndiaAyanamsa(p.indiaAyanamsa ?? p.siderealAyanamsa ?? p.siderealMode ?? p.ayanamsa ?? 'lahiri'),
    transitStart,
    ...resolveIndiaTransitSelection(p),
  };
  if (p.ad !== undefined && p.ad !== null) {
    if (![1, 0, -1].includes(Number(p.ad))) throw Error('穿界表纪年无效');
    request.ad = Number(p.ad);
  }
  return request;
}

export function indiaTransitRequestKey(request: IndiaTransitRequest): string {
  return JSON.stringify([
    request.date,
    request.time,
    request.ad ?? 1,
    request.zone,
    coordinate(request.lat, 'lat'),
    coordinate(request.lon, 'lon'),
    request.hsys,
    request.siderealAyanamsa,
    request.transitStart,
    request.transitPlanet,
    request.transitKind,
    request.transitDays,
  ]);
}

/** A malformed native response never becomes a ready table or an AI section. */
export function validateIndiaTransitResult(value: unknown): IndiaTransitResult {
  if (!value || typeof value !== 'object') throw Error('穿界结果为空');
  const v = value as Data;
  if (
    !Array.isArray(v.rows)
    || v.rows.length > 600
    || typeof v.total !== 'number' || !Number.isInteger(v.total) || v.total < 0
    || typeof v.days !== 'number' || !Number.isInteger(v.days) || v.days < 1 || v.days > 366
    || typeof v.truncated !== 'boolean'
    || v.truncated !== (v.total > 600)
    || v.rows.length !== Math.min(v.total, 600)
  ) {
    throw Error('穿界结果的行数或范围不完整');
  }
  let previous = -Infinity;
  for (const rawRow of v.rows) {
    const row = rawRow && typeof rawRow === 'object' ? (rawRow as Partial<IndiaTransitRow>) : null;
    const spec = row && typeof row.kind === 'string' ? KIND_SPECS[row.kind] : undefined;
    if (
      !row || !spec
      || typeof row.planet !== 'string' || !PLANETS.includes(row.planet)
      || typeof row.jd !== 'number' || !Number.isFinite(row.jd) || row.jd < previous
      || typeof row.lon !== 'number' || !Number.isFinite(row.lon) || row.lon < 0 || row.lon >= 360
      || typeof row.sign !== 'number' || !Number.isInteger(row.sign) || row.sign < 0 || row.sign > 11
      || typeof row.number !== 'number' || !Number.isInteger(row.number)
      || typeof row.retrograde !== 'boolean'
      || typeof row.relation !== 'string' || !['own', 'friend', 'neutral', 'enemy'].includes(row.relation)
      || !TIME.test(String(row.time)) || String(row.time).length !== 8
    ) {
      throw Error('穿界时刻或星体数据不完整');
    }
    date(row.date);
    previous = row.jd;
    const index = Math.max(0, Math.min(spec[1] - 1, Math.floor(row.lon / spec[0] + 1e-9)));
    const number = row.kind === 'pada' ? (index % 4) + 1 : row.kind === 'kakshya' ? (index % 8) + 1 : index + 1;
    if (
      row.number !== number
      || row.sign !== Math.min(11, Math.floor(row.lon / 30 + 1e-9))
      || (row.kind === 'sign' && row.lord !== LORDS[row.sign])
      || (row.kind === 'kakshya' && row.lord !== KAKSHYA[row.number - 1])
    ) {
      throw Error('穿界分段与星位不一致');
    }
  }
  return value as IndiaTransitResult;
}
