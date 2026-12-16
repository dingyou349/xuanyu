import { computeLiuyaoCase } from '../platform/liuyao/compute';
import { liuyaoCastLabel, liuyaoCastSignature, readLiuyaoCastFields } from '../platform/liuyao/castFields';
import { readLiuyaoCaseSettings } from '../platform/liuyao/caseSettings';
import { getDoctrine, loadDoctrine } from '../platform/liuyao/data/liuyaoDoctrineCache.js';
import { loadLiuyaoCastScriptures, type GuaScripture } from '../platform/liuyao/guaScripture';
import type { LiuYaoSnapshotInput } from '../renderers/liuyao/liuyaoSnapshotText';
import { buildReferenceLiuyaoCaseText } from './referenceLiuyaoCaseText';

type Outcome = { status: 'ready' | 'missing'; content: string; sourceNote?: string };
const missing = (reason: string): Outcome => ({ status: 'missing', content: `未提供：${reason}` });

type SavedReading = {
  input: LiuYaoSnapshotInput;
  sourceNote: string;
};

type DataRecord = Record<string, unknown>;
const asRec = (value: unknown): DataRecord => value && typeof value === 'object' && !Array.isArray(value) ? (value as DataRecord) : {};

function prepareSavedReading(chart: unknown): SavedReading | { error: string } {
  try {
    const chartRec = asRec(chart);
    const params = chartRec.params;
    if (!params || typeof params !== 'object') return { error: '六爻事盘缺少起卦参数' };
    const paramsRec = asRec(params);
    const options = asRec(paramsRec.options);
    const pick = (key: string) => options[key] !== undefined ? options[key] : paramsRec[key];
    const settings = readLiuyaoCaseSettings(pick('liuyaoSettings'));
    if (settings.status !== 'valid') return { error: '六爻事盘没有可确认的已存流派设置' };
    if (pick('timeAlg') === undefined || pick('after23NewDay') === undefined || pick('lateZiHourUseNextDay') === undefined)
      return { error: '六爻事盘缺少已存时间口径' };
    const inputs = readLiuyaoCastFields(pick);
    const mode = inputs.castMode;
    let frozen: { lines: number[]; moving: number[] } | null = null;
    if (mode !== 'time') {
      const raw = pick('liuyaoFrozenCast');
      if (typeof raw !== 'string') return { error: '非时间卦缺少已保存的冻结卦象' };
      const parsed = asRec(JSON.parse(raw));
      if (parsed.version !== 1 || parsed.signature !== liuyaoCastSignature(inputs) ||
          !Array.isArray(parsed.lines) || parsed.lines.length !== 6 || !parsed.lines.every((line: unknown) => line === 0 || line === 1) ||
          !Array.isArray(parsed.moving) || !parsed.moving.every((line: unknown) => Number.isInteger(line) && Number(line) >= 1 && Number(line) <= 6) ||
          new Set(parsed.moving).size !== parsed.moving.length) return { error: '已保存卦象无效或与起卦输入不一致' };
      frozen = { lines: parsed.lines as number[], moving: parsed.moving as number[] };
    }
    const { options: _options, ...base } = paramsRec;
    const longitude = pick('lon') ?? pick('longitude');
    const latitude = pick('lat') ?? pick('latitude');
    const result = computeLiuyaoCase({ ...base, ...inputs, lon: longitude as string | number | undefined, lat: latitude as string | number | undefined,
      timeAlg: pick('timeAlg') as number | undefined, after23NewDay: pick('after23NewDay') as number | boolean | undefined, lateZiHourUseNextDay: pick('lateZiHourUseNextDay') as number | boolean | undefined,
      castMode: (frozen ? 'manual' : mode) as 'coins' | 'custom' | 'manual' | 'number' | 'time' | 'yarrow', ...(frozen ? { lines: frozen.lines, moving: frozen.moving } : {}), liuyaoSettings: settings.settings });
    if (!result.ok || !result.analysis || !result.cast || !result.context || !result.nongli) return { error: result.error || '未取得完整的六爻结果' };
    const cast = frozen ? { ...result.cast, mode } : result.cast;
    return {
      input: { result: result.analysis, cast, nongli: result.nongli, context: result.context,
        params: { ...paramsRec, longitude, latitude, gender: pick('gender') }, castMode: mode, settings: settings.settings },
      sourceNote: `已存六爻事盘（${liuyaoCastLabel(mode) || mode}；${frozen ? '按保存的冻结卦象恢复' : '按保存的时间口径重算'}）`,
    };
  } catch { return { error: '六爻事盘的已存参数或卦象无效' }; }
}

function renderSavedReading(reading: SavedReading, scriptures?: (GuaScripture | undefined)[]): Outcome {
  try {
    const content = buildReferenceLiuyaoCaseText({ ...reading.input, doctrine: getDoctrine() }, scriptures);
    return content.trim() ? { status: 'ready', content, sourceNote: reading.sourceNote } : missing('六爻结果未通过一致性校验');
  } catch { return missing('六爻事盘的已存参数或卦象无效'); }
}

/** Synchronous replay for callers that already own their report lifecycle. */
export function buildSavedLiuyaoContext(chart: unknown): Outcome {
  const reading = prepareSavedReading(chart);
  return 'error' in reading ? missing(reading.error) : renderSavedReading(reading);
}

/** Mount the archived cast with the same scriptures as the hexagram inspector. */
export async function buildSavedLiuyaoMountContext(chart: unknown): Promise<Outcome> {
  const reading = prepareSavedReading(chart);
  if ('error' in reading) return missing(reading.error);
  const { cast } = reading.input;
  const [scriptures] = await Promise.all([loadLiuyaoCastScriptures(cast.lines, cast.moving), loadDoctrine()]);
  return renderSavedReading(reading, scriptures);
}
