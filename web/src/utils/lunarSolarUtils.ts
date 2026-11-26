/**
 * lunarSolarUtils.ts
 * 
 * 高精度中国农历 (阴阳历 1900-2050) ↔ 公历相互换算、
 * 平太阳时与真太阳时 (True Solar Time / 均时差 EOT) 校正算法、
 * 节气与生肖八字辅助。
 * 
 * 纯 TypeScript 原生零依赖实现，确保完全本地化离线运行。
 */

// 1900-2050 年高精度农历数据编码表 (16-20位十六进制)
// 标准农历编码格式:
// bit 0-3 (最低 4 位): 闰月月份 (0 表示无闰月，1-12 表示闰几月)
// bit 4-15 (中间 12 位): 12 个农历月的大小月标志 (1 为大月30天，0 为小月29天；bit 15对应正月，bit 4对应腊月)
// bit 16-19 (最高 4 位 / 0x10000): 闰月大小月标志 (1 为大月30天，0 为小月29天)
export const LUNAR_INFO = [
  0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554, 0x056a0, 0x09ad0, 0x055d2, // 1900-1909
  0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250, 0x1d255, 0x0b540, 0x0d6a0, 0x0ada2, 0x095b0, 0x14977, // 1910-1919
  0x04970, 0x0a4b0, 0x0b4b5, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570, 0x052f2, 0x04970, // 1920-1929
  0x06566, 0x0d4a0, 0x0ea50, 0x06e95, 0x05ad0, 0x02b60, 0x186e3, 0x092e0, 0x1c8d7, 0x0c950, // 1930-1939
  0x0d4a0, 0x1d8a6, 0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950, 0x0b557, // 1940-1949
  0x06ca0, 0x0b550, 0x15355, 0x04da0, 0x0a5d0, 0x14573, 0x052d0, 0x0a9a8, 0x0e950, 0x06aa0, // 1950-1959
  0x0aea6, 0x0ab50, 0x04b60, 0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0, // 1960-1969
  0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558, 0x0b540, 0x0b5a0, 0x195a6, // 1970-1979
  0x095b0, 0x049b0, 0x0a974, 0x0a4b0, 0x0b27a, 0x06a50, 0x06d40, 0x0af46, 0x0ab60, 0x09570, // 1980-1989
  0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x055c0, 0x0ab60, 0x096d5, 0x092e0, // 1990-1999
  0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5, // 2000-2009
  0x0a950, 0x0b4a0, 0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0, 0x0a930, // 2010-2019
  0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530, // 2020-2029
  0x05aa0, 0x076a3, 0x096d0, 0x04afb, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45, // 2030-2039
  0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0, // 2040-2049
  0x14b63,                                                                                   // 2050
];

export const LUNAR_MONTH_NAMES = [
  "正月", "二月", "三月", "四月", "五月", "六月",
  "七月", "八月", "九月", "十月", "冬月", "腊月"
];

export const LUNAR_DAY_NAMES = [
  "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
  "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
  "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十"
];

export const TIAN_GAN = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
export const DI_ZHI = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
export const SHENG_XIAO = ["鼠", "牛", "虎", "兔", "龙", "蛇", "马", "羊", "猴", "鸡", "狗", "猪"];

export interface LunarDateResult {
  lunarYear: number;
  lunarMonth: number;
  lunarDay: number;
  isLeap: boolean;
  lunarMonthStr: string;
  lunarDayStr: string;
  ganzhiYear: string;
  ganzhiMonth: string;
  ganzhiDay: string;
  shengXiao: string;
  solarDate: string; // "YYYY-MM-DD"
}

export interface SolarDateResult {
  solarYear: number;
  solarMonth: number;
  solarDay: number;
  solarDateStr: string; // "YYYY-MM-DD"
}

/** 获取农历某年的闰月月份 (0 表示无闰月，1-12 表示闰几月) */
export function getLunarLeapMonth(year: number): number {
  if (year < 1900 || year > 2050) return 0;
  return LUNAR_INFO[year - 1900] & 0xf;
}

/** 获取农历某年闰月的天数 (29 或 30，无闰月返回 0) */
export function getLunarLeapDays(year: number): number {
  if (getLunarLeapMonth(year) === 0) return 0;
  return (LUNAR_INFO[year - 1900] & 0x10000) !== 0 ? 30 : 29;
}

/** 获取农历某年某正常月份的天数 (29 或 30) */
export function getLunarMonthDays(year: number, month: number): number {
  if (year < 1900 || year > 2050 || month < 1 || month > 12) return 30;
  // bit 15 is month 1, bit 4 is month 12
  return (LUNAR_INFO[year - 1900] & (0x10000 >> month)) !== 0 ? 30 : 29;
}

/** 获取农历某年总天数 */
export function getLunarYearDays(year: number): number {
  if (year < 1900 || year > 2050) return 365;
  let sum = 0;
  for (let m = 1; m <= 12; m++) {
    sum += getLunarMonthDays(year, m);
  }
  if (getLunarLeapMonth(year) > 0) {
    sum += getLunarLeapDays(year);
  }
  return sum;
}

// 1900-01-31 UTC 为农历 1900年正月初一
const BASE_UTC_MS = Date.UTC(1900, 0, 31);

/**
 * 公历转农历 (Solar -> Lunar)
 */
export function solarToLunar(solarYear: number, solarMonth: number, solarDay: number): LunarDateResult {
  const currentUtcMs = Date.UTC(solarYear, solarMonth - 1, solarDay);
  let offset = Math.round((currentUtcMs - BASE_UTC_MS) / 86400000);

  let lunarYear = 1900;
  let daysInLunarYear = 0;

  for (; lunarYear <= 2050 && offset > 0; lunarYear++) {
    daysInLunarYear = getLunarYearDays(lunarYear);
    offset -= daysInLunarYear;
  }

  if (offset < 0) {
    offset += daysInLunarYear;
    lunarYear--;
  }

  const leap = getLunarLeapMonth(lunarYear);
  const monthsSequence: Array<{ month: number; isLeap: boolean; days: number }> = [];
  for (let m = 1; m <= 12; m++) {
    monthsSequence.push({ month: m, isLeap: false, days: getLunarMonthDays(lunarYear, m) });
    if (leap === m) {
      monthsSequence.push({ month: m, isLeap: true, days: getLunarLeapDays(lunarYear) });
    }
  }

  let lunarMonth = 1;
  let isLeap = false;

  for (let i = 0; i < monthsSequence.length; i++) {
    const item = monthsSequence[i];
    if (offset < item.days) {
      lunarMonth = item.month;
      isLeap = item.isLeap;
      break;
    }
    offset -= item.days;
  }

  const lunarDay = offset + 1;

  // 年干支与生肖 (以农历年为准)
  const yOffset = (lunarYear - 4) % 60;
  const ganzhiYear = `${TIAN_GAN[(yOffset % 10 + 10) % 10]}${DI_ZHI[(yOffset % 12 + 12) % 12]}`;
  const shengXiao = SHENG_XIAO[(yOffset % 12 + 12) % 12];

  // 日干支计算 (儒略日标准)
  const a = Math.floor((14 - solarMonth) / 12);
  const y = solarYear + 4800 - a;
  const m = solarMonth + 12 * a - 3;
  const jdn =
    solarDay +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045;
  const dayOffset = (jdn + 49) % 60;
  const ganzhiDay = `${TIAN_GAN[dayOffset % 10]}${DI_ZHI[dayOffset % 12]}`;

  // 月干支
  const mGanBase = ((yOffset % 5) * 2 + 2) % 10;
  const ganzhiMonth = `${TIAN_GAN[(mGanBase + (lunarMonth - 1)) % 10]}${DI_ZHI[(lunarMonth + 1) % 12]}`;

  const monthName = LUNAR_MONTH_NAMES[Math.max(0, Math.min(11, lunarMonth - 1))];
  const lunarMonthStr = isLeap ? `闰${monthName}` : monthName;
  const lunarDayStr = LUNAR_DAY_NAMES[Math.max(0, Math.min(29, lunarDay - 1))];

  const sM = String(solarMonth).padStart(2, "0");
  const sD = String(solarDay).padStart(2, "0");

  return {
    lunarYear,
    lunarMonth,
    lunarDay,
    isLeap,
    lunarMonthStr,
    lunarDayStr,
    ganzhiYear,
    ganzhiMonth,
    ganzhiDay,
    shengXiao,
    solarDate: `${solarYear}-${sM}-${sD}`,
  };
}

/**
 * 农历转公历 (Lunar -> Solar)
 */
export function lunarToSolar(
  lunarYear: number,
  lunarMonth: number,
  lunarDay: number,
  isLeap: boolean = false
): SolarDateResult {
  const safeYear = Math.max(1900, Math.min(2050, lunarYear));
  let offset = 0;

  // 累加 1900 到 safeYear-1 的总天数
  for (let y = 1900; y < safeYear; y++) {
    offset += getLunarYearDays(y);
  }

  const leapMonth = getLunarLeapMonth(safeYear);

  for (let m = 1; m < lunarMonth; m++) {
    offset += getLunarMonthDays(safeYear, m);
    if (leapMonth > 0 && m === leapMonth) {
      offset += getLunarLeapDays(safeYear);
    }
  }

  // 如果请求的是本月的闰月，再加上本月的正常天数
  if (isLeap && leapMonth === lunarMonth) {
    offset += getLunarMonthDays(safeYear, lunarMonth);
  }

  offset += (lunarDay - 1);

  const solarDate = new Date(BASE_UTC_MS + offset * 86400000);
  const sYear = solarDate.getUTCFullYear();
  const sMonth = solarDate.getUTCMonth() + 1;
  const sDay = solarDate.getUTCDate();

  return {
    solarYear: sYear,
    solarMonth: sMonth,
    solarDay: sDay,
    solarDateStr: `${sYear}-${String(sMonth).padStart(2, "0")}-${String(sDay).padStart(2, "0")}`,
  };
}

/**
 * 获取农历某年的月份列表 (包含闰月选项，例如 ["正月", "二月", "闰二月"...])
 */
export function getLunarMonthsInYear(year: number): Array<{ month: number; isLeap: boolean; label: string }> {
  const leap = getLunarLeapMonth(year);
  const list: Array<{ month: number; isLeap: boolean; label: string }> = [];

  for (let m = 1; m <= 12; m++) {
    list.push({ month: m, isLeap: false, label: LUNAR_MONTH_NAMES[m - 1] });
    if (leap === m) {
      list.push({ month: m, isLeap: true, label: `闰${LUNAR_MONTH_NAMES[m - 1]}` });
    }
  }
  return list;
}

/**
 * 真太阳时 (True Solar Time) 与平太阳时 (Mean Solar Time) 校正算法
 */
export interface TrueSolarTimeResult {
  totalOffsetMinutes: number; // 总偏移分钟数 (四舍五入)
  totalOffsetSeconds: number; // 精确秒数
  lonOffsetMinutes: number;   // 经度产生的时差 (分钟)
  eotMinutes: number;          // 均时差 (分钟)
  trueSolarDateStr: string;   // 校正后的真太阳日期 "YYYY-MM-DD"
  trueSolarTimeStr: string;   // 校正后的真太阳时间 "HH:MM:SS"
  formattedOffset: string;    // 例如 "+12分30秒" 或 "-8分15秒"
}

export function computeTrueSolarTime(
  dateStr: string,
  timeStr: string,
  longitude: number = 120.0
): TrueSolarTimeResult {
  const [y, m, d] = (dateStr || "2000-01-01").split("-").map(Number);
  const [hh, mm, ss] = (timeStr || "12:00:00").split(":").map(Number);
  const dateObj = new Date(y, m - 1, d, hh || 0, mm || 0, ss || 0);

  // 计算年内第几天 (Day of Year, N)
  const startOfYear = new Date(y, 0, 1);
  const dayOfYear = Math.floor((dateObj.getTime() - startOfYear.getTime()) / 86400000) + 1;

  // 均时差计算 (单位：弧度与度)
  const B = ((360 * (dayOfYear - 81)) / 365) * (Math.PI / 180);
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B); // 分钟

  // 经度偏差计算 (东经 120° 为北京时间中央经线)
  const lonOffset = (longitude - 120.0) * 4.0; // 分钟

  const totalOffsetMinutes = lonOffset + eot;
  const totalOffsetSeconds = Math.round(totalOffsetMinutes * 60);

  // 产生校正后的新时间
  const correctedDate = new Date(dateObj.getTime() + totalOffsetSeconds * 1000);

  const cY = correctedDate.getFullYear();
  const cM = String(correctedDate.getMonth() + 1).padStart(2, "0");
  const cD = String(correctedDate.getDate()).padStart(2, "0");
  const cH = String(correctedDate.getHours()).padStart(2, "0");
  const cMin = String(correctedDate.getMinutes()).padStart(2, "0");
  const cS = String(correctedDate.getSeconds()).padStart(2, "0");

  const absSec = Math.abs(totalOffsetSeconds);
  const sign = totalOffsetSeconds >= 0 ? "+" : "-";
  const mPart = Math.floor(absSec / 60);
  const sPart = absSec % 60;
  const formattedOffset = `${sign}${mPart}分${sPart > 0 ? `${sPart}秒` : ""}`;

  return {
    totalOffsetMinutes: Math.round(totalOffsetMinutes),
    totalOffsetSeconds,
    lonOffsetMinutes: Number(lonOffset.toFixed(2)),
    eotMinutes: Number(eot.toFixed(2)),
    trueSolarDateStr: `${cY}-${cM}-${cD}`,
    trueSolarTimeStr: `${cH}:${cMin}:${cS}`,
    formattedOffset,
  };
}
