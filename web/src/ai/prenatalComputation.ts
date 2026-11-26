import { invokeAstroPredictiveNative } from '../direction/astroPredictiveNativeRpc';
import { calculatePrenatalChart, rawPrenatalChart } from '../direction/prenatalChart';
import { civilInputDateToSlash, civilInputMomentWallMs } from '../platform/calendar/civilCalendar';
import { buildVerifiedAstroRadix } from '../renderers/astroOriginalRadixParams';
import { buildPrenatalSyzygySnapshotText } from './original/astro/prenatalSyzygySnapshot';
import { natalChatObjFrom } from './original/predictive/panelAdapters';

type Data = Record<string, any>;

/** Compute the actual prenatal event, then a separate chart at that instant. */
export async function computePrenatalSnapshot(natal: Data, signal?: AbortSignal): Promise<string> {
  const verified = buildVerifiedAstroRadix(natal);
  if (!verified.hasBirth) throw Error(verified.reason || '缺少真实本命盘');
  if (signal?.aborted) throw Error('计算已取消');
  const syzygy: Data = await invokeAstroPredictiveNative('astro_predictive_native', {
    method: 'prenatal_syzygy', params: verified.params,
  });
  if (signal?.aborted) throw Error('计算已取消');
  const datetime = String(syzygy?.datetime || '').trim();
  const parts = /^([+-]?\d{1,6}[-/]\d{1,2}[-/]\d{1,2})[ T](\d{1,2}:\d{2}(?::\d{2})?)$/.exec(datetime);
  const eventMs = civilInputMomentWallMs(datetime);
  const birthMs = civilInputMomentWallMs(`${verified.params.date} ${verified.params.time}`);
  if (!['new', 'full'].includes(syzygy?.type) || !parts || !Number.isFinite(eventMs)
    || !Number.isFinite(birthMs) || eventMs > birthMs || !Number.isFinite(Number(syzygy.daysBeforeBirth))
    || Number(syzygy.daysBeforeBirth) < 0 || !['Sun', 'Moon'].includes(syzygy.hylegBody)
    || !syzygy.hylegSign || !Number.isFinite(Number(syzygy.hylegSignlon))) {
    throw Error('未取得有效的产前朔望时刻和取度');
  }
  const derived = await calculatePrenatalChart(verified.params, { date: civilInputDateToSlash(parts[1]), time: parts[2] });
  if (signal?.aborted) throw Error('计算已取消');
  const chart = rawPrenatalChart(derived);
  if (!Array.isArray(chart?.objects) || !chart.objects.length) throw Error('产前朔望盘缺少真实星体位置');
  const text = buildPrenatalSyzygySnapshotText(natalChatObjFrom(natal), syzygy, { chart });
  if (!text.trim()) throw Error('产前朔望未取得可用正文');
  return text;
}
