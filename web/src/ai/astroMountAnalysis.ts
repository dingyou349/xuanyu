import { invokeUniversalBackendRpc } from '../platform/tauriBridge';
import { fixedStarOrbParamsFor } from '../renderers/astroClassical/classicalChartGlobals.js';
import { readVoidClassical } from '../renderers/astroSettings/astroInfoDisplayStore';
import { buildClassicalAnalysisSection } from './original/astro/astroAiSnapshot';

type Data = Record<string, unknown>;
export { astroMountSettingsFingerprint } from './astroMountSettings';

/** Bound the optional analysis wait; cancellation is never treated as a successful mount. */
function waitForAnalysis<T>(request: Promise<T>, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (action: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      action();
    };
    const abort = () => finish(() => reject(Error('计算已取消')));
    const timer = setTimeout(() => finish(() => reject(Error('古典格局分析超时'))), 20_000);
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
    request.then(value => finish(() => resolve(value)), error => finish(() => reject(error)));
  });
}

/**
 * The reference app adds this independent analysis to its astrochart body.
 * Failure leaves the natal text usable, but `complete: false` tells the caller
 * not to persist an incomplete success in a long-lived computation cache.
 */
export async function appendAstroClassicalAnalysis(
  content: string, params: Data, signal?: AbortSignal,
): Promise<{ content: string; complete: boolean }> {
  if (!content.trim()) return { content, complete: false };
  const section = await loadAstroClassicalAnalysis(params, signal);
  return { content: [content.trim(), section.content].filter(Boolean).join('\n\n'), complete: section.complete };
}

/** The same optional section can be added to a natal or relocated snapshot. */
export async function loadAstroClassicalAnalysis(
  params: Data, signal?: AbortSignal,
): Promise<{ content: string; complete: boolean }> {
  const content = '';
  if (signal?.aborted) throw Error('计算已取消');
  if (!params?.date || !params?.zone || params.lat == null || params.lon == null) {
    return { content, complete: false };
  }
  try {
    const body = { _v: 'cls1', ...params, ...fixedStarOrbParamsFor(params),
      ...(readVoidClassical() ? { voidClassical: true } : {}) };
    const responseRaw = await waitForAnalysis(invokeUniversalBackendRpc('astroextra/analysis', body), signal);
    const response = responseRaw && typeof responseRaw === 'object' ? (responseRaw as Data) : {};
    if (signal?.aborted) throw Error('计算已取消');
    if (response?.ResultCode != null && Number(response.ResultCode) !== 0) return { content, complete: false };
    const analysis = response?.Result ?? response;
    if (!analysis || typeof analysis !== 'object' || Array.isArray(analysis) || !Object.keys(analysis).length) {
      return { content, complete: false };
    }
    const section = String(buildClassicalAnalysisSection(analysis) || '').trim();
    return { content: section, complete: Boolean(section) };
  } catch (error) {
    if (signal?.aborted) throw Error('计算已取消');
    return { content, complete: false };
  }
}
