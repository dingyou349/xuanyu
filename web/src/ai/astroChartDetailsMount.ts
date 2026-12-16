import { invokeAstroPredictiveNative } from '../direction/astroPredictiveNativeRpc';
import { validDetails, validPerfections } from '../renderers/deck/astroChartDetailsCore';
import { chartDetailRequestFields, chartDetailSettingsFor } from '../renderers/deck/astroChartDetailSettings';
import { buildChartDetailsText as formatChartDetailsText } from './astroChartDetailsText';

type Data = Record<string, unknown>;
export const buildChartDetailsText = formatChartDetailsText;

function waitForDetails<T>(request: Promise<T>, signal?: AbortSignal): Promise<T> {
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
    const timer = setTimeout(() => finish(() => reject(Error('盘面细节计算超时'))), 20_000);
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
    request.then(value => finish(() => resolve(value)), error => finish(() => reject(error)));
  });
}

/** Compute optional details for this source and do not cache a partial result. */
export async function appendAstroChartDetails(content: string, params: Data, signal?: AbortSignal): Promise<{ content: string; complete: boolean }> {
  if (!content.trim()) return { content, complete: false };
  const section = await loadAstroChartDetails(params, signal);
  return { content: [content.trim(), section.content].filter(Boolean).join('\n\n'), complete: section.complete };
}

/** Keep calculation/validation shared by natal and relocation consumers. */
export async function loadAstroChartDetails(params: Data, signal?: AbortSignal): Promise<{ content: string; complete: boolean }> {
  const content = '';
  if (signal?.aborted) throw Error('计算已取消');
  if (!params?.date || !params?.zone || params.lat == null || params.lon == null) return { content, complete: false };
  const settings = chartDetailSettingsFor(params);
  const settingsSignature = JSON.stringify(chartDetailRequestFields(settings));
  // Target dates belong to predictive techniques. The reference detail table's
  // fertility calculation starts from now, not a separately selected transit.
  const { targetDate, targetTime, detailTable, ...base } = params;
  const common = { ...base, ...chartDetailRequestFields(settings) };
  const normal = waitForDetails(invokeAstroPredictiveNative<unknown>('astro_predictive_native', {
    method: 'chartdetails', params: common,
  }), signal);
  const perfect = waitForDetails(invokeAstroPredictiveNative<unknown>('astro_predictive_native', {
    method: 'chartdetails', params: { ...common, detailTable: 'perfections' },
  }), signal);
  const [details, perfections] = await Promise.allSettled([normal, perfect]);
  if (signal?.aborted) throw Error('计算已取消');
  if (settingsSignature !== JSON.stringify(chartDetailRequestFields(chartDetailSettingsFor(params)))) {
    throw Error('盘面细节设置已变化，请重新计算');
  }
  if (details.status !== 'fulfilled' || !validDetails(details.value, settings.detailVariant, settings.detailMidpoint, settings.detailMundo, settings.detailLunar)) {
    return { content, complete: false };
  }
  const perfectionValue = perfections.status === 'fulfilled' ? perfections.value : null;
  const hasPerfections = validPerfections(perfectionValue);
  const detailsRec = details.value as Data;
  const perfectionRec = (perfectionValue ?? {}) as Data;
  const text = formatChartDetailsText({ ...detailsRec, faces: settings.detailFaces, variant: settings.detailVariant,
    ...(hasPerfections ? { perfections: perfectionRec.perfections } : {}) });
  if (!text) return { content, complete: false };
  return { content: `${text}${hasPerfections ? '' : '\n成相表暂不可用，请重试。'}`, complete: hasPerfections };
}
