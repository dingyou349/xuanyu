import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import { huangjiDisplayNote } from './huangjiMountSnapshot';
import { assertTimepointActive as cancelled, requireTimepointPlace, sameNumberParts as same, timepointDateParts as dateParts, timepointMissing, timepointOrigin, timepointTimeParts as timeParts, type CaseTechniqueOutcome as Outcome } from './caseTechniqueComputation';

const requiredRows: Record<string, string[]> = {
  '起盘': ['起卦时间', '农历', '节气', '旺', '相', '年柱', '月柱', '日柱', '时柱', '分柱'],
  '元会运世': ['会', '运', '世'],
  '天道卦': ['正卦', '运卦', '世卦', '旬卦'],
  '人事卦': ['年卦', '月卦', '日卦', '时卦', '分卦'],
  '历史年表': ['年代'],
};

type DataRecord = Record<string, unknown>;
const asRec = (value: unknown): DataRecord => value && typeof value === 'object' && !Array.isArray(value) ? (value as DataRecord) : {};

/** Reference event defaults: event year, 皇极经世书 first section, no 心易 overlay. */
export async function buildTimepointHuangji(chart: unknown, signal?: AbortSignal): Promise<Outcome> {
  try {
    const chartRec = asRec(chart);
    const params = asRec(chartRec.params);
    const place = requireTimepointPlace(chartRec, signal);
    const after23NewDay = Boolean(defaultAfter23NewDay());
    const lateZiHourUseNextDay = Boolean(defaultLateZiHourUseNextDay());
    const year = dateParts(place.date)?.[0];
    if (!Number.isInteger(year)) throw Error('起课年份无效');
    const [{ calculateChartNative }, { buildHuangJiSnapshotText }] = await Promise.all([
      import('../platform/tauriBridge'), import('./original/eastern/huangjiSnapshot'),
    ]);
    cancelled(signal);
    const response = await calculateChartNative<DataRecord>({ kind: 'wangji', name: '皇极经世同课', params: {
      date: place.date, time: place.time, zone: place.zone, latitude: place.latitude, longitude: place.longitude,
      gender: params.gender === 'female' ? 'female' : 'male',
      options: { historyYear: year, classicKey: 'huangji_jingshi_shu', after23NewDay, lateZiHourUseNextDay },
    } });
    cancelled(signal);
    const pan = asRec(response?.result), classics = asRec(pan.classics);
    const panSections = Array.isArray(pan.sections) ? pan.sections : [];
    const sectionIsValid = (title: string, labels: string[]) => {
      const section = panSections.map(asRec).find((item) => item.title === title);
      const rows = section && Array.isArray(section.rows) ? section.rows.map(asRec) : [];
      return rows.length > 0 && labels.every(label => rows.some((row) =>
        row.label === label && typeof row.value === 'string' && row.value.trim() && row.value !== '—'));
    };
    const classicSections = Array.isArray(classics.sections) ? classics.sections.map(asRec) : [];
    const classicMeta = Array.isArray(classics.meta) ? classics.meta.map(asRec) : [];
    if (!same(dateParts(place.date), dateParts(String(pan.dateStr || ''))) || !same(timeParts(place.time), timeParts(String(pan.timeStr || ''))) ||
        pan.historyYear !== year || !Array.isArray(pan.sections) ||
        !Object.entries(requiredRows).every(([title, labels]) => sectionIsValid(title, labels)) ||
        classics.selectedKey !== 'huangji_jingshi_shu' || !classicSections.length ||
        !classicSections.every((section) => typeof section.title === 'string' && section.title.trim()) ||
        typeof classicSections[0]?.content !== 'string' || !classicSections[0].content.trim() ||
        !classicMeta.some((entry) => entry.key === classics.selectedKey && entry.title))
      throw Error('皇极经世结果不完整或与当前起课不一致');
    let note: string;
    try { note = huangjiDisplayNote(place, pan); }
    catch { throw Error('盘内起卦时间与所选时间不一致，暂不提供皇极经世结果'); }
    // The backend also computes 心易 for the page, but the reference's default
    // AI timepoint path explicitly builds the base pan without that overlay.
    const text = buildHuangJiSnapshotText(pan, null, { classicSectionIndex: 0 });
    if (!text?.trim() || !text.includes('[经典原文]') || /\bundefined\b|\bNaN\b/.test(text)) throw Error('皇极经世快照不完整');
    return { status: 'ready', content: text, sourceNote: `${timepointOrigin(chartRec)}（以事盘时间起盘；默认皇极经世书；${after23NewDay ? '23' : '24'} 时换日、晚子时${lateZiHourUseNextDay ? '次日' : '当日'}干）${note ? `\n${note.trim()}` : ''}` };
  } catch (error) { return timepointMissing(error); }
}
