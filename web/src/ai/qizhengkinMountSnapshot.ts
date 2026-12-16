import { buildKinAstroSnapshotText } from './original/eastern';
import { coordinateMinutes, dateTimeParts } from './mountSourceValidation';
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import { civilJdnOfYmd, parseCivilInputDate } from '../platform/calendar/civilCalendar';

type Data = Record<string, unknown>;

const OPTION_KEYS = ['after23NewDay', 'lateZiHourUseNextDay', 'qizhengKinCurrentYear', 'qizhengKinTransitMode',
  'qizhengKinTransitDate', 'qizhengKinTransitTime', 'qizhengKinElectionalStartDate', 'qizhengKinElectionalCriteria',
  'qizhengKinElectionalDays'];

function bit(value: unknown, fallback: () => number): boolean {
  if (value === undefined || value === null || value === '') return Boolean(fallback());
  if (value === true || value === 1 || value === '1') return true;
  if (value === false || value === 0 || value === '0') return false;
  throw Error('七政日界设置无效');
}

function asRecord(value: unknown): Data {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};
}

/** Normalize only this technique's input before the contract request. */
export function qizhengkinParams(params: Data): Data {
  const result: Data = { ...params, options: { ...asRecord(params.options) } };
  const opts = asRecord(result.options);
  for (const key of OPTION_KEYS) {
    if (result[key] === '' || result[key] == null) {
      // sourceParams has already applied scoped settings over stored options.
      // An explicit blank means "use the default", not the older nested value.
      delete result[key];
      delete opts[key];
    }
  }
  result.options = opts;
  result.after23NewDay = bit(result.after23NewDay, defaultAfter23NewDay);
  result.lateZiHourUseNextDay = bit(result.lateZiHourUseNextDay, defaultLateZiHourUseNextDay);
  if (result.qizhengKinCurrentYear == null) result.qizhengKinCurrentYear = new Date().getFullYear();
  for (const key of ['qizhengKinCurrentYear', 'qizhengKinElectionalDays']) {
    if (typeof result[key] === 'string' && result[key].trim() && Number.isFinite(Number(result[key]))) result[key] = Number(result[key]);
  }
  if (/^\d{2}:\d{2}$/.test(String(result.qizhengKinTransitTime ?? ''))) result.qizhengKinTransitTime += ':00';
  return result;
}

function sourceSettings(source: Data | null): Data {
  const params = asRecord(source?.params), saved = asRecord(source?.settings);
  return { ...asRecord(params.options), ...params, ...saved, ...asRecord(saved.qizhengkin) };
}

export function qizhengkinUsesNow(source: Data | null): boolean {
  const settings = sourceSettings(source);
  return (settings.qizhengKinTransitMode ?? settings.transitMode) === 'now';
}

/** Day switches, default year and live transit time all affect cached text. */
export function qizhengkinSettingsFingerprint(source: Data | null, keys: string[]): string | null {
  if (!source || !keys.includes('qizhengkin')) return null;
  return JSON.stringify([defaultAfter23NewDay(), defaultLateZiHourUseNextDay(), new Date().getFullYear(),
    qizhengkinUsesNow(source) ? Math.floor(Date.now() / 60_000) : null]);
}

/** The Kinastro chart is a distinct technique from Guolao's full astrology chart. */
export function buildQizhengkinMountSnapshot(pan: Data, params: Data): string {
  const expected = dateTimeParts(`${params.date} ${params.time}`);
  const actual = dateTimeParts(`${pan?.dateStr ?? ''} ${pan?.timeStr ?? ''}`);
  if (!expected || !actual || expected.some((part, index) => part !== actual[index]))
    throw Error('坚七政盘面时间与当前命盘不一致');
  const zone = /^([+-])(\d{2}):(\d{2})$/.exec(String(params.zone));
  const hours = zone ? (zone[1] === '-' ? -1 : 1) * (Number(zone[2]) + Number(zone[3]) / 60) : NaN;
  if (!Number.isFinite(hours) || pan?.timezone === undefined || pan?.timezone === null || Number(pan.timezone) !== hours)
    throw Error('坚七政盘面的时区与当前命盘不一致');
  for (const [axis, input, output] of [
    ['lat', params.latitude ?? params.lat, pan?.latitude], ['lon', params.longitude ?? params.lon, pan?.longitude],
  ] as const) {
    const a = coordinateMinutes(input, axis), b = coordinateMinutes(output, axis);
    if (a === null || b === null || Math.abs(a - b) > 1e-6) throw Error('坚七政盘面的经纬度与当前命盘不一致');
  }
  const expectedGender = params.gender === 0 ? '女' : '男';
  if (pan?.gender !== expectedGender) throw Error('坚七政计算返回的性别与当前命盘不一致');
  const dayBoundary = asRecord(pan?.dayBoundary);
  if (!pan?.dayBoundary || Number(dayBoundary.after23NewDay) !== Number(params.after23NewDay) ||
      Number(dayBoundary.lateZiHourUseNextDay) !== Number(params.lateZiHourUseNextDay))
    throw Error('坚七政结果的日界设置与当前请求不一致');
  const qz = asRecord(pan?.qizheng);
  const planets = qz.planets;
  if (!Array.isArray(planets) || !['太阳', '太阴'].every(name => planets.some((rawItem: unknown) => {
    const item = asRecord(rawItem);
    return item.name === name && item.longitude !== null && item.longitude !== undefined && Number.isFinite(Number(item.longitude));
  })))
    throw Error('坚七政盘面缺少可核验的日月位置');

  const dasha = asRecord(qz.dasha);
  if (!Array.isArray(qz.houses) || qz.houses.length !== 12 || !Array.isArray(dasha.periods) || dasha.periods.length !== 12 ||
      Number(dasha.currentAge) !== Number(params.qizhengKinCurrentYear) - expected[0])
    throw Error('坚七政宫位或年限与当前请求不一致');
  const mode = params.qizhengKinTransitMode || params.transitMode || 'none';
  if ((mode === 'none') !== (qz.transit == null)) throw Error('坚七政流时设置与当前请求不一致');
  if (mode === 'same' || mode === 'custom') {
    const transit = asRecord(qz.transit);
    const expectedTransit = dateTimeParts(`${mode === 'same' ? params.date : (params.qizhengKinTransitDate || params.transitDate || params.date)} ${mode === 'same' ? params.time : (params.qizhengKinTransitTime || params.time)}`);
    const returnedTransit = [transit.year, transit.month, transit.day, transit.hour, transit.minute].map(Number);
    if (!expectedTransit || expectedTransit.slice(0, 5).some((part, i) => part !== returnedTransit[i])) throw Error('坚七政流时时间与当前请求不一致');
  }
  const election = qz.electional && typeof qz.electional === 'object' ? asRecord(qz.electional) : null;
  const expectedElectionStart = String(params.qizhengKinElectionalStartDate || params.date).replace(/\//g, '-');
  const electionStart = parseCivilInputDate(expectedElectionStart), electionEnd = parseCivilInputDate(election?.endDate);
  const electionDays = Number(params.qizhengKinElectionalDays ?? 30);
  if (!election || String(election.startDate).replace(/\//g, '-') !== expectedElectionStart ||
      election.criteria !== (params.qizhengKinElectionalCriteria || 'general') || !Array.isArray(election.ratedDates) ||
      !Number.isInteger(electionDays) || electionDays < 1 || electionDays > 60 || !electionStart || !electionEnd ||
      civilJdnOfYmd(electionEnd.year, electionEnd.month, electionEnd.day) - civilJdnOfYmd(electionStart.year, electionStart.month, electionStart.day) !== electionDays - 1 ||
      election.ratedDates.length !== Math.min(electionDays, 30))
    throw Error('坚七政择日设置与当前请求不一致');

  const snapshot: string = typeof pan.snapshot === 'string' && pan.snapshot.trim()
    ? pan.snapshot.trim() : buildKinAstroSnapshotText(pan).trim();
  const timeLine = /^起盘时间：(.+)$/m.exec(snapshot)?.[1];
  const printed = dateTimeParts(timeLine);
  if (!snapshot.includes('[星曜]') || !printed || expected.some((part, index) => part !== printed[index]))
    throw Error('坚七政快照不完整或与当前命盘不一致');
  const sections = Array.isArray(pan.sections) ? pan.sections.map(asRecord) : null;
  if (!sections || sections.some((section) => typeof section.title !== 'string' ||
      !Array.isArray(section.rows) || section.rows.some((rawRow) => {
        const row = asRecord(rawRow);
        return typeof row.label !== 'string' || typeof row.value !== 'string';
      })))
    throw Error('坚七政盘面包含无效行');
  const rebuilt = sections.map((section) => [`[${section.title}]`, ...(section.rows as unknown[]).map((rawRow) => {
    const row = asRecord(rawRow);
    return `${row.label}：${row.value}`;
  })].join('\n')).join('\n\n').trim();
  if (snapshot !== rebuilt) throw Error('坚七政正文与盘面不一致');
  // Location is source metadata, not an input to the calculation. The strict
  // contract omits it, so the engine can only print its generic placeholder.
  const place = [params.location, params.place, params.cityName, params.pos]
    .find((value): value is string => typeof value === 'string' && Boolean(value.trim()));
  if (!place) return snapshot;
  return sections.map((section) => [`[${section.title}]`, ...(section.rows as unknown[]).map((rawRow) => {
    const row = asRecord(rawRow);
    return `${row.label}：${section.title === '起盘' && row.label === '地点' ? place.trim() : row.value}`;
  })].join('\n')).join('\n\n').trim();
}
