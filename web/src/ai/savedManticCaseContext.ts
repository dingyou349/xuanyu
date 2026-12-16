import { canonicalSourceValue } from './sourceIdentity';
import { isEntropySeed, seedDisplayText } from '../platform/castRandom';
import { automaticShenyishuSeason, isShenyishuSeason } from '../platform/shenyishuOptions';
import { placeFrom, validPlace } from '../renderers/liuren/liurenSource';
import { buildManticPanelResultSnapshot } from './original/mantic/panelResultSnapshots';

export const SAVED_NATIVE_MANTIC_KEYS = ['taixuan', 'jingjue', 'shenyishu', 'wuzhao'] as const;
export type SavedNativeManticKey = typeof SAVED_NATIVE_MANTIC_KEYS[number];
type DataRecord = Record<string, unknown>;
const object = (value: unknown): DataRecord => value && typeof value === 'object' && !Array.isArray(value) ? (value as DataRecord) : {};
const dateParts = (value: unknown) => typeof value === 'string' ? /^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})$/.exec(value)?.slice(1).map(Number) : undefined;
const timeParts = (value: unknown) => typeof value === 'string' ? /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value)?.slice(1).map(v => Number(v || 0)) : undefined;
const same = (a?: number[], b?: number[]) => !!a && !!b && a.length === b.length && a.every((value, index) => value === b[index]);
const integers = (value: unknown, length: number, min: number, max: number): value is number[] => Array.isArray(value) && value.length === length && value.every(n => Number.isInteger(n) && n >= min && n <= max);
const ganzhi = /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/;
function requireValue(ok: unknown, message: string): asserts ok { if (!ok) throw Error(message); }
function body(value: unknown): string {
  requireValue(typeof value === 'string' && value.trim() && value.length <= 512_000 && !/\bundefined\b|\bNaN\b/.test(value), '保存正文缺失或无效');
  return value.trim();
}

/** Read frozen native output; no engine or random-number source is invoked. */
export function savedNativeManticCaseKey(chart: unknown): SavedNativeManticKey | null {
  const chartRec = object(chart);
  const kind = String(chartRec.kind || '');
  return chartRec.recordType === 'case' && object(chartRec.aiSource).namespace !== 'quick' &&
    (SAVED_NATIVE_MANTIC_KEYS as readonly string[]).includes(kind) ? (kind as SavedNativeManticKey) : null;
}

function validateSeeded(chart: DataRecord, key: 'taixuan' | 'jingjue', text: string) {
  const pan = object(chart.result), cast = object(pan[key]), seed = pan.seed, options = object(object(chart.params).options);
  requireValue((Number.isSafeInteger(seed) || isEntropySeed(seed)) && (options.seed === undefined || options.seed === seed) &&
    (text.includes('起筮种子：' + seedDisplayText(seed as string | number | null | undefined)) || text.includes('起筮种子：' + seed)), '保存种子与盘面不一致');
  const gua = object(cast.gua);
  requireValue(gua.name && gua.text, '保存卦象不完整');
  if (key === 'taixuan') {
    requireValue(integers(cast.digits, 4, 1, 3) && Number(cast.digits.join('')) === cast.guaNumber &&
      Array.isArray(cast.allLines) && cast.allLines.length === 9 && cast.allLines.every((line: unknown) => {
        const l = object(line);
        return typeof l.name === 'string' && l.name.trim() && typeof l.content === 'string' && l.content.trim();
      }) &&
      ['[起盘]', '[玄首]', '[方州部家]', '[表]', '筮得：' + cast.guaNumber, '首：' + gua.name].every(part => text.includes(part)), '太玄保存盘面不完整');
  } else {
    requireValue(cast.seed === seed && integers(cast.remainders, 3, 1, 4) && cast.key === cast.remainders.join('') &&
      ['[起课]', '[卦辞]', '[三分]', '卦键：' + cast.key, '干卦：' + gua.name].every(part => text.includes(part)), '荆诀保存盘面不完整');
  }
}

function validateShenyishu(chart: DataRecord, text: string) {
  const pan = object(chart.result), cast = object(pan.shenyishu), params = object(chart.params), options = object(params.options);
  const hourSource = String(options.hourSource ?? 'auto'), seasonSource = String(options.seasonSource ?? 'auto');
  requireValue(['auto','manual'].includes(hourSource) && ['auto','manual'].includes(seasonSource) && pan.hourSource === hourSource && pan.seasonSource === seasonSource, '神易数保存取时或季令方式不一致');
  const month = dateParts(params.date)![1];
  const expectedSeason = seasonSource === 'manual' ? options.manualSeason : automaticShenyishuSeason(month);
  const expectedHour = hourSource === 'manual' ? options.manualHour : timeParts(params.time)![0];
  requireValue(typeof expectedHour === 'number' && Number.isInteger(expectedHour) && expectedHour >= 0 && expectedHour <= 23 && isShenyishuSeason(expectedSeason) && pan.hour === expectedHour && pan.season === expectedSeason, '神易数保存小时或季令与盘面不一致');
  requireValue(Array.isArray(cast.pillars) && cast.pillars.length === 4 && cast.pillars.every((p: unknown) => ganzhi.test(String(object(p).ganzhi || ''))) && Number.isFinite(cast.total) &&
    ['[起盘]', '[干支与五行]', '[神卦]', '[吉凶]', '总数：' + cast.total, String(pan.dateStr || ''), String(pan.timeStr || '')].every(part => text.includes(part)), '神易数保存盘面不完整');
}

function validateWuzhao(chart: DataRecord, text: string) {
  const pan = object(chart.result), options = object(object(chart.params).options), labels = ['兆','木乡','火乡','土乡','金乡','水乡'];
  const mode = String(pan.mode || '');
  requireValue(['ganzhi','day','hour','minute','tang','dunhuang','qian','zhushu'].includes(mode) && (options.mode === undefined || options.mode === mode), '五兆保存起盘法与盘面不一致');
  const equalOption = (key: string) => options[key] === undefined || options[key] === null || canonicalSourceValue(options[key]) === canonicalSourceValue(pan[key]);
  for (const key of ['xingshenMonth','mingZhi','gender']) requireValue(equalOption(key), '五兆保存设置与盘面不一致');
  if (isEntropySeed(options.castSeed) || isEntropySeed(pan.castSeed)) {
    requireValue(isEntropySeed(pan.castSeed) && equalOption('castSeed'), '五兆保存随机记录与盘面不一致');
  }
  if (mode === 'ganzhi') requireValue(typeof pan.number === 'number' && Number.isInteger(pan.number) && pan.number >= 0 && pan.number <= 9 && equalOption('number'), '五兆保存报数与盘面不一致');
  if (['day','hour','minute','tang'].includes(mode)) {
    requireValue(typeof pan.manual === 'boolean' && equalOption('manual'), '五兆保存揲筮方式不一致');
    if (pan.manual) requireValue(integers(pan.manualSplits,6,1,35) && equalOption('manualSplits'), '五兆保存六数与盘面不一致');
  }
  if (mode === 'dunhuang') requireValue(equalOption('shifaVariant'), '五兆保存筮法口径不一致');
  if (mode === 'qian') {
    requireValue(integers(pan.qianThrows,6,0,4) && typeof pan.qianAuto === 'boolean' && equalOption('qianAuto'), '五兆保存钱面缺失');
    // Auto throws belong to this frozen result. The request can contain the previous display's throws.
    if (!pan.qianAuto) requireValue(equalOption('qianThrows'), '五兆保存钱面与盘面不一致');
  }
  if (mode === 'zhushu') requireValue(integers(pan.zhaoNums,6,1,5) && equalOption('zhaoNums'), '五兆保存卜数与盘面不一致');
  const panGanzhi = object(pan.ganzhi);
  requireValue(['year','month','day','hour','minute'].every(key => ganzhi.test(String(panGanzhi[key] || ''))) && Array.isArray(pan.positions) && pan.positions.length === 6 &&
    pan.positions.every((rawPosition: unknown, index: number) => {
      const position = object(rawPosition);
      if (position.label !== labels[index] || typeof position.number !== 'number' || !Number.isInteger(position.number) || position.number < 1 || position.number > 5 || !['金','木','水','火','土'].includes(String(position.element || ''))) return false;
      const section = text.split('[' + labels[index] + ']')[1]?.split('\n\n')[0];
      return section?.includes('数字：' + position.number) && section.includes('五行：' + position.element);
    }) && ['[起盘]', '[揲筮]', '[断辞]', String(pan.dateStr || ''), String(pan.timeStr || '')].every(part => text.includes(part)), '五兆保存六位或正文不完整');
}

export function buildSavedNativeManticContext(chart: unknown, key: SavedNativeManticKey) {
  try {
    const chartRec = object(chart);
    const params = object(chartRec.params);
    requireValue(savedNativeManticCaseKey(chartRec) === key && validPlace(placeFrom(params)), '缺少该技法的有效已存事盘');
    const pan = object(chartRec.result);
    requireValue(chartRec.result && same(dateParts(params.date), dateParts(pan.dateStr)) && same(timeParts(params.time), timeParts(pan.timeStr)), '保存时刻与盘面不一致');
    const text = body(pan.snapshot);
    if (key === 'taixuan' || key === 'jingjue') validateSeeded(chartRec,key,text);
    else if (key === 'shenyishu') validateShenyishu(chartRec,text);
    else validateWuzhao(chartRec,text);
    return { status: 'ready' as const, content: body(buildManticPanelResultSnapshot(key,pan)) };
  } catch(error) {
    return { status: 'missing' as const, content: '未提供：' + (error instanceof Error ? error.message : String(error)) };
  }
}
