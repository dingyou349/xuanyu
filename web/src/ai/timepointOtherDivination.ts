import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import {
  assertTimepointActive as cancelled,
  requireTimepointPlace,
  timepointMissing,
  timepointOrigin,
  type CaseTechniqueOutcome as Outcome,
} from './caseTechniqueComputation';
type Technique = 'xiaoliuren' | 'xiaochengtu' | 'feigong';
const branches = '子丑寅卯辰巳午未申酉戌亥';

type DataRecord = Record<string, unknown>;
const asRec = (value: unknown): DataRecord => value && typeof value === 'object' && !Array.isArray(value) ? (value as DataRecord) : {};

export function parseTimepointCivilBasis(chart: unknown, signal: AbortSignal | undefined, rangeError: string) {
  const params = asRec(asRec(chart).params);
  const place = requireTimepointPlace(chart, signal);
  const date = /^(\d{1,4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(place.date);
  const year = Number(date?.[1]);
  // The local calendar follows the proleptic Gregorian calendar and applies
  // solar-time corrections, so don't claim historical-calendar parity outside it.
  if (!date || year < 1583 || year > 9998) throw Error(rangeError);
  const time = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(place.time)!;
  const pad = (value: string) => value.padStart(2, '0');
  const normalizedDate = `${date[1].padStart(4, '0')}-${pad(date[2])}-${pad(date[3])}`;
  const normalizedTime = `${pad(time[1])}:${time[2]}:${time[3] || '00'}`;
  const zone = place.zone.trim().replace(/^([+-]\d{2})(\d{2})$/, '$1:$2');
  const sourceOptions = asRec(params.options);
  const pick = (key: string) => sourceOptions[key] !== undefined ? sourceOptions[key] : params[key];
  const rawAlg = pick('timeAlg');
  const timeAlg = rawAlg === undefined || rawAlg === null || rawAlg === '' ? 0
    : typeof rawAlg === 'number' || (typeof rawAlg === 'string' && /^[0-3]$/.test(rawAlg)) ? Number(rawAlg) : NaN;
  if (!Number.isInteger(timeAlg) || ![0, 1, 2, 3].includes(timeAlg)) throw Error('事盘的时间算法无效');
  const rule = (key: string, fallback: () => number) => {
    const value = pick(key);
    if (value === undefined || value === null || value === '') return fallback();
    if (value === true || value === 1 || value === '1') return 1;
    if (value === false || value === 0 || value === '0') return 0;
    throw Error(`事盘的${key === 'after23NewDay' ? '日界' : '晚子时'}设置无效`);
  };
  const after23NewDay = rule('after23NewDay', defaultAfter23NewDay);
  const lateZiHourUseNextDay = rule('lateZiHourUseNextDay', defaultLateZiHourUseNextDay);
  const basis = ['真太阳时', '直接时间', '直接时间（春分定卯时）', '平太阳时'][timeAlg];
  return {
    params, place, year, normalizedDate, normalizedTime, zone,
    timeAlg, after23NewDay, lateZiHourUseNextDay, origin: timepointOrigin(chart), basis,
  };
}

/** The reference uses its local Bazi calendar for these time-derived casts. */
export async function timepointLocalDivinationCalendar(chart: unknown, signal?: AbortSignal) {
  const { place, year, normalizedDate, normalizedTime, zone, timeAlg, after23NewDay, lateZiHourUseNextDay, origin, basis } =
    parseTimepointCivilBasis(chart, signal, '时间起课暂支持公历 1583 至 9998 年');
  const { buildLocalNongliLite } = await import('../platform/zeri/baziLunarLocal.js');
  cancelled(signal);
  const value = buildLocalNongliLite({ date: normalizedDate, time: normalizedTime, zone,
    lon: place.longitude, lat: place.latitude, timeAlg, after23NewDay, lateZiHourUseNextDay });
  const lunar = value?.bazi?.nongli;
  const pillars = ['year', 'month', 'day', 'time'].map(key => String(value?.bazi?.fourColumns?.[key]?.ganzi || ''));
  const month = Number(lunar?.monthNum), day = Number(lunar?.dayNum);
  const hourBranch = pillars[3].charAt(1);
  const dayGanzi = pillars[2];
  const yearBranch = String(lunar?.yearGZByLunar || '').charAt(1);
  const hour = branches.indexOf(hourBranch) + 1, lunarYear = branches.indexOf(yearBranch) + 1;
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(day) || day < 1 || day > 30 || !hour || !lunarYear)
    throw Error('未取得完整的同课农历月日、年支或时支');
  return { year, month, day, hour, lunarYear, hourBranch, dayGanzi, pillars, origin, basis, date: normalizedDate, time: normalizedTime, zone };
}

/** A new time-derived result is always labelled separately from a saved cast. */
export async function buildTimepointOtherDivination(chart: unknown, key: Technique, signal?: AbortSignal): Promise<Outcome> {
  try {
    const calendar = await timepointLocalDivinationCalendar(chart, signal);
    let text = '';
    let extraBasis = '';
    if (key === 'xiaoliuren') {
      const [{ qiKe }, { buildXiaoLiuRenSnapshotText }] = await Promise.all([
        import('./original/mantic/xiaoliuren/xiaoliurenKe.js'), import('./original/mantic/xiaoliurenSnapshot'),
      ]);
      cancelled(signal);
      const ke = qiKe({ m: calendar.month, d: calendar.day, h: calendar.hour, school: 'main' });
      if (!ke || !Array.isArray(ke.chuan) || ke.chuan.length !== 3) throw Error('未取得完整的小六壬三传');
      text = buildXiaoLiuRenSnapshotText(ke, '', { showOneThree: true });
    } else if (key === 'xiaochengtu') {
      const [{ qiGuaByNumbers }, { buildXiaoChengTuSnapshotForCase }] = await Promise.all([
        import('../platform/xiaochengtu/xiaochengtuQiGua.js'), import('./original/mantic/xiaochengtuSnapshot'),
      ]);
      cancelled(signal);
      const upper = calendar.lunarYear + calendar.month + calendar.day;
      const qi = qiGuaByNumbers({ upNum: upper, loNum: upper + calendar.hour });
      if (!qi?.ben || !qi?.zhi) throw Error('未取得完整的小成图卦象');
      text = buildXiaoChengTuSnapshotForCase({ qi, qiSource: 'timepoint' }, {});
    } else {
      if (!/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(calendar.dayGanzi)) throw Error('未取得完整的同课日干支');
      const [{ buildJu }, { buildFeiGongSnapshotText }] = await Promise.all([
        import('../platform/feigong/feigongJu.js'), import('./original/mantic/feigongSnapshot'),
      ]);
      cancelled(signal);
      const ju = buildJu({ zhi: calendar.hourBranch, dayGan: calendar.dayGanzi[0], dayZhi: calendar.dayGanzi[1] });
      if (!ju || ju.qiZhi !== calendar.hourBranch || ju.dayGan !== calendar.dayGanzi[0] || ju.dayZhi !== calendar.dayGanzi[1])
        throw Error('未取得同课的飞宫局');
      // A time-only cast has no FeiGong-specific mingGender. The snapshot's
      // default applies. A saved FeiGong cast reads its own form settings.
      text = buildFeiGongSnapshotText(ju, {});
      extraBasis = '；流年默认男顺';
      if (!text?.includes('[宫位]') || !text.includes('[应期]')) throw Error('飞宫快照不完整');
    }
    if (!text?.trim() || /\bundefined\b|\bNaN\b/.test(text)) throw Error('时间起课快照不完整');
    cancelled(signal);
    return { status: 'ready', content: text, sourceNote: `${calendar.origin}（${calendar.basis}；${calendar.date} ${calendar.time} ${calendar.zone}；农历${calendar.month}月${calendar.day}日 ${calendar.hourBranch}时${extraBasis}）` };
  } catch (error) {
    return timepointMissing(error);
  }
}
