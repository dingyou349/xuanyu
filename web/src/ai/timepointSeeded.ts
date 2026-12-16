import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import { assertTimepointActive as cancelled, requireTimepointPlace, timepointDateParts, timepointMissing, timepointOrigin, timepointTimeParts, type CaseTechniqueOutcome as Outcome } from './caseTechniqueComputation';

type Technique = 'jingjue' | 'taixuan';
const parts = (date: string, time: string) => {
  const d = timepointDateParts(date), t = timepointTimeParts(time);
  return d && t ? [...d, ...t] : null;
};

/** Match the reference's minute-derived seed, including its BCE distinction. */
export function referenceTimeSeed(date: string, time: string): number {
  const p = parts(date, time);
  if (!p) throw Error('起课时间无效');
  const [year, month, day, hour, minute] = p;
  return (((year >= 0 ? year : Math.abs(year) + 5) * 10000 + month * 100 + day) * 10000 + hour * 100 + minute) % 1000000000;
}

type DataRecord = Record<string, unknown>;
const asRec = (value: unknown): DataRecord => value && typeof value === 'object' && !Array.isArray(value) ? (value as DataRecord) : {};

export async function buildTimepointSeeded(chart: unknown, technique: Technique, signal?: AbortSignal): Promise<Outcome> {
  try {
    const chartRec = asRec(chart);
    const chartParams = asRec(chartRec.params);
    const place = requireTimepointPlace(chartRec, signal);
    const boundary = technique === 'taixuan' ? {
      after23NewDay: Boolean(defaultAfter23NewDay()), lateZiHourUseNextDay: Boolean(defaultLateZiHourUseNextDay()),
    } : undefined;
    const seed = referenceTimeSeed(place.date, place.time);
    const { calculateChartNative } = await import('../platform/tauriBridge');
    cancelled(signal);
    const response = await calculateChartNative<DataRecord>({ kind: technique, name: `${technique === 'jingjue' ? '荆诀' : '太玄'}同课`, params: {
      date: place.date, time: place.time, zone: place.zone, latitude: place.latitude, longitude: place.longitude,
      gender: chartParams.gender === 'female' ? 'female' : 'male', options: { seed, ...boundary },
    } });
    cancelled(signal);
    const pan = asRec(response?.result), actualParts = parts(String(pan.dateStr || ''), String(pan.timeStr || ''));
    const sourceParts = parts(place.date, place.time), text = pan.snapshot;
    if (!sourceParts || !actualParts || sourceParts.some((n, i) => n !== actualParts[i]) || pan.seed !== seed ||
        typeof text !== 'string' || !text.includes(`起筮种子：${seed}`) || /\bundefined\b|\bNaN\b/.test(text))
      throw Error('起课结果与当前时间或种子不一致');
    let content = text;
    if (technique === 'jingjue') {
      const cast = asRec(pan.jingjue), rem = cast.remainders, gua = asRec(cast.gua);
      if (cast.seed !== seed || !Array.isArray(rem) || rem.length !== 3 || rem.some((n: unknown) => !Number.isInteger(n) || Number(n) < 1 || Number(n) > 4) ||
          cast.key !== rem.join('') || !gua.name || !gua.text ||
          !['[起课]', '[卦辞]', '[三分]', `卦键：${cast.key}`, `干卦：${gua.name}`].every(part => text.includes(part)))
        throw Error('荆诀盘面不完整');
    } else {
      const cast = asRec(pan.taixuan), digits = cast.digits, lines = cast.allLines, gua = asRec(cast.gua);
      if (!Array.isArray(digits) || digits.length !== 4 || digits.some((n: unknown) => !Number.isInteger(n) || Number(n) < 1 || Number(n) > 3) ||
          Number(digits.join('')) !== cast.guaNumber || !gua.name || !gua.text ||
          !Array.isArray(lines) || lines.length !== 9 || lines.some((rawLine: unknown) => {
            const line = asRec(rawLine);
            return typeof line.name !== 'string' || !line.name.trim() || typeof line.content !== 'string' || !line.content.trim();
          }) ||
          !['[起盘]', '[玄首]', '[方州部家]', '[表]', `筮得：${cast.guaNumber}`, `首：${gua.name}`].every(part => text.includes(part)))
        throw Error('太玄盘面不完整');
      content += `\n\n[太玄经全文]\n当值首：${gua.name}\n${lines.map((rawLine: unknown) => { const line = asRec(rawLine); return `◆ ${line.name}：${line.content}`; }).join('\n')}`;
    }
    const boundaryText = boundary ? `；${boundary.after23NewDay ? '23' : '24'} 时换日、晚子时${boundary.lateZiHourUseNextDay ? '次日' : '当日'}干` : '';
    return { status: 'ready', content, sourceNote: `${timepointOrigin(chartRec)}（按起课分钟派生种子${boundaryText}）` };
  } catch (error) { return timepointMissing(error); }
}
