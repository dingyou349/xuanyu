// @ts-nocheck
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

/** 本仓 chart → 原版 chartObj（`{chart, params}`）。 */
export function minorChartObjectOf(chart: any) {
  const inner = chart?.result?.chart || chart?.chart;
  if (!inner || !Array.isArray(inner.objects) || inner.objects.length === 0) return null;
  return {
    chart: inner,
    params: { ...(chart?.params || {}), ...((chart?.result || {}).params || {}) },
    lots: chart?.result?.lots ?? chart?.lots ?? inner.lots,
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
export function planetaryArcResultOf(native: any) {
  if (!native || !native.chart || !Array.isArray(native.chart.objects)) return null;
  // 契约层 arc_snapshot（rust/horosa-contract/src/astro_predictive.rs:568-631）：
  //   {date, arcSource, chart:{objects,aspects}, natalChart:{chart:{hsys,houses,objects,...}}, lots}
  // 相位挂在 chart 下、虚点在顶层。只有结果本身含宫头时才输出宫头；
  // 本命宫头不能替代参考端时段盘中不存在的宫头。
  // 兼容旧形状的顶层 aspects；两条路都取不到相位的盘不写快照。
  const aspects = Array.isArray(native.chart.aspects)
    ? native.chart.aspects
    : Array.isArray(native.aspects) ? native.aspects : null;
  if (!aspects) return null;
  return {
    chart: {
      objects: native.chart.objects,
      houses: Array.isArray(native.chart.houses) ? native.chart.houses : [],
      aspects,
    },
    lots: native.lots,
  };
}

export function jaynesProgResultOf(native: any) {
  // 原生 DeclinationProgressionResult：{natalDeclinations, methods:[{method,natalDeclinations,
  // declinations,parallels,progressedDate}]} —— 与原版 /astroextra/jaynesprog 回包同构，直传。
  if (!native || !Array.isArray(native.methods)) return null;
  return native;
}

export function extraReturnsResultsOf(byBody: Record<string, any> | null | undefined) {
  // 原生 /astroextra/planetreturn 每体回包（含 returns:[{which,date,time,passes,natalLon}]）按体名入 map；
  // 原版 builder 以 BODIES[].key（Saturn/Jupiter/Node）取用。
  if (!byBody || typeof byBody !== 'object') return null;
  const keys = Object.keys(byBody);
  if (!keys.length) return null;
  return byBody;
}

const BUILDERS: Record<MinorSnapshotKey, (chartObj: any, opts: any, extra?: any) => string> = {
  balbillus: buildBalbillusSnapshotText,
  triplicityrulers: buildTriplicityRulersSnapshotText,
  keypoints: buildKeypointsSnapshotText,
  lunationphase: buildLunationPhaseSnapshotText,
  persiandirected: buildPersianDirectedSnapshotText,
  planetaryarc: buildPlanetaryArcSnapshotText,
  jaynesprog: buildJaynesProgSnapshotText,
  extrareturns: buildExtraReturnsSnapshotText,
};

/** 生成快照正文；无真实盘/构建失败/空文本 → ''。`extra` = 三个 async 键的原生结果（见上方适配器）。 */
export function buildMinorSnapshotText(
  key: MinorSnapshotKey,
  chart: any,
  opts?: Record<string, any>,
  extra?: any,
): string {
  const chartObj = minorChartObjectOf(chart);
  if (!chartObj) return '';
  const builder = BUILDERS[key];
  if (typeof builder !== 'function') return '';
  try {
    // 不 trim：原版 builder 的返回值（含尾部换行）就是快照正文，逐字节保留；
    // 「是否为空」单独用 trim 判定。
    // 注意：extrareturns 的原版签名是 (chartObj)，取数结果由 results 入参顶替 → 第二个实参必须是 results。
    const raw = `${(key === 'extrareturns' ? builder(chartObj, extra) : builder(chartObj, opts, extra)) || ''}`;
    return raw.trim() ? raw : '';
  } catch {
    return '';
  }
}

/** 保存该键快照；无真实盘/空文本 → null 且不覆盖旧值。 */
export function saveMinorSnapshot(
  key: MinorSnapshotKey,
  chart: any,
  opts?: Record<string, any>,
  extra?: any,
  extraMeta?: Record<string, unknown>,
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



