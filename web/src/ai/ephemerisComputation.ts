import { invokeUniversalBackendRpc } from '../platform/tauriBridge';
import { buildVerifiedAstroRadix, chartZoneCurrentCivil } from '../renderers/astroOriginalRadixParams';
import { classicalGlobalValue } from '../renderers/astroClassical/classicalChartGlobals.js';
import { buildEphemerisSnapshotText } from './original/astro/ephemerisSnapshot';
import { natalChatObjFrom } from './original/predictive/panelAdapters';

type Data = Record<string, any>;

/** Match the reference's chart-local 90-day window and full event endpoint. */
export async function computeEphemerisSnapshot(natal: Data, signal?: AbortSignal): Promise<string> {
  const verified = buildVerifiedAstroRadix(natal);
  if (!verified.hasBirth) throw Error(verified.reason || '缺少真实本命盘');
  const startDate = chartZoneCurrentCivil(new Date(), String(verified.params.zone)).date;
  const end = new Date(`${startDate}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 90);
  const endDate = end.toISOString().slice(0, 10);
  const eclipseTimeMode = String(classicalGlobalValue('eclipseTimeMode') || 'max');
  if (signal?.aborted) throw Error('计算已取消');
  const response: Data = await invokeUniversalBackendRpc('astroextra/ephemeris', {
    ...verified.params, startDate, endDate, includeTransits: true,
    ...(eclipseTimeMode === 'max' ? {} : { eclipseTimeMode }),
  });
  if (signal?.aborted) throw Error('计算已取消');
  if (response?.ResultCode != null && Number(response.ResultCode) !== 0) throw Error('星历计算失败');
  const result = response?.Result ?? response;
  if (!result || !['ingresses', 'stations', 'lunarPhases', 'eclipses', 'transitAspects']
    .every(key => Array.isArray(result[key]))) throw Error('星历事件数据不完整，食相或其他事件未取得');
  const text = buildEphemerisSnapshotText(natalChatObjFrom(natal), { startDate, endDate, includeTransits: true }, result);
  if (!text.trim()) throw Error('星历未取得可用事件');
  return text;
}
