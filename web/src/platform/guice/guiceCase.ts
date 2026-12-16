import type { Chart } from '../../types';
import type { TechniqueSnapshotRecord } from '../../ai/techniqueSnapshots';
import { canonicalSourceValue, sourceSignature } from '../../ai/sourceIdentity';
import { parseCoordinateDegrees } from '../coordinateDegrees';
import { guiceWorkspaceSourceKey } from '../caseSourceKeys';

export { guiceWorkspaceSourceKey };

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as UnknownRecord) : null;
}

export interface GuiceWorkspaceRecord {
  moment: { date: string; time: string; zone: string; latitude?: number; longitude?: number; cityName?: string; [key: string]: unknown };
  settings: UnknownRecord;
  inputs: UnknownRecord;
  course: UnknownRecord;
  qi: UnknownRecord;
  pan: UnknownRecord;
  snapshotText: string;
  snapshotTimeLines?: string[];
  [key: string]: unknown;
}

/** Reference-format time context from the same calendar result as the pan. */
export function guiceSnapshotTimeLines(momentInput: object | null | undefined, courseInput: object | null | undefined): string[] {
  const moment = asRecord(momentInput);
  const course = asRecord(courseInput);
  if (!moment || typeof moment.date !== 'string' || !moment.date) return [];
  const clock = typeof moment.time === 'string' && /^\d{2}:\d{2}$/.test(moment.time)
    ? `${moment.time}:00`
    : typeof moment.time === 'string' ? moment.time : '';
  const zone = typeof moment.zone === 'string' ? moment.zone : '';
  const lines = [`起卦时间:${moment.date}${clock ? ` ${clock}` : ''}${zone ? `(${zone})` : ''}`];
  const lunarMonth = typeof course?.lunarMonth === 'number' ? course.lunarMonth : NaN;
  const lunarDay = typeof course?.lunarDay === 'number' ? course.lunarDay : NaN;
  if (Number.isInteger(lunarMonth) && lunarMonth > 0 && Number.isInteger(lunarDay) && lunarDay > 0 && typeof course?.leap === 'boolean') {
    lines.push(`农历:${course.lunarYear ? `${String(course.lunarYear)}年` : ''}${course.leap ? '闰' : ''}${lunarMonth}月${lunarDay}日`);
  }
  if (Array.isArray(course?.pillars) && course.pillars.length === 4 && course.pillars.every((value: unknown) => typeof value === 'string' && /^.{2}$/u.test(value))) {
    lines.push(`四柱:${(course.pillars as string[]).map((value, i) => `${value}${['年', '月', '日', '时'][i]}`).join(' ')}`);
  }
  return lines;
}

export function readGuiceWorkspace<T = GuiceWorkspaceRecord>(chart: unknown): T | null {
  const c = asRecord(chart);
  const result = asRecord(c?.result);
  const value = asRecord(result?.guiceWorkspace);
  const qi = asRecord(value?.qi);
  const pan = asRecord(value?.pan);
  const panGua = asRecord(pan?.gua);
  const course = asRecord(value?.course);
  if (
    c?.kind !== 'guice' || result?.schema !== 'guice-case-v1' || !value || !qi || !pan || !course
    || !value.settings || !value.inputs || !pan.yan || !pan.bian || !pan.duan || !pan.ying
    || typeof value.snapshotText !== 'string' || !value.snapshotText.trim() || value.snapshotText.length > 512_000
    || ['up', 'lo', 'dongYao', 'fa'].some((key) => qi[key] === undefined || qi[key] !== panGua?.[key])
  ) return null;
  const moment = asRecord(value.moment);
  const params = asRecord(c.params);
  if (
    !moment || !params
    || params.date !== moment.date || params.time !== moment.time || params.zone !== moment.zone
    || canonicalSourceValue(params.options) !== canonicalSourceValue(value.settings)
  ) return null;
  for (const axis of ['latitude', 'longitude'] as const) {
    const alias = axis === 'latitude' ? 'lat' : 'lon';
    const a = parseCoordinateDegrees(params[axis] ?? params[alias], axis);
    const b = parseCoordinateDegrees(moment[axis] ?? moment[alias], axis);
    if (a === undefined || b === undefined || Math.abs(a - b) > 1e-8) return null;
  }
  if (
    value.snapshotTimeLines !== undefined
    && (
      course.momentKey !== canonicalSourceValue(moment)
      || !Array.isArray(value.snapshotTimeLines)
      || canonicalSourceValue(value.snapshotTimeLines) !== canonicalSourceValue(guiceSnapshotTimeLines(moment, course))
    )
  ) return null;
  return value as unknown as T;
}

/** Archive only the complete reading that belongs to this exact workspace. */
export function guiceCaseForArchive(chart: Chart, record: TechniqueSnapshotRecord | null): Chart {
  if (
    !record || record.module !== 'guice' || record.invalidated
    || record.meta?.sourceSignature !== sourceSignature(chart)
    || record.meta?.guiceSourceKey !== guiceWorkspaceSourceKey(chart)
  ) {
    throw Error('当前轨策尚未成盘，请等待完整演算后保存。');
  }
  const workspace = asRecord(record.meta.guiceWorkspace);
  const moment = asRecord(workspace?.moment) ?? {};
  const saved = {
    ...chart,
    recordType: 'case',
    settings: { schema: 'guice-case-v1', module: 'guice' },
    params: { ...chart.params, ...moment, options: workspace?.settings },
    result: { schema: 'guice-case-v1', guiceWorkspace: workspace },
  } as Chart;
  const snapshotText = typeof workspace?.snapshotText === 'string' ? workspace.snapshotText.trim() : '';
  if (!readGuiceWorkspace(saved) || snapshotText !== record.content) {
    throw Error('轨策正文与当前盘面不一致，请重新演算。');
  }
  return JSON.parse(JSON.stringify(saved));
}
