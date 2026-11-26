import { dstAwareZoneAt } from '../direction/cities/timezone.js';
import { parseCivilInputDate } from '../platform/calendar/civilCalendar';
import { coordinateToNearestMinute, liuyaoCoordinate } from '../platform/coordinateDegrees';
import { tableCoordinate } from '../platform/mundane/tableValidation';
import { parseBirthInput } from './birthInput.js';
import { resolvePlace } from './place';
import type { HeadlessWebContext } from './types';

export type ToolRecord = Record<string, unknown>;
export type HeadlessSource = {
  recordType: 'case' | 'natal';
  date: string; time: string; zone: string; ad: 0 | 1;
  latitude: number; longitude: number; lat: string; lon: string;
  gender: 'male' | 'female' | 'unknown'; name: string; pos: string;
  params: ToolRecord; settings: ToolRecord; record?: ToolRecord;
};

export function objectRecord(value: unknown): ToolRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as ToolRecord : {};
}

export function toolFailure(code: string, message: string) { return { ok: false as const, code, message }; }
type Failure = ReturnType<typeof toolFailure> & { data?: unknown };

function text(value: unknown): string { return typeof value === 'string' ? value.trim() : ''; }
const firstNonBlank = (...values: unknown[]) => values.find(value =>
  value !== undefined && value !== null && (typeof value !== 'string' || value.trim() !== ''));

function payloadOf(record: ToolRecord): ToolRecord {
  try { return objectRecord(typeof record.payload === 'string' ? JSON.parse(record.payload) : record.payload); }
  catch { return {}; }
}

export function readHeadlessSourceRecord(runtime: Pick<HeadlessWebContext, 'readRecord'>, id: string) {
  const record = id ? runtime.readRecord(id) : undefined;
  return record && record.archived !== true && typeof record.deletedAt !== 'number' ? record : undefined;
}

export function fieldsOfHeadlessRecord(record: ToolRecord) {
  const payload = payloadOf(record);
  return {
    payload,
    params: { ...objectRecord(payload.params), ...objectRecord(record.params) },
    settings: { ...objectRecord(payload.settings), ...objectRecord(record.settings) },
    recordType: record.recordType === 'case' || record.kind === 'case' || Boolean(record.divTime || record.caseType || payload.caseType)
      ? 'case' as const : 'natal' as const,
  };
}

export function headlessGender(value: unknown): HeadlessSource['gender'] {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (['male', '男', '乾造', '1', 'true'].includes(normalized)) return 'male';
  if (['female', '女', '坤造', '0', 'false'].includes(normalized)) return 'female';
  return 'unknown';
}

const pinnedDefaultPlace = { latitude: 26.076417371316914, longitude: 119.31516153077507 };

export function zoneOffsetSeconds(value: string): number | null {
  const parsed = /^([+-])(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!parsed) return null;
  const hour = Number(parsed[2]), minute = Number(parsed[3]), second = Number(parsed[4] ?? 0);
  return hour < 24 && minute < 60 && second < 60
    ? (parsed[1] === '-' ? -1 : 1) * (hour * 3600 + minute * 60 + second) : null;
}

function normalizedCivilDateTime(dateText: string, timeText: string) {
  const date = parseCivilInputDate(dateText);
  const time = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(timeText);
  if (!date || !time || Number(time[1]) > 23 || Number(time[2]) > 59 || Number(time[3] ?? 0) > 59) return null;
  const y = `${date.year < 0 ? '-' : ''}${String(Math.abs(date.year)).padStart(4, '0')}`;
  const pad = (number: number) => String(number).padStart(2, '0');
  return { date: `${y}-${pad(date.month)}-${pad(date.day)}`, time: [time[1], time[2], time[3] ?? '00'].map(s => s.padStart(2, '0')).join(':') };
}

export function recordMoment(record: ToolRecord, params: ToolRecord, fallbackTime = '') {
  const candidate = text(record.divTime) || text(record.birth) || text(params.birth) || text(record.time) || text(record.updateTime);
  const [date = '', time = ''] = candidate.split(/[ T]+/);
  const day = text(params.date) || date;
  const era = Number(params.ad ?? record.ad ?? 1);
  const signedDay = (era === 0 || era === -1) && !day.startsWith('-') ? `-${day}` : day;
  return normalizedCivilDateTime(signedDay, text(params.time) || time || fallbackTime);
}

function degrees(value: unknown, axis: 'latitude' | 'longitude'): number | undefined {
  const primary = liuyaoCoordinate(value, axis);
  if (primary !== undefined) return primary;
  try { return tableCoordinate(value, axis === 'latitude' ? 'lat' : 'lon'); }
  catch { return undefined; }
}

function wireCoordinate(value: unknown, decimal: number, axis: 'latitude' | 'longitude') {
  const direction = text(value).toLowerCase();
  const [positive, negative] = axis === 'latitude' ? 'ns' : 'ew';
  return direction && new RegExp(`^\\d{1,3}[${positive}${negative}]\\d{1,2}(?::\\d{1,2}(?:\\.\\d+)?)?$`).test(direction) &&
    degrees(direction, axis) !== undefined ? direction : coordinateToNearestMinute(decimal, positive, negative);
}

export async function normalizeHeadlessSource(value: unknown, runtime: Pick<HeadlessWebContext, 'now' | 'readRecord'>): Promise<
  { ok: true; source: HeadlessSource; assumptions: string[] } | Failure
> {
  const input = objectRecord(value);
  const assumptions: string[] = [];
  const kind = input.kind;
  if (kind !== 'record' && kind !== 'natal' && kind !== 'timepoint') return toolFailure('E_ARGS_INVALID', '来源类型无效');

  let record: ToolRecord | undefined;
  let recordType: HeadlessSource['recordType'] = kind === 'timepoint' ? 'case' : 'natal';
  let params: ToolRecord = {};
  let settings: ToolRecord = {};
  let moment: ReturnType<typeof normalizedCivilDateTime> = null;
  let zone = text(input.zone);
  let rawLat = input.gpsLat, rawLon = input.gpsLon, storedLat: unknown, storedLon: unknown;
  let name = text(input.name), pos = text(input.pos);
  let gender = headlessGender(input.gender);
  const now = runtime.now();

  if (kind === 'record') {
    const id = text(input.cid);
    record = readHeadlessSourceRecord(runtime, id);
    if (!record) return toolFailure('E_RECORD_NOT_FOUND', `未找到记录 ${id}`);
    ({ params, settings, recordType } = fieldsOfHeadlessRecord(record));
    moment = recordMoment(record, params);
    if (!moment) return toolFailure('E_ARGS_INVALID', '档案缺少有效日期与时刻');
    zone = text(firstNonBlank(params.zone, record.zone));
    storedLat = firstNonBlank(params.lat, record.lat);
    storedLon = firstNonBlank(params.lon, record.lon);
    rawLat = firstNonBlank(params.gpsLat, params.latitude, record.gpsLat, record.latitude, storedLat);
    rawLon = firstNonBlank(params.gpsLon, params.longitude, record.gpsLon, record.longitude, storedLon);
    name = text(firstNonBlank(record.name, record.title, params.name));
    pos = text(firstNonBlank(params.cityName, params.place, params.pos, record.pos));
    gender = headlessGender(params.gender ?? record.gender);
  } else {
    const birthText = kind === 'natal' ? input.birth : input.divTime;
    if (kind === 'natal' || text(birthText)) {
      const parsed = parseBirthInput(birthText, { calendar: input.calendar === 'lunar' ? 'lunar' : 'solar' });
      if (!parsed.ok) return toolFailure(parsed.code, kind === 'natal' ? '出生时间无法解析或缺少时辰' : `起课时间无法解析：${text(birthText)}`);
      const [date, time] = parsed.birth.split(' ');
      moment = normalizedCivilDateTime(date, time);
      if (!moment) return toolFailure('E_ARGS_INVALID', '日期或时刻无效');
      assumptions.push(...parsed.assumptions);
      zone ||= parsed.zoneHint ?? '';
    }
    if (input.gender === undefined) {
      gender = 'male';
      assumptions.push('性别未给，按男起盘');
    }
    name ||= kind === 'natal' ? '命盘时间' : '起课时间';
  }

  const dateForZone = moment?.date ?? now.toISOString().slice(0, 10);
  const place = kind === 'record' ? '' : text(input.place);
  if (place) {
    const found = await resolvePlace(place, dateForZone);
    if (!found.resolved || !found.place) {
      const alternatives = found.candidates.map(candidate => `${candidate.name}/${candidate.region}`).join('、');
      return { ...toolFailure('E_PLACE_NOT_FOUND', alternatives ? `地名有歧义：${alternatives}` : `未找到地名「${place}」`),
        data: { candidates: found.candidates } };
    }
    rawLat = found.place.gpsLat;
    rawLon = found.place.gpsLon;
    pos = found.place.name;
  }
  if (rawLat == null && rawLon == null && kind !== 'record') {
    rawLat = pinnedDefaultPlace.latitude;
    rawLon = pinnedDefaultPlace.longitude;
    assumptions.push('未给地点，按默认坐标 26n04/119e19 起盘');
  }
  const latitude = degrees(rawLat, 'latitude'), longitude = degrees(rawLon, 'longitude');
  if (latitude === undefined || longitude === undefined) return toolFailure('E_ARGS_INVALID', '起盘需要有效的经纬度');
  if (kind === 'record' && !zone) return toolFailure('E_ARGS_INVALID', '档案缺少起盘时区');
  if (!zone) {
    zone = dstAwareZoneAt(latitude, longitude, dateForZone)?.offset || '';
    if (!zone) {
      zone = '+08:00';
      assumptions.push('时区按 +08:00 回退');
    }
  }
  const offset = zoneOffsetSeconds(zone);
  if (offset === null) return toolFailure('E_ARGS_INVALID', '时区需为有效的 ±HH:MM 或 ±HH:MM:SS');
  if (!moment) {
    const local = new Date(now.getTime() + offset * 1000).toISOString().slice(0, 19);
    moment = { date: local.slice(0, 10), time: local.slice(11) };
    assumptions.push(`起课时间取当前 ${moment.date} ${moment.time}`);
  }

  return { ok: true, assumptions, source: { recordType, ...moment, zone, ad: moment.date.startsWith('-') ? 0 : 1,
    latitude, longitude, lat: wireCoordinate(storedLat, latitude, 'latitude'), lon: wireCoordinate(storedLon, longitude, 'longitude'),
    gender, name, pos, params, settings, record } };
}
