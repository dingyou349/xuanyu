import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import { placeFrom, validPlace } from '../renderers/liureng/liurenSource';
import { huangjiDisplayNote } from './huangjiMountSnapshot';

import type { CaseTechniqueOutcome as Outcome } from './caseTechniqueComputation';
const cancelled = (signal?: AbortSignal) => { if (signal?.aborted) throw Error('计算已取消'); };
const dateParts = (value: string) => /^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})$/.exec(value)?.slice(1).map(Number);
const timeParts = (value: string) => /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value)?.slice(1).map(part => Number(part || 0));
const same = (a?: number[], b?: number[]) => !!a && !!b && a.length === b.length && a.every((part, i) => part === b[i]);
const requiredRows: Record<string, string[]> = {
  '起盘': ['起卦时间', '农历', '节气', '旺', '相', '年柱', '月柱', '日柱', '时柱', '分柱'],
  '元会运世': ['会', '运', '世'],
  '天道卦': ['正卦', '运卦', '世卦', '旬卦'],
  '人事卦': ['年卦', '月卦', '日卦', '时卦', '分卦'],
  '历史年表': ['年代'],
};

/** Reference event defaults: event year, 皇极经世书 first section, no 心易 overlay. */
export async function buildTimepointHuangji(chart: any, signal?: AbortSignal): Promise<Outcome> {
  try {
    cancelled(signal);
    const place = chart?.params && placeFrom(chart.params);
    if (chart?.recordType !== 'case' || !place || !validPlace(place)) throw Error('缺少有效的起课时间、时区或地点');
    const after23NewDay = Boolean(defaultAfter23NewDay());
    const lateZiHourUseNextDay = Boolean(defaultLateZiHourUseNextDay());
    const year = dateParts(place.date)?.[0];
    if (!Number.isInteger(year)) throw Error('起课年份无效');
    const [{ calculateChartNative }, { buildHuangJiSnapshotText }] = await Promise.all([
      import('../platform/tauriBridge'), import('./original/eastern/huangjiSnapshot'),
    ]);
    cancelled(signal);
    const response = await calculateChartNative<any>({ kind: 'wangji', name: '皇极经世同课', params: {
      date: place.date, time: place.time, zone: place.zone, latitude: place.latitude, longitude: place.longitude,
      gender: chart.params.gender === 'female' ? 'female' : 'male',
      options: { historyYear: year, classicKey: 'huangji_jingshi_shu', after23NewDay, lateZiHourUseNextDay },
    } });
    cancelled(signal);
    const pan = response?.result, classics = pan?.classics;
    const sectionIsValid = (title: string, labels: string[]) => {
      const section = pan?.sections?.find((item: any) => item?.title === title);
      return Array.isArray(section?.rows) && labels.every(label => section.rows.some((row: any) =>
        row?.label === label && typeof row.value === 'string' && row.value.trim() && row.value !== '—'));
    };
    if (!same(dateParts(place.date), dateParts(String(pan?.dateStr || ''))) || !same(timeParts(place.time), timeParts(String(pan?.timeStr || ''))) ||
        pan?.historyYear !== year || !Array.isArray(pan?.sections) ||
        !Object.entries(requiredRows).every(([title, labels]) => sectionIsValid(title, labels)) ||
        classics?.selectedKey !== 'huangji_jingshi_shu' || !Array.isArray(classics?.sections) || !classics.sections.length ||
        !classics.sections.every((section: any) => typeof section?.title === 'string' && section.title.trim()) ||
        typeof classics.sections[0]?.content !== 'string' || !classics.sections[0].content.trim() ||
        !Array.isArray(classics?.meta) || !classics.meta.some((entry: any) => entry?.key === classics.selectedKey && entry.title))
      throw Error('皇极经世结果不完整或与当前起课不一致');
    let note: string;
    try { note = huangjiDisplayNote(place, pan); }
    catch { throw Error('盘内起卦时间与所选时间不一致，暂不提供皇极经世结果'); }
    // The backend also computes 心易 for the page, but the reference's default
    // AI timepoint path explicitly builds the base pan without that overlay.
    const text = buildHuangJiSnapshotText(pan, null, { classicSectionIndex: 0 });
    if (!text?.trim() || !text.includes('[经典原文]') || /\bundefined\b|\bNaN\b/.test(text)) throw Error('皇极经世快照不完整');
    const origin = chart?.aiSource?.namespace === 'quick' ? '即时起课' : '按事盘时间补算';
    return { status: 'ready', content: text, sourceNote: `${origin}（以事盘时间起盘；默认皇极经世书；${after23NewDay ? '23' : '24'} 时换日、晚子时${lateZiHourUseNextDay ? '次日' : '当日'}干）${note ? `\n${note.trim()}` : ''}` };
  } catch (error) { return { status: 'missing', content: `未提供：${error instanceof Error ? error.message : String(error)}` }; }
}
