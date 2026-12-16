import { dateTimeParts } from './mountSourceValidation';
import { buildYanqinYanfaSnapshot } from '../platform/yanqin/yanqinSnapshot.js';
import { getYanqinSettings } from '../platform/yanqin/yanqinStore.js';
import { asRecord, type DataRecord } from './pairComputationSources';

type Data = DataRecord;

/** The native endpoint accepts the birth fields plus the reference calendar controls. */
export function xianqinNativeParams(params: Data): Data {
  const result: Data = {
    date: params.date, time: params.time, zone: params.zone,
    gender: params.gender === 0 || params.gender === '0' || params.gender === 'female' ? 'female' : 'male',
  };
  for (const key of ['calendarMode', 'lunarYear', 'lunarMonth', 'lunarDay']) {
    const value = params[key];
    if (value !== undefined && value !== null && value !== '') result[key] = value;
  }
  return result;
}

/** Include the shared yanfa school in the caller's cache and source signature. */
export function xianqinSettingsFingerprint(keys: string[]): string | null {
  return keys.includes('xianqin') ? JSON.stringify(getYanqinSettings()) : null;
}

function validatePan(pan: Data, params: Data, mode: string): void {
  const expected = dateTimeParts(`${params.date} ${params.time}`);
  const actual = dateTimeParts(`${pan?.dateStr ?? ''} ${pan?.timeStr ?? ''}`);
  const zone = /^([+-])(\d{2}):(\d{2})$/.exec(String(params.zone));
  const hours = zone ? (zone[1] === '-' ? -1 : 1) * (Number(zone[2]) + Number(zone[3]) / 60) : NaN;
  const gender = xianqinNativeParams(params).gender === 'female' ? '女' : '男';
  if (pan?.technique !== 'xianqin' || !expected || !actual || expected.some((value, i) => value !== actual[i]) ||
      !Number.isFinite(hours) || pan?.timezone == null || Number(pan.timezone) !== hours ||
      pan.gender !== gender || pan.calendarMode !== mode)
    throw Error('演禽结果的生辰、时区、性别或入式与命盘不一致');
  const lunar = asRecord(pan?.lunar);
  const xianqin = asRecord(pan?.xianqin);
  const basic = asRecord(xianqin.basic_info);
  const stars = asRecord(xianqin.stars);
  const lunarYear = lunar.year;
  const lunarMonth = lunar.month;
  const lunarDay = lunar.day;
  if (!Number.isInteger(lunarYear) || !Number.isInteger(lunarMonth) || Number(lunarMonth) < 1 || Number(lunarMonth) > 12 ||
      !Number.isInteger(lunarDay) || Number(lunarDay) < 1 || Number(lunarDay) > 30 ||
      basic.month !== lunarMonth || basic.day !== lunarDay || basic.hour !== expected[3] || basic.gender !== gender ||
      !['tai_xing', 'ming_xing', 'shen_xing'].every(key => typeof stars[key] === 'string' && stars[key]))
    throw Error('演禽结果缺少真实农历或胎命身三星');
  if (mode === 'manualLunar') {
    for (const [key, field, min, max] of [
      ['lunarYear', 'year', -99999, 99999], ['lunarMonth', 'month', 1, 12], ['lunarDay', 'day', 1, 30],
    ] as const) {
      if (params[key] === undefined || params[key] === null || params[key] === '') continue;
      const input = Number(params[key]);
      if (!Number.isInteger(input) || (key === 'lunarYear' && input === 0) || lunar[field] !== Math.max(min, Math.min(max, input)))
        throw Error('演禽结果的手动农历与请求不一致');
    }
  } else if (mode === 'solarAsLunar' &&
      (lunarYear !== expected[0] || lunarMonth !== expected[1] || lunarDay !== Math.min(expected[2], 30))) {
    throw Error('演禽结果的公历入式与请求不一致');
  }
}

/**
 * Rebuild the reference's full backend snapshot and append its frontend yanfa.
 * A manual/solar input affects the main chart only: yanfa still uses the
 * birth date's actual lunar month, supplied by a separate autoLunar result.
 */
export function buildXianqinMountSnapshot(pan: Data, params: Data, autoPan?: Data): string {
  const mode = String(params.calendarMode || 'autoLunar');
  validatePan(pan, params, mode);
  const lunarPan = autoPan || (mode === 'autoLunar' ? pan : undefined);
  validatePan(lunarPan as Data, params, 'autoLunar');
  const required = ['起盘', '三宫', '三星·元辰', '大限', '流年小限', '衍生星', '十二宫', '吞啖合战', '情性与格局'];
  const sections = Array.isArray(pan.sections) ? pan.sections.map(s => asRecord(s)) : null;
  if (!sections || !required.every(title => sections.some((section) =>
    section.title === title && Array.isArray(section.rows) && section.rows.length)))
    throw Error('演禽结果缺少必要盘面');
  // The reference prefers the server's snapshot verbatim. Its rows are
  // already strings; the UI fallback human formatter would rewrite some text.
  if (!sections.every((section) => typeof section.title === 'string' && Array.isArray(section.rows) &&
      section.rows.every((row) => {
        const r = asRecord(row);
        return typeof r.label === 'string' && typeof r.value === 'string';
      })))
    throw Error('演禽盘面格式无效');
  const rebuilt = sections.map((section) =>
    `[${section.title}]\n${(section.rows as unknown[]).map((row) => {
      const r = asRecord(row);
      return `${r.label}：${r.value}`;
    }).join('\n')}`,
  ).join('\n\n').trim();
  if (typeof pan.snapshot !== 'string' || !rebuilt || pan.snapshot.trim() !== rebuilt)
    throw Error('演禽正文与盘面不一致');
  const parts = dateTimeParts(`${params.date} ${params.time}`)!;
  const [year, month, day, hour, minute, second] = parts;
  const yanfa = buildYanqinYanfaSnapshot({ year, month, day, hour, minute, second, lunarMonth: Number(asRecord(lunarPan?.lunar).month) });
  if (!yanfa) throw Error('演禽演法未取得真实结果');
  return `${rebuilt}\n\n${yanfa}`;
}
