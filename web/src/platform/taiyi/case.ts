import type { Chart } from '../../types';
import type { TechniqueSnapshotRecord } from '../../ai/techniqueSnapshots';
import { canonicalSourceValue, sourceSignature } from '../../ai/sourceIdentity';
import { filterTechniqueContent } from '../../ai/techniqueContentSettings';
import { buildSavedTaiyiContext, hasCompleteTaiyiPalaces, taiyiCaseCalculationKey } from '../../ai/savedTaiyiContext';
import { cloneJson } from '../../types/archiveTypes';
import { taiyiCaseSourceKey } from '../caseSourceKeys';

export { taiyiCaseSourceKey };

interface TaiyiChartLike {
  kind?: unknown;
  id?: unknown;
  name?: unknown;
  calculatedAt?: unknown;
  result?: unknown;
  settings?: Record<string, unknown>;
  [key: string]: unknown;
}

const isRec = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Freeze the selected display pan, including its applied school and clock convention. */
export function freezeTaiyiCase(
  chart: unknown,
  params: unknown,
  pan: unknown,
  source: string,
  school: Record<string, string>,
): Chart | null {
  if (!isRec(chart) || chart.kind !== 'taiyi' || !hasCompleteTaiyiPalaces(pan)) return null;
  const chartRec = chart as TaiyiChartLike;
  const existingSettings = isRec(chartRec.settings) ? chartRec.settings : {};
  const frozenSettings: Record<string, unknown> = {
    ...existingSettings,
    schema: 'taiyi-case-v1',
    module: 'taiyi',
    source,
    school,
    calculationKey: taiyiCaseCalculationKey(params, source, school),
  };
  const frozen = { ...chartRec, recordType: 'case', params, result: pan, settings: frozenSettings };
  const context = buildSavedTaiyiContext(frozen);
  if (context.status !== 'ready') return null;
  frozenSettings.aiSnapshot = context.content;
  return cloneJson(frozen) as Chart;
}

export function taiyiSnapshotMeta(chart: unknown, frozen: Chart | null): Record<string, unknown> {
  const chartIdentity = isRec(chart) ? (chart as TaiyiChartLike) : null;
  return {
    sourceSignature: sourceSignature(chart),
    taiyiSourceKey: taiyiCaseSourceKey(chartIdentity),
    ...(frozen ? { taiyiCase: frozen } : {}),
  };
}

export function taiyiCaseForArchive(chart: Chart, snapshot: TechniqueSnapshotRecord | null): Chart {
  const frozen = snapshot?.meta?.taiyiCase;
  if (snapshot?.module !== 'taiyi' || snapshot.invalidated || snapshot.meta?.sourceSignature !== sourceSignature(chart) ||
      snapshot.meta?.taiyiSourceKey !== taiyiCaseSourceKey(chart) || !isRec(frozen))
    throw new Error('当前太乙尚未取得完整盘面，请等待计算完成后保存。');
  const context = buildSavedTaiyiContext(frozen);
  if (context.status !== 'ready' || filterTechniqueContent('taiyi', context.content) !== snapshot.content)
    throw new Error('当前太乙盘面与保存口径不一致，请重新起盘后保存。');
  return cloneJson(frozen as unknown as Chart);
}
