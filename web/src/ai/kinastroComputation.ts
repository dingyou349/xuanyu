import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import { buildKinAstroSnapshotText } from './original/eastern';
import { dateTimeParts } from './mountSourceValidation';
import { allowedOptionKeysForKind } from '../platform/calculateContractParams';
import { buildTiebanFramework, buildTiebanFrameworkSnapshot } from './original/shusuan/tiebanMountFramework.js';

type Data = Record<string, unknown>;
const asRec = (value: unknown): Data => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {});
const DAY_BOUNDARY_KEYS = new Set(['shaozi', 'tieban', 'fendjing', 'nanji', 'chunzi']);
const REQUIRED_SECTIONS: Record<string, string[]> = {
  shaozi: ['起盘', '四柱', '四位起数', '河洛纳音', '完整结构', '64钥匙', '元会运世', '条文'],
  tieban: ['起盘', '四柱', '条文', '条文库', '大运'],
  fendjing: ['起盘', '四柱', '两头钳', '命格', '判断', '六段断语'],
  beiji: ['起盘', '年时', '条文索引', '大运', '完整条文'],
  nanji: ['起盘', '四柱', '宫部条文', '大运', '密码', '星图推演'],
  chunzi: ['起盘', '四柱', '代码来源', '结构解析', '候选条文'],
};

export function isKinastroMountKey(key: string): boolean { return Object.hasOwn(REQUIRED_SECTIONS, key); }
export function usesKinastroDayBoundary(keys: string[]): boolean { return keys.some(key => DAY_BOUNDARY_KEYS.has(key) || key === 'suzhan'); }
export function kinastroSettingsFingerprint(keys: string[]): string | null {
  return usesKinastroDayBoundary(keys) ? `${defaultAfter23NewDay()}/${defaultLateZiHourUseNextDay()}` : null;
}

function bit(value: unknown, fallback: () => number): boolean {
  if (value === undefined || value === null || value === '') return Boolean(fallback());
  if (value === 1 || value === '1' || value === true) return true;
  if (value === 0 || value === '0' || value === false) return false;
  throw Error('日界设置无效，不能自动重算');
}

export function kinastroParams(kind: string, params: Data): Data {
  const opts = { ...asRec(params.options) };
  const result: Data = { ...params, options: opts };
  for (const key of allowedOptionKeysForKind(kind)) {
    if (result[key] === '' || result[key] == null) delete result[key];
    if (opts[key] === '' || opts[key] == null) delete opts[key];
  }
  if (DAY_BOUNDARY_KEYS.has(kind)) {
    result.after23NewDay = bit(result.after23NewDay, defaultAfter23NewDay);
    result.lateZiHourUseNextDay = bit(result.lateZiHourUseNextDay, defaultLateZiHourUseNextDay);
  }
  const booleanKeys = kind === 'nanji' ? ['nanjiAfterLichun'] : kind === 'fendjing' ? ['stemOverride'] : kind === 'shaozi' ? ['useKey'] : [];
  for (const key of booleanKeys) if (result[key] !== undefined) result[key] = bit(result[key], () => 1);
  const numberKeys: Record<string, string[]> = {
    beiji: ['beijiKe'], nanji: ['nanjiLunarYear', 'nanjiSolarMonth', 'nanjiChart', 'nanjiDegree'],
    chunzi: ['chunziKe', 'chunziLunarMonth', 'chunziLunarDay', 'chunziResultLimit'],
    tieban: ['startAge', 'dayunSteps', 'tiebanKe'],
  };
  for (const key of numberKeys[kind] || []) {
    if (typeof result[key] === 'string' && result[key].trim() && Number.isFinite(Number(result[key]))) result[key] = Number(result[key]);
  }
  return result;
}

/** Accept only a real result belonging to the selected chart and requested rules. */
export async function buildKinastroMountSnapshot(kind: string, pan: Data, params: Data): Promise<string> {
  const expected = dateTimeParts(`${params.date} ${params.time}`);
  const actual = dateTimeParts(`${pan?.dateStr ?? ''} ${pan?.timeStr ?? ''}`);
  if (pan?.technique !== kind || !expected || !actual || expected.some((part, i) => part !== actual[i]))
    throw Error('数术结果的技法或起盘时间与当前命盘不一致');
  const zone = /^([+-])(\d{2}):(\d{2})$/.exec(String(params.zone));
  const hours = zone ? (zone[1] === '-' ? -1 : 1) * (Number(zone[2]) + Number(zone[3]) / 60) : NaN;
  const withoutTimezone = kind === 'shaozi' || kind === 'tieban';
  if (!Number.isFinite(hours) || (!withoutTimezone && (pan.timezone == null || Number(pan.timezone) !== hours)) || pan.gender !== (params.gender === 0 ? '女' : '男'))
    throw Error('数术结果的时区或性别与当前命盘不一致');
  const dayBoundary = asRec(pan.dayBoundary);
  if (DAY_BOUNDARY_KEYS.has(kind) && (!pan.dayBoundary || dayBoundary.after23NewDay == null || dayBoundary.lateZiHourUseNextDay == null ||
      Number(dayBoundary.after23NewDay) !== Number(params.after23NewDay) ||
      Number(dayBoundary.lateZiHourUseNextDay) !== Number(params.lateZiHourUseNextDay)))
    throw Error('数术结果的日界设置与当前请求不一致');
  const sections = Array.isArray(pan.sections) ? pan.sections.map(asRec) : [];
  if (!Array.isArray(pan.sections) || !REQUIRED_SECTIONS[kind]?.every(title =>
      sections.some((section) => section.title === title && Array.isArray(section.rows) && section.rows.length)))
    throw Error('数术结果缺少必要盘面');
  if (kind === 'shaozi' && ((params.ke != null && pan.ke !== params.ke) ||
      (params.useKey != null && pan.useKey !== params.useKey)))
    throw Error('邵子结果的刻数或钥匙设置与当前请求不一致');
  if (kind === 'tieban') {
    const method = String(params.method || 'kunji');
    const extra = method === 'suanpan' ? ['算盘定部', '计算摘要'] : ['命身刻分', '神数号码', '十二宫', '十二宫条文', '紫微安星'];
    if (asRec(pan.tieban).method !== method || !extra.every(title => sections.some((section) =>
      section.title === title && Array.isArray(section.rows) && section.rows.length)))
      throw Error('铁板结果的算法或盘面与当前请求不一致');
    const setupSection = sections.find((section) => section.title === '起盘');
    const setup = Array.isArray(setupSection?.rows) ? setupSection.rows.map(asRec) : [];
    for (const [key, label] of [['startAge', '起运年龄'], ['dayunSteps', '大运步数']]) {
      if (params[key] != null && !setup.some((row) => row.label === label && Number(row.value) === Number(params[key])))
        throw Error('铁板结果的大运设置与当前请求不一致');
    }
  }
  if (kind !== 'beiji') {
    const pillarsSection = sections.find((section) => section.title === '四柱');
    const pillars = Array.isArray(pillarsSection?.rows) ? pillarsSection.rows.map(asRec) : [];
    const unspecifiedDay = kind === 'nanji' && params.nanjiMode === 'manual' && pillars.some((row) =>
      row.label === '日柱说明' && typeof row.value === 'string' && row.value.includes('阴阳不合'));
    if (!['年柱', '月柱', '日柱', '时柱'].every(label => pillars.some((row) => row.label === label && typeof row.value === 'string' &&
        (/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(row.value) ||
         (label === '日柱' && unspecifiedDay && /^[甲乙丙丁戊己庚辛壬癸]日$/.test(row.value))))))
      throw Error('数术结果缺少有效四柱');
  }
  if (['fendjing', 'beiji', 'nanji', 'chunzi'].includes(kind)) {
    // The script-conversion dictionary is sizeable; load it only when these
    // techniques actually require option validation, not at application boot.
    const { validateKinastroOptions } = await import('./kinastroOptionValidation');
    validateKinastroOptions(kind, pan, params, expected);
  }
  // These two services supply a preformatted snapshot built from literal row
  // strings. The UI fallback's human-readable formatter rewrites tokens such
  // as birth_year, so it is not the same text as the service snapshot.
  const rebuilt = withoutTimezone
    ? sections.map((section) => {
      if (typeof section.title !== 'string' || !Array.isArray(section.rows) || section.rows.some((rawRow: unknown) => {
        const row = asRec(rawRow);
        return typeof row.label !== 'string' || typeof row.value !== 'string';
      })) throw Error('数术盘面包含无效行');
      return [`[${section.title}]`, ...section.rows.map((rawRow: unknown) => {
        const row = asRec(rawRow);
        return `${row.label}：${row.value}`;
      })].join('\n');
    }).join('\n\n').trim()
    : String(buildKinAstroSnapshotText({ ...pan, snapshot: undefined }) || '').trim();
  if (typeof pan.snapshot !== 'string' || pan.snapshot.trim() !== rebuilt)
    throw Error('数术正文与盘面不一致');
  if (kind !== 'tieban') return rebuilt;
  const pillarsSection = sections.find((section) => section.title === '四柱');
  const pillars = Array.isArray(pillarsSection?.rows) ? pillarsSection.rows.map(asRec) : [];
  const panPillars = Array.isArray(pan.pillars) ? pan.pillars.map(asRec) : [];
  const fourPillars = Object.fromEntries([['year', '年柱'], ['month', '月柱'], ['day', '日柱'], ['hour', '时柱']].map(([key, label]) => {
    const value = pillars.find((row) => row.label === label)?.value;
    if (!Array.isArray(pan.pillars) || !panPillars.some((pillar) => pillar.key === key && pillar.ganzhi === value))
      throw Error('铁板框架四柱与盘面不一致');
    return [key, value];
  }));
  const framework = buildTiebanFramework(fourPillars, {
    school: params.tiebanSchool || 'south', keSystem: params.tiebanKeSystem || 'qing8', ke: params.tiebanKe ?? 1,
    gender: params.gender, birthYear: expected[0],
  });
  const suffix = buildTiebanFrameworkSnapshot(framework);
  if (typeof suffix !== 'string' || !suffix.trim()) throw Error('铁板框架推演缺失');
  return `${rebuilt}\n\n${suffix}`;
}
