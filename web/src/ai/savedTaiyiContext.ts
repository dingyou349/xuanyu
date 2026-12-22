import {
  TAIYI_ACCUM_OPTIONS,
  TAIYI_DAY_CONST_OPTIONS,
  TAIYI_STYLE_OPTIONS,
  TAIYI_YEAR_BOUND_OPTIONS,
  resolveTaiyiDayConst,
  resolveTaiyiYearBound,
} from '../platform/taiyi/compute';
import { buildTaiyiDisplaySnapshot } from '../platform/taiyi/displaySnapshot';
import { canonicalSourceValue } from './sourceIdentity';

type Outcome = { status: 'ready' | 'missing'; content: string };
const missing = (reason: string): Outcome => ({ status: 'missing', content: `未提供：${reason}` });

function moment(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  return /^-?\d{1,5}-\d{2}-\d{2} \d{2}:\d{2}(?::\d{2})?$/.test(value)
    ? / \d{2}:\d{2}$/.test(value) ? `${value}:00` : value : null;
}

type DataRecord = Record<string, unknown>;
const asRec = (value: unknown): DataRecord => value && typeof value === 'object' && !Array.isArray(value) ? (value as DataRecord) : {};

export function hasCompleteTaiyiPalaces(pan: unknown): boolean {
  const panRec = asRec(pan);
  const rows = Array.isArray(panRec.palace16) ? panRec.palace16 : [];
  const names = new Set(rows.map((row: unknown) => asRec(row).palace));
  return rows.length === 17 && '子丑艮寅卯辰巽巳午未坤申酉戌乾亥中'.split('').every(name => names.has(name));
}

function hasLegacyShijiCoord(school: unknown): school is Record<string, unknown> {
  return Boolean(school && typeof school === 'object' && !Array.isArray(school) && Object.hasOwn(school, 'shijiCoord'));
}

export function stripLegacyTaiyiSchool(school: unknown): unknown {
  if (!hasLegacyShijiCoord(school)) return school;
  const { shijiCoord: _legacy, ...rest } = school;
  return rest;
}

function rawTaiyiCaseCalculationKey(params: unknown, source: unknown, school: unknown): string {
  const p = asRec(params);
  const entered = moment(`${p.date || ''} ${p.time || ''}`);
  return canonicalSourceValue([{ ...p, ...(entered ? { time: entered.split(' ')[1] } : {}) }, source, school]);
}

export function taiyiCaseCalculationKey(params: unknown, source: unknown, school: unknown): string {
  return rawTaiyiCaseCalculationKey(params, source, stripLegacyTaiyiSchool(school));
}

/** Only the immutable result and saved options of this Taiyi case can supply its facts. */
export function buildSavedTaiyiContext(chart: unknown): Outcome {
  try {
    const chartRec = asRec(chart);
    const settings = asRec(chartRec.settings);
    if (chartRec.recordType !== 'case' || chartRec.kind !== 'taiyi' || settings.schema !== 'taiyi-case-v1')
      return missing('不是可确认的太乙事盘');
    const params = asRec(chartRec.params), options = asRec(params.options), pan = asRec(chartRec.result);
    if (!chartRec.params || !params.options || !chartRec.result || typeof chartRec.result !== 'object' || !pan.ganzhi ||
        !hasCompleteTaiyiPalaces(pan) || !Array.isArray(pan.sections))
      return missing('太乙事盘缺少完整盘面或保存口径');
    const savedKey = settings.calculationKey;
    if (savedKey !== undefined) {
      const normalizedKey = taiyiCaseCalculationKey(params, settings.source, settings.school);
      const legacyMatch = hasLegacyShijiCoord(settings.school)
        && savedKey === rawTaiyiCaseCalculationKey(params, settings.source, settings.school);
      if (savedKey !== normalizedKey && !legacyMatch)
        return missing('太乙事盘的流派或计算设置与保存口径不一致');
    }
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
    const style = TAIYI_STYLE_OPTIONS.find((item: unknown) => Number(asRec(item).value) === Number(options.style))?.label ??
      (Number(options.style) === 5 ? '太乙命法' : undefined);
    const method = TAIYI_ACCUM_OPTIONS.find((item: unknown) => Number(asRec(item).value) === Number(options.tn))?.label;
    const source = String(settings.source || '');
    if (!style || !method || !['backend', 'local'].includes(source) || !['direct', 'trueSolar'].includes(String(options.timeBasis || '')) ||
        ![0, 1, false, true].includes(options.after23NewDay as number | boolean) || ![0, 1, false, true].includes(options.gameTheory as number | boolean))
      return missing('太乙事盘缺少可确认的计类或时间口径');
    const game = Number(options.style) === 5 ? '命法不适用' : Number(options.gameTheory) === 0 ? '关闭'
      : pan.sections.some((section: unknown) => {
          const sec = asRec(section);
          return sec.title === '博弈' && Array.isArray(sec.rows) && sec.rows.length;
        }) ? '开启' : '开启（本次未算博弈）';
    const yearBound = resolveTaiyiYearBound(options.yearBound);
    const dayConst = resolveTaiyiDayConst(options.dayConst);
    const yearBoundLabel = (TAIYI_YEAR_BOUND_OPTIONS as readonly { value: string; label: string }[]).find((item) => item.value === yearBound)?.label ?? '';
    const dayConstLabel = (TAIYI_DAY_CONST_OPTIONS as readonly { value: string; label: string }[]).find((item) => item.value === dayConst)?.label ?? '';
    const content = buildTaiyiDisplaySnapshot({ ...pan, options: { styleLabel: style, accumLabel: method, methodLabel: method,
      sexLabel: pan.zhao || '', timeBasisLabel: options.timeBasis === 'trueSolar' ? '真太阳时' : '直接时间',
      daySwitchLabel: source === 'backend' ? (options.after23NewDay ? '23点算第二天' : '24点算第二天') : '本地兜底',
      jiStyle: Number(options.style), yearBound, dayConst, yearBoundLabel, dayConstLabel, gameTheoryLabel: game } });
    if (!content?.trim() || /\bundefined\b|\bNaN\b/.test(content)) return missing('太乙事盘无法生成完整快照');
    return { status: 'ready', content };
  } catch { return missing('太乙事盘的保存盘面或口径无效'); }
}
