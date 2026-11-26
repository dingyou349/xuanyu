import type { Chart } from '../../types';
import type { TechniqueSnapshotRecord } from '../../ai/techniqueSnapshots';
import { canonicalSourceValue, sourceSignature } from '../../ai/sourceIdentity';
import { liuyaoCoordinate } from '../coordinateDegrees';

export function guiceWorkspaceSourceKey(chart: Chart): string {
  return canonicalSourceValue([sourceSignature(chart), chart.id, chart.calculatedAt, chart.result]);
}

/** Reference-format time context from the same calendar result as the pan. */
export function guiceSnapshotTimeLines(moment: Record<string, any>, course: Record<string, any>): string[] {
  if (!moment || typeof moment.date !== 'string' || !moment.date) return [];
  const clock = typeof moment.time === 'string' && /^\d{2}:\d{2}$/.test(moment.time) ? `${moment.time}:00` : moment.time;
  const lines = [`起卦时间:${moment.date}${clock ? ` ${clock}` : ''}${moment.zone ? `(${moment.zone})` : ''}`];
  if (Number.isInteger(course?.lunarMonth) && course.lunarMonth > 0 && Number.isInteger(course?.lunarDay) && course.lunarDay > 0 && typeof course.leap === 'boolean') {
    lines.push(`农历:${course.lunarYear ? `${course.lunarYear}年` : ''}${course.leap ? '闰' : ''}${course.lunarMonth}月${course.lunarDay}日`);
  }
  if (Array.isArray(course?.pillars) && course.pillars.length === 4 && course.pillars.every((value: unknown) => typeof value === 'string' && /^.{2}$/u.test(value))) {
    lines.push(`四柱:${course.pillars.map((value: string, i: number) => `${value}${['年', '月', '日', '时'][i]}`).join(' ')}`);
  }
  return lines;
}

export function readGuiceWorkspace(chart: any): Record<string, any> | null {
  const value = chart?.result?.guiceWorkspace;
  if (chart?.kind !== 'guice' || chart.result?.schema !== 'guice-case-v1' || !value ||
    !value.settings || !value.inputs || !value.course || !value.qi || !value.pan?.yan || !value.pan?.bian || !value.pan?.duan || !value.pan?.ying ||
    typeof value.snapshotText !== 'string' || !value.snapshotText.trim() || value.snapshotText.length > 512_000 ||
    ['up', 'lo', 'dongYao', 'fa'].some(key => value.qi[key] === undefined || value.qi[key] !== value.pan.gua?.[key])) return null;
  const moment = value.moment, params = chart.params;
  if (!moment || params.date !== moment.date || params.time !== moment.time || params.zone !== moment.zone ||
    canonicalSourceValue(params.options) !== canonicalSourceValue(value.settings)) return null;
  for (const axis of ['latitude', 'longitude'] as const) {
    const alias = axis === 'latitude' ? 'lat' : 'lon';
    const a = liuyaoCoordinate(params[axis] ?? params[alias], axis), b = liuyaoCoordinate(moment[axis] ?? moment[alias], axis);
    if (a === undefined || b === undefined || Math.abs(a - b) > 1e-8) return null;
  }
  if (value.snapshotTimeLines !== undefined && (value.course.momentKey !== canonicalSourceValue(moment) || !Array.isArray(value.snapshotTimeLines) ||
    canonicalSourceValue(value.snapshotTimeLines) !== canonicalSourceValue(guiceSnapshotTimeLines(moment, value.course)))) return null;
  return value;
}

/** Archive only the complete reading that belongs to this exact workspace. */
export function guiceCaseForArchive(chart: Chart, record: TechniqueSnapshotRecord | null): Chart {
  if (!record || record.module !== 'guice' || record.invalidated || record.meta?.sourceSignature !== sourceSignature(chart) ||
    record.meta?.guiceSourceKey !== guiceWorkspaceSourceKey(chart)) throw Error('当前轨策尚未成盘，请等待完整演算后保存。');
  const workspace = record.meta.guiceWorkspace as Record<string, any> | undefined;
  const saved = { ...chart, recordType: 'case', settings: { schema: 'guice-case-v1', module: 'guice' },
    params: { ...chart.params, ...workspace?.moment, options: workspace?.settings },
    result: { schema: 'guice-case-v1', guiceWorkspace: workspace } } as Chart;
  if (!readGuiceWorkspace(saved) || workspace?.snapshotText?.trim() !== record.content) throw Error('轨策正文与当前盘面不一致，请重新演算。');
  return JSON.parse(JSON.stringify(saved));
}
