import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import { placeFrom, validPlace } from '../renderers/liureng/liurenSource';

import type { CaseTechniqueOutcome as Outcome } from './caseTechniqueComputation';
const cancelled = (signal?: AbortSignal) => { if (signal?.aborted) throw Error('计算已取消'); };
const dateParts = (value: string) => /^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})$/.exec(value)?.slice(1).map(Number);
const timeParts = (value: string) => /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value)?.slice(1).map(part => Number(part || 0));
const same = (a?: number[], b?: number[]) => !!a && !!b && a.length === b.length && a.every((n, i) => n === b[i]);
const labels = ['兆', '木乡', '火乡', '土乡', '金乡', '水乡'];

/** Default reference event mode: deterministic ganzhi with no reported number. */
export async function buildTimepointWuzhao(chart: any, signal?: AbortSignal): Promise<Outcome> {
  try {
    cancelled(signal);
    const place = chart?.params && placeFrom(chart.params);
    if (chart?.recordType !== 'case' || !place || !validPlace(place)) throw Error('缺少有效的起课时间、时区或地点');
    const after23NewDay = Boolean(defaultAfter23NewDay());
    const lateZiHourUseNextDay = Boolean(defaultLateZiHourUseNextDay());
    const { calculateChartNative } = await import('../platform/tauriBridge');
    cancelled(signal);
    const response = await calculateChartNative<any>({ kind: 'wuzhao', name: '五兆同课', params: {
      date: place.date, time: place.time, zone: place.zone, latitude: place.latitude, longitude: place.longitude,
      gender: chart.params.gender === 'female' ? 'female' : 'male', options: { number: 0, after23NewDay, lateZiHourUseNextDay },
    } });
    cancelled(signal);
    const pan = response?.result, positions = pan?.positions, gz = pan?.ganzhi, text = pan?.snapshot;
    const ganzhi = /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/;
    if (!same(dateParts(place.date), dateParts(String(pan?.dateStr || ''))) || !same(timeParts(place.time), timeParts(String(pan?.timeStr || ''))) ||
        pan?.mode !== 'ganzhi' || pan?.number !== 0 || !['year', 'month', 'day', 'hour', 'minute'].every(key => ganzhi.test(gz?.[key] || '')) ||
        typeof text !== 'string' || !['[起盘]', '[揲筮]', '[断辞]', '起盘方式：干支起盘', '报数：0', pan.dateStr, pan.timeStr].every(part => text.includes(part)) ||
        /\bundefined\b|\bNaN\b/.test(text) || !Array.isArray(positions) || positions.length !== labels.length ||
        positions.some((position: any, index: number) => {
          if (position?.label !== labels[index] || !Number.isInteger(position.number) || position.number < 1 || position.number > 5 || !['金', '木', '水', '火', '土'].includes(position.element)) return true;
          const section = text.split(`[${labels[index]}]`)[1]?.split('\n\n')[0];
          return !section?.includes(`数字：${position.number}`) || !section.includes(`五行：${position.element}`);
        })) throw Error('五兆结果不完整或与当前起课不一致');
    const origin = chart?.aiSource?.namespace === 'quick' ? '即时起课' : '按事盘时间补算';
    return { status: 'ready', content: text, sourceNote: `${origin}（干支起例、不报数；${after23NewDay ? '23' : '24'} 时换日、晚子时${lateZiHourUseNextDay ? '次日干' : '随日柱'}）` };
  } catch (error) { return { status: 'missing', content: `未提供：${error instanceof Error ? error.message : String(error)}` }; }
}
