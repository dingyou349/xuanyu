import { coordinateMinutes, dateTimeParts } from './mountSourceValidation';

type Data = Record<string, unknown>;
const asRec = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};
export const CETIAN_SETTINGS_KEY = 'xuanyu.cetian.settings.v1';
export const CETIAN_SETTINGS_EVENT = 'xuanyu:cetian-settings-changed';
const choices: Record<string, readonly string[]> = {
  method: ['book', 'kentang'], lunarMode: ['sxtwl', 'classic'], starOrder: ['reverse', 'forward'],
  brightnessSchool: ['yiyu', 'quanji'], shenGongMode: ['yizheng', 'literal'], daxianMode: ['yiyu', 'legacy'],
  tianluoMode: ['benshu', 'zhongtian'], palaceNameMode: ['common', 'monk'], liunianQishaMode: ['shengshi', 'suishu'],
};
const defaults: Record<string, string> = {
  method: 'book', lunarMode: 'sxtwl', starOrder: 'reverse', brightnessSchool: 'yiyu',
  shenGongMode: 'yizheng', daxianMode: 'yiyu', tianluoMode: 'benshu',
  palaceNameMode: 'common', liunianQishaMode: 'shengshi',
};
const flags = ['showBrightness', 'showLiunian', 'showShensha', 'showZaYao', 'showDuanjue', 'showXiu',
  'showBianyao', 'showSolarTerm', 'showWuXingJu', 'showSihua', 'showFlying'];
const prefixed = (key: string) => `cetian${key[0].toUpperCase()}${key.slice(1)}`;

function savedSettings(): Data {
  try {
    const raw = JSON.parse(localStorage.getItem(CETIAN_SETTINGS_KEY) || '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch { return {}; }
}
function bool(value: unknown, fallback = true): boolean {
  if (typeof value === 'boolean') return value;
  if (value === 0 || value === 1) return Boolean(value);
  if (typeof value === 'string') return !['0', 'false', 'no', 'off', ''].includes(value.trim().toLowerCase());
  return fallback;
}
function female(value: unknown): boolean { return ['female', 'Female', '女', '0', 0, false].includes(value as never); }

/**
 * 工作台的 cetian 前缀选项映射到原版服务字段。档案有策天设置时不混入
 * 全局保存的其他选项；全局性别不覆盖被挂载对象的真实性别。
 */
export function cetianNativeParams(params: Data): Data {
  const hasOwnSettings = Object.keys(params).some(key => key.startsWith('cetian'));
  const saved = hasOwnSettings ? {} : savedSettings();
  const pick = (key: string) => params[prefixed(key)] ?? params[key] ?? saved[prefixed(key)];
  const result: Data = {
    date: params.date, time: params.time, zone: params.zone,
    latitude: params.latitude ?? params.lat, longitude: params.longitude ?? params.lon,
    gender: female(hasOwnSettings && params.cetianGender != null ? params.cetianGender : params.gender) ? 'female' : 'male',
  };
  const place = params.location || params.place || params.cityName || params.pos;
  if (typeof place === 'string' && place.trim()) result.location = place.trim();
  for (const [key, allowed] of Object.entries(choices)) {
    const value = pick(key);
    result[key] = typeof value === 'string' && allowed.includes(value) ? value : defaults[key];
  }
  for (const key of flags) result[key] = bool(pick(key));
  const rawYear = pick('liunianYear');
  const year = Number(rawYear);
  result.liunianYear = Number.isInteger(year) && year >= 1 && year <= 9999 ? year : new Date().getFullYear();
  return result;
}

/** 全局设置或跨年改变时，调用者应使内存缓存和来源签名失效。 */
export function cetianSettingsFingerprint(keys: string[]): string | null {
  return keys.includes('cetian') ? JSON.stringify([new Date().getFullYear(), savedSettings()]) : null;
}

function coordinateMatches(input: unknown, actual: unknown, axis: 'lat' | 'lon'): boolean {
  if (typeof actual !== 'number' || !Number.isFinite(actual)) return false;
  if (typeof input === 'number') return Number.isFinite(input) && Math.abs(input - actual) < 1e-7;
  const expected = coordinateMinutes(input, axis);
  return expected != null && Math.abs(expected - actual * 60) < 1e-5;
}
function requiredArray(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw Error('策天结果缺少计算数据');
  return value;
}
function requiredObject(value: unknown): Data {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('策天结果缺少计算数据');
  return value as Data;
}
function entries(value: unknown): [string, unknown][] { return Object.entries(requiredObject(value)); }
function fixedArray(value: unknown, count: number): unknown[] {
  const result = requiredArray(value);
  if (result.length !== count) throw Error('策天结果缺少计算数据');
  return result;
}
function branchEntries(value: unknown, count: number): [string, number][] {
  const result = entries(value);
  if (result.length !== count || result.some(([name, branch]) =>
    !name || typeof branch !== 'number' || !Number.isInteger(branch) || branch < 0 || branch > 11)) throw Error('策天星曜位置不完整');
  return result as [string, number][];
}

/**
 * 只接受来源一致、12 宫和全部启用段落齐全且正文与行数据逐字一致的结果。
 * params 必须是同一次请求所用的 cetianNativeParams 返回值。
 */
export function buildCetianMountSnapshot(pan: Data, params: Data): string {
  const chart = requiredObject(pan?.cetian);
  const expectedDate = dateTimeParts(`${params.date} ${params.time}`);
  const actualDate = dateTimeParts(`${pan?.dateStr ?? ''} ${pan?.timeStr ?? ''}`);
  const zone = /^([+-])(\d{2}):(\d{2})$/.exec(String(params.zone ?? ''));
  const hours = zone ? (zone[1] === '-' ? -1 : 1) * (Number(zone[2]) + Number(zone[3]) / 60) : NaN;
  const sex = female(params.gender) ? '女' : '男';
  if (pan?.technique !== 'cetian' || !expectedDate || !actualDate ||
      expectedDate.some((value, i) => value !== actualDate[i]) ||
      !Number.isFinite(hours) || Number(pan.timezone) !== hours || Number(chart.timezone) !== hours ||
      !coordinateMatches(params.latitude, pan.latitude, 'lat') || !coordinateMatches(params.longitude, pan.longitude, 'lon') ||
      !coordinateMatches(params.latitude, chart.latitude, 'lat') || !coordinateMatches(params.longitude, chart.longitude, 'lon') ||
      (pan.gender ?? chart.gender) !== sex || chart.gender !== sex || chart.completeCetianAvailable !== true ||
      chart.coreChartAvailable !== true || chart.method !== params.method || pan.method !== params.method ||
      chart.year !== expectedDate[0] || chart.month !== expectedDate[1] || chart.day !== expectedDate[2] ||
      chart.hour !== expectedDate[3] || chart.minute !== expectedDate[4] ||
      String(chart.location_name ?? '') !== String(params.location ?? ''))
    throw Error('策天结果的生辰、地点、性别或算法与请求不一致');
  // 工作台会保留另一算法的隐藏选项。服务按当前算法强制部分字段，
  // 应核对实际生效值，不能把切换算法前留下的设置当成盘面错误。
  const expectedSettings = params.method === 'book'
    ? { lunar_mode: 'sxtwl', star_order: 'reverse', brightness_school: params.brightnessSchool,
        shen_gong_mode: params.shenGongMode, daxian_mode: params.daxianMode }
    : { lunar_mode: params.lunarMode, star_order: params.starOrder, brightness_school: 'yiyu',
        shen_gong_mode: 'yizheng', daxian_mode: 'yiyu' };
  for (const [field, expected] of Object.entries(expectedSettings))
    if (chart[field] !== expected) throw Error('策天结果的起盘设置与请求不一致');
  const palaces = requiredArray(chart.palaces).map(asRec);
  if (palaces.length !== 12 || new Set(palaces.map(p => p.branch)).size !== 12 ||
      palaces.some(p => !Number.isInteger(p.branch) || Number(p.branch) < 0 || Number(p.branch) > 11 ||
        typeof p.name !== 'string' || !p.name || !Array.isArray(p.stars) || !Array.isArray(p.aux_stars)))
    throw Error('策天结果缺少完整十二宫');

  const sections = requiredArray(pan.sections).map(asRec);
  const used = new Set<Data>();
  function section(title: string, count: number): Data {
    const found = sections.filter(s => s.title === title);
    if (found.length !== 1 || !Array.isArray(found[0].rows) || found[0].rows.length !== count)
      throw Error(`策天结果缺少完整段落：${title}`);
    used.add(found[0]);
    return found[0];
  }
  function optional(title: string, count: number): void {
    if (count > 0) section(title, count);
    else if (sections.some(s => s.title === title)) throw Error(`策天结果的显示设置不一致：${title}`);
  }
  section('起盘', 7 + (params.location ? 1 : 0));
  section('农历与命身', 5 + (params.method === 'book' ? 1 : 0) +
    (params.method === 'kentang' && params.showWuXingJu ? 1 : 0) + (params.showSolarTerm ? 1 : 0));
  let yiyu: Data | null = null;
  if (params.method === 'book') {
    yiyu = requiredObject(pan.yiyu);
    const yunxian = requiredObject(yiyu.yunxian);
    const daxian = requiredArray(yunxian.daxian), tongxian = requiredArray(yunxian.tongxian);
    if (daxian.length !== 12 || tongxian.length !== 15) throw Error('策天运限不完整');
    section('运限', daxian.length + 1);
    section('童限', 2);
    optional('凶限提示', requiredArray(yunxian.xiongxian).length + (requiredArray(yunxian.jixian).length ? 1 : 0));
    const huizhao = requiredObject(yiyu.huizhao);
    if (entries(huizhao.per_palace).length !== 12) throw Error('策天会照不完整');
    section('会照', 4);
    section('阴阳宫', fixedArray(requiredObject(yiyu.yinyang_gong).items, 19).length + 1);
    const verses = fixedArray(yiyu.xingge_verses, 19);
    optional('星解与运限歌', verses.reduce<number>((count, rawV) => {
      const v = asRec(rawV);
      return count + (v.jie ? 1 : 0) + (v.yunxian ? 1 : 0);
    }, 0));
    const annual = requiredObject(yiyu.liunian);
    if (annual.liunian_year !== params.liunianYear || annual.qisha_mode !== params.liunianQishaMode)
      throw Error('策天流年设置与请求不一致');
    branchEntries(annual.zhuxu, 12); branchEntries(annual.qisha, 6);
    fixedArray(annual.shiqi, 18);
    optional('流年飞星', params.showLiunian ? 5 : 0);
    optional('流年七煞', params.showLiunian ? 3 : 0);
    optional('十七飞星', params.showLiunian ? requiredArray(annual.shiqi).length : 0);
    const ss = requiredObject(yiyu.shensha);
    fixedArray(ss.suiqian, 12); fixedArray(ss.suihou, 13);
    fixedArray(ss.niangan_benming, 11); fixedArray(ss.niangan_liunian, 11); fixedArray(ss.yuesha, 11);
    optional('神煞·岁前', params.showShensha ? requiredArray(ss.suiqian).length + 1 : 0);
    optional('神煞·岁后', params.showShensha ? requiredArray(ss.suihou).length : 0);
    optional('神煞·年干', params.showShensha ? requiredArray(ss.niangan_benming).length + requiredArray(ss.niangan_liunian).length : 0);
    optional('神煞·月煞', params.showShensha ? requiredArray(ss.yuesha).length : 0);
    const xiu = requiredObject(yiyu.xiu);
    if (typeof xiu.sun_lon !== 'number' || !Number.isFinite(xiu.sun_lon) ||
        !xiu.sun_xiu || !xiu.qian_sanri_xiu || !xiu.hou_sanri_xiu || !xiu.ming_fenye || !xiu.shen_fenye)
      throw Error('策天躔宿不完整');
    optional('三日宫', params.showXiu ? 4 : 0);
    optional('廿八宿分野', params.showXiu ? 14 : 0);
    const bianyao = requiredObject(yiyu.bianyao);
    fixedArray(bianyao.benming, 10); fixedArray(bianyao.liunian, 10); fixedArray(bianyao.guanxing, 12);
    optional('十干变曜', params.showBianyao
      ? requiredArray(bianyao.benming).length + requiredArray(bianyao.liunian).length + requiredArray(bianyao.guanxing).length + 1 : 0);
    branchEntries(yiyu.zayao, 29);
    if (entries(yiyu.zayao_notes).length !== 29 || !requiredObject(yiyu.nayin).wuxing ||
        !requiredObject(yiyu.ruyuan_month).month_label) throw Error('策天移语不完整');
    optional('杂曜', params.showZaYao ? entries(yiyu.zayao).length : 0);
    optional('断诀', params.showDuanjue ? requiredArray(yiyu.duanjue).length : 0);
    section('星曜别名', 19);
  } else {
    if (params.showSihua) section('四化', entries(chart.sihua).length);
    else optional('四化', 0);
    if (params.showFlying) {
      section('飞星', entries(chart.star_flight).length);
      section('格局', requiredArray(chart.active_patterns).length);
    } else { optional('飞星', 0); optional('格局', 0); }
  }
  for (const palace of palaces) {
    const labels = ['宫名', palace.stem_name ? '干支' : '地支', '正曜', '副曜'];
    if (params.showBrightness) labels.push('亮度');
    if (yiyu && params.showZaYao && entries(yiyu.zayao).some(([, b]) => b === palace.branch)) labels.push('杂曜');
    labels.push('大限');
    if (yiyu && params.showLiunian) {
      const annual = asRec(yiyu.liunian);
      if ([...entries(annual.zhuxu), ...entries(annual.qisha)].some(([, b]) => b === palace.branch) ||
          annual.feiku === palace.branch || annual.xiaoku === palace.branch) labels.push('流年');
    }
    const huizhaoPerPalace = yiyu ? asRec(asRec(yiyu.huizhao).per_palace) : null;
    const huizhaoList = huizhaoPerPalace?.[String(palace.branch)];
    if (Array.isArray(huizhaoList) && huizhaoList.length) labels.push('会照');
    if (params.showSihua && entries(palace.sihua).length) labels.push('四化');
    if (params.showFlying && entries(palace.flying_stars).length) labels.push('飞星');
    if (params.showFlying && requiredArray(palace.patterns).length) labels.push('格局');
    const rows = requiredArray(section(String(palace.name), labels.length).rows);
    if (rows.some((r, i: number) => asRec(r).label !== labels[i])) throw Error('策天宫位行不完整');
  }
  section('星曜属性', 19); section('正曜副曜', 2);
  if (params.method === 'kentang') {
    if (params.showSihua) section('宫干四化表', 10); else optional('宫干四化表', 0);
    if (params.showFlying) { section('飞化规则', 19); section('古法格局规则', 8); }
    else { optional('飞化规则', 0); optional('古法格局规则', 0); }
  }
  section('三合组', 4);
  if (used.size !== sections.length || sections.some(s => requiredArray(s.rows).some(rawR => {
    const r = asRec(rawR);
    return typeof r.label !== 'string' || typeof r.value !== 'string';
  })))
    throw Error('策天正文包含缺失或未知段落');
  const rebuilt = sections.map(s => [`[${s.title}]`, ...requiredArray(s.rows).map(rawR => {
    const r = asRec(rawR);
    return `${r.label}：${r.value}`;
  })].join('\n')).join('\n\n').trim();
  if (typeof pan.snapshot !== 'string' || !rebuilt || pan.snapshot.trim() !== rebuilt)
    throw Error('策天正文与盘面不一致');
  return rebuilt;
}
