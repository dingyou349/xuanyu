import { applyLifeMasterOption, calcZiwei, deriveSanPan } from '../platform/zeri/ZiweiCalc.js';
import { detectPatterns } from '../platform/zeri/ziweiPatterns.js';
import { ZIWEI_SCHOOL_PRESETS } from '../platform/zeri/ziweiPresets.js';
import * as referenceOptions from '../platform/zeri/ziweiOptions.js';
import { SiHuaTables, ZWSchool, ZWSihuaCustom, normalizeSihuaCustomTable } from '../platform/zeri/ZWConst.js';
import { calculateChartNative } from '../platform/tauriBridge';
import { baziMountParams } from './baziMountSettings';
import { buildZiWeiVerbatimGuarded } from './original/eastern/ziweiVerbatimIndex';

const SWITCHES = ['flowLuanXi', 'flowHuoLing', 'flowShenshaOnChart', 'childLimit',
  'zhongxian', 'huoPan', 'qishuWei', 'borrowPalace', 'taiSuiRuGua'] as const;
const PERIOD_KEYS = ['daxian', 'liunian', 'liuyue', 'liuri', 'liushi'] as const;

type DataRecord = Record<string, unknown>;
const asRec = (value: unknown): DataRecord =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as DataRecord) : {};

/** Fixed factory defaults, independent of a mutable page/formatter singleton. */
export function ziweiMountDefaultOptions(): DataRecord {
  const { label: _label, sihua: _sihua, ...defaults } = ZIWEI_SCHOOL_PRESETS.sanhe;
  return { ...defaults, taiSuiRelatives: [] };
}

function relativesOf(raw: unknown): Array<{ branch: string; role: string; sex: string }> {
  const entries = Array.isArray(raw) ? raw : String(raw ?? '').split(/[\s,，、]+/);
  return entries.flatMap(item => {
    const parts = typeof item === 'object' && item !== null
      ? [item.branch, item.role, item.sex] : String(item ?? '').split(/[:：]/);
    const branch = String(parts[0] ?? '').trim();
    if (branch.length !== 1 || !'子丑寅卯辰巳午未申酉戌亥'.includes(branch)) return [];
    return [{ branch, role: String(parts[1] ?? ''), sex: String(parts[2] ?? '') }];
  });
}

function numberSelection(raw: unknown): number[] {
  if (raw == null) return [];
  const values = Array.isArray(raw) ? raw : String(raw).trim().split(/[,，\s]+/);
  return [...new Set(values.flatMap(value => {
    if (value == null || String(value).trim() === '') return [];
    const n = Number(value);
    return Number.isFinite(n) ? [Math.round(n)] : [];
  }))];
}

/**
 * Normalize reference record and mount-setting forms before calculating and
 * formatting the same chart. Explicit values always override factory defaults.
 */
export function normalizeZiweiMountParams(params: DataRecord): DataRecord {
  const defaults = ziweiMountDefaultOptions();
  const normalized: DataRecord = { ...defaults, ...params };
  for (const key of Object.keys(defaults)) {
    if (params[key] === null || params[key] === undefined || params[key] === '') normalized[key] = defaults[key];
  }
  for (const key of SWITCHES) {
    const value = normalized[key];
    normalized[key] = value === true || value === 1 || value === '1' || value === 'true';
  }
  const mode = params.xiaoxianMode ?? params.ziweiXiaoxianYinyang;
  if (mode !== undefined && mode !== null && String(mode) !== '') normalized.xiaoxianMode = String(mode);
  normalized.taiSuiRelatives = relativesOf(params.taiSuiRelatives);

  const explicitPeriod = asRec(params.period);
  const period = Object.fromEntries(PERIOD_KEYS.map(key => [key,
    numberSelection(explicitPeriod[key] ?? params[`${key}Sel`]),
  ]));
  if (PERIOD_KEYS.some(key => period[key].length)) normalized.period = period;
  else delete normalized.period;
  return normalized;
}

const LOCAL_ENGINE_KEYS = ['daxianSpan', 'tianmaBasis', 'starSet', 'sanPan', 'shangShi', 'leapMonth',
  'lateZi', 'yearBoundary', 'huoling', 'kongNaming', 'changshengStart', 'kuiYue', 'changshengDirection', 'kongwangStyle'] as const;
const STEMS = '甲乙丙丁戊己庚辛壬癸';
const OPTION_CHOICES: Record<string, Array<{ value: unknown }>> = {
  daxianSpan: referenceOptions.DAXIAN_SPAN_OPTIONS, tianmaBasis: referenceOptions.TIANMA_BASIS_OPTIONS,
  starSet: referenceOptions.STAR_SET_OPTIONS, sanPan: referenceOptions.SANPAN_OPTIONS,
  sanPanLifeMaster: referenceOptions.SANPAN_LIFE_MASTER_OPTIONS,
  shangShi: referenceOptions.SHANGSHI_OPTIONS, leapMonth: referenceOptions.LEAP_MONTH_OPTIONS,
  lateZi: referenceOptions.LATE_ZI_OPTIONS, yearBoundary: referenceOptions.YEAR_BOUNDARY_OPTIONS,
  huoling: referenceOptions.HUOLING_OPTIONS, kongNaming: referenceOptions.KONG_NAMING_OPTIONS,
  changshengStart: referenceOptions.CHANGSHENG_START_OPTIONS, kuiYue: referenceOptions.KUIYUE_OPTIONS,
  changshengDirection: referenceOptions.CHANGSHENG_DIRECTION_OPTIONS, kongwangStyle: referenceOptions.KONGWANG_STYLE_OPTIONS,
  lifeMasterBy: referenceOptions.LIFE_MASTER_BY_OPTIONS, brightnessSource: referenceOptions.BRIGHTNESS_SOURCE_OPTIONS,
  liunianSihuaGan: referenceOptions.LIUNIAN_SIHUA_GAN_OPTIONS, liuYueBasis: referenceOptions.LIU_YUE_BASIS_OPTIONS,
  xiaoxianMode: [{ value: '0' }, { value: '1' }],
};

function customSihua(raw: unknown): Record<string, string[]> {
  let value: unknown = raw;
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { throw Error('自定义四化表格式无效'); }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.keys(value).length ||
      Object.entries(value).some(([stem, row]) => !STEMS.includes(stem) || stem.length !== 1 ||
        !Array.isArray(row) || row.length !== 4 || row.some(name => typeof name !== 'string' || !name.trim()))) {
    throw Error('自定义四化表格式无效');
  }
  const normalized = normalizeSihuaCustomTable(value as Record<string, string[]>);
  if (!normalized) throw Error('自定义四化表格式无效');
  return normalized;
}

const on = (value: unknown) => value === true || value === 1 || value === '1' || value === 'true';
type ChartCalculator = (payload: DataRecord) => Promise<unknown>;

/**
 * Calculate a single mount from the Java-compatible contract in both Web and
 * Tauri. Only non-default placement options trigger the reference local engine.
 * Return effective params too: the caller must use them for snapshot formatting.
 */
export async function calculateZiweiMountChart(source: DataRecord, signal?: AbortSignal,
  calculate: ChartCalculator = calculateChartNative as unknown as ChartCalculator): Promise<{ params: DataRecord; result: DataRecord & { chart: DataRecord } }> {
  if (signal?.aborted) throw Error('计算已取消');
  const params = normalizeZiweiMountParams(baziMountParams(source));
  for (const [key, choices] of Object.entries(OPTION_CHOICES)) {
    if (!choices.some(choice => String(choice.value) === String(params[key]))) throw Error(`紫微选项 ${key} 无效`);
  }
  if (String(params.daxianSpan) === '10') params.daxianSpan = 10;
  const school = String(params.sihuaSchool || params.ziweiSihuaSchool || 'beipai');
  let sihua: Record<string, string[]> | null = null;
  if (school === 'custom') {
    const explicit = params.sihuaCustomTable ?? params.sihuaCustom ?? params.ziweiSihuaCustom;
    let stored: unknown = null;
    if (explicit == null && typeof localStorage !== 'undefined') stored = localStorage.getItem('ziweiSihuaCustom');
    sihua = customSihua(explicit ?? stored);
    params.sihuaCustomTable = sihua;
  } else if (school !== 'beipai') {
    sihua = (SiHuaTables as Record<string, Record<string, string[]>>)[school] || null;
    if (!sihua) throw Error(`不支持的紫微四化流派：${school}`);
  }
  params.sihuaSchool = school;
  const timeAlg = Number(params.timeAlg);
  if (timeAlg !== 0 && timeAlg !== 1) throw Error('紫微时间算法无效');
  const lateZi = String(params.lateZi || 'global');
  if (!['global', 'zi_chu', 'midnight_split', 'zi_zheng', 'dual', 'quanshu_hai'].includes(lateZi)) throw Error('紫微晚子时选项无效');
  let after23 = on(params.after23NewDay), lateHour = on(params.lateZiHourUseNextDay);
  if (lateZi === 'zi_chu') { after23 = true; lateHour = true; }
  if (lateZi === 'midnight_split') { after23 = false; lateHour = true; }
  if (lateZi === 'zi_zheng' || lateZi === 'dual') { after23 = false; lateHour = false; }
  params.timeAlg = timeAlg;
  params.after23NewDay = after23;
  params.lateZiHourUseNextDay = lateHour;
  const gender = [0, '0', false, 'female', 'Female', '女', '坤造'].includes(params.gender as string | number | boolean) ? 0 : 1;
  const options: Record<string, unknown> = { timeAlg, after23NewDay: after23, lateZiHourUseNextDay: lateHour };
  if (sihua) options.sihua = JSON.stringify(sihua);
  const response = await calculate({ kind: 'ziwei', name: 'AI 紫微盘', contractZiwei: true,
    params: { date: params.date, time: params.time, zone: params.zone, latitude: params.latitude ?? params.lat,
      longitude: params.longitude ?? params.lon, gender: gender ? 'male' : 'female', options } });
  if (signal?.aborted) throw Error('计算已取消');
  const result = asRec(asRec(response).result);
  const resultChart = asRec(result.chart);
  if (!result.chart || !Array.isArray(resultChart.houses) || resultChart.houses.length !== 12 || !Array.isArray(result.patterns)) {
    throw Error('紫微后端未返回完整十二宫和格局');
  }
  if (resultChart.birth !== `${params.date} ${params.time}`) throw Error('紫微后端返回的生辰与当前记录不一致');
  const resultBazi = asRec(asRec(resultChart.bazi).bazi);
  if (['year', 'month', 'day', 'time'].some(key => {
    const col = asRec(resultBazi[key]);
    return typeof col.ganzi !== 'string' || col.ganzi.length < 2;
  })) throw Error('紫微后端未返回完整四柱');
  if (resultChart.houses.some((rawHouse: unknown) => {
    const house = asRec(rawHouse);
    return !house.name || typeof house.ganzi !== 'string' || house.ganzi.length < 2 ||
      !Array.isArray(house.direction) || house.direction.length !== 2 ||
      ['starsMain', 'starsAssist', 'starsEvil', 'starsOthersGood', 'starsOthersBad', 'starsSmall']
        .some(key => !Array.isArray(house[key]));
  })) throw Error('紫微后端返回的十二宫不完整');
  const defaults = ziweiMountDefaultOptions();
  const needsLocal = LOCAL_ENGINE_KEYS.some(key => key === 'daxianSpan'
    ? String(params[key]) !== String(defaults[key]) : params[key] !== defaults[key]);
  const previousSchool = ZWSchool.school, previousCustom = ZWSihuaCustom.override;
  try {
    ZWSchool.school = school;
    ZWSihuaCustom.override = school === 'custom' ? sihua : null;
    if (!needsLocal) {
      const chart = { ...resultChart };
      applyLifeMasterOption(chart, params.lifeMasterBy);
      return { params, result: { ...result, chart } };
    }
    const birth = { ...params, lat: params.lat ?? params.latitude, lon: params.lon ?? params.longitude, gender };
    let local = calcZiwei(birth, { ...params, includeBazi: true });
    if (['di', 'ren'].includes(String(params.sanPan || ''))) {
      local = deriveSanPan(local, params.sanPan, referenceOptions.sanPanLifeMasterOf(params));
    }
    if (!Array.isArray(local?.houses) || local.houses.length !== 12 || !local?.bazi?.bazi) {
      throw Error('紫微传本重排未返回完整十二宫与四柱');
    }
    const chart = { ...resultChart, ...local };
    const patterns = detectPatterns(chart);
    if (!Array.isArray(patterns)) throw Error('紫微传本格局计算失败');
    return { params, result: { ...result, chart, patterns } };
  } finally {
    ZWSchool.school = previousSchool;
    ZWSihuaCustom.override = previousCustom;
  }
}

/** The calendar birthday and the engine's star-placement day can differ at
 * late Zi hour. Report the actual anchor without changing the birthday line. */
function annotateStarLunarDate(text: string, chart: unknown): string {
  const chartRec = asRec(chart);
  const anchor = asRec(chartRec.anchorMD);
  const lunar = asRec(chartRec.nongli);
  if (!text || !chartRec.anchorMD || !chartRec.nongli || !Number.isInteger(anchor.m) || !Number.isInteger(anchor.d) ||
      !Number.isInteger(lunar.monthNum) || !Number.isInteger(lunar.dayNum)) return text;
  if (anchor.m === lunar.monthNum && anchor.d === lunar.dayNum && !!anchor.leap === !!lunar.leap) return text;
  const label = `${anchor.leap ? '闰' : ''}${anchor.m}月${anchor.d}日`;
  return text.replace(/^农历：.*$/m, line => `${line}\n安星农历：${label}（按所选换日口径排盘）`);
}

/**
 * The caller scopes the calculation and formatter to this record before calling.
 * dualAlt comes from the same calculation as the primary; it is not a second
 * user's chart or a reused page snapshot.
 */
export function buildZiWeiAutomaticSnapshot(params: DataRecord, result: unknown): string {
  const resRec = asRec(result);
  const resChart = asRec(resRec.chart);
  const primary = annotateStarLunarDate(buildZiWeiVerbatimGuarded(params, result), resChart);
  if (!primary || params.lateZi !== 'dual') return primary;

  const alternate = asRec(resChart.dualAlt);
  if (!resChart.dualAlt) {
    return `【当日盘】\n${primary}\n\n次日盘未提供；以上仅为当日盘。`;
  }
  if (!Array.isArray(alternate.houses) || alternate.houses.length !== 12) {
    throw Error('晚子时次日盘缺少完整十二宫');
  }

  // deriveSanPan only transforms the primary chart; dualAlt remains a heavenly
  // chart. Transform the alternate independently using the same observation.
  const pan = String(params.sanPan || '');
  const selected = ['di', 'ren'].includes(pan)
    ? deriveSanPan(alternate, pan, referenceOptions.sanPanLifeMasterOf(params))
    : alternate;
  const birth = resChart.birth || `${params.date} ${params.time}`;
  const chart = { ...selected, birth };
  const secondary = annotateStarLunarDate(buildZiWeiVerbatimGuarded(params, {
    chart, houses: chart.houses, patterns: detectPatterns(chart),
  }), chart);
  if (!secondary) throw Error('晚子时次日盘无法生成完整正文');
  return `【当日盘】\n${primary}\n\n【次日盘】\n${secondary}`;
}
