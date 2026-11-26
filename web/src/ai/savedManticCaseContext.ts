import { canonicalSourceValue } from './sourceIdentity';
import { isEntropySeed, seedDisplayText } from '../platform/castRandom';
import { automaticShenyishuSeason, isShenyishuSeason } from '../platform/shenyishuOptions';
import { placeFrom, validPlace } from '../renderers/liureng/liurenSource';
import { buildManticPanelResultSnapshot } from './original/mantic/panelResultSnapshots';

export const SAVED_NATIVE_MANTIC_KEYS = ['taixuan', 'jingjue', 'shenyishu', 'wuzhao'] as const;
export type SavedNativeManticKey = typeof SAVED_NATIVE_MANTIC_KEYS[number];
const object = (value: any): Record<string, any> => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const dateParts = (value: any) => typeof value === 'string' ? /^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})$/.exec(value)?.slice(1).map(Number) : undefined;
const timeParts = (value: any) => typeof value === 'string' ? /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value)?.slice(1).map(value => Number(value || 0)) : undefined;
const same = (a?: number[], b?: number[]) => !!a && !!b && a.length === b.length && a.every((value, index) => value === b[index]);
const integers = (value: any, length: number, min: number, max: number): value is number[] => Array.isArray(value) && value.length === length && value.every(n => Number.isInteger(n) && n >= min && n <= max);
const ganzhi = /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/;
function requireValue(ok: unknown, message: string): asserts ok { if (!ok) throw Error(message); }
function body(value: unknown): string {
  requireValue(typeof value === 'string' && value.trim() && value.length <= 512_000 && !/\bundefined\b|\bNaN\b/.test(value), '保存正文缺失或无效');
  return value.trim();
}

/** Read frozen native output; no engine or random-number source is invoked. */
export function savedNativeManticCaseKey(chart: any): SavedNativeManticKey | null {
  return chart?.recordType === 'case' && chart?.aiSource?.namespace !== 'quick' && SAVED_NATIVE_MANTIC_KEYS.includes(chart.kind) ? chart.kind : null;
}

function validateSeeded(chart: any, key: 'taixuan' | 'jingjue', text: string) {
  const pan = chart.result, cast = pan[key], seed = pan.seed, options = object(chart.params.options);
  requireValue((Number.isSafeInteger(seed) || isEntropySeed(seed)) && (options.seed === undefined || options.seed === seed) &&
    (text.includes('起筮种子：' + seedDisplayText(seed)) || text.includes('起筮种子：' + seed)), '保存种子与盘面不一致');
  requireValue(cast?.gua?.name && cast.gua.text, '保存卦象不完整');
  if (key === 'taixuan') {
    requireValue(integers(cast.digits, 4, 1, 3) && Number(cast.digits.join('')) === cast.guaNumber &&
      Array.isArray(cast.allLines) && cast.allLines.length === 9 && cast.allLines.every((line: any) => typeof line?.name === 'string' && line.name.trim() && typeof line.content === 'string' && line.content.trim()) &&
      ['[起盘]', '[玄首]', '[方州部家]', '[表]', '筮得：' + cast.guaNumber, '首：' + cast.gua.name].every(part => text.includes(part)), '太玄保存盘面不完整');
  } else {
    requireValue(cast.seed === seed && integers(cast.remainders, 3, 1, 4) && cast.key === cast.remainders.join('') &&
      ['[起课]', '[卦辞]', '[三分]', '卦键：' + cast.key, '干卦：' + cast.gua.name].every(part => text.includes(part)), '荆诀保存盘面不完整');
  }
}

function validateShenyishu(chart: any, text: string) {
  const pan = chart.result, cast = pan.shenyishu, options = object(chart.params.options);
  const hourSource = options.hourSource ?? 'auto', seasonSource = options.seasonSource ?? 'auto';
  requireValue(['auto','manual'].includes(hourSource) && ['auto','manual'].includes(seasonSource) && pan.hourSource === hourSource && pan.seasonSource === seasonSource, '神易数保存取时或季令方式不一致');
  const month = dateParts(chart.params.date)![1];
  const expectedSeason = seasonSource === 'manual' ? options.manualSeason : automaticShenyishuSeason(month);
  const expectedHour = hourSource === 'manual' ? options.manualHour : timeParts(chart.params.time)![0];
  requireValue(Number.isInteger(expectedHour) && expectedHour >= 0 && expectedHour <= 23 && isShenyishuSeason(expectedSeason) && pan.hour === expectedHour && pan.season === expectedSeason, '神易数保存小时或季令与盘面不一致');
  requireValue(Array.isArray(cast?.pillars) && cast.pillars.length === 4 && cast.pillars.every((p: any) => ganzhi.test(p?.ganzhi || '')) && Number.isFinite(cast.total) &&
    ['[起盘]', '[干支与五行]', '[神卦]', '[吉凶]', '总数：' + cast.total, pan.dateStr, pan.timeStr].every(part => text.includes(part)), '神易数保存盘面不完整');
}

function validateWuzhao(chart: any, text: string) {
  const pan = chart.result, options = object(chart.params.options), labels = ['兆','木乡','火乡','土乡','金乡','水乡'];
  requireValue(['ganzhi','day','hour','minute','tang','dunhuang','qian','zhushu'].includes(pan.mode) && (options.mode === undefined || options.mode === pan.mode), '五兆保存起盘法与盘面不一致');
  const equalOption = (key: string) => options[key] === undefined || options[key] === null || canonicalSourceValue(options[key]) === canonicalSourceValue(pan[key]);
  for (const key of ['xingshenMonth','mingZhi','gender']) requireValue(equalOption(key), '五兆保存设置与盘面不一致');
  if (isEntropySeed(options.castSeed) || isEntropySeed(pan.castSeed)) {
    requireValue(isEntropySeed(pan.castSeed) && equalOption('castSeed'), '五兆保存随机记录与盘面不一致');
  }
  if (pan.mode === 'ganzhi') requireValue(Number.isInteger(pan.number) && pan.number >= 0 && pan.number <= 9 && equalOption('number'), '五兆保存报数与盘面不一致');
  if (['day','hour','minute','tang'].includes(pan.mode)) {
    requireValue(typeof pan.manual === 'boolean' && equalOption('manual'), '五兆保存揲筮方式不一致');
    if (pan.manual) requireValue(integers(pan.manualSplits,6,1,35) && equalOption('manualSplits'), '五兆保存六数与盘面不一致');
  }
  if (pan.mode === 'dunhuang') requireValue(equalOption('shifaVariant'), '五兆保存筮法口径不一致');
  if (pan.mode === 'qian') {
    requireValue(integers(pan.qianThrows,6,0,4) && typeof pan.qianAuto === 'boolean' && equalOption('qianAuto'), '五兆保存钱面缺失');
    // Auto throws belong to this frozen result. The request can contain the previous display's throws.
    if (!pan.qianAuto) requireValue(equalOption('qianThrows'), '五兆保存钱面与盘面不一致');
  }
  if (pan.mode === 'zhushu') requireValue(integers(pan.zhaoNums,6,1,5) && equalOption('zhaoNums'), '五兆保存卜数与盘面不一致');
  requireValue(['year','month','day','hour','minute'].every(key => ganzhi.test(pan.ganzhi?.[key] || '')) && Array.isArray(pan.positions) && pan.positions.length === 6 &&
    pan.positions.every((position: any, index: number) => {
      if (position?.label !== labels[index] || !Number.isInteger(position.number) || position.number < 1 || position.number > 5 || !['金','木','水','火','土'].includes(position.element)) return false;
      const section = text.split('[' + labels[index] + ']')[1]?.split('\n\n')[0];
      return section?.includes('数字：' + position.number) && section.includes('五行：' + position.element);
    }) && ['[起盘]', '[揲筮]', '[断辞]', pan.dateStr, pan.timeStr].every(part => text.includes(part)), '五兆保存六位或正文不完整');
}

export function buildSavedNativeManticContext(chart: any, key: SavedNativeManticKey) {
  try {
    requireValue(savedNativeManticCaseKey(chart) === key && validPlace(placeFrom(chart.params || {})), '缺少该技法的有效已存事盘');
    const pan = chart.result;
    requireValue(pan && same(dateParts(chart.params.date), dateParts(pan.dateStr)) && same(timeParts(chart.params.time), timeParts(pan.timeStr)), '保存时刻与盘面不一致');
    const text = body(pan.snapshot);
    if (key === 'taixuan' || key === 'jingjue') validateSeeded(chart,key,text);
    else if (key === 'shenyishu') validateShenyishu(chart,text);
    else validateWuzhao(chart,text);
    return { status: 'ready' as const, content: body(buildManticPanelResultSnapshot(key,pan)) };
  } catch(error) {
    return { status: 'missing' as const, content: '未提供：' + (error instanceof Error ? error.message : String(error)) };
  }
}
