import { TAIYI_ACCUM_OPTIONS, TAIYI_STYLE_OPTIONS } from '../platform/taiyi/compute';
import { buildTaiyiDisplaySnapshot } from '../platform/taiyi/displaySnapshot';
import { canonicalSourceValue } from './sourceIdentity';

type Outcome = { status: 'ready' | 'missing'; content: string };
const missing = (reason: string): Outcome => ({ status: 'missing', content: `未提供：${reason}` });

function moment(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  return /^-?\d{1,5}-\d{2}-\d{2} \d{2}:\d{2}(?::\d{2})?$/.test(value)
    ? / \d{2}:\d{2}$/.test(value) ? `${value}:00` : value : null;
}

export function hasCompleteTaiyiPalaces(pan: any): boolean {
  const rows = Array.isArray(pan?.palace16) ? pan.palace16 : [];
  const names = new Set(rows.map((row: any) => row?.palace));
  return rows.length === 17 && '子丑艮寅卯辰巽巳午未坤申酉戌乾亥中'.split('').every(name => names.has(name));
}

export function taiyiCaseCalculationKey(params: any, source: unknown, school: unknown): string {
  const entered = moment(`${params?.date || ''} ${params?.time || ''}`);
  return canonicalSourceValue([{ ...params, ...(entered ? { time: entered.split(' ')[1] } : {}) }, source, school]);
}

/** Only the immutable result and saved options of this Taiyi case can supply its facts. */
export function buildSavedTaiyiContext(chart: any): Outcome {
  try {
    if (chart?.recordType !== 'case' || chart.kind !== 'taiyi' || chart.settings?.schema !== 'taiyi-case-v1')
      return missing('不是可确认的太乙事盘');
    const params = chart.params, options = params?.options, pan = chart.result;
    if (!params || !options || !pan || typeof pan !== 'object' || !pan.ganzhi ||
        !hasCompleteTaiyiPalaces(pan) || !Array.isArray(pan.sections))
      return missing('太乙事盘缺少完整盘面或保存口径');
    if (chart.settings.calculationKey !== undefined && chart.settings.calculationKey !==
        taiyiCaseCalculationKey(params, chart.settings.source, chart.settings.school))
      return missing('太乙事盘的流派或计算设置与保存口径不一致');
    const enteredTime = moment(`${params.date || ''} ${params.time || ''}`);
    const calculatedTime = moment(`${pan.dateStr || ''} ${pan.timeStr || ''}`);
    // True solar time can cross midnight; the backend records the user's input
    // in clockTime and the time actually used for the pan in calculationTime.
    const clockMatches = enteredTime && calculatedTime && (pan.clockTime ? moment(pan.clockTime) === enteredTime : calculatedTime === enteredTime);
    const calculatedMatches = options.timeBasis === 'trueSolar'
      ? (!pan.calculationTime || moment(pan.calculationTime) === calculatedTime) && (!pan.realSunTime || moment(pan.realSunTime) === calculatedTime)
      : calculatedTime === enteredTime && (!pan.calculationTime || moment(pan.calculationTime) === calculatedTime);
    if (!clockMatches || !calculatedMatches || Number(pan.style) !== Number(options.style) || Number(pan.tn) !== Number(options.tn))
      return missing('太乙事盘的时间或计类与保存盘面不一致');
    const style = (TAIYI_STYLE_OPTIONS as any[]).find(item => Number(item.value) === Number(options.style))?.label ??
      (Number(options.style) === 5 ? '太乙命法' : undefined);
    const method = (TAIYI_ACCUM_OPTIONS as any[]).find(item => Number(item.value) === Number(options.tn))?.label;
    const source = chart.settings.source;
    if (!style || !method || !['backend', 'local'].includes(source) || !['direct', 'trueSolar'].includes(options.timeBasis) ||
        ![0, 1, false, true].includes(options.after23NewDay) || ![0, 1, false, true].includes(options.gameTheory))
      return missing('太乙事盘缺少可确认的计类或时间口径');
    const game = Number(options.style) === 5 ? '命法不适用' : Number(options.gameTheory) === 0 ? '关闭'
      : pan.sections.some((section: any) => section?.title === '博弈' && Array.isArray(section.rows) && section.rows.length) ? '开启' : '开启（本次未算博弈）';
    const content = buildTaiyiDisplaySnapshot({ ...pan, options: { styleLabel: style, accumLabel: method, methodLabel: method,
      sexLabel: pan.zhao || '', timeBasisLabel: options.timeBasis === 'trueSolar' ? '真太阳时' : '直接时间',
      daySwitchLabel: source === 'backend' ? (options.after23NewDay ? '23点算第二天' : '24点算第二天') : '本地兜底', gameTheoryLabel: game } });
    if (!content?.trim() || /\bundefined\b|\bNaN\b/.test(content)) return missing('太乙事盘无法生成完整快照');
    return { status: 'ready', content };
  } catch { return missing('太乙事盘的保存盘面或口径无效'); }
}
