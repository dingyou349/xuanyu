import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import { placeFrom, validPlace } from '../renderers/liureng/liurenSource';

type Technique = 'jingjue' | 'taixuan';
import type { CaseTechniqueOutcome as Outcome } from './caseTechniqueComputation';
const cancelled = (signal?: AbortSignal) => { if (signal?.aborted) throw Error('计算已取消'); };
const parts = (date: string, time: string) => {
  const d = /^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})$/.exec(date);
  const t = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(time);
  return d && t ? [Number(d[1]), Number(d[2]), Number(d[3]), Number(t[1]), Number(t[2]), Number(t[3] || 0)] : null;
};

/** Match the reference's minute-derived seed, including its BCE distinction. */
export function referenceTimeSeed(date: string, time: string): number {
  const p = parts(date, time);
  if (!p) throw Error('起课时间无效');
  const [year, month, day, hour, minute] = p;
  return (((year >= 0 ? year : Math.abs(year) + 5) * 10000 + month * 100 + day) * 10000 + hour * 100 + minute) % 1000000000;
}

export async function buildTimepointSeeded(chart: any, technique: Technique, signal?: AbortSignal): Promise<Outcome> {
  try {
    cancelled(signal);
    const place = chart?.params && placeFrom(chart.params);
    if (chart?.recordType !== 'case' || !place || !validPlace(place)) throw Error('缺少有效的起课时间、时区或地点');
    const boundary = technique === 'taixuan' ? {
      after23NewDay: Boolean(defaultAfter23NewDay()), lateZiHourUseNextDay: Boolean(defaultLateZiHourUseNextDay()),
    } : undefined;
    const seed = referenceTimeSeed(place.date, place.time);
    const { calculateChartNative } = await import('../platform/tauriBridge');
    cancelled(signal);
    const response = await calculateChartNative<any>({ kind: technique, name: `${technique === 'jingjue' ? '荆诀' : '太玄'}同课`, params: {
      date: place.date, time: place.time, zone: place.zone, latitude: place.latitude, longitude: place.longitude,
      gender: chart.params.gender === 'female' ? 'female' : 'male', options: { seed, ...boundary },
    } });
    cancelled(signal);
    const pan = response?.result, actualParts = parts(String(pan?.dateStr || ''), String(pan?.timeStr || ''));
    const sourceParts = parts(place.date, place.time), text = pan?.snapshot;
    if (!sourceParts || !actualParts || sourceParts.some((n, i) => n !== actualParts[i]) || pan?.seed !== seed ||
        typeof text !== 'string' || !text.includes(`起筮种子：${seed}`) || /\bundefined\b|\bNaN\b/.test(text))
      throw Error('起课结果与当前时间或种子不一致');
    let content = text;
    if (technique === 'jingjue') {
      const cast = pan?.jingjue, rem = cast?.remainders;
      if (cast?.seed !== seed || !Array.isArray(rem) || rem.length !== 3 || rem.some((n: unknown) => !Number.isInteger(n) || Number(n) < 1 || Number(n) > 4) ||
          cast.key !== rem.join('') || !cast?.gua?.name || !cast?.gua?.text ||
          !['[起课]', '[卦辞]', '[三分]', `卦键：${cast.key}`, `干卦：${cast.gua.name}`].every(part => text.includes(part)))
        throw Error('荆诀盘面不完整');
    } else {
      const cast = pan?.taixuan, digits = cast?.digits, lines = cast?.allLines;
      if (!Array.isArray(digits) || digits.length !== 4 || digits.some((n: unknown) => !Number.isInteger(n) || Number(n) < 1 || Number(n) > 3) ||
          Number(digits.join('')) !== cast?.guaNumber || !cast?.gua?.name || !cast?.gua?.text ||
          !Array.isArray(lines) || lines.length !== 9 || lines.some((line: any) => typeof line?.name !== 'string' || !line.name.trim() || typeof line?.content !== 'string' || !line.content.trim()) ||
          !['[起盘]', '[玄首]', '[方州部家]', '[表]', `筮得：${cast.guaNumber}`, `首：${cast.gua.name}`].every(part => text.includes(part)))
        throw Error('太玄盘面不完整');
      content += `\n\n[太玄经全文]\n当值首：${cast.gua.name}\n${lines.map((line: any) => `◆ ${line.name}：${line.content}`).join('\n')}`;
    }
    const origin = chart?.aiSource?.namespace === 'quick' ? '即时起课' : '按事盘时间补算';
    const boundaryText = boundary ? `；${boundary.after23NewDay ? '23' : '24'} 时换日、晚子时${boundary.lateZiHourUseNextDay ? '次日' : '当日'}干` : '';
    return { status: 'ready', content, sourceNote: `${origin}（按起课分钟派生种子${boundaryText}）` };
  } catch (error) { return { status: 'missing', content: `未提供：${error instanceof Error ? error.message : String(error)}` }; }
}
