import type { Chart } from '../types';
import type { TechniqueSnapshotRecord } from '../ai/techniqueSnapshots';
import type { SanshiComputeResult } from './sanshi/compute';
import { canonicalSourceValue, sourceSignature } from '../ai/sourceIdentity';
import { filterTechniqueContent } from '../ai/techniqueContentSettings';
import { placeFrom, validPlace } from './liureng/liurenSource';
import { TAIYI_SCHOOL_OPTIONS } from './taiyi/taiyiSchool.js';
import { buildSanShiUnitedSnapshotText } from './sanshi/sanshiUnitedCore.js';
import { sanshiCaseSourceKey } from './caseSourceKeys';

export { sanshiCaseSourceKey };

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as UnknownRecord) : {};
}

export interface SanshiReadingState {
  moment: { date: string; time: string; zone: string };
  place: { lon?: string | number; lat?: string | number; cityName: string };
  question: string;
  options: UnknownRecord;
}

export interface SanshiWorkspace {
  schema: 'sanshi-case-v1';
  params: UnknownRecord;
  state: SanshiReadingState;
  computed: SanshiComputeResult;
  snapshotText: string;
}

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
const same = (a: unknown, b: unknown) => canonicalSourceValue(a) === canonicalSourceValue(b);
const dash = (value: unknown) => (value === null || value === undefined || value === '' ? '—' : String(value));
const TABS = [
  'overview', 'taiyi-overview', 'taiyi-palaces', 'taiyi-bamen', 'taiyi-judge', 'taiyi-life',
  'liureng-dage', 'liureng-xiaoju', 'liureng-bifa', 'liureng-reference', 'liureng-overview', 'liureng-qizheng',
  'qimen-palaces', 'qimen-yongshen', 'qimen-huajie', 'ziwei-sihua', 'all',
];

export function isOwnSanshiCase(chart: unknown): boolean {
  const c = asRecord(chart);
  const aiSource = asRecord(c.aiSource);
  const settings = asRecord(c.settings);
  const kind = typeof c.kind === 'string' ? c.kind : '';
  return c.recordType === 'case' && aiSource.namespace !== 'quick' &&
    (['sanshi', 'sanshiunited'].includes(kind) || settings.module === 'sanshiunited');
}

export function sanshiCalculationOptions(options: UnknownRecord): UnknownRecord {
  const {
    sanshiInfoTab: _tab,
    sanshiPalace: _palace,
    sanshiDaxianIdx: _daxian,
    sanshiLiunianIdx: _liunian,
    taiyiSchool_shijiCoord: _legacyShijiCoord,
    ...calculation
  } = options;
  if (calculation.taiyiSchool && typeof calculation.taiyiSchool === 'object' && !Array.isArray(calculation.taiyiSchool)) {
    const { shijiCoord: _sc, ...cleanSchool } = calculation.taiyiSchool as UnknownRecord;
    return { ...calculation, taiyiSchool: cleanSchool };
  }
  return calculation;
}

export function sanshiStateCalculationKey(state: SanshiReadingState): string {
  return canonicalSourceValue([state.moment, state.place.lon, state.place.lat, sanshiCalculationOptions(state.options)]);
}

/** The page and saved reader share this prefix; the original section text is kept verbatim. */
export function buildSanshiWorkspaceText(computed: SanshiComputeResult, state: SanshiReadingState): string {
  const lines: string[] = [];
  if (state.question.trim()) lines.push(`占问：${state.question.trim()}`);
  if (state.moment.date) lines.push(`起盘时刻：${state.moment.date} ${state.moment.time} ${state.moment.zone}`.trim());
  if (computed.yuejiangSource !== 'chart' && computed.lrLayout) {
    lines.push(`月将来源：${computed.yuejiangSource === 'zhongqi' ? '中气过宫（历法规则；无星历盘）' : '未取数'}`);
  }
  if (state.place.lon !== undefined || state.place.lat !== undefined) lines.push(`经纬度：${dash(state.place.lon)} ${dash(state.place.lat)}`);
  lines.push(`太乙时间基准：${state.options.taiyiTimeBasis === 'trueSolar' ? '真太阳时' : '直接时间'}`);
  if (computed.unavailable.length) lines.push(`未取数：${computed.unavailable.join('；')}`);
  lines.push(computed.snapshot);
  return lines.join('\n');
}

function rebuildSnapshot(computed: SanshiComputeResult): string {
  computed = clone(computed);
  const data = computed.snapshotData;
  if (!data) throw Error('三式原盘缺少正文输入');
  const format = (fmt: string) => fmt === 'YYYY-MM-DD' ? data.date : fmt === 'HH:mm:ss' ? data.time
    : fmt === 'HH:mm' ? data.time.slice(0, 5) : fmt === 'YYYY' ? data.date.slice(0, 4)
    : `${data.date} ${data.time}`;
  let text = buildSanShiUnitedSnapshotText({
    ...data,
    ...computed,
    fields: { date: { value: { format } }, time: { value: { format } } },
    options: data.options,
    liurengRunYear: null,
  });
  if (text && data.missingSolar) {
    text = text.replace(/^真太阳时：.*$/m, '真太阳时：未取数');
    if (data.solarFallback) {
      text = text.replace(/^时间算法：真太阳时$/m, '时间算法：真太阳时（缺少有效时区或经度，本次按直接时间计算）');
    }
  }
  return text;
}

function completeWorkspace(workspace: SanshiWorkspace): boolean {
  const { params, state, computed } = workspace;
  const place = placeFrom(params);
  const tab = typeof state?.options?.sanshiInfoTab === 'string' ? state.options.sanshiInfoTab : '';
  const palace = typeof state?.options?.sanshiPalace === 'string' ? state.options.sanshiPalace : '';
  if (!validPlace(place) || !state || typeof state.question !== 'string' || !state.options ||
      !same(state.moment, { date: params.date, time: params.time, zone: params.zone }) ||
      !same(state.options, params.options) || state.question !== String(params.question || '') ||
      !same(placeFrom({ ...state.moment, longitude: state.place?.lon, latitude: state.place?.lat, cityName: state.place?.cityName }), place) ||
      !TABS.includes(tab) || !'乾坎艮震巽离坤兑'.includes(palace) ||
      palace.length !== 1 ||
      (state.options.sex === 0 ? 'female' : state.options.sex === 1 ? 'male' : '') !== params.gender) return false;
  const data = computed?.snapshotData;
  const time = /^(\d{1,2}):([0-5]\d)(?::([0-5]\d))?$/.exec(state.moment.time);
  const calculationTime = time && Number(time[1]) <= 23 ? `${time[1]!.padStart(2, '0')}:${time[2]}:${time[3] || '00'}` : null;
  const calculationDate = state.moment.date.replace(/\//g, '-').split(' ')[0];
  const expectedOptions = {
    ...sanshiCalculationOptions(state.options),
    taiyiSchool: Object.fromEntries(Object.keys(TAIYI_SCHOOL_OPTIONS).map((key) => [key, state.options[`taiyiSchool_${key}`]])),
  };
  if (computed?.ziweiSihua?.daxianIdx !== (state.options.sanshiDaxianIdx ?? 0) ||
      computed?.ziweiSihua?.liunianIdx !== (state.options.sanshiLiunianIdx ?? 0)) return false;
  if (!computed?.ok || computed.engine !== 'sanshi-original-source' || computed.taiyiSource !== 'backend' ||
      computed.yuejiangSource !== 'chart' || !Array.isArray(computed.unavailable) || computed.unavailable.length ||
      !computed.dunjia?.ganzhi || !computed.taiyi || !computed.liureng || !computed.keData ||
      !Array.isArray(computed.sanChuan?.cuang) || computed.sanChuan.cuang.length !== 3 ||
      !Array.isArray(computed.lrLayout?.downZi) || computed.lrLayout.downZi.length !== 12 ||
      !computed.liurengRefBundle || !computed.outerData || !computed.ziweiSihua?.chart ||
      !data || !same(sanshiCalculationOptions(asRecord(data.options)), expectedOptions) ||
      !same([data.date, data.time, data.zone, data.lon, data.lat],
        [calculationDate, calculationTime, state.moment.zone, state.place.lon, state.place.lat]) ||
      typeof computed.snapshot !== 'string' || computed.snapshot.length > 512_000 ||
      rebuildSnapshot(computed) !== computed.snapshot) return false;
  return typeof workspace.snapshotText === 'string' && workspace.snapshotText.length <= 512_000 &&
    buildSanshiWorkspaceText(computed, state).trim() === workspace.snapshotText.trim();
}

export function readSanshiWorkspace(chart: unknown): SanshiWorkspace | null {
  try {
    const c = asRecord(chart);
    const kind = typeof c.kind === 'string' ? c.kind : '';
    const result = asRecord(c.result);
    if (!['sanshi', 'sanshiunited'].includes(kind) || result.schema !== 'sanshi-case-v1') return null;
    const workspace = result.workspace as SanshiWorkspace;
    return workspace?.schema === 'sanshi-case-v1' && same(workspace.params, c.params) && completeWorkspace(workspace)
      ? workspace
      : null;
  } catch { return null; }
}

export function sanshiSnapshotMeta(chart: unknown, state: SanshiReadingState, computed: SanshiComputeResult): Record<string, unknown> {
  const c = asRecord(chart);
  const params: UnknownRecord = {
    ...asRecord(c.params),
    ...state.moment,
    latitude: state.place.lat,
    longitude: state.place.lon,
    lat: state.place.lat,
    lon: state.place.lon,
    cityName: state.place.cityName,
    question: state.question,
    gender: state.options.sex === 0 ? 'female' : 'male',
    options: state.options,
  };
  const workspace: SanshiWorkspace = {
    schema: 'sanshi-case-v1',
    params,
    state,
    computed,
    snapshotText: buildSanshiWorkspaceText(computed, state),
  };
  const meta = { sourceSignature: sourceSignature(chart), sanshiSourceKey: sanshiCaseSourceKey(c) };
  try { return completeWorkspace(workspace) ? { ...meta, sanshiWorkspace: clone(workspace) } : meta; }
  catch { return meta; }
}

export function sanshiCaseForArchive(chart: Chart, record: TechniqueSnapshotRecord | null): Chart {
  if (!record || record.module !== 'sanshiunited' || record.invalidated || record.meta?.sourceSignature !== sourceSignature(chart) ||
      record.meta?.sanshiSourceKey !== sanshiCaseSourceKey(chart)) {
    throw Error('三式盘尚未更新完成，请等待成盘后保存。');
  }
  const workspace = record.meta.sanshiWorkspace as SanshiWorkspace | undefined;
  const saved = {
    ...chart,
    recordType: 'case',
    params: workspace?.params,
    result: { schema: 'sanshi-case-v1', workspace },
  } as unknown as Chart;
  const restored = readSanshiWorkspace(saved);
  if (!restored || filterTechniqueContent('sanshiunited', restored.snapshotText).trim() !== record.content.trim()) {
    throw Error('三式尚未取得完整同源结果，请等待成盘后保存。');
  }
  return clone(saved);
}

export function buildSavedSanshiContext(chart: unknown) {
  const workspace = isOwnSanshiCase(chart) ? readSanshiWorkspace(chart) : null;
  return workspace
    ? { status: 'ready' as const, content: workspace.snapshotText.trim() }
    : { status: 'missing' as const, content: '未提供：已存三式完整盘面缺失，或与保存参数不一致' };
}
