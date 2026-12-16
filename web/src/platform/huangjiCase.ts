import type { Chart } from '../types';
import type { TechniqueSnapshotRecord } from '../ai/techniqueSnapshots';
import { canonicalSourceValue, sourceSignature } from '../ai/sourceIdentity';
import { buildHuangjiMountSnapshot } from '../ai/huangjiMountSnapshot';
import { filterTechniqueContent } from '../ai/techniqueContentSettings';
import { placeFrom, validPlace } from './liureng/liurenSource';
import { huangjiCaseSourceKey } from './caseSourceKeys';

export { huangjiCaseSourceKey };

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as UnknownRecord) : {};
}

export interface HuangjiReadingState {
  classicSectionIndex: number;
  classicView: 'section' | 'catalog';
  tab: 'overview' | 'gua' | 'xinyi' | 'classics' | 'history';
}

interface HuangjiWorkspace {
  schema: 'huangji-case-v1';
  params: UnknownRecord;
  state: HuangjiReadingState;
  snapshotText: string;
}

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
const same = (a: unknown, b: unknown) => canonicalSourceValue(a) === canonicalSourceValue(b);

export function isOwnHuangjiCase(chart: unknown): boolean {
  const c = asRecord(chart);
  const aiSource = asRecord(c.aiSource);
  const settings = asRecord(c.settings);
  const kind = typeof c.kind === 'string' ? c.kind : '';
  const mod = typeof settings.module === 'string' ? settings.module : '';
  return c.recordType === 'case' && aiSource.namespace !== 'quick' &&
    (['wangji', 'huangji'].includes(kind) || ['wangji', 'huangji'].includes(mod));
}

/** Format the original stored pan and selected chapter; this never invokes a calculation. */
export function huangjiCaseSnapshotText(chart: unknown, state: HuangjiReadingState): string {
  const c = asRecord(chart);
  const params = c.params && typeof c.params === 'object' ? asRecord(c.params) : null;
  if (!params || !validPlace(placeFrom(params)) || !state ||
      !Number.isInteger(state.classicSectionIndex) || state.classicSectionIndex < 0 ||
      !['section', 'catalog'].includes(state.classicView) ||
      !['overview', 'gua', 'xinyi', 'classics', 'history'].includes(state.tab)) {
    throw Error('皇极保存工作台不完整');
  }
  const result = asRecord(c.result);
  const classics = asRecord(result.classics);
  const sections = classics.sections;
  if (!Array.isArray(sections) || state.classicSectionIndex >= sections.length) {
    throw Error('皇极保存章节不存在');
  }
  return buildHuangjiMountSnapshot(params, result, { classicSectionIndex: state.classicSectionIndex });
}

export function readHuangjiWorkspace(chart: unknown): HuangjiWorkspace | null {
  try {
    const c = asRecord(chart);
    const kind = typeof c.kind === 'string' ? c.kind : '';
    if (!['wangji', 'huangji'].includes(kind)) return null;
    const result = asRecord(c.result);
    const stored = result.huangjiWorkspace as HuangjiWorkspace | undefined;
    if (stored) {
      if (stored.schema !== 'huangji-case-v1' || !same(stored.params, c.params) ||
          typeof stored.snapshotText !== 'string' || !stored.snapshotText.trim() || stored.snapshotText.length > 512_000 ||
          huangjiCaseSnapshotText(chart, stored.state).trim() !== stored.snapshotText.trim()) return null;
      return stored;
    }
    const params = asRecord(c.params);
    const options = asRecord(params.options);
    const requested = Number(options.classicSectionIndex ?? 0);
    const classics = asRecord(result.classics);
    const count = Array.isArray(classics.sections) ? classics.sections.length : 0;
    if (!Number.isInteger(requested)) return null;
    const state: HuangjiReadingState = {
      classicSectionIndex: Math.max(0, Math.min(requested, Math.max(0, count - 1))),
      classicView: 'section',
      tab: 'overview',
    };
    return { schema: 'huangji-case-v1', params, state, snapshotText: huangjiCaseSnapshotText(chart, state) };
  } catch { return null; }
}

export function huangjiSnapshotMeta(chart: unknown, state: HuangjiReadingState, snapshotText: string): Record<string, unknown> {
  const c = asRecord(chart);
  return {
    sourceSignature: sourceSignature(chart),
    huangjiSourceKey: huangjiCaseSourceKey(c),
    huangjiWorkspace: { schema: 'huangji-case-v1', params: clone(c.params), state: clone(state), snapshotText },
  };
}

export function huangjiCaseForArchive(chart: Chart, record: TechniqueSnapshotRecord | null): Chart {
  if (!record || record.module !== 'huangji' || record.invalidated || record.meta?.sourceSignature !== sourceSignature(chart) ||
      record.meta?.huangjiSourceKey !== huangjiCaseSourceKey(chart)) {
    throw Error('皇极盘尚未更新完成，请等待成盘后保存。');
  }
  const workspace = record.meta.huangjiWorkspace as HuangjiWorkspace | undefined;
  const saved = { ...chart, recordType: 'case', result: { ...(chart.result as Record<string, unknown>), huangjiWorkspace: workspace } } as Chart;
  const restored = readHuangjiWorkspace(saved);
  if (!workspace || !restored || filterTechniqueContent('huangji', restored.snapshotText).trim() !== record.content.trim()) {
    throw Error('皇极保存正文与当前盘面或典籍章节不一致，请重新起盘。');
  }
  return clone(saved);
}

export function buildSavedHuangjiContext(chart: unknown) {
  const workspace = isOwnHuangjiCase(chart) ? readHuangjiWorkspace(chart) : null;
  return workspace
    ? { status: 'ready' as const, content: workspace.snapshotText.trim() }
    : { status: 'missing' as const, content: '未提供：已存皇极盘面或典籍正文缺失，或与保存参数不一致' };
}
