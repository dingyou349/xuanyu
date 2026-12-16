import { api } from '../api';
import { archiveRepository } from '../archive/repository';
import type { ArchiveSummary } from '../archive/types';
import { matchesUserQuery, scriptTextEquals } from '../locale/scriptMode';
import type { CalculationSummary, Chart, SavedCalculation } from '../types';
import { getProfilesForSync, type UserProfile } from '../profile/profileManager';
import { buildQuickMountSource } from './quickMount';
import { pairSourceChart } from './pairContext';
import { canonicalSourceValue, sourceSignature } from './sourceIdentity';

export interface AiSourceMeta {
  namespace?: string;
  id?: string;
  dstNeedsCheck?: boolean;
}

export type ChartWithAiSource = Chart & {
  aiSource?: AiSourceMeta;
};

export function getChartAiSource(chart: Chart | null | undefined): AiSourceMeta | undefined {
  return chart && 'aiSource' in chart ? (chart as ChartWithAiSource).aiSource : undefined;
}

export interface PairSourceOption {
  key: string;
  id: string;
  name: string;
  label: string;
  birth: string;
  recordType?: 'chart' | 'case';
}

/** Parent renders may recreate the same current chart without changing its source. */
export function currentSourceIdentity(chart: Chart | null | undefined): string {
  return chart ? canonicalSourceValue([chart.id, chart.name, chart.recordType, chart.calculatedAt, getChartAiSource(chart), sourceSignature(chart)]) : '';
}

/** Summaries are used only to select a source; facts always come from the full record. */
export function pairSourceOptions(current: Chart | null | undefined, local: ArchiveSummary[], cloud: CalculationSummary[], profiles: UserProfile[] = []): PairSourceOption[] {
  const active = current
    ? [{ key: 'current', id: current.id || '', name: current.name || '当前排盘', label: '当前', birth: current.params?.date || '', recordType: current.recordType === 'case' ? 'case' as const : 'chart' as const }] : [];
  const locals = local.filter(row => row.chart && !row.deletedAt && (row.chart as { calculationFormat?: string }).calculationFormat !== 'pc-v1').map(row => ({
    key: `local:${row.id}`, id: row.id, name: row.name, label: '本机', birth: typeof row.chart?.params?.date === 'string' ? row.chart.params.date : '', recordType: row.recordType,
  }));
  const clouds = cloud.filter(row => row.id && (row as { calculationFormat?: string }).calculationFormat !== 'pc-v1').map(row => ({
    key: `cloud:${row.id}`, id: row.id!, name: row.name, label: '云端', birth: typeof row.params?.date === 'string' ? row.params.date : '', recordType: row.recordType === 'case' ? 'case' as const : 'chart' as const,
  }));
  const births = profiles.filter(row => typeof row.id === 'string' && row.id && typeof row.name === 'string').map(row => ({
    key: `profile:${row.id}`, id: row.id, name: row.name || '未命名档案', label: '生辰档案', birth: typeof row.date === 'string' ? row.date : '', recordType: 'chart' as const,
  }));
  return [...active, ...births, ...locals, ...clouds];
}

/** A profile supplies birth inputs; it is not a previously calculated chart. */
function profileSource(profile: UserProfile): Chart {
  if (typeof profile.name !== 'string' || !profile.name.trim() || typeof profile.date !== 'string' || typeof profile.time !== 'string'
    || typeof profile.zone !== 'string' || typeof profile.latitude !== 'number' || typeof profile.longitude !== 'number'
    || !['male', 'female'].includes(profile.gender)) throw Error('生辰档案资料不完整或无效，请检查后重试');
  try {
    const chart = buildQuickMountSource('natal', { date: profile.date, time: profile.time, zone: profile.zone,
      latitude: profile.latitude, longitude: profile.longitude, cityName: typeof profile.cityName === 'string' ? profile.cityName : '',
      name: profile.name, gender: profile.gender }, profile.id);
    return { ...chart, id: `profile:${profile.id}`, coreVersion: 'ai-profile-v1',
      ...(typeof profile.notes === 'string' ? { notes: profile.notes } : {}),
      aiSource: { namespace: 'profile', id: profile.id, ...(profile.isDst ? { dstNeedsCheck: true } : {}) } } as Chart;
  } catch { throw Error('生辰档案资料不完整或无效，请检查后重试'); }
}

export function pairOptionIsSelf(option: PairSourceOption, self: Chart | null | undefined, current: Chart | null | undefined): boolean {
  if (!self) return false;
  if (option.key === 'current' && self === current) return true;
  const source = getChartAiSource(self);
  if (source?.namespace && source?.id && option.key === `${source.namespace}:${source.id}`) return true;
  return Boolean(option.id && self.id && option.id === self.id);
}

export function pairSourceKey(chart: Chart | null | undefined, current: Chart | null | undefined): string {
  if (!chart) return '';
  if (chart === current) return 'current';
  const source = getChartAiSource(chart);
  return source?.namespace && source?.id ? `${source.namespace}:${source.id}` : '';
}

export function assertDistinctPair(self: Chart | null | undefined, other: Chart | null | undefined): asserts other is Chart {
  if (!other || other.recordType === 'case' || other.result == null) throw Error('双盘挂载需要已计算的命盘，不能使用事盘或空摘要');
  if (self && (self === other || (self.id && self.id === other.id))) throw Error('本人和对方不能选择同一张命盘');
}

/** A primary source may be a natal chart or a saved event/case. */
export async function loadMountedSource(key: string, current: Chart | null | undefined): Promise<Chart> {
  let chart: Chart | null = null;
  if (key === 'current') chart = current || null;
  else if (key.startsWith('profile:')) {
    const id = key.slice(8);
    if (!id) throw Error('生辰档案来源无效，请重新选择');
    const profile = getProfilesForSync().profiles.find(item => item.id === id);
    if (!profile) throw Error('该生辰档案已不存在，请刷新后重新选择');
    chart = profileSource(profile);
  }
  else if (key.startsWith('local:')) {
    const id = key.slice(6);
    if (!id) throw Error('命盘来源无效，请重新选择');
    const record = await archiveRepository.getLocal(id);
    if (!record || record.id !== id || record.deletedAt || !record.chart) throw Error('该存档没有可确认的完整盘面结果，请重新选择');
    const legacyRaw = record.legacy?.raw && typeof record.legacy.raw === 'object' ? (record.legacy.raw as Record<string, unknown>) : undefined;
    chart = pairSourceChart({ ...record.chart, id: record.id, name: record.name, notes: record.notes, settings: record.settings, recordType: record.recordType,
      aiSource: { namespace: 'local', id: record.id }, subjectFactsJournal: legacyRaw?.journal, subjectFactsLegacyId: legacyRaw?.cid });
  } else if (key.startsWith('cloud:')) {
    const id = key.slice(6);
    if (!id) throw Error('命盘来源无效，请重新选择');
    const result = await api<SavedCalculation>(`/charts/${encodeURIComponent(id)}`);
    if (!result || result.id !== id) throw Error('云端返回的命盘与所选记录不一致，请重新选择');
    chart = pairSourceChart({ ...result, aiSource: { namespace: 'cloud', id } });
  } else throw Error('命盘来源无效，请重新选择');
  if (!chart || chart.result == null) throw Error('该存档没有可确认的完整盘面结果，请重新选择');
  return chart;
}

export async function loadPairSource(key: string, current: Chart | null | undefined): Promise<Chart> {
  const chart = await loadMountedSource(key, current);
  assertDistinctPair(null, chart);
  return chart;
}

/** Resolve exact names first. Ambiguous results require an explicit source reference. */
export function resolvePairSource(text: string, choices: PairSourceOption[]): PairSourceOption {
  const query = text.trim();
  const mention = /^@\[(?:命盘|命盤):([^\]]*)\]$/.exec(query);
  let name = query, suffix = '';
  if (mention) {
    const body = mention[1];
    const split = body.lastIndexOf('#');
    name = (split < 0 ? body : body.slice(0, split)).trim();
    suffix = split < 0 ? '' : body.slice(split + 1).trim();
  } else if (query.startsWith('@[')) throw Error('命盘引用格式无效，请从候选中选择');
  if (!name && !suffix) throw Error('请写对方名字，或从命盘候选中选择');
  const pool = choices.filter(item => !suffix || item.key === suffix || item.id.endsWith(suffix));
  const exact = name ? pool.filter(item => scriptTextEquals(item.name, name, { ci: false })) : pool;
  const matches = exact.length ? exact : name ? pool.filter(item => matchesUserQuery(item.name, name, { ci: false })) : [];
  if (!matches.length) throw Error(`没有找到「${name || suffix}」对应的命盘`);
  if (matches.length > 1) throw Error(`找到 ${matches.length} 张同名或相近命盘，请从补全候选中明确选择对方`);
  return matches[0];
}

export function pairSourceSuggestions(query: string, choices: PairSourceOption[]) {
  const q = query.trim();
  if (q.startsWith('@[')) return [];
  return choices.filter(item => !q || matchesUserQuery(item.name, q, { ci: false })).slice(0, 8).map(item => {
    const safeName = /[\]#]/.test(item.name) ? '' : item.name;
    return { value: `@[命盘:${safeName}#${item.key}]`, label: item.name, hint: `${item.label}${item.birth ? ` · ${item.birth}` : ''}${item.id ? ` · #${item.id.slice(-4)}` : ''}` };
  });
}
