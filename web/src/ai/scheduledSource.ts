import { api, getSession } from '../api';
import { cloudArchivesEnabled } from '../cloudCapabilities';
import { archiveRepository } from '../archive/repository';
import { loadAllCloudSummaries } from '../archive/cloudPagination';
import { throwIfAborted } from '../platform/abort';
import type { ArchiveSummary } from '../archive/types';
import { extractChartTechniqueContext, SUPPORTED_TECHNIQUES } from '../aiTechniqueContext';
import type { CalculationSummary, Chart } from '../types';
import { buildSingleTechniqueContext, pairComputationSignature, pairSourceChart, type PairComputedResults } from './pairContext';
import { budgetMountSource } from './mountBudget';
import { ScheduledExecutionError } from './scheduledTaskRunner';
import { validScheduledSourceKey } from './scheduledSourceKey';
import { sourceSignature } from './sourceIdentity';

export interface ScheduledSourceOption { key: string; label: string }
export interface ScheduledSourceList { options: ScheduledSourceOption[]; warning?: string }
interface SourceRecord {
  id: string; name: string; chart?: unknown; settings?: unknown; recordType?: string; deletedAt?: string | null;
}
interface SourceReaders {
  local: (id: string) => Promise<SourceRecord | undefined>;
  cloud: (id: string) => Promise<Chart>;
}

export function scheduledSourceOptions(local: ArchiveSummary[], cloud: CalculationSummary[]): ScheduledSourceOption[] {
  const localOptions = local.filter(row => row.chart && validScheduledSourceKey(`local:${row.id}`))
    .map(row => ({ key: `local:${row.id}`, label: `${row.name || '未命名'} · 本机${row.recordType === 'case' ? '事盘' : '命盘'}` }));
  const cloudOptions = cloud.filter(row => row.id && validScheduledSourceKey(`cloud:${row.id}`))
    .map(row => ({ key: `cloud:${row.id}`, label: `${row.name || '未命名'} · 云端${row.recordType === 'case' ? '事盘' : '命盘'}` }));
  return [...localOptions, ...cloudOptions];
}

export async function listScheduledSources(signedIn: boolean): Promise<ScheduledSourceList> {
  const [local, cloud] = await Promise.allSettled([
    archiveRepository.listLocal(),
    signedIn && cloudArchivesEnabled() ? loadAllCloudSummaries() : Promise.resolve([]),
  ]);
  if (local.status === 'rejected' && cloud.status === 'rejected') throw new ScheduledExecutionError('无法读取命盘和事盘列表。');
  const localRows = local.status === 'fulfilled' && Array.isArray(local.value) ? local.value : [];
  const cloudRows = cloud.status === 'fulfilled' && Array.isArray(cloud.value) ? cloud.value : [];
  return { options: scheduledSourceOptions(localRows, cloudRows),
    ...((local.status === 'rejected' || cloud.status === 'rejected') ? { warning: '部分档案列表未能读取。' } : {}) };
}

/** Read one explicit source each time; a deleted or incomplete source fails closed. */
export async function loadScheduledSource(key: string, readers: SourceReaders = {
  local: id => archiveRepository.getLocal(id), cloud: id => cloudArchivesEnabled() && getSession()
    ? api<Chart>(`/charts/${encodeURIComponent(id)}`) : Promise.reject(new Error('云端档案尚未启用')),
}): Promise<Chart> {
  if (!validScheduledSourceKey(key)) throw new ScheduledExecutionError('定时任务的档案来源无效。');
  const [namespace, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
  try {
    let source: Chart;
    if (namespace === 'local') {
      const record = await readers.local(id);
      if (!record || record.id !== id || record.deletedAt || !record.chart) throw Error('missing');
      source = pairSourceChart({ ...(record.chart as object), id: record.id, name: record.name,
        settings: record.settings, recordType: record.recordType, aiSource: { namespace, id } });
    } else {
      const record = await readers.cloud(id);
      if (!record || record.id !== id) throw Error('missing');
      source = pairSourceChart({ ...record, aiSource: { namespace, id } });
    }
    if (!source || !source.result || typeof source.result !== 'object' || Object.keys(source.result).length === 0) throw Error('missing result');
    return source as Chart;
  } catch { throw new ScheduledExecutionError('已选档案无法读取或缺少完整盘面结果，请检查档案。'); }
}

const sourceHeading = '【用户选定的定时任务档案】\n';
const sourceLimit = 8000;

function validateSourceContext(chart: Chart, keys: string[]): void {
  if (!chart?.result || typeof chart.result !== 'object' || Object.keys(chart.result).length === 0)
    throw new ScheduledExecutionError('已选档案缺少完整盘面结果。');
  if (!Array.isArray(keys) || keys.length > 6 || new Set(keys).size !== keys.length ||
    keys.some(key => !SUPPORTED_TECHNIQUES.some(item => item.key === key)))
    throw new ScheduledExecutionError('定时任务的技法选择无效。');
}

/** The stored projection is also used to verify the source of existing goal tasks. */
export function buildScheduledSourceContext(chart: Chart, keys: string[]): string {
  validateSourceContext(chart, keys);
  let data: string;
  if (keys.length) {
    const context = extractChartTechniqueContext(chart, keys, { snapshots: [], includeMountedSnapshots: false,
      requiredSourceSignature: sourceSignature(chart) });
    data = `${context.fullText}${context.missingTechniques?.length
      ? `\n\n【缺少的技法】${context.missingTechniques.join('、')}；没有实际结果，不得臆测。` : ''}`;
  } else {
    try { data = `【盘面基础档案】\n名称：${chart.name || '未命名'}\n类别：${chart.kind}\n参数：${JSON.stringify(chart.params || {})}\n【本档案原始盘面结果】\n${JSON.stringify(chart.result)}`; }
    catch { throw new ScheduledExecutionError('已选档案的盘面结果无法读取。'); }
  }
  const marker = '\n（盘面内容达到本次字符上限，后续内容已截断。）';
  const limit = sourceLimit - sourceHeading.length;
  return sourceHeading + (data.length > limit ? data.slice(0, limit - marker.length) + marker : data);
}

/** Rebuild just the chosen techniques, from the selected archive read for this run. */
export async function prepareScheduledSourceContext(chart: Chart, keys: string[], signal: AbortSignal): Promise<string> {
  validateSourceContext(chart, keys);
  throwIfAborted(signal);
  if (!keys.length) return buildScheduledSourceContext(chart, keys);

  const savedCase = chart.recordType === 'case';
  let computed: PairComputedResults;
  try {
    if (savedCase) {
      const { prepareCaseTechniqueResults } = await import('./caseTechniqueComputation');
      throwIfAborted(signal);
      computed = await prepareCaseTechniqueResults(chart, keys, { signal });
    } else {
      const { prepareSingleTechniqueResults } = await import('./pairComputation');
      throwIfAborted(signal);
      computed = await prepareSingleTechniqueResults(chart, keys, { signal, archiveOnly: true });
    }
  } catch {
    throwIfAborted(signal);
    throw new ScheduledExecutionError('无法准备已选技法，请检查盘面和计算设置。');
  }
  throwIfAborted(signal);
  if (computed.signature !== pairComputationSignature(chart, null, keys))
    throw new ScheduledExecutionError('技法计算设置已变化，请重试定时任务。');

  const context = buildSingleTechniqueContext(chart, keys, { computed, snapshots: [], includeMountedSnapshots: false,
    requiredSourceSignature: sourceSignature(chart), fallbackToSavedResult: !savedCase });
  const budgetSource = context.budgetSource!;
  const unavailable = new Set(context.layers.filter(layer => layer.status === 'missing' && !layer.partial).map(layer => layer.key));
  // Calculation diagnostics can include service details. The model needs only the result and its availability.
  const layers = budgetSource.layers.filter(layer => !layer.key.startsWith('availability:')).map(layer => unavailable.has(layer.key)
    ? { ...layer, content: '未取得所选档案的技法结果，请勿推测。' } : layer);
  const missing = context.missingTechniques?.length
    ? `【结果缺项】${context.missingTechniques.join('、')}。请勿推测未提供的结果。` : '';
  return sourceHeading + budgetMountSource({ ...budgetSource, layers }, missing, sourceLimit - sourceHeading.length).text;
}
