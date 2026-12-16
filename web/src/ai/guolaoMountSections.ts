import {
  DIZHI, GAN, EXALT_DEGREE, HOUSE_BRANCH, MOIRA_BIRTH_GOD_ORDER, MOIRA_PLANET_DEFS,
  MOIRA_TRANSIT_GOD_ORDER, SIGN_NAMES, SU28,
  starCombust, starDignityStatuses, starMotionState,
} from '../renderers/qizheng/qizhengConstants';
import { childAgeLimitYears, childLimitBranch, childYearsSpan, computeDongwei, computeTongxian, computeXiaoxian,
  computeYuexian, deriveGuolaoMasters, flyLimitBranches, lifeHelperRow, limitDegreeSpan, LIMIT_SEQ,
  lunarMonthNumFromBranch, monthLimitBranch, SIGN_BRANCH, smallLimitBranch, weakBranchOf, zhiOfLongitude } from '../renderers/qizheng/qizhengMoiraTables';
import { computeMoiraAspectPairs, findMoiraObject, moiraDisplayPosition } from '../renderers/qizheng/qizhengAspects';
import { readQizhengDisplay } from '../renderers/qizheng/qizhengDisplayStore';
import { civilWallMs } from '../platform/calendar/civilCalendar';
import { buildLocalNongliLite } from '../platform/zeri/baziLunarLocal.js';
import { guolaoYearBasis } from '../renderers/qizheng/guolaoYearBasis';
import { isTraditionPlanet } from '../renderers/astroClassical/astroConst.js';
import { msg, splitDegree } from '../platform/suzhan/suzhanCore.js';
import { SZSigns } from '../platform/suzhan/SZConst.js';
import { dateTimeParts } from './mountSourceValidation';
import { guolaoYearStarsSection } from './guolaoYearStars';
import { guolaoGodSection } from './guolaoGods';
import { guolaoMountTransitCivil, guolaoTransitBasisLine, type GuolaoMountCivil } from './guolaoMountClock';

type Data = Record<string, unknown>;
const asRec = (value: unknown): Data => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {});
const asRecArray = (value: unknown): Data[] => (Array.isArray(value) ? value.map(asRec) : []);
export const hasNumber = (value: unknown) => value !== undefined && value !== null && value !== '' && Number.isFinite(Number(value));
const norm = (value: number) => ((value % 360) + 360) % 360;
const guolaoCoordinate = (object: Data, chart: Data): number | null => {
  const raw = chart.displayCoord === 'ecliptic' && object?.lon !== undefined ? object.lon : (object?.ra ?? object?.lon);
  return hasNumber(raw) ? norm(Number(raw)) : null;
};
export const guolaoOption = (params: Data, oldName: string, name: string, fallback: unknown) => params[oldName] ?? params[name] ?? fallback;
export const guolaoLimitType = (params: Data) => {
  const value = guolaoOption(params, 'guolaoMinorLimitType', 'minorLimitType', '');
  return value === 'gudu' ? '' : String(value);
};

function houseLabel(house: Data, lifeLon: number): string {
  const sign = Math.floor(norm(Number(house.lon)) / 30);
  const number = (sign - Math.floor(norm(lifeLon) / 30) + 12) % 12 + 1;
  return `${zhiOfLongitude(house.lon)}—${SZSigns[sign][0]}${SZSigns[sign][1]}—${SIGN_NAMES[sign]}座—第${number}宫`;
}

/** Reference V2 groups actual traditional objects by house and mansion. */
export function guolaoHouseMansions(chart: Data, lifeLon: number): string {
  const lines = ['| 宫位 | 二十八宿 | 星曜 |', '| --- | --- | --- |'];
  const houses = asRecArray(chart.houses);
  const objects = asRecArray(chart.objects);
  const fixedStars = asRecArray(chart.fixedStarSu28);
  for (const house of houses) {
    const label = houseLabel(house, lifeLon);
    const inHouse = objects.filter((object: Data) => object.house === house.id && isTraditionPlanet(String(object.id || '')))
      .sort((a: Data, b: Data) => Number(a.ra) > 300 && Number(b.ra) < 30 ? -1 : Number(b.ra) > 300 && Number(a.ra) < 30 ? 1 : Number(a.ra) - Number(b.ra));
    if (!inHouse.length) { lines.push(`| ${label} | 无 | 无 |`); continue; }
    const groups = new Map<string, Data[]>();
    for (const object of inHouse) {
      const mansion = String(object.su28 || '未知宿');
      groups.set(mansion, [...(groups.get(mansion) || []), object]);
    }
    const names = [...groups.keys()].sort((a, b) => {
      const i = SU28.indexOf(a), j = SU28.indexOf(b);
      return i < 0 && j < 0 ? a.localeCompare(b) : i < 0 ? 1 : j < 0 ? -1 : i - j;
    });
    for (const mansion of names) {
      const stars = groups.get(mansion)!.map(object => {
        const star = fixedStars.find((item: Data) => item.name === mansion);
        const pos = guolaoCoordinate(object, chart);
        const raw = star && hasNumber(star.ra) && pos !== null ? norm(pos - Number(star.ra)) : Number(object.signlon);
        const [degree, minute] = splitDegree(raw);
        return `${msg(String(object.id || ''))} ${degree}˚${mansion}${minute}分`;
      });
      lines.push(`| ${label} | ${mansion} | ${stars.join('；')} |`);
    }
  }
  return lines.join('\n');
}

export function guolaoStarDignity(chart: Data): string {
  const lines = ['| 曜 | 地支 | 所属 | 速度态 |', '| --- | --- | --- | --- |'];
  const objects = asRecArray(chart.objects);
  const sun = guolaoCoordinate(asRec(findMoiraObject(objects, MOIRA_PLANET_DEFS[0])), chart);
  for (const def of MOIRA_PLANET_DEFS) {
    const object = asRec(findMoiraObject(objects, def));
    const pos = guolaoCoordinate(object, chart);
    if (pos === null) continue;
    const zi = zhiOfLongitude(pos);
    if (def.type === 'angle') { lines.push(`| ${def.label} | ${zi} | - | - |`); continue; }
    const peak = EXALT_DEGREE[def.label];
    const atPeak = !!peak && Math.floor(pos / 30) === peak.signIndex && Math.abs(pos % 30 - peak.deg) <= 1;
    const dignity = starDignityStatuses(def.label, zi, atPeak).join('·') || '-';
    const speed = hasNumber(object.lonspeed) ? Number(object.lonspeed) : undefined;
    const motion = starMotionState(def.label, speed, sun === null ? false : starCombust(def.label, pos, sun)) || '-';
    lines.push(`| ${def.label} | ${zi} | ${dignity} | ${motion} |`);
  }
  return lines.length > 2 ? lines.join('\n') : '未取数';
}

function orderedGods(values: unknown, order: string[]): string[] {
  const names = Array.isArray(values) ? values.map(value => String(value ?? '').replace(/\s+/g, '').split(/[\/／]/)[0])
    .map(value => value === '天乙贵人' ? '天贵' : value === '玉堂贵人' ? '玉贵' : value).filter(Boolean) : [];
  return [...new Set(names)].sort((a, b) => {
    const ia = order.indexOf(a), ib = order.indexOf(b);
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.localeCompare(b, 'zh-Hans-CN');
  });
}

export function guolaoBirthPillar(root: Data, chart: Data, key: string, master = false): string {
  const chartBazi = asRec(asRec(chart.nongli).bazi);
  const rootBazi = asRec(asRec(root.nongli).bazi);
  const bazi = Object.keys(chartBazi).length ? chartBazi : rootBazi;
  if (master) {
    const columns = asRec(bazi.fourColumns || bazi.fourcolumns || bazi.fourPillars || bazi.pillars);
    const chinese = ({ year: '年', month: '月', day: '日', time: '时' } as Record<string, string>)[key] || '';
    const zhuMap = asRec(columns.fourZhuMap || bazi.fourZhuMap);
    const candidates = [bazi[key], columns[key], bazi[`${key}Pole`], columns[`${key}Pole`],
      bazi[`${key}Pillar`], columns[`${key}Pillar`], bazi[`${key}Column`], columns[`${key}Column`],
      bazi[`${key}Ganzi`], columns[`${key}Ganzi`], zhuMap[chinese]];
    for (const candidate of candidates) {
      if (candidate === undefined || candidate === null || candidate === '') continue;
      const cand = asRec(candidate);
      const candStem = asRec(cand.stem), candBranch = asRec(cand.branch);
      const raw = typeof candidate === 'object'
        ? cand.text || cand.name || cand.value || cand.ganzi || cand.ganZi || cand.pillar || cand.column ||
          `${candStem.cell || candStem.text || candStem.name || candStem.value || cand.gan || cand.stemText || cand.tianGan || ''}${candBranch.cell || candBranch.text || candBranch.name || candBranch.value || cand.zhi || cand.branchText || cand.diZhi || ''}`
        : String(candidate);
      if (raw) return String(raw).match(/[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/)?.[0] || '';
    }
    return '';
  }
  const pole = asRec(bazi[key]);
  const firstText = (value: Data, keys: string[]) => keys.map(name => value?.[name]).find(item => typeof item === 'string' && item.trim()) as string | undefined || '';
  const raw = firstText(pole, ['text', 'name', 'value']) ||
    (firstText(asRec(pole.stem), ['cell', 'text', 'name']) + firstText(asRec(pole.branch), ['cell', 'text', 'name'])) || String(pole.ganzi || '');
  return typeof raw === 'string' ? raw.match(/[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/)?.[0] || '' : '';
}

const birthPillar = guolaoBirthPillar;

export function guolaoBirthStars(root: Data, chart: Data, lifeDegree: number): string {
  return guolaoYearStarsSection(birthPillar(root, chart, 'year'), birthPillar(root, chart, 'month'), lifeDegree, true);
}

function guolaoCivilYearPole(year: number): string {
  const cycle = ((year - 1984) % 60 + 60) % 60;
  return `${GAN[cycle % 10]}${DIZHI[cycle % 12]}`;
}

export function guolaoTransitStars(root: Data | undefined, lifeDegree: number, civil?: GuolaoMountCivil): string {
  const pole = root ? birthPillar(root, asRec(root.chart), 'year') : '';
  if (pole) return guolaoYearStarsSection(pole, '', lifeDegree, false);
  const year = civil && dateTimeParts(`${civil.date} ${civil.time}`)?.[0];
  if (!year || year < 1) return '未取数（缺少有效流年年柱或时刻）';
  const flow = guolaoYearStarsSection(guolaoCivilYearPole(year), '', lifeDegree, false);
  return `流年盘未取数，流曜按流年时刻的公历年推算。\n${flow}`;
}

export function guolaoNativeGods(root: Data, chart: Data, params: Data): string {
  return guolaoGodSection(birthPillar(root, chart, 'year'), birthPillar(root, chart, 'month'),
    birthPillar(root, chart, 'time'), String(params.time || ''), chart);
}

/** 命身锚点遵循 Java 规则层，宿主与三主正文遵循参考前端事实层。 */
export function guolaoAnchorsAndMasters(root: Data, chart: Data, params: Data, lifeDegree: number, lifeName: string) {
  const normalize = (value: number) => { const angle = value % 360; return angle < 0 ? angle + 360 : angle; };
  const objects = asRecArray(chart.objects);
  const moon = asRec(objects.find((object: Data) => object?.id === 'Moon'));
  const moonDegree = moiraDisplayPosition(moon, chart, params)?.degree;
  const bodyMode = String(params.guolaoBodyMode || 'taiyin');
  let bodyDegree = moonDegree;
  if (moonDegree !== undefined && bodyMode === 'youjin') {
    const hour = Number(String(params.time || '12').split(':')[0]);
    const hourBranch = Math.floor(((Number.isFinite(hour) ? hour : 12) + 1) / 2) % 12;
    bodyDegree = ((Math.floor(moonDegree / 30) + 9 - hourBranch + 12) % 12) * 30;
  } else if (bodyMode.length === 1 && DIZHI.includes(bodyMode)) {
    bodyDegree = ((10 - DIZHI.indexOf(bodyMode) + 12) % 12) * 30;
  }
  const lifeSign = Math.floor(normalize(lifeDegree) / 30);
  const anchor = (degree: number) => {
    const value = normalize(degree), sign = Math.floor(value / 30), within = value - sign * 30;
    const degrees = Math.floor(within), minutes = Math.floor((within - degrees) * 60);
    return {
      longitude: Math.round(value * 10000) / 10000,
      zi: SIGN_BRANCH[sign],
      text: `${SIGN_NAMES[sign]} ${degrees}度${minutes}分（${SIGN_BRANCH[sign]} · ${SZSigns[sign][0]}${SZSigns[sign][1]} · ${HOUSE_BRANCH[(sign - lifeSign + 12) % 12]}`,
    };
  };
  const life = anchor(lifeDegree);
  const self = bodyDegree === undefined ? null : anchor(bodyDegree);
  const host = (degree: number) => {
    const stars = asRecArray(chart.fixedStarSu28).map((item: Data) => ({ name: String(item.name), ra: Number(item.ra) }))
      .sort((a, b) => a.ra - b.ra);
    const value = normalize(degree);
    let star = stars[stars.length - 1];
    for (const candidate of stars) {
      if (candidate.ra <= value) star = candidate;
      else break;
    }
    const offset = normalize(value - star.ra), whole = Math.floor(offset);
    return { name: star.name, text: `${star.name} ${whole}度${Math.floor((offset - whole) * 60)}分` };
  };
  const lifeHost = host(life.longitude), selfHost = self ? host(self.longitude) : null;
  const yearPole = birthPillar(root, chart, 'year', true);
  const masters = deriveGuolaoMasters(life, self, lifeHost.name, weakBranchOf(yearPole) ? yearPole[0] : '',
    String(guolaoOption(params, 'guolaoLifeMasterMode', 'lifeMasterMode', 'gong')));
  const useDu = masters.lifeMasterMode === 'du' || masters.lifeMasterMode === 'dudegrade';
  const out = [`◆ 三主 · 命宫配干 · 化曜（${useDu ? '专度主' : '主宫主'}）`];
  if (masters.lifeMasterStar) out.push(`命主(${useDu ? '度主' : '宫主'})：${masters.lifeMasterStar}`);
  if (masters.lifeMaster) out.push(`命宫宫主：${masters.lifeMaster}`);
  if (masters.degMaster) out.push(`命度度主(宿主曜)：${masters.degMaster}`);
  if (masters.bodyMaster) out.push(`身主(身宫宫主)：${masters.bodyMaster}`);
  if (masters.mingStem) out.push(`命宫配干(五虎遁)：${masters.mingStem}${masters.mingPalaceZi}`);
  if (masters.huayao) out.push(`生年化曜(A诀)：${masters.huayao}`);
  if (!yearPole || !weakBranchOf(yearPole)) out.push('命宫配干与生年化曜：未取数（缺少有效年柱）');
  const rows = [['度', masters.degMaster], ['宫', masters.lifeMaster]] as const;
  const helpers = rows.flatMap(([head, star]) => {
    const main = star.charAt(0), roles = lifeHelperRow(main);
    return roles ? [`${head}(${main})：${['难', '仇', '恩', '用'].map((label, i) => `${label}=${roles[i] || '-'}`).join('，')}`] : [];
  });
  if (helpers.length) out.push('◆ 难仇恩用（主星五行四役）', ...helpers);
  return {
    anchorLines: [`命度：${life.text} · ${lifeName}）`, ...(self ? [`身度：${self.text}）`] : []),
      `命度宿主：${lifeHost.text}；身度宿主：${selfHost?.text || '未取数'}`],
    masterSection: out.join('\n'),
  };
}

function guolaoHouseGods(root: Data, chart: Data, lifeLon: number): string {
  const chartGods = asRec(asRec(asRec(chart.nongli).bazi).guolaoGods).ziGods;
  const rootGods = asRec(asRec(asRec(root.nongli).bazi).guolaoGods).ziGods;
  const gods = chartGods ?? rootGods;
  if (!gods || typeof gods !== 'object') return '未取数（盘面未返回神煞）';
  const godsRec = asRec(gods);
  return asRecArray(chart.houses).map((house: Data) => {
    const one = asRec(godsRec[zhiOfLongitude(Number(house.lon))]);
    const names = orderedGods([...(Array.isArray(one.goodGods) ? one.goodGods : []), ...(Array.isArray(one.neutralGods) ? one.neutralGods : []), ...(Array.isArray(one.badGods) ? one.badGods : [])], MOIRA_BIRTH_GOD_ORDER);
    const year = orderedGods(one.taisuiGods, MOIRA_TRANSIT_GOD_ORDER);
    return `宫位：${houseLabel(house, lifeLon)}\n神煞：${names.join('、') || '无'}\n太岁神：${year.join('、') || '无'}`;
  }).join('\n\n');
}

/** Twelve houses follow the Moira rule engine's displayed life coordinate. */
export function guolaoWeakSolid(root: Data, chart: Data, lifeDegree: number): string {
  const names = ['年', '月', '日', '时'];
  const houses = ['命宫', '财帛', '兄弟', '田宅', '男女', '奴仆', '夫妻', '疾厄', '迁移', '官禄', '福德', '相貌'];
  const pillars = ['year', 'month', 'day', 'time'].map(key => birthPillar(root, chart, key));
  if (pillars.some(pillar => typeof pillar !== 'string' || !/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(pillar) || !weakBranchOf(pillar)))
    return '未取数（缺少完整有效的四柱干支）';
  const weak = pillars.map(weakBranchOf);
  const solid = pillars.map((pillar: string) => pillar[1]);
  const lifeSign = Math.floor(norm(lifeDegree) / 30);
  const out = ['| 宫位 | 虚实 | 虚柱 | 实柱 |', '| --- | --- | --- | --- |'];
  houses.forEach((house, index) => {
    const branch = SIGN_BRANCH[(lifeSign + index) % 12];
    const weakNames = names.filter((_, i) => weak[i] === branch);
    const solidNames = names.filter((_, i) => solid[i] === branch);
    const label = [weakNames.length ? `虚${weakNames.join('')}` : '', solidNames.length ? `实${solidNames.join('')}` : ''].filter(Boolean).join('、') || '—';
    out.push(`| ${house} | ${label} | ${weakNames.join('、') || '无'} | ${solidNames.join('、') || '无'} |`);
  });
  out.push('口径：虚宫按四柱旬空推虚；实宫按年、月、日、时四柱地支定实。');
  return out.join('\n');
}

export function guolaoLimitSection(chart: Data, params: Data, lifeDegree: number): string {
  const birth = dateTimeParts(`${params.date} ${params.time}`);
  if (Number(params.ad) === -1 || (birth && birth[0] <= 0))
    return '未取数（公元前大限历史纪年尚未核实）';
  const mode = String(guolaoOption(params, 'guolaoLimitYearBoundary', 'limitYearBoundary', 'gregorian')) as Parameters<typeof guolaoYearBasis>[2];
  const basis = guolaoYearBasis(params, chart, mode);
  if (!basis) return '未取数（所选大限年界无法计算）';
  const childBase = Number(guolaoOption(params, 'guolaoLimitChildBase', 'limitChildBase', 9)) === 10 ? 10 : 9;
  const spans = [childYearsSpan(lifeDegree, childBase), ...LIMIT_SEQ.slice(1)];
  const out = ['古度限度法（命度十二宫大限）：', '| 限 | 宫 | 起讫岁 | 起讫年 | 年数 |', '| --- | --- | --- | --- | --- |'];
  let age = 1 + basis.frac;
  spans.forEach((raw, index) => {
    const span = Math.max(0.5, raw || 0), from = Math.round(age), to = Math.round(age + span) - 1;
    out.push(`| 第${index + 1}限 | ${HOUSE_BRANCH[index]} | ${from}-${to}岁 | ${basis.year + from - 1}-${basis.year + to - 1}年 | 约${Math.round(span * 10) / 10}年 |`);
    age += span;
  });
  const type = guolaoLimitType(params);
  const sun = asRec(findMoiraObject(asRecArray(chart.objects), MOIRA_PLANET_DEFS[0]));
  if (type === 'dongwei' && hasNumber(sun.lon)) {
    const dw = computeDongwei(norm(Number(sun.lon)) % 30);
    out.push('', `洞微大限（命宫顺行·飞星吊度·起限${dw.startAge}岁）：`,
      '| 限 | 宫 | 起讫岁 | 年数 | 吊度 |', '| --- | --- | --- | --- | --- |');
    dw.rows.forEach(row => out.push(`| 第${row.index}限 | ${row.palace || '—'} | ${row.fromAge}-${row.toAge}岁 | ${row.years}年 | 入${row.entryDeg}°·每年吊度${row.perYearDeg}° |`));
  } else if (type === 'tong' && hasNumber(sun.lon)) {
    const tx = computeTongxian(Number(sun.lon), String(guolaoOption(params, 'guolaoTongxianBase', 'tongxianBase', 'tong10')));
    out.push('', `童限：命财疾妻福顺排（${tx.palaces.join('→')}），出童限约${tx.exitAge}岁。`);
  } else if (type === 'minor') out.push('', '小限：生年支加命宫逆数（age1=命宫宫支，逐年逆行一宫，12年一轮）。');
  else if (type === 'month') out.push('', '月限：由当年小限宫起生月、按月逆寻（节气月口径）。');
  return out.join('\n');
}

/** 限法使用同一个流年时刻。玄语的独立快照可以附上时刻说明。 */
export function guolaoLimitCalcSection(root: Data, chart: Data, params: Data, lifeDegree: number,
  currentInput?: GuolaoMountCivil, includeBasis = true): string {
  let current: GuolaoMountCivil;
  try { current = currentInput ?? guolaoMountTransitCivil(params); }
  catch { return '未取数（无法确定本盘时区当前时刻）'; }
  const out = includeBasis ? [guolaoTransitBasisLine(current, String(params.zone || ''))] : [];
  const birth = dateTimeParts(`${params.date} ${params.time}`);
  const transit = dateTimeParts(`${current.date} ${current.time}`);
  if (!birth || !transit || Number(params.ad) === -1 || birth[0] <= 0 ||
      civilWallMs(birth[0], birth[1], birth[2], birth[3], birth[4], birth[5]) >
      civilWallMs(transit[0], transit[1], transit[2], transit[3], transit[4], transit[5])) {
    out.push('未取数（出生时刻或流年时刻不适用于此限法）');
    return out.join('\n');
  }
  const age = transit[0] - birth[0] + 1;
  const yearText = guolaoCivilYearPole(transit[0]);
  // Java 规则层先把命度四舍五入到四位小数，再交给前端限法事实层。
  const life = Math.round(lifeDegree * 10000) / 10000;
  const childBase = Number(guolaoOption(params, 'guolaoLimitChildBase', 'limitChildBase', 9)) === 10 ? 10 : 9;
  const childLimit = childAgeLimitYears(life, childBase);
  const fly = flyLimitBranches(life, Math.max(0, age - 1), childLimit);
  const span = limitDegreeSpan(life, age, childYearsSpan(life, childBase));
  const fmt = (degree: number) => {
    const value = norm(degree), sign = Math.floor(value / 30), inSign = value - sign * 30;
    const whole = Math.floor(inSign), minute = Math.floor((inSign - whole) * 60);
    return `${String(whole).padStart(2, '0')}${SIGN_BRANCH[sign]}${String(minute).padStart(2, '0')}`;
  };
  const chartBazi = asRec(asRec(chart.nongli).bazi);
  const rootBazi = asRec(asRec(root.nongli).bazi);
  const bazi = Object.keys(chartBazi).length ? chartBazi : rootBazi;
  const monthBranch = asRec(asRec(bazi.month).branch);
  const birthMonthCell = monthBranch.cell || monthBranch.text || birthPillar(root, chart, 'month', true).slice(-1);
  const birthMonth = lunarMonthNumFromBranch(String(birthMonthCell || ''));
  // The reference's two moon-limit sections use different source priorities:
  // the five-limits row prefers branch.cell, while the selected run law reads
  // the whole month pillar first (text/ganzi before individual cells).
  const runLawMonth = lunarMonthNumFromBranch(birthPillar(root, chart, 'month', true).slice(-1));
  let transitMonth = NaN;
  try {
    const lite = buildLocalNongliLite({ ...current, zone: String(params.zone || ''),
      after23NewDay: params.after23NewDay as boolean | number | undefined, lateZiHourUseNextDay: params.lateZiHourUseNextDay as boolean | number | undefined });
    transitMonth = lunarMonthNumFromBranch(String(asRec(asRec(asRec(asRec(lite?.bazi).fourColumns).month).branch).cell || ''));
  } catch { /* Leave the month limit unavailable when the local calendar cannot calculate it. */ }
  const month = monthLimitBranch(life, age, birthMonth, transitMonth);
  const items = [
    fly.branches.length ? `飞限：${fly.branches.join('/')}${fly.halfYear ? '（各半年）' : ''}` : '',
    age <= childLimit ? `童限：${childLimitBranch(life, age)}` : '',
    `小限：${smallLimitBranch(life, age)}`,
    month ? `月限：${month}` : '',
    `限度：${fmt(span.from)}`, `至：${fmt(span.to)}`,
  ].filter(Boolean);
  out.push(`◆ 飞限 · 童限 · 小限 · 月限 · 限度（${age} 岁 · ${yearText}年）`, items.join('；'));
  if (!Number.isFinite(birthMonth)) out.push('月限：未取数（缺有效本命月柱）');
  else if (!Number.isFinite(transitMonth)) out.push('月限：未取数（缺流年时刻月柱）');
  const type = guolaoLimitType(params);
  const sun = asRec(findMoiraObject(asRecArray(chart.objects), MOIRA_PLANET_DEFS[0]));
  const sunPos = moiraDisplayPosition(sun, chart, params)?.degree;
  const lifeZi = SIGN_BRANCH[Math.floor(norm(life) / 30)];
  if ((type === 'dongwei' || type === 'tong') && sunPos === undefined) {
    out.push('所选行运法：未取数（缺太阳位置）');
  } else if (type === 'dongwei' && sunPos !== undefined) {
    const dw = computeDongwei(sunPos % 30);
    const row = dw.rows.find((entry) => age >= entry.fromAge && age < entry.toAge);
    const diaodu = Array.isArray(row?.diaodu) ? (row.diaodu as Array<{ age: number; deg: number }>) : [];
    const star = diaodu.reduce<{ age: number; deg: number } | null>((best, entry) =>
      entry.age <= age + 1e-6 && (!best || entry.age > best.age) ? entry : best, null) || diaodu[0];
    out.push(`◆ 行运法实算 · 洞微大限（起限 ${dw.startAge} 岁）`,
      star ? `本年飞星吊度 ≈ ${star.deg}°（${age} 岁）` : '本年飞星吊度：需年龄');
  } else if (type === 'tong' && sunPos !== undefined) {
    const tx = computeTongxian(sunPos, String(guolaoOption(params, 'guolaoTongxianBase', 'tongxianBase', 'tong10')));
    const name = ({tong10:'通行十年', gu9:'古九岁', xu11:'虚十一(早不过11)'} as Record<string, string>)[tx.baseVariant];
    out.push(`◆ 行运法实算 · 童限（基数${name}）`, `童限顺排：${tx.palaces.join('→')}；出童限(约)：${tx.exitAge} 岁`);
  } else if (type === 'minor') {
    const value = computeXiaoxian(lifeZi, age);
    out.push('◆ 行运法实算 · 小限（生年支加命宫逆数）', value ? `小限(${age}岁)：${value.palaceName}（${value.palaceZi}）` : '小限：需年龄');
  } else if (type === 'month' && Number.isFinite(runLawMonth)) {
    const value = computeYuexian(lifeZi, age, runLawMonth);
    out.push(`◆ 行运法实算 · 月限（小限宫起生月逆寻 · 生月${runLawMonth}）`,
      value ? `月限(${age}岁)：${value.palaceName}（${value.palaceZi}）` : '月限：需年龄/生月');
  } else if (type === 'month') {
    out.push('所选行运法：未取数（缺有效本命月柱）');
  }
  return out.join('\n');
}

export function guolaoAspectSection(chart: Data, root: Data, params: Data): string {
  const display = readQizhengDisplay();
  const prefs = { aspects: params.aspects ?? display.aspects, aspectOrbs: params.aspectOrbs ?? display.aspectOrbs,
    hiddenPlanets: params.hiddenPlanets ?? display.hiddenPlanets };
  const pairs = computeMoiraAspectPairs(chart, root, params, prefs as Parameters<typeof computeMoiraAspectPairs>[3]);
  if (!pairs.length) return '无';
  const northIsKetu = !params.guolaoNodeMode || params.guolaoNodeMode === 'north_ketu' || params.guolaoNodeMode === 'northKetuSouthRahu';
  // 相位内部使用计、罗身份；展示南北交时必须按所选口径还原物理交点。
  const sourceId = (id: string) => ({ Ketu: northIsKetu ? 'North Node' : 'South Node', Rahu: northIsKetu ? 'South Node' : 'North Node', PurpleClouds: 'Purple Clouds', DarkMoon: 'Dark Moon' } as Record<string, string>)[id] || id;
  return ['| 主体 | 相位 | 对象 | 状态 | 误差 |', '| --- | --- | --- | --- | --- |',
    ...pairs.map(p => `| ${msg(sourceId(p.a.id))} | ${p.aspect.key} ${p.target}° | ${msg(sourceId(p.b.id))} | ${p.state} | ${Math.round(p.orb * 1000) / 1000} |`)].join('\n');
}
