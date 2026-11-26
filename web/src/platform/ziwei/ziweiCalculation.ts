import { Solar } from "lunar-javascript";
import { solarToLunar, LUNAR_MONTH_NAMES, LUNAR_DAY_NAMES } from "../../utils/lunarSolarUtils";
import { DI_ZI, NA_YIN_MAP } from "../../renderers/ziwei/ziweiConstants";
import {
  adjustBaziSolarParts,
  parseBaziLongitude,
  type BaziCivilParts,
} from "../baziOfflineCivilOriginal";
import { calcEquationOfTime } from "../offline/offlineAstroMath";
import {
  readZiWeiEngineOptions,
  type ZiWeiEngineOptions,
} from "./ziweiOptions";

import starsMainJson from "./tables/ziweistarsmain.json";
import yearGanJson from "./tables/ziweiyeargan.json";
import yearZiJson from "./tables/ziweiyearzi.json";
import monthJson from "./tables/ziweimonth.json";
import timeZiJson from "./tables/ziweitimezi.json";
import huoLinJson from "./tables/ziweihuolin.json";
import jiangJson from "./tables/ziweijiang.json";
import xiaoXianJson from "./tables/ziweixiaoxian.json";
import starLightJson from "./tables/ziweistarlight.json";
import sihuaJson from "./tables/ziweisihua.json";

export const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"] as const;
export const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"] as const;

export const HOUSES = [
  "命宫", "兄弟宫", "夫妻宫", "子女宫", "财帛宫", "疾厄宫",
  "迁移宫", "交友宫", "官禄宫", "田宅宫", "福德宫", "父母宫",
] as const;

export const CHANGSHENG_12 = [
  "长生", "沐浴", "冠带", "临官", "帝旺", "衰",
  "病", "死", "墓", "绝", "胎", "养",
] as const;

export const BOSI_12 = [
  "博士", "力士", "青龙", "小耗", "将军", "奏书",
  "飞廉", "喜神", "病符", "大耗", "伏兵", "官符",
] as const;

export const TAISUI_12 = [
  "岁建", "晦气", "丧门", "贯索", "官符", "小耗",
  "岁破", "龙德", "白虎", "天德", "吊客", "病符",
] as const;

export const LIFE_MASTER_MAP: Record<string, string> = {
  子: "贪狼", 丑: "巨门", 寅: "禄存", 卯: "文曲",
  辰: "廉贞", 巳: "武曲", 午: "破军", 未: "武曲",
  申: "廉贞", 酉: "文曲", 戌: "禄存", 亥: "巨门",
};

export const BODY_MASTER_MAP: Record<string, string> = {
  子: "火星", 丑: "天相", 寅: "天梁", 卯: "天同",
  辰: "文昌", 巳: "天机", 午: "火星", 未: "天相",
  申: "天梁", 酉: "天同", 戌: "文昌", 亥: "天机",
};

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

function stemIndex(stem: string): number {
  const idx = STEMS.indexOf(stem as any);
  return idx >= 0 ? idx : 0;
}

function branchIndex(branch: string): number {
  const idx = BRANCHES.indexOf(branch as any);
  return idx >= 0 ? idx : 0;
}

function isYangStem(stem: string): boolean {
  return stemIndex(stem) % 2 === 0;
}

function isYangBranch(bIdx: number): boolean {
  return bIdx % 2 === 0;
}

/** 年支三合马（与年支表「年马」逐支同位；tianmaBasis='year' 时只出这一颗「天马」）。 */
const YEAR_TIANMA: Record<string, string> = {
  寅: "申", 午: "申", 戌: "申",
  申: "寅", 子: "寅", 辰: "寅",
  巳: "亥", 酉: "亥", 丑: "亥",
  亥: "巳", 卯: "巳", 未: "巳",
};

/** 六十甲子序（用于旬空；年界线切立春时必须用有效年柱而非农历年）。 */
function ganzhiIndex(gan: string, zhiIdx: number): number {
  const gIdx = stemIndex(gan);
  for (let n = 0; n < 60; n++) {
    if (n % 10 === gIdx && n % 12 === zhiIdx) return n;
  }
  return 0;
}

/** 次日日柱（夜子时「日柱不换、时柱用次日干」的时干取法）。 */
function nextDayGanzhi(ganzi: string): string {
  const n = ganzhiIndex(ganzi.charAt(0), branchIndex(ganzi.charAt(1)));
  return `${STEMS[(n + 1) % 10]}${BRANCHES[(n + 1) % 12]}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** 公历日期加天数（UTC 运算，避开宿主 DST）。 */
function addCivilDays(parts: BaziCivilParts, days: number): BaziCivilParts {
  const d = new Date(0);
  d.setUTCFullYear(parts.year, parts.month - 1, parts.day);
  d.setUTCHours(parts.hour, parts.minute, parts.second, 0);
  d.setUTCDate(d.getUTCDate() + days);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
  };
}

/**
 * 立春换年：用 lunar-javascript 的 `getYearInGanZhiByLiChun()`（按节气时刻），
 * 仅在 yearBoundary='lichun' 时调用；失败时调用方回退农历年（不伪造）。
 */
function lichunYearGanzhi(parts: BaziCivilParts): string | null {
  try {
    const solar = Solar.fromYmdHms(
      parts.year, parts.month, parts.day, parts.hour, parts.minute, parts.second,
    );
    const gz = solar.getLunar().getYearInGanZhiByLiChun();
    return gz && gz.length === 2 ? gz : null;
  } catch {
    return null;
  }
}

/** 纳音五行 */
function getNayinElement(ganzi: string): string {
  const nayin = NA_YIN_MAP[ganzi] || "涧下水";
  if (nayin.includes("水")) return "水";
  if (nayin.includes("木")) return "木";
  if (nayin.includes("金")) return "金";
  if (nayin.includes("土")) return "土";
  if (nayin.includes("火")) return "火";
  return "水";
}

/** 紫微星定位 */
export function calculateZiweiPos(day: number, ju: number): number {
  const q = Math.floor(day / ju);
  const r = day % ju;
  let bu = 0;
  let shang = q;
  if (r === 0) {
    bu = 0;
    shang = q;
  } else {
    bu = ju - r;
    shang = q + 1;
  }
  const base = mod(2 + shang - 1, 12); // 寅(2)起
  return bu % 2 === 0 ? mod(base + bu, 12) : mod(base - bu, 12);
}

/** 天府星定位 */
export function calculateTianfuPos(ziweiIdx: number): number {
  return mod(4 - ziweiIdx, 12);
}

export interface ZiWeiStarDetail {
  name: string;
  starlight?: string;
  sihua?: string;
  sihuaStarlight?: string;
}

export interface ZiWeiHouseFull {
  name: string;
  ganzi: string;
  branch: string;
  phase: string;
  isLife: boolean;
  isBody: boolean;
  direction: [number, number];
  smallDirection: number[];
  starsMain: ZiWeiStarDetail[];
  starsAssist: ZiWeiStarDetail[];
  starsEvil: ZiWeiStarDetail[];
  starsOthersGood: ZiWeiStarDetail[];
  starsOthersBad: ZiWeiStarDetail[];
  starsSmall: ZiWeiStarDetail[];
  stars: string[];
}

export interface ZiWeiPatternResult {
  name: string;
  category: string;
  duanyi: string;
}

/**
 * 完整紫微斗数排盘算法 (1:1 星阙端标准)。
 *
 * 传本口径从 `params.options`（或平铺同名键）读取，非法值 fail-closed：
 *   timeAlg / lateZi / leapMonth / yearBoundary / tianmaBasis 真实参与安星；
 *   chartType 仅回显到 chart.displayMode（纯显示层，不改安星）。
 * 默认值取本仓现有口径，未传选项时与旧版字节一致。
 */
export function calculateZiweiFull(params: any): {
  kind: string;
  chart: any;
  houses: ZiWeiHouseFull[];
  palaces: any[];
  wuxingJuText: string;
  lifePalace: ZiWeiHouseFull;
  bodyPalace: ZiWeiHouseFull;
  dayMaster?: string;
  lifeLord?: string;
  bodyLord?: string;
  patterns?: ZiWeiPatternResult[];
  [key: string]: any;
} {
  // ── 传本选项：非法值 fail-closed（抛 ZiWeiOptionError），不静默回退 ──
  const engineOptions: ZiWeiEngineOptions = readZiWeiEngineOptions(params);

  // 晚子时双盘：当日盘（子正换日，日柱不换）+ 次日盘（子初换日，23 点进位）。
  // 原版仅在两盘真正不同（紫微/命宫不同）时挂 dualAlt；非 23 点生辰退化为单盘。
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

  const dateStr = params.date || "2000-01-01";
  const timeStr = params.time || "12:00:00";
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
  const sHour = Number.isFinite(tParts[0]) ? tParts[0] : 12;
  const sMinute = Number.isFinite(tParts[1]) ? tParts[1] : 0;
  const sSecond = Number.isFinite(tParts[2]) ? tParts[2] : 0;

  // ── timeAlg：0=真太阳时（经度+均时差），1=直接时间（钟表）。缺经度时不校正。──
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

  // ── lateZi：23 点子时段的换日口径 ──
  // zi_chu（子初换日）：23:00 起算次日，农历日/日柱/月柱整体进位；
  // zi_zheng（子正换日）：0 点为日界，23 点仍属当日（本仓现有口径）；
  // midnight_split（夜子折中）：日柱不换、时柱用次日干（只影响时柱显示）。
  // 展示用「计算时刻」＝仅经 timeAlg 校正后的民用时刻（不叠加子初换日的日期进位）。
  const apparentCivil = { ...civil };
  const isLateZiHour = civil.hour === 23;
  let timeStemDayGanzhiShift = 0;
  let lateZiAdvancedDay = false;
  if (isLateZiHour) {
    if (engineOptions.lateZi === "zi_chu") {
      civil = addCivilDays(civil, 1);
      lateZiAdvancedDay = true;
    } else if (engineOptions.lateZi === "midnight_split") {
      timeStemDayGanzhiShift = 1;
    }
  }

  // 1. 公历转高精度农历 (lunar)。timeAlg/子初换日后的日期在这里统一消费。
  const lunar = solarToLunar(civil.year, civil.month, civil.day);
  const timeBranchIdx = Math.floor((civil.hour + 1) / 2) % 12;
  const timeBranch = BRANCHES[timeBranchIdx];

  // 时干 (五鼠遁)；夜子时折中档用次日日干起子时。
  const timeStemDay = timeStemDayGanzhiShift
    ? nextDayGanzhi(lunar.ganzhiDay)
    : lunar.ganzhiDay;
  const dStemIdx = stemIndex(timeStemDay.charAt(0));
  const tStemStart = (dStemIdx % 5) * 2;
  const timeStem = STEMS[(tStemStart + timeBranchIdx) % 10];
  const timeGanzi = `${timeStem}${timeBranch}`;

  // ── yearBoundary：正月初一（农历年）或 立春（八字节气口径）──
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

  // ── leapMonth：闰月归月 ──
  // mid_split：十五分界（十六起归下月，现有口径）；next：整月归下月；prev：整月归上月。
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
  palaceStems[0] = STEMS[(yinStemStart + 10) % 10]; // 子
  palaceStems[1] = STEMS[(yinStemStart + 11) % 10]; // 丑
  for (let i = 2; i < 12; i++) {
    palaceStems[i] = STEMS[(yinStemStart + i - 2) % 10];
  }

  // 3. 安命身宫
  const loc = 2 + calcMonth - 1; // 寅(2)起正月
  const lifeHouseIdx = mod(loc - timeBranchIdx, 12);
  const bodyHouseIdx = mod(loc + timeBranchIdx, 12);

  // 4. 定五行局 (命宫干支六十甲子纳音)
  const lifeGanzi = `${palaceStems[lifeHouseIdx]}${BRANCHES[lifeHouseIdx]}`;
  const nayinElement = getNayinElement(lifeGanzi);
  let wuxingJu = 2;
  let wuxingJuText = "水二局";
  if (nayinElement === "水") {
    wuxingJu = 2;
    wuxingJuText = "水二局";
  } else if (nayinElement === "木") {
    wuxingJu = 3;
    wuxingJuText = "木三局";
  } else if (nayinElement === "金") {
    wuxingJu = 4;
    wuxingJuText = "金四局";
  } else if (nayinElement === "土") {
    wuxingJu = 5;
    wuxingJuText = "土五局";
  } else if (nayinElement === "火") {
    wuxingJu = 6;
    wuxingJuText = "火六局";
  }

  // 5. 定长生起宫 (水土申/木亥/金巳/火寅)
  const csStartMap: Record<number, number> = { 2: 8, 3: 11, 4: 5, 5: 8, 6: 2 };
  const csStart = csStartMap[wuxingJu] ?? 8;

  // 6. 定紫微星与天府星
  const ziweiIdx = calculateZiweiPos(lunar.lunarDay, wuxingJu);
  const tianfuIdx = calculateTianfuPos(ziweiIdx);

  // 7. 生年四化
  const curSihua = (sihuaJson.gan as Record<string, string[]>)[yearGan] || [];
  const sihuaHua = sihuaJson.hua as string[]; // ["禄", "权", "科", "忌"]

  // 星曜装饰函数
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

    return {
      name,
      starlight: starlight || undefined,
      sihua,
      sihuaStarlight,
    };
  };

  // 初始化 12 宫 (0=子 .. 11=亥)
  const houses: ZiWeiHouseFull[] = [];
  const starIndices: Record<string, number> = {};

  for (let i = 0; i < 12; i++) {
    const branch = BRANCHES[i];
    const pGanzi = `${palaceStems[i]}${branch}`;

    // 长生
    const phaseIdx = isClockwise ? mod(i - csStart, 12) : mod(csStart - i, 12);
    const phase = CHANGSHENG_12[phaseIdx];

    // 宫名
    const delta = i - lifeHouseIdx;
    const nameIdx = delta <= 0 ? -delta : 12 - delta;
    const pName = HOUSES[nameIdx];

    // 大限
    let direction: [number, number];
    if (isClockwise) {
      if (nameIdx === 0) {
        direction = [wuxingJu, wuxingJu + 9];
      } else {
        direction = [10 * (12 - nameIdx) + wuxingJu, 10 * (12 - nameIdx) + wuxingJu + 9];
      }
    } else {
      direction = [10 * nameIdx + wuxingJu, 10 * nameIdx + wuxingJu + 9];
    }

    houses.push({
      name: pName,
      ganzi: pGanzi,
      branch,
      phase,
      isLife: i === lifeHouseIdx,
      isBody: i === bodyHouseIdx,
      direction,
      smallDirection: [],
      starsMain: [],
      starsAssist: [],
      starsEvil: [],
      starsOthersGood: [],
      starsOthersBad: [],
      starsSmall: [],
      stars: [],
    });
  }

  // 8. 十四主星安星
  const northMain = starsMainJson.north as Record<string, number>;
  Object.entries(northMain).forEach(([starName, step]) => {
    const hIdx = mod(ziweiIdx + step, 12);
    houses[hIdx].starsMain.push(decorateStar(starName, BRANCHES[hIdx]));
    houses[hIdx].stars.push(starName);
    starIndices[starName] = hIdx;
  });

  const southMain = starsMainJson.south as Record<string, number>;
  Object.entries(southMain).forEach(([starName, step]) => {
    const hIdx = mod(tianfuIdx + step, 12);
    houses[hIdx].starsMain.push(decorateStar(starName, BRANCHES[hIdx]));
    houses[hIdx].stars.push(starName);
    starIndices[starName] = hIdx;
  });

  // 9. 年干系星
  const yearGanStars = yearGanJson as Record<string, { type: number; pos: Record<string, string> }>;
  Object.entries(yearGanStars).forEach(([starName, def]) => {
    const targetPos = def.pos[yearGan];
    if (!targetPos) return;
    if (targetPos.length === 2) {
      for (let b = 0; b < 2; b++) {
        const bChar = targetPos.charAt(b);
        const bIdx = branchIndex(bChar);
        const isFu = isYangBranch(bIdx) !== yearPolarYang;
        const fullName = isFu ? `副${starName}` : starName;
        const starObj = decorateStar(fullName, BRANCHES[bIdx]);
        if (def.type === 1) houses[bIdx].starsAssist.push(starObj);
        else if (def.type === 2) houses[bIdx].starsEvil.push(starObj);
        else if (def.type === 4) houses[bIdx].starsOthersBad.push(starObj);
        else houses[bIdx].starsOthersGood.push(starObj);
        houses[bIdx].stars.push(fullName);
        if (b === 0) starIndices[starName] = bIdx;
      }
    } else {
      const bIdx = branchIndex(targetPos);
      const starObj = decorateStar(starName, BRANCHES[bIdx]);
      if (def.type === 1) houses[bIdx].starsAssist.push(starObj);
      else if (def.type === 2) houses[bIdx].starsEvil.push(starObj);
      else if (def.type === 4) houses[bIdx].starsOthersBad.push(starObj);
      else houses[bIdx].starsOthersGood.push(starObj);
      houses[bIdx].stars.push(starName);
      starIndices[starName] = bIdx;
    }
  });

  // 10. 天才与天寿
  const tiancaiIdx = mod(lifeHouseIdx + yearZiIdx, 12);
  houses[tiancaiIdx].starsOthersGood.push(decorateStar("天才", BRANCHES[tiancaiIdx]));
  houses[tiancaiIdx].stars.push("天才");
  starIndices["天才"] = tiancaiIdx;

  const tianshouIdx = mod(bodyHouseIdx + yearZiIdx, 12);
  houses[tianshouIdx].starsOthersGood.push(decorateStar("天寿", BRANCHES[tianshouIdx]));
  houses[tianshouIdx].stars.push("天寿");
  starIndices["天寿"] = tianshouIdx;

  // 11. 年支系星
  // tianmaBasis='year' 时「年马」与年支三合马（天马）逐支同位、本是同一颗星：
  // 跳过「年马」，下面 (12) 末按年支只置一颗「天马」，避免同盘两颗马星。
  // 默认 month 档不触发，既有盘字节不变。
  const yearZiStars = yearZiJson as Record<string, { type: number; pos: Record<string, string> }>;
  Object.entries(yearZiStars).forEach(([starName, def]) => {
    if (starName === "年马" && engineOptions.tianmaBasis === "year") return;
    const targetPos = def.pos[yearZi];
    if (!targetPos) return;
    const bIdx = branchIndex(targetPos);
    const starObj = decorateStar(starName, BRANCHES[bIdx]);
    if (def.type === 1) houses[bIdx].starsAssist.push(starObj);
    else if (def.type === 2) houses[bIdx].starsEvil.push(starObj);
    else if (def.type === 4) houses[bIdx].starsOthersBad.push(starObj);
    else houses[bIdx].starsOthersGood.push(starObj);
    houses[bIdx].stars.push(starName);
    starIndices[starName] = bIdx;
  });

  // 12. 生月系星
  const monthName = LUNAR_MONTH_NAMES[mod(calcMonth - 1, 12)];
  const monthStars = monthJson as Record<string, { type: number; pos: Record<string, string> }>;
  Object.entries(monthStars).forEach(([starName, def]) => {
    if (starName === "天马" && engineOptions.tianmaBasis === "year") return;
    const targetPos = def.pos[monthName];
    if (!targetPos) return;
    const bIdx = branchIndex(targetPos);
    const starObj = decorateStar(starName, BRANCHES[bIdx]);
    if (def.type === 1) houses[bIdx].starsAssist.push(starObj);
    else if (def.type === 2) houses[bIdx].starsEvil.push(starObj);
    else if (def.type === 4) houses[bIdx].starsOthersBad.push(starObj);
    else houses[bIdx].starsOthersGood.push(starObj);
    houses[bIdx].stars.push(starName);
    starIndices[starName] = bIdx;
  });
  // 年支起天马：只在 year 档补这一颗（month 档已由生月系置「天马」）。
  if (engineOptions.tianmaBasis === "year") {
    const tianmaBranch = YEAR_TIANMA[yearZi];
    if (tianmaBranch) {
      const bIdx = branchIndex(tianmaBranch);
      houses[bIdx].starsAssist.push(decorateStar("天马", BRANCHES[bIdx]));
      houses[bIdx].stars.push("天马");
      starIndices["天马"] = bIdx;
    }
  }

  // 13. 生时系星
  const timeStars = timeZiJson as Record<string, { type: number; pos: Record<string, string> }>;
  Object.entries(timeStars).forEach(([starName, def]) => {
    const targetPos = def.pos[timeBranch];
    if (!targetPos) return;
    const bIdx = branchIndex(targetPos);
    const starObj = decorateStar(starName, BRANCHES[bIdx]);
    if (def.type === 1) houses[bIdx].starsAssist.push(starObj);
    else if (def.type === 2) houses[bIdx].starsEvil.push(starObj);
    else if (def.type === 4) houses[bIdx].starsOthersBad.push(starObj);
    else houses[bIdx].starsOthersGood.push(starObj);
    houses[bIdx].stars.push(starName);
    starIndices[starName] = bIdx;
  });

  // 14. 火星与铃星
  const triadMap: Record<string, string> = {
    寅: "寅午戌", 午: "寅午戌", 戌: "寅午戌",
    申: "申子辰", 子: "申子辰", 辰: "申子辰",
    巳: "巳酉丑", 酉: "巳酉丑", 丑: "巳酉丑",
    亥: "亥卯未", 卯: "亥卯未", 未: "亥卯未",
  };
  const triadKey = triadMap[yearZi] || "寅午戌";
  const hlTriad = (huoLinJson as Record<string, Record<string, Record<string, string>>>)[triadKey];
  if (hlTriad) {
    for (const starName of ["火星", "铃星"]) {
      const pos = hlTriad[starName]?.[timeBranch];
      if (pos) {
        const bIdx = branchIndex(pos);
        houses[bIdx].starsEvil.push(decorateStar(starName, BRANCHES[bIdx]));
        houses[bIdx].stars.push(starName);
        starIndices[starName] = bIdx;
      }
    }
  }

  // 15. 生日系星 (三台/八座/恩光/天贵)
  if (starIndices["左辅"] != null) {
    const stIdx = mod(starIndices["左辅"] + lunar.lunarDay + 11, 12);
    houses[stIdx].starsOthersGood.push(decorateStar("三台", BRANCHES[stIdx]));
    houses[stIdx].stars.push("三台");
  }
  if (starIndices["右弼"] != null) {
    const bzIdx = mod(starIndices["右弼"] - lunar.lunarDay + 37, 12);
    houses[bzIdx].starsOthersGood.push(decorateStar("八座", BRANCHES[bzIdx]));
    houses[bzIdx].stars.push("八座");
  }
  if (starIndices["文昌"] != null) {
    const egIdx = mod(starIndices["文昌"] + lunar.lunarDay + 10, 12);
    houses[egIdx].starsOthersGood.push(decorateStar("恩光", BRANCHES[egIdx]));
    houses[egIdx].stars.push("恩光");
  }
  if (starIndices["文曲"] != null) {
    const tgIdx = mod(starIndices["文曲"] + lunar.lunarDay + 10, 12);
    houses[tgIdx].starsOthersGood.push(decorateStar("天贵", BRANCHES[tgIdx]));
    houses[tgIdx].stars.push("天贵");
  }

  // 16. 旬空（年柱口径；yearBoundary=lichun 时必须用有效年柱）
  const yGzIdx = ganzhiIndex(yearGan, yearZiIdx);
  const xunStart = mod(yGzIdx - (yGzIdx % 10), 12);
  const xunBranches = [mod(xunStart + 10, 12), mod(xunStart + 11, 12)];
  for (const bIdx of xunBranches) {
    const isFu = isYangBranch(bIdx) !== yearPolarYang;
    const name = isFu ? "副旬空" : "旬空";
    houses[bIdx].starsOthersBad.push(decorateStar(name, BRANCHES[bIdx]));
    houses[bIdx].stars.push(name);
  }

  // 17. 博士十二神
  if (starIndices["禄存"] != null) {
    const lcIdx = starIndices["禄存"];
    BOSI_12.forEach((bName, i) => {
      const bIdx = isClockwise ? mod(lcIdx + i, 12) : mod(lcIdx - i, 12);
      houses[bIdx].starsSmall.push(decorateStar(bName, BRANCHES[bIdx]));
      houses[bIdx].stars.push(bName);
    });
  }

  // 18. 将前十二神
  const jiangObj = (jiangJson as Record<string, Record<string, string>>)[triadKey];
  if (jiangObj) {
    Object.entries(jiangObj).forEach(([starName, pos]) => {
      const bIdx = branchIndex(pos);
      houses[bIdx].starsSmall.push(decorateStar(starName, BRANCHES[bIdx]));
      houses[bIdx].stars.push(starName);
    });
  }

  // 19. 岁前十二神 (太岁)
  TAISUI_12.forEach((tName, i) => {
    const bIdx = mod(yearZiIdx + i, 12);
    houses[bIdx].starsSmall.push(decorateStar(tName, BRANCHES[bIdx]));
    houses[bIdx].stars.push(tName);
  });

  // 20. 天伤与天使
  const tianshangIdx = mod(lifeHouseIdx - 7, 12);
  houses[tianshangIdx].starsOthersBad.push(decorateStar("天伤", BRANCHES[tianshangIdx]));
  houses[tianshangIdx].stars.push("天伤");

  const tianshiIdx = mod(lifeHouseIdx - 5, 12);
  houses[tianshiIdx].starsOthersBad.push(decorateStar("天使", BRANCHES[tianshiIdx]));
  houses[tianshiIdx].stars.push("天使");

  // 21. 小限 (1..100)
  const xxStartStr = (xiaoXianJson as Record<string, string>)[triadKey];
  if (xxStartStr) {
    const xxStart = branchIndex(xxStartStr);
    for (let age = 1; age <= 100; age++) {
      const k = (age - 1) % 12;
      const idx = isMale ? mod(xxStart + k, 12) : mod(xxStart - k, 12);
      houses[idx].smallDirection.push(age);
    }
  }

  // 22. 命主、身主、子斗、斗君
  const lifeMaster = LIFE_MASTER_MAP[yearZi] || "禄存";
  const bodyMaster = BODY_MASTER_MAP[yearZi] || "天相";
  const zidouIdx = mod(timeBranchIdx - (calcMonth - 1), 12);
  const zidou = BRANCHES[zidouIdx];
  const doujun = BRANCHES[mod(zidouIdx + yearZiIdx, 12)];

  // 23. 格局自动识别 (Patterns)
  const trineSet = new Set([
    lifeHouseIdx,
    mod(lifeHouseIdx + 4, 12),
    mod(lifeHouseIdx - 4, 12),
    mod(lifeHouseIdx + 6, 12),
  ]);

  const hasInMing = (s: string) => starIndices[s] === lifeHouseIdx;
  const hasInTrine = (s: string) => starIndices[s] != null && trineSet.has(starIndices[s]);

  const patterns: ZiWeiPatternResult[] = [];
  if (hasInMing("紫微") && hasInMing("天府")) {
    patterns.push({
      name: "紫府同宫格",
      category: "吉格",
      duanyi: "紫微天府同临命垣，帝座得库，主一生富贵双全、福禄绵长。",
    });
  }
  if (hasInTrine("天府") && hasInTrine("天相")) {
    patterns.push({
      name: "府相朝垣格",
      category: "吉格",
      duanyi: "天府天相于三方来朝命垣，仓廪充盈，衣食丰足，一生平稳得贵。",
    });
  }
  if (hasInTrine("天机") && hasInTrine("太阴") && hasInTrine("天同") && hasInTrine("天梁")) {
    patterns.push({
      name: "机月同梁格",
      category: "吉格",
      duanyi: "天机太阴天同天梁会聚命垣三方，宜公门文教、计谋策划，安稳致贵。",
    });
  }
  if (
    (hasInMing("七杀") || hasInMing("破军") || hasInMing("贪狼")) &&
    hasInTrine("七杀") && hasInTrine("破军") && hasInTrine("贪狼")
  ) {
    patterns.push({
      name: "杀破狼格",
      category: "变动",
      duanyi: "七杀破军贪狼于三方会聚，主开创进取、敢为人先、大起大落之象。",
    });
  }
  if (hasInMing("太阳") && hasInMing("巨门")) {
    patterns.push({
      name: "巨日同宫格",
      category: "吉格",
      duanyi: "太阳巨门同临寅申宫守命，光芒破暗，主名扬四海、利于博达。",
    });
  }
  if (hasInTrine("禄存") && hasInTrine("天马")) {
    patterns.push({
      name: "禄马交驰格",
      category: "吉格",
      duanyi: "禄存天马同宫或三方拱照，主远方发财、经商遂意、动中得财。",
    });
  }

  // 构建向后兼容的 palaces 数组 (命宫至父母宫)
  const palaces: any[] = [];
  for (let k = 0; k < 12; k++) {
    const bIdx = mod(lifeHouseIdx - k, 12);
    const pName = HOUSES[k];
    const h = houses[bIdx];
    palaces.push({
      index: k + 1,
      name: pName,
      branch: BRANCHES[bIdx],
      mainStars: h.starsMain.map((s) => s.name),
      isBodyPalace: bIdx === bodyHouseIdx,
      ganzi: h.ganzi,
    });
  }

  const apparentCivilStr =
    `${apparentCivil.year}-${pad2(apparentCivil.month)}-${pad2(apparentCivil.day)} ` +
    `${pad2(apparentCivil.hour)}:${pad2(apparentCivil.minute)}:${pad2(apparentCivil.second)}`;

  const nongliObj = {
    // 计算时刻：timeAlg=0 且有经度时为真太阳时校正后的时刻；否则等于钟表时间。
    birth: apparentCivilStr,
    clockTime: `${dateStr} ${timeStr}`,
    // 农历年干支（yearBoundary=lichun 时与 chart 年柱可能不同，农历显示仍按农历年）。
    year: lunar.ganzhiYear,
    yearGanZi: lunar.ganzhiYear,
    month: lunar.lunarMonthStr,
    day: lunar.lunarDayStr,
    dayInt: lunar.lunarDay,
    monthInt: lunar.lunarMonth,
    time: timeGanzi,
    leap: lunar.isLeap,
    // 安星实际锚（子初换日/真太阳时后）：供快照与排查核对，不改变既有 dayInt/monthInt 语义。
    ziweiDayInt: lunar.lunarDay,
    ziweiMonthInt: lunar.lunarMonth,
    ziweiLeap: lunar.isLeap,
    timeAlgApplied,
    timeAlgFallbackReason,
    lateZiAdvancedDay,
  };

  const fourPillarsObj = {
    // 年柱按所选年界：lunar_1_1=农历年 / lichun=立春换年。
    year: yearGanZi,
    month: lunar.ganzhiMonth,
    day: lunar.ganzhiDay,
    time: timeGanzi,
  };

  const chartObj = {
    birth: apparentCivilStr,
    gender: isMale ? "Male" : "Female",
    yearGan,
    yearZi,
    yearPolar: yearPolarYang ? "Positive" : "Negative",
    timeZi: timeBranch,
    lifeHouseIndex: lifeHouseIdx,
    bodyHouseIndex: bodyHouseIdx,
    wuxingJu,
    wuxingJuText,
    ziweiIndex: ziweiIdx,
    lifeMaster,
    bodyMaster,
    zidou,
    doujun,
    nongli: nongliObj,
    fourPillars: fourPillarsObj,
    houses,
    patterns,
    // 传本口径回显（唯一真值来自 readZiWeiEngineOptions，供 AI 快照/排查核对）。
    engineOptions,
    timeAlg: engineOptions.timeAlg,
    timeAlgApplied,
    timeAlgFallbackReason,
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
    houses,
    palaces,
    wuxingJuText,
    lifePalace: houses[lifeHouseIdx],
    bodyPalace: houses[bodyHouseIdx],
    dayMaster: lunar.ganzhiDay ? lunar.ganzhiDay.charAt(0) : "",
    lifeLord: lifeMaster,
    bodyLord: bodyMaster,
    patterns,
    engineOptions,
    timeAlgApplied,
    timeAlgFallbackReason,
    lateZiAdvancedDay,
  };
}
