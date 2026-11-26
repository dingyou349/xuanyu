import { invokeAstroPredictiveNative } from '../direction/astroPredictiveNativeRpc';
import { civilInputMomentWallMs } from '../platform/calendar/civilCalendar';
import { buildVerifiedAstroRadix, chartZoneCurrentCivil } from '../renderers/astroOriginalRadixParams';
import { buildReturnTimelineSnapshotText } from './original/astro/returnTimelineSnapshot';
import { natalChatObjFrom } from './original/predictive/panelAdapters';

type Data = Record<string, any>;

/** Reference automatic mount uses the current chart-local year and twelve rows. */
export async function computeReturnTimelineSnapshot(natal: Data, signal?: AbortSignal): Promise<string> {
  const verified = buildVerifiedAstroRadix(natal);
  if (!verified.hasBirth) throw Error(verified.reason || '缺少真实本命盘');
  const startYear = Number(chartZoneCurrentCivil(new Date(), String(verified.params.zone)).date.slice(0, 4));
  const count = 12;
  if (signal?.aborted) throw Error('计算已取消');
  const result: Data = await invokeAstroPredictiveNative('astro_predictive_native', {
    method: 'returns', params: { ...verified.params, startYear, count },
  });
  if (signal?.aborted) throw Error('计算已取消');
  const rows = result?.rows;
  const validMoment = (value: unknown) => typeof value === 'string'
    && /[ T]\d{1,2}:\d{2}/.test(value) && Number.isFinite(civilInputMomentWallMs(value));
  if (!Array.isArray(rows) || rows.length !== count || rows.some((row: Data, index: number) =>
    Number(row?.year) !== startYear + index || !validMoment(row?.solarReturn?.datetime)
      || !validMoment(row?.lunarReturn?.datetime))) {
    throw Error('太阳/月亮返照时间轴缺少年份或真实返照时刻');
  }
  const text = buildReturnTimelineSnapshotText(natalChatObjFrom(natal), { startYear, count }, rows);
  if (!text.trim()) throw Error('太阳/月亮返照时间轴未取得可用正文');
  return text;
}
