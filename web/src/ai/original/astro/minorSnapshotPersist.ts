/**
 * 占星「次要推运族」AI 快照的本仓持久化桥（task-20 批次一）。
 *
 * 覆盖键：balbillus / triplicityrulers / keypoints / lunationphase / persiandirected /
 * planetaryarc / jaynesprog / extrareturns。
 *
 * **取数层（逐条登记）**
 *  - 原版这 5 个 builder 全部只吃 `(chartObj, opts)`：`chartObj` = 本命盘（`{chart:{objects,houses},params}`），
 *    `opts` = 该面板的齿轮设置（原版 state.opts）；**没有后端 request**，因此没有"取数层替换"，
 *    只需把本仓 chart 适配成原版 chartObj 形状（`astroChartObjectOf` 同款字段搬运）。
 *  - `opts` 由各面板当前控件值原样透传（缺省时用原版 DEFAULT_OPTS，恒等于原版默认口径）。
 *
 * 铁律：只有拿到真实本命盘（chart.result.chart.objects 非空）才写；空/失败不写、空内容不覆盖旧值。
 */

import { saveTechniqueSnapshot, type TechniqueSnapshotRecord } from '../../techniqueSnapshots';
import { sourceSignature } from '../../sourceIdentity';
import { buildBalbillusSnapshotText } from './balbillus';
import { buildTriplicityRulersSnapshotText } from './triplicityRulers';
import { buildKeypointsSnapshotText } from './keypoints120';
import { buildLunationPhaseSnapshotText } from './lunationPhase';
import { buildPersianDirectedSnapshotText } from './persianDirectedSnapshot';
import { buildPlanetaryArcSnapshotText } from './planetaryArcSnapshot';
import { buildJaynesProgSnapshotText } from './jaynesProgSnapshot';
import { buildExtraReturnsSnapshotText } from './extraReturnsSnapshot';

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as UnknownRecord) : {};
}

export interface MinorChartObject {
  chart: UnknownRecord;
  params: UnknownRecord;
  lots: unknown;
}

/** 本仓 chart → 原版 chartObj（`{chart, params}`）。 */
export function minorChartObjectOf(chart: unknown): MinorChartObject | null {
  const chartRec = asRecord(chart);
  const resultRec = asRecord(chartRec.result);
  const innerRaw = resultRec.chart ?? chartRec.chart;
  const inner = asRecord(innerRaw);
  if (!innerRaw || !Array.isArray(inner.objects) || inner.objects.length === 0) return null;
  return {
    chart: inner,
    params: { ...asRecord(chartRec.params), ...asRecord(resultRec.params) },
    lots: resultRec.lots ?? chartRec.lots ?? inner.lots,
  };
}

export type MinorSnapshotKey =
  | 'balbillus'
  | 'triplicityrulers'
  | 'keypoints'
  | 'lunationphase'
  | 'persiandirected'
  | 'planetaryarc'
  | 'jaynesprog'
  | 'extrareturns';

/** 三个 async 键的**原生结果 → 原版形状**适配（逐条登记，见各函数注释）。 */
export function planetaryArcResultOf(native: unknown) {
  const rec = asRecord(native);
  const chart = asRecord(rec.chart);
  if (!rec.chart || !Array.isArray(chart.objects)) return null;
  // 契约层 arc_snapshot（rust/xuanyu-contract/src/astro_predictive.rs:568-631）：
  //   {date, arcSource, chart:{objects,aspects}, natalChart:{chart:{hsys,houses,objects,...}}, lots}
  // 相位挂在 chart 下、虚点在顶层。只有结果本身含宫头时才输出宫头；
  // 本命宫头不能替代参考端时段盘中不存在的宫头。
  // 兼容旧形状的顶层 aspects；两条路都取不到相位的盘不写快照。
  const aspects = Array.isArray(chart.aspects)
    ? chart.aspects
    : Array.isArray(rec.aspects) ? rec.aspects : null;
  if (!aspects) return null;
  return {
    chart: {
      objects: chart.objects,
      houses: Array.isArray(chart.houses) ? chart.houses : [],
      aspects,
    },
    lots: rec.lots,
  };
}

export function jaynesProgResultOf(native: unknown) {
  // 原生 DeclinationProgressionResult：{natalDeclinations, methods:[{method,natalDeclinations,
  // declinations,parallels,progressedDate}]} —— 与原版 /astroextra/jaynesprog 回包同构，直传。
  const rec = asRecord(native);
  if (!native || !Array.isArray(rec.methods)) return null;
  return rec;
}

export function extraReturnsResultsOf(byBody: UnknownRecord | null | undefined) {
  // 原生 /astroextra/planetreturn 每体回包（含 returns:[{which,date,time,passes,natalLon}]）按体名入 map；
  // 原版 builder 以 BODIES[].key（Saturn/Jupiter/Node）取用。
  if (!byBody || typeof byBody !== 'object') return null;
  const keys = Object.keys(byBody);
  if (!keys.length) return null;
  return byBody;
}

type MinorBuilderFn = (chartObj: MinorChartObject, opts?: UnknownRecord, extra?: unknown) => string;

const BUILDERS: Record<MinorSnapshotKey, MinorBuilderFn> = {
  balbillus: buildBalbillusSnapshotText as MinorBuilderFn,
  triplicityrulers: buildTriplicityRulersSnapshotText as MinorBuilderFn,
  keypoints: buildKeypointsSnapshotText as MinorBuilderFn,
  lunationphase: buildLunationPhaseSnapshotText as MinorBuilderFn,
  persiandirected: buildPersianDirectedSnapshotText as MinorBuilderFn,
  planetaryarc: buildPlanetaryArcSnapshotText as MinorBuilderFn,
  jaynesprog: buildJaynesProgSnapshotText as MinorBuilderFn,
  extrareturns: ((chartObj: MinorChartObject, _opts?: UnknownRecord, extra?: unknown) =>
    buildExtraReturnsSnapshotText(chartObj, extra)) as MinorBuilderFn,
};

/** 生成快照正文；无真实盘/构建失败/空文本 → ''。`extra` = 三个 async 键的原生结果（见上方适配器）。 */
export function buildMinorSnapshotText(
  key: MinorSnapshotKey,
  chart: unknown,
  opts?: UnknownRecord,
  extra?: unknown,
): string {
  const chartObj = minorChartObjectOf(chart);
  if (!chartObj) return '';
  const builder = BUILDERS[key];
  if (typeof builder !== 'function') return '';
  try {
    // 不 trim：原版 builder 的返回值（含尾部换行）就是快照正文，逐字节保留；
    // 「是否为空」单独用 trim 判定。
    const raw = `${builder(chartObj, opts, extra) || ''}`;
    return raw.trim() ? raw : '';
  } catch {
    return '';
  }
}

/** 保存该键快照；无真实盘/空文本 → null 且不覆盖旧值。 */
export function saveMinorSnapshot(
  key: MinorSnapshotKey,
  chart: unknown,
  opts?: UnknownRecord,
  extra?: unknown,
  extraMeta?: UnknownRecord,
): TechniqueSnapshotRecord | null {
  const text = buildMinorSnapshotText(key, chart, opts, extra);
  if (!text) return null;
  const chartObj = minorChartObjectOf(chart);
  return saveTechniqueSnapshot(key, text, {
    tab: key,
    birth: chartObj?.params?.birth,
    zone: chartObj?.params?.zone,
    sourceSignature: sourceSignature(chart),
    ...extraMeta,
  });
}



