import type { Chart } from '../../types';
import type { TechniqueSnapshotRecord } from '../../ai/techniqueSnapshots';
import { canonicalSourceValue, sourceSignature } from '../../ai/sourceIdentity';
import { filterTechniqueContent } from '../../ai/techniqueContentSettings';
import { buildSavedTaiyiContext, hasCompleteTaiyiPalaces, taiyiCaseCalculationKey } from '../../ai/savedTaiyiContext';
import { cloneJson } from '../../archive/types';

export function taiyiCaseSourceKey(chart: any): string {
  return canonicalSourceValue([sourceSignature(chart), chart?.id, chart?.name, chart?.calculatedAt, chart?.result]);
}

/** Freeze the selected display pan, including its applied school and clock convention. */
export function freezeTaiyiCase(chart: any, params: any, pan: any, source: string, school: Record<string, string>): Chart | null {
  if (chart?.kind !== 'taiyi' || !hasCompleteTaiyiPalaces(pan)) return null;
  const frozen = { ...chart, recordType: 'case', params, result: pan,
    settings: { ...chart.settings, schema: 'taiyi-case-v1', module: 'taiyi', source, school,
      calculationKey: taiyiCaseCalculationKey(params, source, school) } };
  const context = buildSavedTaiyiContext(frozen);
  if (context.status !== 'ready') return null;
  frozen.settings.aiSnapshot = context.content;
  return cloneJson(frozen) as Chart;
}

export function taiyiSnapshotMeta(chart: any, frozen: Chart | null): Record<string, unknown> {
  return { sourceSignature: sourceSignature(chart), taiyiSourceKey: taiyiCaseSourceKey(chart),
    ...(frozen ? { taiyiCase: frozen } : {}) };
}

export function taiyiCaseForArchive(chart: Chart, snapshot: TechniqueSnapshotRecord | null): Chart {
  const frozen: any = snapshot?.meta?.taiyiCase;
  if (snapshot?.module !== 'taiyi' || snapshot.invalidated || snapshot.meta?.sourceSignature !== sourceSignature(chart) ||
      snapshot.meta?.taiyiSourceKey !== taiyiCaseSourceKey(chart) || !frozen)
    throw new Error('当前太乙尚未取得完整盘面，请等待计算完成后保存。');
  const context = buildSavedTaiyiContext(frozen);
  if (context.status !== 'ready' || filterTechniqueContent('taiyi', context.content) !== snapshot.content)
    throw new Error('当前太乙盘面与保存口径不一致，请重新起盘后保存。');
  return cloneJson(frozen);
}
