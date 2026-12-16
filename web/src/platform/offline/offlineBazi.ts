import { Solar } from "lunar-javascript";
import { parseBaziCivilTime } from "../baziOfflineCivilOriginal";
import { resolveDayBoundaryOptions } from "../yizhangjing/dayBoundaryOptions.js";
import { buildLocalBaziResult } from "../zeri/baziLunarLocal.js";

export const HEAVENLY_STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
export const EARTHLY_BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

export const HIDDEN_STEMS: [string, string][][] = [
  [["癸", "Water"]],                                              // 子
  [["己", "Earth"], ["癸", "Water"], ["辛", "Metal"]],             // 丑
  [["甲", "Wood"], ["丙", "Fire"], ["戊", "Earth"]],               // 寅
  [["乙", "Wood"]],                                              // 卯
  [["戊", "Earth"], ["乙", "Wood"], ["癸", "Water"]],             // 辰
  [["丙", "Fire"], ["庚", "Metal"], ["戊", "Earth"]],             // 巳
  [["丁", "Fire"], ["己", "Earth"]],                             // 午
  [["己", "Earth"], ["丁", "Fire"], ["乙", "Wood"]],             // 未
  [["庚", "Metal"], ["壬", "Water"], ["戊", "Earth"]],             // 申
  [["辛", "Metal"]],                                              // 酉
  [["戊", "Earth"], ["辛", "Metal"], ["丁", "Fire"]],             // 戌
  [["壬", "Water"], ["甲", "Wood"]],                              // 亥
];

export const NA_YIN = [
  "海中金", "海中金", "炉中火", "炉中火", "大林木", "大林木", "路旁土", "路旁土", "剑锋金", "剑锋金",
  "山头火", "山头火", "涧下水", "涧下水", "城头土", "城头土", "白蜡金", "白蜡金", "杨柳木", "杨柳木",
  "泉中水", "泉中水", "屋上土", "屋上土", "霹雳火", "霹雳火", "松柏木", "松柏木", "长流水", "长流水",
  "沙中金", "沙中金", "山下火", "山下火", "平地木", "平地木", "壁上土", "壁上土", "金箔金", "金箔金",
  "覆灯火", "覆灯火", "天河水", "天河水", "大驿土", "大驿土", "钗钏金", "钗钏金", "桑柘木", "桑柘木",
  "大溪水", "大溪水", "沙中土", "沙中土", "天上火", "天上火", "石榴木", "石榴木", "大海水", "大海水",
];

export const SixtyJiaZi = [
  "甲子", "乙丑", "丙寅", "丁卯", "戊辰", "己巳", "庚午", "辛未", "壬申", "癸酉",
  "甲戌", "乙亥", "丙子", "丁丑", "戊寅", "己卯", "庚辰", "辛巳", "壬午", "癸未",
  "甲申", "乙酉", "丙戌", "丁亥", "戊子", "己丑", "庚寅", "辛卯", "壬辰", "癸巳",
  "甲午", "乙未", "丙申", "丁酉", "戊戌", "己亥", "庚子", "辛丑", "壬寅", "癸卯",
  "甲辰", "乙巳", "丙午", "丁未", "戊申", "己酉", "庚戌", "辛亥", "壬子", "癸丑",
  "甲寅", "乙卯", "丙辰", "丁巳", "戊午", "己未", "庚申", "辛酉", "壬戌", "癸亥",
];

const ZHI_ORDER = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const STEM_ORDER = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];

export function getXunEmpty(stem: string, branch: string): string {
  const sIdx = STEM_ORDER.indexOf(stem);
  const bIdx = ZHI_ORDER.indexOf(branch);
  if (sIdx === -1 || bIdx === -1) return "";
  const diff = ((bIdx - sIdx) % 12 + 12) % 12;
  const emptyMap: Record<number, string> = {
    0: "戌亥",
    10: "申酉",
    8: "午未",
    6: "辰巳",
    4: "寅卯",
    2: "子丑",
  };
  return emptyMap[diff] || "";
}

const CHANG_SHENG_START: Record<string, { start: number; forward: boolean }> = {
  甲: { start: 11, forward: true },
  丙: { start: 2, forward: true },
  戊: { start: 2, forward: true },
  庚: { start: 5, forward: true },
  壬: { start: 8, forward: true },
  乙: { start: 6, forward: false },
  丁: { start: 9, forward: false },
  己: { start: 9, forward: false },
  辛: { start: 0, forward: false },
  癸: { start: 3, forward: false },
};

const CHANG_SHENG_NAMES = [
  "长生", "沐浴", "冠带", "临官", "帝旺", "衰", "病", "死", "墓", "绝", "胎", "养",
];

export function getChangSheng(dayStem: string, branch: string): string {
  const cfg = CHANG_SHENG_START[dayStem];
  const bIdx = ZHI_ORDER.indexOf(branch);
  if (!cfg || bIdx === -1) return "";
  const step = cfg.forward
    ? ((bIdx - cfg.start) % 12 + 12) % 12
    : ((cfg.start - bIdx) % 12 + 12) % 12;
  return CHANG_SHENG_NAMES[step] || "";
}

type OfflineBaziInput = Record<string, unknown>;

const pillarRoles = [
  ["year", "year", "年柱"],
  ["month", "month", "月柱"],
  ["day", "day", "日柱"],
  ["hour", "time", "时柱"],
] as const;

/** Browser fallback for the original local chart, with the existing offline response aliases. */
export function computeBazi(params: OfflineBaziInput) {
  // Preserve validation and named gender values at the application boundary.
  if (params === null) void (params as unknown as OfflineBaziInput).date;
  parseBaziCivilTime(params);
  const femaleValues: unknown[] = [0, "0", false, "female", "Female", "坤造"];
  const isFemale = femaleValues.includes(params.gender);
  const { tianyiSchool } = (params.options ?? {}) as OfflineBaziInput;
  const school = (tianyiSchool ?? params.tianyiSchool) === "ziping" ? "ziping" : "xieji";
  const result = buildLocalBaziResult({
    ...params,
    ...resolveDayBoundaryOptions(params),
    tianyiSchool: school,
    gender: isFemale ? 0 : 1,
  });
  const { bazi } = result;
  const { fourColumns, direction, mainDirection, smallDirection, nongli, directTime, directInfo,
    wuxingStat, gejuYongShen, fenYe, mangpai } = bazi;

  const pillars = Object.fromEntries(pillarRoles.map(([key, column, role]) => {
    const pillar = fourColumns[column];
    return [key, {
      role,
      stem: pillar.stem.cell,
      branch: pillar.branch.cell,
      tenGod: pillar.stem.relative,
      nayin: pillar.naying,
      hiddenStems: pillar.stemInBranch.map((stem: { cell: string; element: string; relative: string }) => ({
        stem: stem.cell,
        element: stem.element,
        tenGod: stem.relative,
      })),
    }];
  }));
  const [date, time] = nongli.birth.split(" ");
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute, second] = time.split(":").map(Number);
  const solar = Solar.fromYmdHms(year, month, day, hour, minute, second);
  const dayMaster = fourColumns.day.stem.cell;
  const seasonStrength = wuxingStat?.dayMaster?.verdict || "";
  const compatibleColumns = { ...fourColumns, tianyiSchool: school };

  return {
    ...result,
    kind: "bazi",
    bazi: {
      ...bazi,
      fourColumns: compatibleColumns,
      dayMaster: { stem: dayMaster, element: fourColumns.day.stem.element, verdict: seasonStrength },
      wuxing: wuxingStat,
      geju: gejuYongShen?.geju,
      yongshen: gejuYongShen?.schools,
      dayun: direction.map((period: typeof direction[number]) => ({
        age: period.age,
        stem: period.mainDirect.stem.cell,
        branch: period.mainDirect.branch.cell,
        year: period.startYear,
      })),
    },
    fourColumns: compatibleColumns,
    direction,
    mainDirection,
    smallDirection,
    nongli,
    solarDate: `${year}-${month}-${day} ${hour}:${String(minute).padStart(2, "0")}`,
    jdn: Math.floor(solar.getJulianDay()),
    dayMaster,
    pillars,
    pattern: gejuYongShen?.geju?.name || "",
    usefulGod: gejuYongShen?.yongshen?.xi?.join("、") || "",
    seasonStrength,
    directInfo,
    directTime,
    wuxingStat,
    gejuYongShen,
    fenYe,
    mangpai,
  };
}
