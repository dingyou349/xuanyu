import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import { buildHuangJiSnapshotText } from './original/eastern/huangjiSnapshot';
import { canonicalSourceValue } from './sourceIdentity';

type Data = Record<string, unknown>;
const asRec = (value: unknown): Data => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {});
const DEFAULT_CLASSIC = 'huangji_jingshi_shu';
const requiredRows: Record<string, string[]> = {
  '起盘': ['起卦时间', '农历', '节气', '旺', '相', '年柱', '月柱', '日柱', '时柱', '分柱'],
  '元会运世': ['会', '运', '世'],
  '天道卦': ['正卦', '运卦', '世卦', '旬卦'],
  '人事卦': ['年卦', '月卦', '日卦', '时卦', '分卦'],
};
const contractParams = ['date', 'time', 'zone', 'latitude', 'longitude', 'gender', 'hsys', 'zodiacal'] as const;
const dateParts = (value: unknown) => /^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})$/.exec(String(value ?? ''))?.slice(1).map(Number);
const timeParts = (value: unknown) => /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(value ?? ''))?.slice(1).map(part => Number(part || 0));
const same = (a?: number[], b?: number[]) => !!a && !!b && a.length === b.length && a.every((part, i) => part === b[i]);
const obj = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? value as Data : {};

/** Explain the reference core's January/lunar-year display without losing the real input. */
export function huangjiDisplayNote(params: Data, pan: Data): string {
  const sections = Array.isArray(pan?.sections) ? pan.sections.map(asRec) : [];
  const startSection = sections.find((section) => section.title === '起盘');
  const rows = startSection && Array.isArray(startSection.rows) ? startSection.rows.map(asRec) : [];
  const displayed = rows.find((row) => row.label === '起卦时间')?.value;
  const match = /^(-?\d{1,6}[-/]\d{1,2}[-/]\d{1,2})\s+(\d{1,2}:\d{2})(?::\d{2})?$/.exec(String(displayed ?? ''));
  const shownDate = dateParts(match?.[1]), shownTime = timeParts(match?.[2]);
  const expectedDate = dateParts(params.date), expectedTime = timeParts(params.time);
  if (!match || !same(shownTime?.slice(0, 2), expectedTime?.slice(0, 2))) throw Error('皇极经世盘内时间与出生时间不一致');
  if (same(shownDate, expectedDate)) return '';
  if (!shownDate || !expectedDate || expectedDate[1] !== 1 || asRec(pan?.lunarDate).month !== 12 ||
      shownDate[0] !== expectedDate[0]! - 1 || shownDate[1] !== expectedDate[1] || shownDate[2] !== expectedDate[2])
    throw Error('皇极经世盘内日期与出生日期不一致');
  return `出生输入：${pan.dateStr} ${pan.timeStr}；盘内“起卦时间”的年份为核心按农历跨年口径显示。\n\n`;
}

/** Source record gear settings override saved payload options, as in reference regenChart. */
function mountOptions(params: Data, source?: Data) {
  let payload: Data = {};
  try { payload = obj(typeof source?.payload === 'string' ? JSON.parse(source.payload) : source?.payload); } catch { /* no saved options */ }
  const saved = obj(payload.options), nested = obj(params.options);
  const xinyiSaved = obj(saved.xinyiOptions), xinyiNested = obj(nested.xinyiOptions);
  const get = (key: string) => {
    const values = [source?.[key], params[key], nested[key], saved[key],
      xinyiNested[key === 'xinyiMethod' ? 'method' : key], xinyiSaved[key === 'xinyiMethod' ? 'method' : key]];
    return values.find(value => value !== undefined && value !== null);
  };
  const year = dateParts(params.date)?.[0];
  if (!Number.isInteger(year)) throw Error('皇极经世缺少有效出生日期');
  const history = get('historyYear');
  const historyYear = history !== '' && history !== undefined && Number.isFinite(Number(history)) ? Number(history) : year;
  if (!Number.isInteger(historyYear) || historyYear! < -4712 || historyYear! > 9999) throw Error('皇极经世历史年必须为 -4712 至 9999 的整数');
  const requestedClassic = get('classicKey') || DEFAULT_CLASSIC;
  const classicKey = ['huangji_jingshi_shu', 'xinyi_fawei', 'guanwu_yanyi'].includes(String(requestedClassic)) ? String(requestedClassic) : DEFAULT_CLASSIC;
  const sectionValue = get('classicSectionIndex');
  const classicSectionIndex = sectionValue !== undefined && Number.isFinite(Number(sectionValue)) ? Number(sectionValue) : 0;
  if (!Number.isInteger(classicSectionIndex)) throw Error('皇极经世典籍章节序号无效');
  const requestedMethod = get('xinyiMethod');
  const xinyiMethod = requestedMethod && requestedMethod !== 'none' ? String(requestedMethod) : '';
  if (xinyiMethod && !['number', 'datetime', 'direction', 'character'].includes(xinyiMethod)) throw Error('皇极经世心易起卦法无效');
  const number = (key: string, fallback: number) => {
    const value = get(key);
    const n = value === undefined ? fallback : Number(value);
    if (!Number.isSafeInteger(n) || n < 1 || n > 1000000000) throw Error('皇极经世心易数值须为 1 至 1000000000 的整数');
    return n;
  };
  const xinyiOptions = xinyiMethod === 'number' ? { upperNum: number('upperNum', 5), lowerNum: number('lowerNum', 10) }
    : xinyiMethod === 'character' ? { upperStrokes: number('upperStrokes', 5), lowerStrokes: number('lowerStrokes', 8) }
    : xinyiMethod === 'direction' ? { objectGua: get('objectGua') || '離', direction: get('direction') || '南' } : {};
  return { historyYear, classicKey, classicSectionIndex, xinyiMethod, xinyiOptions };
}

/** Include global settings in the caller's cache identity. */
export function huangjiSettingsFingerprint(keys: string[], source?: Data | null) {
  return keys.includes('huangji') ? [defaultAfter23NewDay(), defaultLateZiHourUseNextDay(),
    canonicalSourceValue({ payload: source?.payload, historyYear: source?.historyYear, classicKey: source?.classicKey,
      classicSectionIndex: source?.classicSectionIndex, xinyiMethod: source?.xinyiMethod, upperNum: source?.upperNum,
      lowerNum: source?.lowerNum, upperStrokes: source?.upperStrokes, lowerStrokes: source?.lowerStrokes,
      objectGua: source?.objectGua, direction: source?.direction })] : null;
}

/** Prepare one shared-core request without passing the reference's unsupported `none` mode. */
export function huangjiMountParams(params: Data, source?: Data): Data & { options: Record<string, unknown> } {
  const selected = mountOptions(params, source);
  // Tauri's wangji command calls strict contract validation on the original
  // parameters; unlike the HTTP path, it does not sanitize extra fields.
  const result = Object.fromEntries(contractParams.filter(key => params[key] !== undefined && params[key] !== null).map(key => [key, params[key]]));
  const calculation = { historyYear: selected.historyYear, classicKey: selected.classicKey,
    after23NewDay: Boolean(defaultAfter23NewDay()), lateZiHourUseNextDay: Boolean(defaultLateZiHourUseNextDay()),
    ...(selected.xinyiMethod ? { xinyiMethod: selected.xinyiMethod, ...selected.xinyiOptions } : {}) };
  return { ...result, options: calculation };
}

/** Build the reference snapshot only after checking source identity and selected material. */
export function buildHuangjiMountBody(params: Data, pan: Data, source?: Data): { content: string; sourceNote?: string } {
  const selected = mountOptions(params, source);
  const expectedDate = dateParts(params.date), expectedTime = timeParts(params.time);
  const sections = Array.isArray(pan?.sections) ? pan.sections : [];
  const valid = Object.entries(requiredRows).every(([title, labels]) => {
    const rows = sections.find((section: Data) => section?.title === title)?.rows;
    return Array.isArray(rows) && labels.every(label => rows.some((row: Data) => row?.label === label &&
      typeof row.value === 'string' && row.value.trim() && row.value !== '—'));
  });
  if (!same(expectedDate, dateParts(pan?.dateStr)) || !same(expectedTime, timeParts(pan?.timeStr)) ||
      pan?.historyYear !== selected.historyYear || !valid) throw Error('皇极经世盘面不完整或与当前出生时间、历史年不一致');
  const historySection = sections.find((section: Data) => section?.title === '历史年表');
  if (historySection ? !Array.isArray(historySection.rows) || !historySection.rows.length : !Array.isArray(pan?.history))
    throw Error('皇极经世历史年表未提供');
  const classics = asRec(pan?.classics), catalog = classics.sections, meta = classics.meta;
  const metaKeys = Array.isArray(meta) ? meta.map((entry: unknown) => asRec(entry).key) : [];
  const expectedClassic = metaKeys.includes(selected.classicKey) ? selected.classicKey : DEFAULT_CLASSIC;
  const index = Array.isArray(catalog) ? Math.max(0, Math.min(selected.classicSectionIndex, catalog.length - 1)) : 0;
  if (classics.contentOmitted || classics.selectedKey !== expectedClassic || !Array.isArray(meta) ||
      !meta.some((entry: unknown) => {
        const e = asRec(entry);
        return e.key === expectedClassic && e.title && typeof e.author === 'string' && typeof e.description === 'string';
      }) ||
      !Array.isArray(catalog) || !catalog.length ||
      !catalog.every((entry: unknown) => {
        const e = asRec(entry);
        return typeof e.title === 'string' && e.title.trim();
      }) || typeof asRec(catalog[index]).content !== 'string')
    throw Error('皇极经世所选典籍或章节正文未提供');
  const xinyi = selected.xinyiMethod ? asRec(pan.xinyi) : null;
  const xinyiResult = asRec(xinyi?.result);
  const xinyiKeys = ['本卦', '變卦', '動爻', '上卦', '下卦', '體卦', '用卦', '互卦', '體用五行'];
  if (selected.xinyiMethod && (xinyi?.method !== selected.xinyiMethod || !xinyi?.result || typeof xinyi.result !== 'object' ||
      !xinyiKeys.every(key => xinyiResult[key] !== null && xinyiResult[key] !== undefined && xinyiResult[key] !== '')))
    throw Error('皇极经世所选心易结果未提供');
  const note = huangjiDisplayNote(params, pan);
  const text = buildHuangJiSnapshotText(pan, xinyi, { classicSectionIndex: selected.classicSectionIndex });
  if (!text?.trim() || !text.includes('[经典原文]')) throw Error('皇极经世快照不完整');
  return { content: text, ...(note ? { sourceNote: note.trim() } : {}) };
}

export function buildHuangjiMountSnapshot(params: Data, pan: Data, source?: Data): string {
  const { content, sourceNote } = buildHuangjiMountBody(params, pan, source);
  return sourceNote ? `${sourceNote}\n\n${content}` : content;
}
