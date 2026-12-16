import { loadAstroClassicalAnalysis } from './astroMountAnalysis';
import { loadAstroChartDetails } from './astroChartDetailsMount';
import { relocationExtrasFingerprint } from './relocationSettings';

type Data = Record<string, unknown>;

/** Preserve independent successes; a partial result must remain retryable. */
export async function appendRelocationExtras(content: string, params: Data, signal?: AbortSignal) {
  if (signal?.aborted) throw Error('计算已取消');
  const fingerprint = relocationExtrasFingerprint(params);
  const [details, classical] = await Promise.allSettled([
    loadAstroChartDetails(params, signal), loadAstroClassicalAnalysis(params, signal),
  ]);
  if (signal?.aborted) throw Error('计算已取消');
  if (fingerprint !== relocationExtrasFingerprint(params)) throw Error('重置盘口径设置已变化，请重新计算');
  const detailSection = details.status === 'fulfilled' ? details.value : null;
  const classicalSection = classical.status === 'fulfilled' ? classical.value : null;
  return {
    content: [content, detailSection?.content || '[盘面细节未提供] 请重试。',
      classicalSection?.content || '[古典格局未提供] 请重试。'].filter(Boolean).join('\n\n'),
    complete: Boolean(detailSection?.complete && classicalSection?.complete),
    fingerprint,
  };
}
