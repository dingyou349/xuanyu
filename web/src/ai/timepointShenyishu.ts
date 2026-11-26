import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import { automaticShenyishuSeason, isShenyishuSeason, parseShenyishuHour } from '../platform/shenyishuOptions';
import { placeFrom, validPlace } from '../renderers/liureng/liurenSource';

import type { CaseTechniqueOutcome as Outcome } from './caseTechniqueComputation';
const cancelled = (signal?: AbortSignal) => { if (signal?.aborted) throw Error('计算已取消'); };
const dateParts = (value: string) => /^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})$/.exec(value)?.slice(1).map(Number);
const timeParts = (value: string) => /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value)?.slice(1).map(part => Number(part || 0));
const sameParts = (a?: number[], b?: number[]) => !!a && !!b && a.length === b.length && a.every((value, i) => value === b[i]);

/** Use explicitly scoped Shenyishu mount options. A different case's calculation options belong to that case. */
export async function buildTimepointShenyishuContext(chart: any, signal?: AbortSignal): Promise<Outcome> {
  try {
    cancelled(signal);
    const place = chart?.params && placeFrom(chart.params);
    if (chart?.recordType !== 'case' || !place || !validPlace(place)) throw Error('缺少有效的起课时间、时区或地点');
    const settings = chart.settings?.shenyishu;
    const hourSource = settings?.hourSource === 'manual' ? 'manual' : 'auto';
    const seasonSource = settings?.seasonSource === 'manual' ? 'manual' : 'auto';
    const manualHour = hourSource === 'manual' ? parseShenyishuHour(settings.manualHour ?? 0) : null;
    if (hourSource === 'manual' && manualHour === null) throw Error('手动小时须为 0 至 23 的整数');
    const selectedSeason = settings?.manualSeason;
    const manualSeason = seasonSource === 'manual' ? (isShenyishuSeason(selectedSeason) ? selectedSeason : '夏') : null;
    const after23NewDay = Boolean(defaultAfter23NewDay());
    const lateZiHourUseNextDay = Boolean(defaultLateZiHourUseNextDay());
    const { calculateChartNative } = await import('../platform/tauriBridge');
    cancelled(signal);
    const response = await calculateChartNative<any>({ kind: 'shenyishu', name: '神易数同课', params: {
      date: place.date, time: place.time, zone: place.zone, latitude: place.latitude, longitude: place.longitude,
      gender: chart.params.gender === 'female' ? 'female' : 'male', options: {
        ...(manualHour !== null ? { hourSource, manualHour } : {}),
        ...(manualSeason !== null ? { seasonSource, manualSeason } : {}),
        after23NewDay, lateZiHourUseNextDay,
      },
    } });
    cancelled(signal);
    const pan = response?.result;
    const sourceDate = dateParts(place.date), sourceTime = timeParts(place.time);
    const hour = manualHour ?? sourceTime?.[0];
    const season = manualSeason ?? automaticShenyishuSeason(sourceDate?.[1]);
    const pillars = pan?.shenyishu?.pillars, total = pan?.shenyishu?.total, text = pan?.snapshot;
    if (!sameParts(sourceDate, dateParts(String(pan?.dateStr || ''))) || !sameParts(sourceTime, timeParts(String(pan?.timeStr || ''))) ||
        pan?.hour !== hour || pan?.hourSource !== hourSource || pan?.season !== season || pan?.seasonSource !== seasonSource ||
        !Array.isArray(pillars) || pillars.length !== 4 || pillars.some((pillar: any) => !/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(pillar?.ganzhi || '')) ||
        typeof total !== 'number' || !Number.isFinite(total) || typeof text !== 'string' ||
        !['[起盘]', '[干支与五行]', '[神卦]', '[吉凶]', `总数：${total}`, pan.dateStr, pan.timeStr].every(part => text.includes(part)) ||
        /\bundefined\b|\bNaN\b/.test(text)) throw Error('神易数结果不完整或与当前时刻不一致');
    const origin = chart?.aiSource?.namespace === 'quick' ? '即时起课' : '按事盘时间补算';
    const castNote = manualHour === null && manualSeason === null ? '自动小时与季令' :
      `${manualHour === null ? '自动小时' : `手动小时 ${manualHour} 时`}、${manualSeason === null ? '自动季令' : `手动季令 ${manualSeason}`}`;
    return { status: 'ready', content: text, sourceNote: `${origin}（${castNote}；${after23NewDay ? '23' : '24'} 时换日、晚子时${lateZiHourUseNextDay ? '次日' : '当日'}干）` };
  } catch (error) {
    return { status: 'missing', content: `未提供：${error instanceof Error ? error.message : String(error)}` };
  }
}
