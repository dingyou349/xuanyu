import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import { assertTimepointActive as cancelled, requireTimepointPlace, sameNumberParts as same, timepointDateParts as dateParts, timepointMissing, timepointOrigin, timepointTimeParts as timeParts, type CaseTechniqueOutcome as Outcome } from './caseTechniqueComputation';

const labels = ['兆', '木乡', '火乡', '土乡', '金乡', '水乡'];

type DataRecord = Record<string, unknown>;
const asRec = (value: unknown): DataRecord => value && typeof value === 'object' && !Array.isArray(value) ? (value as DataRecord) : {};

/** Default reference event mode: deterministic ganzhi with no reported number. */
export async function buildTimepointWuzhao(chart: unknown, signal?: AbortSignal): Promise<Outcome> {
  try {
    const chartRec = asRec(chart);
    const chartParams = asRec(chartRec.params);
    const place = requireTimepointPlace(chartRec, signal);
    const after23NewDay = Boolean(defaultAfter23NewDay());
    const lateZiHourUseNextDay = Boolean(defaultLateZiHourUseNextDay());
    const { calculateChartNative } = await import('../platform/tauriBridge');
    cancelled(signal);
    const response = await calculateChartNative<DataRecord>({ kind: 'wuzhao', name: '五兆同课', params: {
      date: place.date, time: place.time, zone: place.zone, latitude: place.latitude, longitude: place.longitude,
      gender: chartParams.gender === 'female' ? 'female' : 'male', options: { number: 0, after23NewDay, lateZiHourUseNextDay },
    } });
    cancelled(signal);
    const pan = asRec(response?.result), positions = pan.positions, gz = asRec(pan.ganzhi), text = pan.snapshot;
    const ganzhi = /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/;
    if (!same(dateParts(place.date), dateParts(String(pan.dateStr || ''))) || !same(timeParts(place.time), timeParts(String(pan.timeStr || ''))) ||
        pan.mode !== 'ganzhi' || pan.number !== 0 || !['year', 'month', 'day', 'hour', 'minute'].every(key => ganzhi.test(String(gz[key] || ''))) ||
        typeof text !== 'string' || !['[起盘]', '[揲筮]', '[断辞]', '起盘方式：干支起盘', '报数：0', String(pan.dateStr || ''), String(pan.timeStr || '')].every(part => text.includes(part)) ||
        /\bundefined\b|\bNaN\b/.test(text) || !Array.isArray(positions) || positions.length !== labels.length ||
        positions.some((rawPosition: unknown, index: number) => {
          const position = asRec(rawPosition);
          if (position.label !== labels[index] || typeof position.number !== 'number' || !Number.isInteger(position.number) || position.number < 1 || position.number > 5 || !['金', '木', '水', '火', '土'].includes(String(position.element || ''))) return true;
          const section = text.split(`[${labels[index]}]`)[1]?.split('\n\n')[0];
          return !section?.includes(`数字：${position.number}`) || !section.includes(`五行：${position.element}`);
        })) throw Error('五兆结果不完整或与当前起课不一致');
    return { status: 'ready', content: text, sourceNote: `${timepointOrigin(chartRec)}（干支起例、不报数；${after23NewDay ? '23' : '24'} 时换日、晚子时${lateZiHourUseNextDay ? '次日干' : '随日柱'}）` };
  } catch (error) { return timepointMissing(error); }
}
