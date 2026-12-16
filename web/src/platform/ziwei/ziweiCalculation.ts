import { solarToLunar } from "../../utils/lunarSolarUtils";
import {
  adjustBaziSolarParts,
  parseBaziLongitude,
  type BaziCivilParts,
} from "../baziOfflineCivilOriginal";
import { calcEquationOfTime } from "../offline/offlineAstroMath";
import { readZiWeiEngineOptions, type ZiWeiEngineOptions } from "./ziweiOptions";
import starLightJson from "./tables/ziweistarlight.json";
import sihuaJson from "./tables/ziweisihua.json";
import {
  BODY_MASTER_MAP,
  BOSI_12,
  BRANCHES,
  CHANGSHENG_12,
  HOUSES,
  LIFE_MASTER_MAP,
  STEMS,
  TAISUI_12,
  addCivilDays,
  branchIndex,
  calculateTianfuPos,
  calculateZiweiPos,
  getNayinElement,
  isYangStem,
  lichunYearGanzhi,
  mod,
  nextDayGanzhi,
  pad2,
  stemIndex,
  type ZiWeiCalculatedChart,
  type ZiWeiCalculationParams,
  type ZiWeiFullCalculationResult,
  type ZiWeiHouseFull,
  type ZiWeiPalaceCompat,
  type ZiWeiPatternResult,
  type ZiWeiStarDetail,
} from "./ziweiCalculationTables";
import { detectZiweiPatterns, placeZiweiStars } from "./ziweiStarPlacement";

export {
  BODY_MASTER_MAP,
  BOSI_12,
  BRANCHES,
  CHANGSHENG_12,
  HOUSES,
  LIFE_MASTER_MAP,
  STEMS,
  TAISUI_12,
  calculateTianfuPos,
  calculateZiweiPos,
  type ZiWeiCalculatedChart,
  type ZiWeiCalculationParams,
  type ZiWeiFullCalculationResult,
  type ZiWeiHouseFull,
  type ZiWeiPalaceCompat,
  type ZiWeiPatternResult,
  type ZiWeiStarDetail,
};

/**
 * 完整紫微斗数排盘算法 (1:1 星阙端标准)。
 *
 * 传本口径从 `params.options`（或平铺同名键）读取，非法值 fail-closed：
 *   timeAlg / lateZi / leapMonth / yearBoundary / tianmaBasis 真实参与安星；
 *   chartType 仅回显到 chart.displayMode（纯显示层，不改安星）。
 */
export function calculateZiweiFull(params: ZiWeiCalculationParams): ZiWeiFullCalculationResult {
  const engineOptions: ZiWeiEngineOptions = readZiWeiEngineOptions(params);

  if (engineOptions.lateZi === "dual") {
    const dayResult = calculateZiweiFull({
      ...params,
      options: { ...engineOptions, lateZi: "zi_zheng" },
    });
    const nextResult = calculateZiweiFull({
      ...params,
      options: { ...engineOptions, lateZi: "zi_chu" },
    });
    const dayChart = dayResult.chart;
    const nextChart = nextResult.chart;
    const differ =
      dayChart.ziweiIndex !== nextChart.ziweiIndex ||
      dayChart.lifeHouseIndex !== nextChart.lifeHouseIndex ||
      dayChart.nongli?.dayInt !== nextChart.nongli?.dayInt;
    if (differ) {
      dayChart.dualAlt = nextChart;
      dayChart.dualLabels = ["当日盘", "次日盘"];
      nextChart.dualLabels = ["当日盘", "次日盘"];
      dayResult.dualAlt = nextChart;
    }
    dayChart.lateZi = "dual";
    dayChart.dualAvailable = differ;
    return dayResult;
  }

  const dateStr = String(params.date || "2000-01-01");
  const timeStr = String(params.time || "12:00:00");
  const isMale =
    params.gender === "male" ||
    params.gender === "男" ||
    params.gender === "乾造" ||
    params.gender === 1 ||
    params.gender === true ||
    params.gender === "1";

  const dParts = dateStr.split(/[-/]/).map((s: string) => parseInt(s, 10));
  const sYear = dParts[0] || 2000;
  const sMonth = Math.max(1, Math.min(12, dParts[1] || 1));
  const sDay = Math.max(1, Math.min(31, dParts[2] || 1));

  const tParts = timeStr.split(":").map((s: string) => parseInt(s, 10));
  const sHour = Number.isFinite(tParts[0]) ? tParts[0]! : 12;
  const sMinute = Number.isFinite(tParts[1]) ? tParts[1]! : 0;
  const sSecond = Number.isFinite(tParts[2]) ? tParts[2]! : 0;

  let civil: BaziCivilParts = {
    year: sYear, month: sMonth, day: sDay,
    hour: sHour, minute: sMinute, second: sSecond,
  };
  let timeAlgApplied = false;
  let timeAlgFallbackReason: string | null = null;
  if (engineOptions.timeAlg === 0) {
    const longitude =
      parseBaziLongitude(params.lon) ??
      parseBaziLongitude(params.gpsLon) ??
      parseBaziLongitude(params.longitude);
    if (longitude === null) {
      timeAlgFallbackReason = "missing_longitude";
    } else {
      civil = adjustBaziSolarParts(
        civil,
        { ...params, timeAlg: 0, lon: longitude },
        calcEquationOfTime,
      );
      timeAlgApplied = true;
    }
  }

  const apparentCivil = { ...civil };
  const isLateZiHour = civil.hour === 23;
  const zhuoHai = engineOptions.lateZi === "quanshu_hai" && isLateZiHour;
  const rawOpts = params?.options && typeof params.options === "object"
    ? (params.options as Record<string, unknown>)
    : undefined;
  const rawAfter23 = rawOpts?.after23NewDay ?? params?.after23NewDay;
  const rawLateHour = rawOpts?.lateZiHourUseNextDay ?? params?.lateZiHourUseNextDay;
  const onFlag = (v: unknown) => v === 1 || v === "1" || v === true;
  let timeStemDayGanzhiShift = 0;
  let pillarDayShift = false;
  let lateZiAdvancedDay = false;
  if (isLateZiHour) {
    if (engineOptions.lateZi === "zi_chu") { civil = addCivilDays(civil, 1); lateZiAdvancedDay = true; }
    else if (engineOptions.lateZi === "midnight_split") { timeStemDayGanzhiShift = 1; }
    else if (zhuoHai) {
      if (onFlag(rawAfter23)) pillarDayShift = true;
      if (onFlag(rawLateHour)) timeStemDayGanzhiShift = 1;
    }
  }

  // 1. 公历转高精度农历
  const lunar = solarToLunar(civil.year, civil.month, civil.day);
  const pillarTimeBranchIdx = Math.floor((civil.hour + 1) / 2) % 12;
  const pillarTimeBranch = BRANCHES[pillarTimeBranchIdx]!;
  const timeBranchIdx = zhuoHai ? 11 : pillarTimeBranchIdx;
  const timeBranch = BRANCHES[timeBranchIdx]!;

  const pillarDayGanzi = pillarDayShift ? nextDayGanzhi(lunar.ganzhiDay) : lunar.ganzhiDay;
  const timeStemDay = timeStemDayGanzhiShift ? nextDayGanzhi(lunar.ganzhiDay) : lunar.ganzhiDay;
  const dStemIdx = stemIndex(timeStemDay.charAt(0));
  const timeStem = STEMS[((dStemIdx % 5) * 2 + pillarTimeBranchIdx) % 10]!;
  const timeGanzi = `${timeStem}${pillarTimeBranch}`;

  let yearGanZi = lunar.ganzhiYear;
  if (engineOptions.yearBoundary === "lichun") {
    const lichun = lichunYearGanzhi(civil);
    if (lichun) yearGanZi = lichun;
  }
  const yearGan = yearGanZi.charAt(0);
  const yearZi = yearGanZi.charAt(1);
  const yearPolarYang = isYangStem(yearGan);
  const isClockwise = (yearPolarYang && isMale) || (!yearPolarYang && !isMale);
  const yearZiIdx = branchIndex(yearZi);

  let calcMonth = lunar.lunarMonth;
  if (lunar.isLeap) {
    if (engineOptions.leapMonth === "next") {
      calcMonth += 1;
    } else if (engineOptions.leapMonth === "mid_split" && lunar.lunarDay >= 16) {
      calcMonth += 1;
    }
  }

  // 2. 五虎遁起寅宫干
  const tigerBase: Record<string, number> = {
    甲: 2, 己: 2, 乙: 4, 庚: 4, 丙: 6, 辛: 6, 丁: 8, 壬: 8, 戊: 0, 癸: 0,
  };
  const yinStemStart = tigerBase[yearGan] ?? 2;

  const palaceStems: string[] = [];
  palaceStems[0] = STEMS[(yinStemStart + 10) % 10]!;
  palaceStems[1] = STEMS[(yinStemStart + 11) % 10]!;
  for (let i = 2; i < 12; i++) {
    palaceStems[i] = STEMS[(yinStemStart + i - 2) % 10]!;
  }

  // 3. 安命身宫
  const loc = 2 + calcMonth - 1;
  const lifeHouseIdx = mod(loc - timeBranchIdx, 12);
  const bodyHouseIdx = mod(loc + timeBranchIdx, 12);

  // 4. 定五行局
  const lifeGanzi = `${palaceStems[lifeHouseIdx]}${BRANCHES[lifeHouseIdx]}`;
  const nayinElement = getNayinElement(lifeGanzi);
  const juPair: Record<string, [number, string]> = { 水: [2, "水二局"], 木: [3, "木三局"], 金: [4, "金四局"], 土: [5, "土五局"], 火: [6, "火六局"] };
  const [wuxingJu, wuxingJuText] = juPair[nayinElement] ?? [2, "水二局"];

  // 5. 定长生起宫
  const csStartMap: Record<number, number> = { 2: 8, 3: 11, 4: 5, 5: 8, 6: 2 };
  const csStart = csStartMap[wuxingJu] ?? 8;

  // 6. 定紫微星与天府星
  const ziweiIdx = calculateZiweiPos(lunar.lunarDay, wuxingJu);
  const tianfuIdx = calculateTianfuPos(ziweiIdx);

  // 7. 生年四化与装饰函数
  const curSihua = (sihuaJson.gan as Record<string, string[]>)[yearGan] || [];
  const sihuaHua = sihuaJson.hua as string[];
  const starLightMap = starLightJson as Record<string, Record<string, string | null>>;
  const decorateStar = (name: string, houseBranch: string): ZiWeiStarDetail => {
    const baseName = name.startsWith("副") ? name.slice(1) : name;
    const starlight = starLightMap[baseName]?.[houseBranch] || undefined;
    let sihua: string | undefined = undefined;
    let sihuaStarlight: string | undefined = undefined;

    const hIdx = curSihua.indexOf(baseName);
    if (hIdx >= 0) {
      const hName = sihuaHua[hIdx];
      sihua = hName;
      sihuaStarlight = starLightMap[`化${hName}`]?.[houseBranch] || undefined;
    }

    return { name, starlight: starlight || undefined, sihua, sihuaStarlight };
  };

  // 初始化 12 宫
  const houses: ZiWeiHouseFull[] = [];
  for (let i = 0; i < 12; i++) {
    const branch = BRANCHES[i]!;
    const pGanzi = `${palaceStems[i]}${branch}`;
    const phaseIdx = isClockwise ? mod(i - csStart, 12) : mod(csStart - i, 12);
    const phase = CHANGSHENG_12[phaseIdx]!;
    const delta = i - lifeHouseIdx;
    const nameIdx = delta <= 0 ? -delta : 12 - delta;
    const pName = HOUSES[nameIdx]!;

    let direction: [number, number];
    if (isClockwise) {
      direction = nameIdx === 0
        ? [wuxingJu, wuxingJu + 9]
        : [10 * (12 - nameIdx) + wuxingJu, 10 * (12 - nameIdx) + wuxingJu + 9];
    } else {
      direction = [10 * nameIdx + wuxingJu, 10 * nameIdx + wuxingJu + 9];
    }

    houses.push({
      name: pName, ganzi: pGanzi, branch, phase,
      isLife: i === lifeHouseIdx, isBody: i === bodyHouseIdx,
      direction, smallDirection: [],
      starsMain: [], starsAssist: [], starsEvil: [],
      starsOthersGood: [], starsOthersBad: [], starsSmall: [], stars: [],
    });
  }

  // 8–21. 安星
  const starIndices = placeZiweiStars({
    houses, ziweiIdx, tianfuIdx, lifeHouseIdx, bodyHouseIdx,
    yearGan, yearZi, yearZiIdx, yearPolarYang, calcMonth,
    lunarDay: lunar.lunarDay, timeBranch, isMale, isClockwise,
    engineOptions, decorateStar,
  });

  // 22. 命主、身主、子斗、斗君
  const lifeMasterBy = rawOpts?.lifeMasterBy ?? params?.lifeMasterBy;
  const lifeBranch = BRANCHES[lifeHouseIdx]!;
  const lifeMaster =
    lifeMasterBy === "year_branch"
      ? (LIFE_MASTER_MAP[yearZi] || LIFE_MASTER_MAP[lifeBranch] || "禄存")
      : (LIFE_MASTER_MAP[lifeBranch] || LIFE_MASTER_MAP[yearZi] || "禄存");
  const bodyMaster = BODY_MASTER_MAP[yearZi] || "天相";
  const zidouIdx = mod(timeBranchIdx - (calcMonth - 1), 12);
  const zidou = BRANCHES[zidouIdx]!;
  const doujun = BRANCHES[mod(zidouIdx + yearZiIdx, 12)]!;

  // 23. 格局自动识别
  const patterns = detectZiweiPatterns(lifeHouseIdx, starIndices);

  const palaces: ZiWeiPalaceCompat[] = [];
  for (let k = 0; k < 12; k++) {
    const bIdx = mod(lifeHouseIdx - k, 12);
    const h = houses[bIdx]!;
    palaces.push({
      index: k + 1,
      name: HOUSES[k]!,
      branch: BRANCHES[bIdx]!,
      mainStars: h.starsMain.map((s) => s.name),
      isBodyPalace: bIdx === bodyHouseIdx,
      ganzi: h.ganzi,
    });
  }

  const apparentCivilStr =
    `${apparentCivil.year}-${pad2(apparentCivil.month)}-${pad2(apparentCivil.day)} ` +
    `${pad2(apparentCivil.hour)}:${pad2(apparentCivil.minute)}:${pad2(apparentCivil.second)}`;

  const nongliObj = {
    birth: apparentCivilStr,
    clockTime: `${dateStr} ${timeStr}`,
    year: lunar.ganzhiYear,
    yearGanZi: lunar.ganzhiYear,
    month: lunar.lunarMonthStr,
    day: lunar.lunarDayStr,
    dayInt: lunar.lunarDay,
    monthInt: lunar.lunarMonth,
    time: timeGanzi,
    leap: lunar.isLeap,
    ziweiDayInt: lunar.lunarDay,
    ziweiMonthInt: lunar.lunarMonth,
    ziweiLeap: lunar.isLeap,
    timeAlgApplied,
    timeAlgFallbackReason,
    lateZiAdvancedDay,
  };

  const chartObj: ZiWeiCalculatedChart = {
    birth: apparentCivilStr,
    gender: isMale ? "Male" : "Female",
    yearGan, yearZi,
    yearPolar: yearPolarYang ? "Positive" : "Negative",
    timeZi: timeBranch,
    ...(zhuoHai ? { quanshuHai: true } : {}),
    lifeHouseIndex: lifeHouseIdx,
    bodyHouseIndex: bodyHouseIdx,
    wuxingJu, wuxingJuText,
    ziweiIndex: ziweiIdx,
    lifeMaster, bodyMaster, zidou, doujun,
    nongli: nongliObj,
    fourPillars: { year: yearGanZi, month: lunar.ganzhiMonth, day: pillarDayGanzi, time: timeGanzi },
    houses, patterns,
    engineOptions,
    timeAlg: engineOptions.timeAlg,
    timeAlgApplied, timeAlgFallbackReason,
    lateZi: engineOptions.lateZi,
    lateZiAdvancedDay,
    leapMonth: engineOptions.leapMonth,
    yearBoundary: engineOptions.yearBoundary,
    tianmaBasis: engineOptions.tianmaBasis,
    chartType: engineOptions.chartType,
    displayMode: engineOptions.chartType === 0 ? "sanhe" : "sihua",
  };

  return {
    kind: "ziwei",
    chart: chartObj,
    houses, palaces, wuxingJuText,
    lifePalace: houses[lifeHouseIdx]!,
    bodyPalace: houses[bodyHouseIdx]!,
    dayMaster: lunar.ganzhiDay ? lunar.ganzhiDay.charAt(0) : "",
    lifeLord: lifeMaster,
    bodyLord: bodyMaster,
    patterns,
    engineOptions, timeAlgApplied, timeAlgFallbackReason, lateZiAdvancedDay,
  };
}
