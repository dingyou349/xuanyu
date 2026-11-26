import { LABELS, METHODS, OPTIONS, timeLordFields } from '../direction/timeLordOptions';
import { ZODIAC_SIGNS } from '../renderers/astro/astroConstants';
import { buildCurrentMomentLines, buildPredictiveBirthHeaderLines, msg } from './original/astro/astroAiSnapshot';
import { TIME_LORD_YEAR_TYPES } from './original/astro/timeLordYears';
import { natalChatObjFrom } from './original/predictive/panelAdapters';

type Row = {
  lord?: string; sub?: string; sign?: number; startAge?: number; endAge?: number; start?: string; end?: string;
  children?: Row[]; age?: number; date?: string; point?: string; aspect?: number; side?: string; at?: number;
  day?: number; arc?: number; afterDays?: number;
};
type EchoField = 'order' | 'mode' | 'dayTable' | 'releaser' | 'variant' | 'time' | 'reverse' | 'rateKind' | 'startPoint' | 'basis';
export type TimeLordResult = {
  technique: string;
  method: string;
  kind: 'periods' | 'events';
  rows: Row[];
  currentIndex: number;
  target?: string;
  startLord?: string;
  hourLord?: string;
  yearType?: string;
  polar?: boolean;
  pastEnd?: boolean;
} & Partial<Record<Exclude<EchoField, 'reverse'>, string>> & { reverse?: boolean };

export function validTimeLordResult(value: unknown, method: string): value is TimeLordResult {
  const result = value as TimeLordResult | null;
  return Boolean(result && result.technique === 'timelords' && result.method === method && ['periods', 'events'].includes(result.kind) &&
    Array.isArray(result.rows) && Number.isInteger(result.currentIndex) && result.currentIndex >= -1 && result.currentIndex < result.rows.length);
}

// StarQue 3.14 timeLordTables.js supplies the longer captions in the snapshot.
const METHOD_NOTES: Record<typeof METHODS[number][0], string> = {
  turn: '一年一段,沿所选次序循环',
  orb: '从出生时的行星时主起,一年一段',
  annual: '每个太阳返照一段,年主 = 当年小限主,子段按天数表分',
  quarters: '段长 = 小年 × 90 日,沿黄经序走,每轮起点后移三位',
  monomoiria: '从月亮所在度的单度主起,年数 = 迦勒底序位,合 28 年一轮',
  moonnine: '从月亮所在座起逐座,每座 9 年',
  nineparts: '上升点每走 1°06′40″ 换一段,段主取九分度主与三分子主',
  moving: '一个点从起始位置按黄道匀速前进,走到各点的相位位置记一件事',
  devages: '十二段依次 2 到 13 年,合 90 年,把盘上各点换成年龄',
  diurnal: '移动点从上升起顺时针走,依次过 12、11 … 1 宫',
  lifetime: '盘面一周按对数时标换成一生,越早的年份占的弧越大;上升是起点,天顶与各星、宫头、座首为目标,同一位置只列一行',
  moondays: '第 3、7、40 日:月亮到达本命月加 30°、90°、180° 的时刻。改进档取离该日最近的那次到达(第 40 日约在生后第 41 天,是第二次到冲),经典档取第一次到达',
};

const ECHO_FIELDS: Record<string, ReadonlyArray<readonly [EchoField, string]>> = {
  turn: [['order', 'turnOrder']],
  orb: [['mode', 'orbMode']],
  annual: [['dayTable', 'annualDays'], ['order', 'annualOrder']],
  quarters: [['releaser', 'releaser']],
  moonnine: [['variant', 'variant']],
  nineparts: [['time', 'nineTime'], ['reverse', 'nineReverse'], ['variant', 'variant']],
  moving: [['rateKind', 'rateKind'], ['startPoint', 'movingStart']],
  devages: [['basis', 'devBasis'], ['variant', 'variant']],
  diurnal: [['mode', 'diurnalMode'], ['variant', 'variant']],
  moondays: [['variant', 'variant']],
};
const ASPECT_NAMES: Record<number, string> = { 0: '合', 60: '六合', 90: '刑', 120: '拱', 180: '冲' };
const YEAR_LABELS: Record<string, { label: string }> = {
  ...TIME_LORD_YEAR_TYPES,
  bija: { label: 'Bija 年（365.2588 日）' },
  bijaClassic: { label: 'Bija 年 · 经典（366.2564 日）' },
};

function formatNumber(value: unknown): string {
  const number = Number(value);
  return Number.isFinite(number) ? number.toFixed(2) : '-';
}

function dateOnly(value: unknown): string {
  return String(value || '-').trim().split(/[ T]/)[0]!;
}

function signName(index: number): string {
  return msg(ZODIAC_SIGNS[index]?.id) || '-';
}

function pointName(id = ''): string {
  if (id === 'MC') return '天顶';
  if (id === 'Syzygy') return '产前朔望';
  const house = /^House(\d+)$/.exec(id);
  if (house) return `第 ${house[1]} 宫头`;
  const sign = /^sign:(\d+)$/.exec(id);
  if (sign) return `${signName(Number(sign[1]))}头`;
  return msg(id) || '-';
}

function formatLord(row: Row): string {
  const name = pointName(row.lord);
  if (row.sign != null) return `${signName(row.sign)}(${name})`;
  if (row.sub) return `${name} / ${pointName(row.sub)}`;
  return name;
}

function formatEventName(row: Row): string {
  const name = pointName(row.point);
  if (row.aspect == null) return name;
  const aspect = ASPECT_NAMES[row.aspect] || `${row.aspect}°`;
  const side = row.side ? (row.side === 'S' ? '(左)' : '(右)') : '';
  return `${name} ${aspect}${side}`;
}

function echoLines(result: TimeLordResult): string[] {
  const active = timeLordFields({ method: result.method, devBasis: result.basis ?? '' });
  const lines: string[] = [];
  const year = result.yearType && YEAR_LABELS[result.yearType];
  if (year && (active.includes('yearType') || active.includes('movingYear'))) lines.push(`年长：${year.label}`);
  for (const [echo, field] of ECHO_FIELDS[result.method] ?? []) {
    if (!active.includes(field)) continue;
    const value = result[echo];
    const key = field === 'nineReverse' && typeof value === 'boolean' ? String(Number(value)) : value;
    const option = OPTIONS[field]?.find(item => item.value === key);
    if (!option) continue;
    const label = field === 'releaser' || field === 'movingStart' ? pointName(option.value)
      : option.label.replaceAll('（', '(').replaceAll('）', ')').replaceAll('／', '/');
    lines.push(`${LABELS[field]}：${label}`);
  }
  if (result.polar) lines.push('极圈内斜升不单调,上升时档不成立,已改按度数');
  return lines;
}

/** The same snapshot is used for the open page and an automatic AI mount. */
export function buildTimeLordSnapshot(chart: unknown, result: TimeLordResult, settings: Record<string, string>): string {
  if (!validTimeLordResult(result, settings.method) || !result.rows.length) return '';
  const method = METHODS.find(item => item[0] === result.method);
  if (!method) return '';
  const moonDays = result.method === 'moondays';
  const lines = ['[时主轮转]', `方法：${method[1]}(${METHOD_NOTES[method[0]]})`];
  if (!moonDays) lines.push(`目标时刻：${result.target || '-'}`);
  lines.push(...echoLines(result));
  if (result.startLord) lines.push(`起始星：${pointName(result.startLord)}`);
  if (result.hourLord) lines.push(`出生行星时主(不等时)：${pointName(result.hourLord)}`);

  const index = result.currentIndex;
  if (result.kind === 'periods') {
    lines.push('', '[当前时段]');
    const current = result.rows[index];
    if (current) {
      lines.push(`${formatLord(current)},${formatNumber(current.startAge)} 至 ${formatNumber(current.endAge)} 岁,${dateOnly(current.start)} 至 ${dateOnly(current.end)}`);
      if (current.children?.length) {
        const subs = current.children.map(row => `${formatLord(row)} ${dateOnly(row.start)} 起`);
        lines.push(`子段：${subs.join(';')}`);
      }
    } else {
      lines.push('目标时刻不在列表范围内');
    }
    lines.push('', '[后续]');
    if (!result.pastEnd) {
      for (const row of result.rows.slice(index + 1, index + 9)) {
        lines.push(`${formatLord(row)}:${dateOnly(row.start)} 起,${formatNumber(row.startAge)} 岁`);
      }
    }
  } else if (moonDays) {
    lines.push('', '三个时刻:');
    for (const row of result.rows) {
      const days = Number.isFinite(Number(row.afterDays)) ? Number(row.afterDays) : Number(row.age) * 365.2422;
      lines.push(`第 ${row.day} 日:月亮到本命月加 ${row.arc}°,生后 ${formatNumber(days)} 天,${dateOnly(row.date)}`);
    }
  } else {
    lines.push('', '[当前时段]');
    const last = index < 0 ? result.rows.at(-1) : result.rows[index - 1];
    lines.push(last ? `最近一件：${formatEventName(last)} ${formatNumber(last.age)} 岁,${dateOnly(last.date)}` : '目标时刻之前没有事件');
    lines.push('', '[后续]');
    if (index >= 0) {
      for (const row of result.rows.slice(index, index + 8)) {
        lines.push(`${formatEventName(row)}:${formatNumber(row.age)} 岁,${dateOnly(row.date)}`);
      }
    }
  }
  const natal = natalChatObjFrom(chart);
  return [
    ...buildPredictiveBirthHeaderLines(natal),
    ...lines,
    '',
    ...buildCurrentMomentLines(natal, []),
    '[方法说明]',
    '时主轮转：把人生时间分给某颗星或某个座,或把盘上的点换成年龄。期表类(轮主、轨主、年度分配、月相四分、月亮单度主、月亮九年、九分主)看当前段的主星;事件类(匀速点、发展年龄、周日象限、对数时标、月亮日)看被走到的点。',
    '段起点 = 出生 + 累计年数 × 年长;年度分配以真实太阳返照时刻为段起点。',
    '读法：当前段主星的本命状态定这段时间的基调,子段主星定其中的小阶段;事件类以走到的点及相位论当年主题。',
  ].join('\n').trim();
}
