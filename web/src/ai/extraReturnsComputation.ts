import { invokeAstroPredictiveNative } from '../direction/astroPredictiveNativeRpc';
import { buildVerifiedAstroRadix } from '../renderers/astroOriginalRadixParams';
import { buildMinorSnapshotText, minorChartObjectOf } from './original/astro/minorSnapshotPersist';

type Data = Record<string, any>;
/** Match the reference snapshot's five-return series for Saturn, Jupiter and Node. */
export async function computeExtraReturnsSnapshot(natal: Data, signal?: AbortSignal): Promise<string> {
  const verified = buildVerifiedAstroRadix(natal);
  if (!verified.hasBirth || !minorChartObjectOf(natal)) throw Error(verified.reason || '缺少真实本命盘');
  const results: Data = {};
  for (const body of ['Saturn', 'Jupiter', 'Node']) {
    if (signal?.aborted) throw Error('计算已取消');
    const result: Data = await invokeAstroPredictiveNative('astro_predictive_native', {
      method: 'planetreturn', params: { ...verified.params, body, count: 5 },
    });
    if (signal?.aborted) throw Error('计算已取消');
    if (!Array.isArray(result?.returns) || !result.returns.length) throw Error(`${body} 返照结果缺失`);
    results[body] = result;
  }
  const snapshot = buildMinorSnapshotText('extrareturns', natal, {}, results);
  if (!snapshot.trim()) throw Error('多重回归快照缺少实际数据');
  return snapshot;
}
