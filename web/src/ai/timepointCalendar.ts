import { placeFrom, validPlace } from '../renderers/liureng/liurenSource';
import { loadTongshuSettings } from '../platform/calendar/tongshuSettings';

type Technique = 'huangli' | 'tongshu';
import type { CaseTechniqueOutcome as Outcome } from './caseTechniqueComputation';
const cancelled = (signal?: AbortSignal) => { if (signal?.aborted) throw Error('计算已取消'); };

/** Civil-date almanacs use the same local builders and settings as the calendar page. */
export async function buildTimepointCalendar(chart: any, key: Technique, signal?: AbortSignal): Promise<Outcome> {
  try {
    cancelled(signal);
    const place = chart?.params && placeFrom(chart.params);
    if (chart?.recordType !== 'case' || !place || !validPlace(place)) throw Error('缺少有效的起课时间、时区或地点');
    const date = /^(\d{1,4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(place.date);
    const year = Number(date?.[1]);
    if (!date || year < 1583 || year > 9998) throw Error('时间日课暂支持公历 1583 至 9998 年');
    const month = Number(date[2]), day = Number(date[3]);
    const ymd = `${date[1].padStart(4, '0')}-${date[2].padStart(2, '0')}-${date[3].padStart(2, '0')}`;
    const hour = Number(place.time.split(':')[0]);
    let text: string;
    if (key === 'huangli') {
      const { buildHuangliSnapshotByDate } = await import('../platform/calendar/huangliSnapshot.js');
      cancelled(signal);
      text = buildHuangliSnapshotByDate(year, month, day, hour);
      if (!text?.includes('[起盘信息]') || !text.includes('[今日宜忌]')) throw Error('黄历日课不完整');
    } else {
      const settings = loadTongshuSettings();
      const { buildTongshuSnapshotText } = await import('./original/misc/tongshuSnapshot');
      cancelled(signal);
      text = buildTongshuSnapshotText(settings, ymd);
      if (!text?.includes('[通书择日]') || text.includes('该流派待实现')) throw Error('通书日课不完整');
    }
    if (/\bundefined\b|\bNaN\b/.test(text)) throw Error('日课包含无效数据');
    cancelled(signal);
    const origin = chart?.aiSource?.namespace === 'quick' ? '即时起课' : '按事盘时间补算';
    return { status: 'ready', content: text, sourceNote: `${origin}（民用日期${ymd}，时辰 ${place.time}）` };
  } catch (error) { return { status: 'missing', content: `未提供：${error instanceof Error ? error.message : String(error)}` }; }
}
