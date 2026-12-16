import { applyGuolaoNodeMode, guolaoChartForDisplay, guolaoLifeCoordinates } from '../renderers/qizheng/qizhengFullChart';
import { MOIRA_PLANET_DEFS, SU28_MODE_LABEL } from '../renderers/qizheng/qizhengConstants';
import { findMoiraObject, moiraUsesEcliptic } from '../renderers/qizheng/qizhengAspects';
import { ascRaModeSnapshotLine } from '../platform/suzhan/ascRaMode';
import { coordinateMinutes, dateTimeParts } from './mountSourceValidation';
import { buildTimeBasisLine, GUOLAO_TIME_BASIS_NOTE } from './original/astro/timeBasisLine';
import { guolaoPatternSection } from './guolaoPatterns';
import { guolaoAnchorsAndMasters, guolaoAspectSection, guolaoBirthPillar, guolaoBirthStars, guolaoNativeGods, guolaoHouseMansions, guolaoLimitCalcSection, guolaoLimitSection, guolaoLimitType, guolaoTransitStars,
  guolaoOption, guolaoStarDignity, guolaoWeakSolid, hasNumber } from './guolaoMountSections';

import { guolaoTransitBasisLine, type GuolaoMountCivil } from './guolaoMountClock';

type Data = Record<string, unknown>;
type GuolaoTransit = { result?: Data; civil: GuolaoMountCivil };
const asRec = (value: unknown): Data => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {});
const asRecArray = (value: unknown): Data[] => (Array.isArray(value) ? value.map(asRec) : []);

/** Mount only data from this source's full Guolao chart, never a raw contract dump. */
export function buildGuolaoMountSnapshot(result: Data, params: Data, transit?: GuolaoTransit, reference = false): string {
  const resParams = asRec(result?.params), resChart = asRec(result?.chart);
  const expected = dateTimeParts(`${params.date} ${params.time}`);
  const actual = dateTimeParts(resParams.birth);
  if (!expected || !actual || expected.some((part, index) => part !== actual[index]))
    throw Error('七政完整盘的出生时间与当前命盘不一致');
  if (resParams.zone !== params.zone) throw Error('七政完整盘的时区与当前命盘不一致');
  for (const [axis, input] of [['lat', params.latitude ?? params.lat], ['lon', params.longitude ?? params.lon]] as const) {
    const expectedCoordinate = coordinateMinutes(input, axis);
    const actualCoordinate = coordinateMinutes(resParams[axis], axis);
    if (expectedCoordinate === null || actualCoordinate === null || Math.abs(expectedCoordinate - actualCoordinate) > 1e-6)
      throw Error('七政完整盘的经纬度与当前命盘不一致');
  }
  const sidereal = (value: unknown) => value === 1 || value === '1' || String(value).toLowerCase() === 'sidereal';
  if (sidereal(resParams.zodiacal ?? resChart.zodiacal) !== sidereal(params.zodiacal) ||
      (sidereal(params.zodiacal) && params.siderealAyanamsa &&
       String(resParams.siderealAyanamsa || '').toLowerCase() !== String(params.siderealAyanamsa).toLowerCase()) ||
      ['hsys', 'doubingSu28', 'guolaoLifeMode'].some(key => resParams[key] !== undefined &&
        params[key] !== undefined && String(resParams[key]) !== String(params[key])))
    throw Error('七政完整盘的计算设置与当前命盘不一致');

  const mode = String(params.guolaoNodeMode || 'north_ketu');
  if (!['north_ketu', 'northKetuSouthRahu', 'north_rahu', 'northRahuSouthKetu'].includes(mode))
    throw Error('七政罗计取法无法识别');
  // The reference's raw backend IDs use the inverse mapping to this
  // project's renderer. Keep this projection confined to its mounted text.
  const displayMode = reference
    ? (mode === 'north_ketu' || mode === 'northKetuSouthRahu' ? 'north_rahu' : 'north_ketu') : mode;
  const root = asRec(applyGuolaoNodeMode(result, displayMode));
  const chart = asRec(guolaoChartForDisplay(root.chart, params));
  const objects = chart.objects;
  const hasCoordinate = (object: Data) => [object?.lon, object?.ra].some(value =>
    value !== undefined && value !== null && value !== '' && Number.isFinite(Number(value)));
  if (!Array.isArray(objects) || !['Sun', 'Moon', 'Asc'].every(id => objects.some((item: unknown) => {
    const rec = asRec(item);
    return rec.id === id && hasCoordinate(rec);
  })))
    throw Error('七政完整盘缺少太阳、太阴或上升点');

  if (!Array.isArray(chart.houses) || chart.houses.length !== 12 || new Set(chart.houses.map((h: unknown) => asRec(h).id)).size !== 12 ||
      chart.houses.some((rawH: unknown) => { const h = asRec(rawH); return !/^House(?:[1-9]|1[0-2])$/.test(String(h.id)) || !hasNumber(h.lon); }))
    throw Error('七政完整盘缺少完整十二宫');
  if (!Array.isArray(chart.fixedStarSu28) || chart.fixedStarSu28.length !== 28 ||
      chart.fixedStarSu28.some((rawS: unknown) => { const s = asRec(rawS); return !s.name || !hasNumber(s.ra); }))
    throw Error('七政完整盘缺少完整二十八宿');
  const life = guolaoLifeCoordinates(chart, params);
  if (life.display === null || life.longitude === null) throw Error('七政完整盘缺少所选命度');

  // Preserve returned coordinates with explicit labels; the optional
  // rule-engine sections are omitted unless they can be calculated here.
  const objList = asRecArray(objects);
  const rows = MOIRA_PLANET_DEFS.flatMap(def => {
    const object = asRec(findMoiraObject(objList, def));
    const coordinate = (name: string, value: unknown) => value !== undefined && value !== null && value !== '' && Number.isFinite(Number(value))
      ? `${name} ${(((Number(value) % 360) + 360) % 360).toFixed(2)}°` : '';
    const values = [coordinate('黄经', object.lon), coordinate(
      object.id === 'Asc' && params.guolaoAscRaMode === 'classic' && chart !== root.chart ? '东点黄经（赤仪）' : '赤经', object.ra,
    )].filter(Boolean);
    return values.length ? [`${def.fullName}：${values.join('；')}`] : [];
  });
  const pillars = asRec(asRec(chart.nongli).bazi);
  const values = ['year', 'month', 'day', 'time'].map(key => asRec(pillars[key]).ganzi);
  const nodeLabel = mode === 'north_ketu' || mode === 'northKetuSouthRahu' ? '北计南罗' : '北罗南计';
  const lifeMode = String(params.guolaoLifeMode || 'asc');
  const bodyMode = String(params.guolaoBodyMode || 'taiyin');
  const lifeName = ({asc:'占星上升', yumao:'日出安命', cotrans:'赤黄转换', gumao:'遇卯安命(古法)'} as Record<string, string>)[lifeMode] ||
    (lifeMode.length === 1 && '子丑寅卯辰巳午未申酉戌亥'.includes(lifeMode) ? `自定命宫·${lifeMode}` : '占星上升');
  const bodyName = bodyMode === 'youjin' ? '逢酉(琴堂)' :
    (bodyMode.length === 1 && '子丑寅卯辰巳午未申酉戌亥'.includes(bodyMode) ? `自定身宫·${bodyMode}` : '太阴落宫(果老)');
  const solar = params.guolaoTrueSolarTime ?? params.trueSolarTime ?? 'true';
  const solarName = solar === 'off' ? '钟表时' : solar === 'mean' ? '平太阳时(仅经度)' : '真太阳时(经度+均时差)';
  const hourName = params.planetaryHourMethod === 'unequal' ? '昼夜不等时' : params.planetaryHourMethod === 'equal24' ? '廿四时等分' : '日出起算 · 等长时';
  const master = String(guolaoOption(params, 'guolaoLifeMasterMode', 'lifeMasterMode', 'gong'));
  const limit = guolaoLimitType(params);
  const anchors = guolaoAnchorsAndMasters(root, chart, params, life.display, lifeName);
  const transitResult = transit?.result;
  const transitParams = asRec(transitResult?.params), transitChart = asRec(transitResult?.chart);
  const expectedTransit = transit && dateTimeParts(`${transit.civil.date} ${transit.civil.time}`);
  const actualTransit = dateTimeParts(transitParams.birth);
  const sameTransitPlace = [['lat', params.latitude ?? params.lat], ['lon', params.longitude ?? params.lon]].every(([axis, input]) => {
    const expected = coordinateMinutes(input, axis as 'lat' | 'lon');
    const actual = coordinateMinutes(transitParams[axis as string], axis as 'lat' | 'lon');
    return expected !== null && actual !== null && Math.abs(expected - actual) <= 1e-6;
  });
  const matchingTransit = Boolean(expectedTransit && actualTransit && expectedTransit.every((part, i) => part === actualTransit[i]) &&
    transitParams.zone === params.zone && sameTransitPlace &&
    sidereal(transitParams.zodiacal ?? transitChart.zodiacal) === sidereal(params.zodiacal) &&
    (!sidereal(params.zodiacal) || !params.siderealAyanamsa ||
      String(transitParams.siderealAyanamsa || '').toLowerCase() === String(params.siderealAyanamsa).toLowerCase()) &&
    ['hsys', 'doubingSu28', 'guolaoLifeMode'].every(key => transitParams[key] === undefined ||
      params[key] === undefined || String(transitParams[key]) === String(params[key])) && transitResult?.chart);
  const transitStars = guolaoTransitStars(matchingTransit ? transitResult : undefined, life.display, transit?.civil);
  const limitCalc = guolaoLimitCalcSection(root, chart, params, life.display, transit?.civil, !reference);
  const pattern = guolaoPatternSection(root, chart, params);
  return [
    '[起盘信息]',
    `日期：${String(params.date).replace(/-/g, '/')} ${params.time}`,
    `时区：${params.zone}`,
    `经纬度：${reference ? (params.referenceLon ?? params.lon ?? params.longitude) : resParams.lon} ${reference ? (params.referenceLat ?? params.lat ?? params.latitude) : resParams.lat}`,
    buildTimeBasisLine({timeAlg: params.timeAlg as number | string | undefined, lateZiHourUseNextDay: params.lateZiHourUseNextDay as boolean | number | string | undefined, after23NewDay: params.after23NewDay as boolean | number | string | undefined, note: GUOLAO_TIME_BASIS_NOTE}),
    `七政命度：${lifeName}`,
    `罗计：${nodeLabel}`,
    `报时星太阳时：${solarName}（行星时制式：${hourName}${hourName === '日出起算 · 等长时' ? ',此制式下太阳时三档结果相同' : ''}）`,
    `罗计取法：${params.guolaoNodeType === 'true' ? '真交点' : '平交点'}；月孛取法：${params.guolaoLilithType === 'true' ? '真远地点' : '平远地点'}`,
    ...(params.sunriseMode === 'apparent' ? ['日出口径：日面上缘 · 含大气折射(日出安命与报时星按此刻)'] : []),
    `宿度制：${SU28_MODE_LABEL[Number(params.doubingSu28 ?? 0)] || SU28_MODE_LABEL[0]}；身宫法：${bodyName}`,
    ...(!moiraUsesEcliptic(chart, params) ? [ascRaModeSnapshotLine(params.guolaoAscRaMode, chart)] : []),
    `命主取法：${({gong:'宫主', du:'度主', dudegrade:'贬宫主专度主'} as Record<string, string>)[master] || '宫主'}；行运法：${({'':'古度限度法', dongwei:'洞微大限', minor:'小限', month:'月限', tong:'童限'} as Record<string, string>)[limit] || '古度限度法'}`,
    ...(!reference && values.every((value: unknown) => typeof value === 'string' && value) ? [`四柱：${values.join(' ')}`] : []),
    ...anchors.anchorLines,
    // 罗计切换只改变两者的归属；宫宿表写的是物理南北交点，必须保留原盘点位名称。
    '', '[七政四余宫位与二十八宿星曜]', guolaoHouseMansions(resChart, life.longitude),
    '', '[星曜庙旺与星点动态（殿垣庙旺乐喜怒 · 顺逆留伏迟速）]', guolaoStarDignity(chart),
    '', '[神煞]', guolaoNativeGods(root, chart, params),
    '', '[大限]', guolaoLimitSection(chart, params, life.display),
    '', '[三主与化曜]', anchors.masterSection,
    '', '[限法实算]', limitCalc,
    '', '[虚实]', guolaoWeakSolid(root, chart, life.display),
    '', '[本命化曜]', guolaoBirthStars(root, chart, life.display),
    '', '[流年流曜]', ...(!reference && transit ? [guolaoTransitBasisLine(transit.civil, String(params.zone || ''))] : []), transitStars,
    '', '[政余格局]', reference ? pattern.replace(/\n说明：仅覆盖参考端无头快照使用的 12 条规则；完整 Moira 规则层未取数。$/, '') : pattern,
    '', '[相位]', guolaoAspectSection(chart, root, reference ? { ...params, guolaoNodeMode: displayMode } : params),
    ...(!reference ? ['', '[星曜位置]', ...rows,
      '', '[覆盖说明]', '本次自动挂载包含果老盘的命身度及宿主、三主、生年及本命化曜、流年流曜、宫宿、星曜动态、Moira 神煞与十二长生、大限、限法实算、虚实、参考端无头格局和相位。'] : []),
  ].join('\n');
}

function mountSection(text: string, title: string): string {
  const lines = text.split('\n');
  const from = lines.indexOf(`[${title}]`);
  if (from < 0) return '';
  let to = from + 1;
  while (to < lines.length && !/^\[[^\]]+\]$/.test(lines[to]!)) to++;
  return lines.slice(from, to).join('\n').trim();
}

/** Reference body and separately labelled facts from this project's actual chart. */
export function buildGuolaoReferenceMount(result: Data, params: Data, transit?: GuolaoTransit): { content: string; sourceNote: string } {
  const actual = buildGuolaoMountSnapshot(result, params, transit);
  const content = buildGuolaoMountSnapshot(result, params, transit, true);
  const pillarValues = ['year', 'month', 'day', 'time'].map(key => guolaoBirthPillar(result, asRec(result.chart), key));
  const pillars = pillarValues.every(Boolean) ? `四柱：${pillarValues.join(' ')}` : '';
  const nodeRows = mountSection(actual, '星曜庙旺与星点动态（殿垣庙旺乐喜怒 · 顺逆留伏迟速）')
    .split('\n').filter(line => /^\| (计|罗) \|/.test(line));
  const positions = mountSection(actual, '星曜位置');
  const pattern = mountSection(actual, '政余格局').split('\n').find(line => line.startsWith('说明：仅覆盖参考端无头快照'));
  return { content, sourceNote: [
    '参考正文的罗计使用参考端无头快照的交点身份映射；下方保留本项目所选取法的实际结果。',
    ...(pillars ? [pillars] : []),
    ...(nodeRows.length ? [`本项目所选罗计取法的星曜动态：\n${nodeRows.join('\n')}`] : []),
    ...(transit ? [guolaoTransitBasisLine(transit.civil, String(params.zone ?? ''))] : []),
    positions,
    ...(pattern ? [pattern] : []),
  ].filter(Boolean).join('\n\n') };
}
