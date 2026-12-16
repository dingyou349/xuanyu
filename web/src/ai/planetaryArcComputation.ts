import { invokeAstroPredictiveNative } from '../direction/astroPredictiveNativeRpc';
import { transitOrbDefault } from '../direction/transitOrbFollow';
import { buildVerifiedAstroRadix, chartZoneCurrentCivil } from '../renderers/astro/astroOriginalRadixParams';
import { buildMinorSnapshotText, minorChartObjectOf, planetaryArcResultOf } from './original/astro/minorSnapshotPersist';
import { predictiveMomentParts, scanPredictiveMoments } from './timedPredictiveComputation';

type Data = Record<string, unknown>;
const ARC_SOURCES = ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Sun'];
const text = (value: unknown) => String(value ?? '').trim();

/** Rebuild the reference headless planetary-arc snapshot for this natal source. */
export async function computePlanetaryArcSnapshot(natal: Data, settings: Data, signal?: AbortSignal): Promise<string> {
  const verified = buildVerifiedAstroRadix(natal);
  if (!verified.hasBirth || !minorChartObjectOf(natal)) throw Error(verified.reason || '缺少真实本命盘');
  const tomorrow = chartZoneCurrentCivil(new Date(Date.now() + 86400000), text(verified.params.zone));
  const target = text(settings.targetDatetime) || `${tomorrow.date} ${tomorrow.time}`;
  const scan = scanPredictiveMoments(target, text(settings.datetimeEnd), text(settings.scanStep), '行星弧目标日期或时间无效');
  // The reference quantizes multi-point scan entries to minutes. A single
  // point keeps seconds from the selected or default target.
  const moments = scan.rawPoints.length > 1
    ? scan.rawPoints.map(date => `${date} ${scan.startClock}`)
    : [target.replace('T', ' ')];
  const arcSource = ARC_SOURCES.includes(text(settings.arcSource)) ? text(settings.arcSource) : 'Moon';
  const inputOrb = settings.asporb;
  const asporb = inputOrb !== undefined && inputOrb !== null && text(inputOrb) !== '' && Number.isFinite(Number(inputOrb))
    ? Number(inputOrb) : transitOrbDefault();
  const nodeRetrograde = settings.nodeRetrograde === true || settings.nodeRetrograde === 1 || settings.nodeRetrograde === '1';
  const sections: string[] = [];
  for (const [index, datetime] of moments.entries()) {
    if (signal?.aborted) throw Error('计算已取消');
    const moment = predictiveMomentParts(datetime)!;
    const native: Data = await invokeAstroPredictiveNative('astro_predictive_native', { method: 'planetary_arc', params: {
      ...verified.params, datetime, targetDate: moment.date, targetTime: moment.time,
      dirZone: verified.params.zone, arcSource, asporb, nodeRetrograde,
    } });
    if (signal?.aborted) throw Error('计算已取消');
    const result = planetaryArcResultOf(native);
    if (!result?.chart?.objects?.length) throw Error('行星弧未返回真实位置或相位');
    const snapshot = buildMinorSnapshotText('planetaryarc', natal, { arcSource, datetime, asporb, nodeRetrograde }, result).trim();
    if (!snapshot) throw Error('行星弧快照缺少实际数据');
    sections.push(moments.length > 1 ? `—— 时段 ${index + 1}/${moments.length} · ${datetime} ——\n${snapshot}` : snapshot);
  }
  if (scan.truncated) sections.push('（区间扫描已达单次上限 30 段，后续时段已截断；如需更细请缩小区间或加大步进。）');
  return sections.join('\n\n');
}
