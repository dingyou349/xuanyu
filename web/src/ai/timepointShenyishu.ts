import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import { automaticShenyishuSeason, isShenyishuSeason, parseShenyishuHour } from '../platform/shenyishuOptions';
import { assertTimepointActive as cancelled, requireTimepointPlace, sameNumberParts as sameParts, timepointDateParts as dateParts, timepointMissing, timepointOrigin, timepointTimeParts as timeParts, type CaseTechniqueOutcome as Outcome } from './caseTechniqueComputation';

type DataRecord = Record<string, unknown>;
const asRec = (value: unknown): DataRecord => value && typeof value === 'object' && !Array.isArray(value) ? (value as DataRecord) : {};

/** Use explicitly scoped Shenyishu mount options. A different case's calculation options belong to that case. */
export async function buildTimepointShenyishuContext(chart: unknown, signal?: AbortSignal): Promise<Outcome> {
  try {
    const chartRec = asRec(chart);
    const chartParams = asRec(chartRec.params);
    const place = requireTimepointPlace(chartRec, signal);
    const settings = asRec(asRec(chartRec.settings).shenyishu);
    const hourSource = settings.hourSource === 'manual' ? 'manual' : 'auto';
    const seasonSource = settings.seasonSource === 'manual' ? 'manual' : 'auto';
    const manualHour = hourSource === 'manual' ? parseShenyishuHour(settings.manualHour ?? 0) : null;
    if (hourSource === 'manual' && manualHour === null) throw Error('手动小时须为 0 至 23 的整数');
    const selectedSeason = settings.manualSeason;
    const manualSeason = seasonSource === 'manual' ? (isShenyishuSeason(selectedSeason) ? selectedSeason : '夏') : null;
    const after23NewDay = Boolean(defaultAfter23NewDay());
    const lateZiHourUseNextDay = Boolean(defaultLateZiHourUseNextDay());
    const { calculateChartNative } = await import('../platform/tauriBridge');
    cancelled(signal);
    const response = await calculateChartNative<DataRecord>({ kind: 'shenyishu', name: '神易数同课', params: {
      date: place.date, time: place.time, zone: place.zone, latitude: place.latitude, longitude: place.longitude,
      gender: chartParams.gender === 'female' ? 'female' : 'male', options: {
        ...(manualHour !== null ? { hourSource, manualHour } : {}),
        ...(manualSeason !== null ? { seasonSource, manualSeason } : {}),
        after23NewDay, lateZiHourUseNextDay,
      },
    } });
    cancelled(signal);
    const pan = asRec(response?.result);
    const sourceDate = dateParts(place.date), sourceTime = timeParts(place.time);
    const hour = manualHour ?? sourceTime?.[0];
    const season = manualSeason ?? automaticShenyishuSeason(sourceDate?.[1]);
    const shenyishu = asRec(pan.shenyishu);
    const pillars = shenyishu.pillars, total = shenyishu.total, text = pan.snapshot;
    if (!sameParts(sourceDate, dateParts(String(pan.dateStr || ''))) || !sameParts(sourceTime, timeParts(String(pan.timeStr || ''))) ||
        pan.hour !== hour || pan.hourSource !== hourSource || pan.season !== season || pan.seasonSource !== seasonSource ||
        !Array.isArray(pillars) || pillars.length !== 4 || pillars.some((pillar: unknown) => !/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(String(asRec(pillar).ganzhi || ''))) ||
        typeof total !== 'number' || !Number.isFinite(total) || typeof text !== 'string' ||
        !['[起盘]', '[干支与五行]', '[神卦]', '[吉凶]', `总数：${total}`, String(pan.dateStr || ''), String(pan.timeStr || '')].every(part => text.includes(part)) ||
        /\bundefined\b|\bNaN\b/.test(text)) throw Error('神易数结果不完整或与当前时刻不一致');
    const castNote = manualHour === null && manualSeason === null ? '自动小时与季令' :
      `${manualHour === null ? '自动小时' : `手动小时 ${manualHour} 时`}、${manualSeason === null ? '自动季令' : `手动季令 ${manualSeason}`}`;
    return { status: 'ready', content: text, sourceNote: `${timepointOrigin(chartRec)}（${castNote}；${after23NewDay ? '23' : '24'} 时换日、晚子时${lateZiHourUseNextDay ? '次日' : '当日'}干）` };
  } catch (error) {
    return timepointMissing(error);
  }
}
