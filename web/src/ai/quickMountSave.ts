import { cloneJson, validateCalculation } from '../archive/types';
import { calculateChartNative } from '../platform/tauriBridge';
import type { Chart } from '../types';
import { calculateLiurengCase } from './savedLiurengContext';

/** Calculate a real result before the temporary source can enter the archive. */
export async function prepareQuickMountSave(source: Chart): Promise<Chart> {
  const frozen = cloneJson(source) as Chart & { aiSource?: { namespace?: string } };
  if (frozen.aiSource?.namespace !== 'quick') throw Error('只能保存当前即时来源');
  let prepared: Chart;
  if (frozen.recordType !== 'case' && frozen.kind === 'astrology') {
    const result = await calculateChartNative<Chart>({ kind: 'astrology', name: frozen.name, params: frozen.params, fullAstrology: true });
    const innerChart = (result?.result as { chart?: { objects?: unknown[] } } | undefined)?.chart;
    if (!Array.isArray(innerChart?.objects) || !innerChart.objects.length) throw Error('占星计算未返回真实星体，未保存');
    prepared = { kind: 'astrology', name: frozen.name, params: result.params, result: result.result,
      coreVersion: result.coreVersion, calculatedAt: result.calculatedAt, recordType: 'chart' };
  } else if (frozen.recordType === 'case' && frozen.kind === 'liureng-gods') {
    const { calendar } = await calculateLiurengCase(frozen);
    prepared = { kind: frozen.kind, name: frozen.name, params: frozen.params, result: calendar.result,
      coreVersion: String(calendar.coreVersion ?? calendar.engineVersion ?? ''), calculatedAt: String(calendar.calculatedAt ?? ''), recordType: 'case' };
  } else throw Error('这种即时来源暂不支持保存');
  validateCalculation(prepared);
  return prepared;
}
