import { invokeAstroPredictiveNative } from '../direction/astroPredictiveNativeRpc';
import { loadAgePointSettings, normalizeApSettings } from '../direction/agePointOptions';
import { loadDistSettings, normalizeDistSettings } from '../direction/distributionsOptions';
import { parsePdCustomTerms, readSavedPdCustomTerms } from '../direction/pdOriginalCustomTerms';
import { buildVerifiedAstroRadix } from '../renderers/astroOriginalRadixParams';
import { natalChatObjFrom } from './original/predictive/panelAdapters';

type Data = Record<string, any>;
const finiteLon = (p: Data) => p?.id && p.lon !== null && p.lon !== undefined && String(p.lon).trim() !== '' && Number.isFinite(Number(p.lon));
const pick = (source: Data, names: string[]) => Object.fromEntries(names
  .filter(name => source[name] !== undefined && source[name] !== null && source[name] !== '')
  .map(name => [name, source[name]]));

/** Shared source-bound natal inputs for the reference age-point and bounds methods. */
export async function computeNatalTimingSnapshot(key: 'agepoint' | 'distributions', chart: Data, settings: Data, signal?: AbortSignal): Promise<string> {
  const verified = buildVerifiedAstroRadix(chart);
  if (!verified.hasBirth) throw Error(verified.reason || '缺少真实本命盘');
  const raw = chart?.result?.chart || chart?.chart || {};
  const objects: Data[] = [...(Array.isArray(raw.objects) ? raw.objects : []), ...(Array.isArray(raw.angles) ? raw.angles : [])]
    .filter(finiteLon).map((point: Data) => ({ ...point, lon: Number(point.lon) }));
  const asc = objects.find(point => ['Asc', 'Ascendant', 'ASC'].includes(point.id))?.lon;
  if (!Number.isFinite(asc)) throw Error('本命盘缺少真实上升点');
  const natal = natalChatObjFrom(chart);
  if (!natal.params.birth && natal.params.date) natal.params.birth = `${String(natal.params.date).replace(/\//g, '-')} ${natal.params.time || ''}`.trim();
  if (signal?.aborted) throw Error('计算已取消');

  if (key === 'agepoint') {
    const opts = normalizeApSettings({ ...loadAgePointSettings(), ...pick(settings, ['apMethod', 'apEvents', 'apYear', 'apMaxAge']) });
    const planets = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
    const ids = opts.apEvents === 'full' ? [...planets, 'Uranus', 'Neptune', 'Pluto', 'North Node', 'Pars Fortuna', 'Asc', 'MC', 'Desc', 'IC'] : planets;
    if (!ids.every(id => objects.some(point => point.id === id))) throw Error('年龄点缺少所选事件需要的本命点位');
    const result: Data = await invokeAstroPredictiveNative('astro_predictive_native', { method: 'agepoint',
      params: { ...verified.params, ...opts, natalAsc: asc, natalObjects: objects } });
    if (signal?.aborted) throw Error('计算已取消');
    if (!Array.isArray(result?.points) || !result.points.length) throw Error('年龄点未返回真实推运数据');
    const { buildAgePointSnapshotText } = await import('./original/predictive/agePointSnapshot');
    return buildAgePointSnapshotText(natal, result, opts);
  }

  const opts = normalizeDistSettings({ ...loadDistSettings(), ...pick(settings, ['distReleaser', 'distMethod', 'distYear', 'distYears']) });
  const variant = Number(settings.termsVariant ?? settings.terms_variant ?? 0);
  if (![0, 1, 2, 3, 4].includes(variant)) throw Error('界推运使用的界表无效');
  const custom = variant === 4 ? parsePdCustomTerms(readSavedPdCustomTerms(chart, settings)) : null;
  const result: Data = await invokeAstroPredictiveNative('astro_predictive_native', { method: 'term_distributions',
    params: { ...verified.params, asc, objects, termsVariant: variant, ...opts,
      ...(custom ? { customTermsDay: custom.day, customTermsNight: custom.night } : {}) } });
  if (signal?.aborted) throw Error('计算已取消');
  if (!Array.isArray(result?.dist) || !result.dist.length) throw Error('界推运未返回真实推运数据');
  const { buildDistributionsSnapshotText } = await import('./original/predictive/distributionsSnapshot');
  return buildDistributionsSnapshotText(natal, result, opts);
}
