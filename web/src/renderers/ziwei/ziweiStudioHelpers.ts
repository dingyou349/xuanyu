import { zwLunarHourZhi } from "../../ai/original/eastern/ziweiVerbatim/ZiWeiHelper";
import { ZIWEI_SCHOOL_PRESETS } from "../../platform/zeri/ziweiPresets.js";
import starLightBase from "../../platform/ziwei/tables/ziweistarlight.json";
import starLightQuanshu from "../../platform/ziwei/tables/ziweistarlight_quanshu.json";
import starLightQuanshuFull from "../../platform/ziwei/tables/ziweistarlight_quanshu_full.json";
import { readZiWeiExtraOptions } from "../../platform/ziwei/ziweiExtraOptions";
import {
  DEFAULT_ZIWEI_ENGINE_OPTIONS,
  hasZiWeiLongitude,
  readZiWeiEngineOptions,
} from "../../platform/ziwei/ziweiOptions";
import {
  DI_ZI,
  type ZiWeiChartData,
  type ZiWeiHouseData,
  type ZiWeiStar,
} from "./ziweiConstants";
import type { ChartStarRef, StarLightTable } from "./ziweiDisplayOverrides";
import { detectPatterns, type ZiWeiPatternResult } from "./ziweiPatterns";
import type { ZiWeiDisplayOptions, ZiWeiSchoolOptions } from "./ziweiSettingsConfig";
import type { ZiWeiLimitItem } from "./ZiWeiSideDock";
import { asRecord, type ZiWeiChartLike, type ZiWeiNongliLike } from "./ziweiTypes";

export const STAR_LIGHT_SOURCES: Record<string, StarLightTable> = {
  quanshu: starLightQuanshu as unknown as StarLightTable,
  quanshu_full: starLightQuanshuFull as unknown as StarLightTable,
};

/** 默认「经典通用」内置表：自定义亮度表未覆盖的星/支回退到它（同口径）。 */
export const STAR_LIGHT_BASE = starLightBase as unknown as StarLightTable;

export const ZIWEI_PALACE_ANCHOR_RULES: ReadonlyArray<{ key: string; patterns: readonly string[] }> = [
  { key: "ming", patterns: ["palace_ming", "命宫"] },
  { key: "shen", patterns: ["palace_shen", "身宫"] },
  { key: "xiongdi", patterns: ["palace_xiongdi", "兄弟宫", "兄弟"] },
  { key: "fuqi", patterns: ["palace_fuqi", "夫妻宫", "夫妻"] },
  { key: "zinv", patterns: ["palace_zinv", "子女宫", "子女"] },
  { key: "caibo", patterns: ["palace_caibo", "财帛宫", "财帛"] },
  { key: "jie", patterns: ["palace_jie", "疾厄宫", "疾厄"] },
  { key: "qianyi", patterns: ["palace_qianyi", "迁移宫", "迁移"] },
  { key: "jiaoyou", patterns: ["palace_jiaoyou", "交友宫", "奴仆宫", "交友", "奴仆"] },
  { key: "guanlu", patterns: ["palace_guanlu", "官禄宫", "事业宫", "官禄", "事业"] },
  { key: "tianzhai", patterns: ["palace_tianzhai", "田宅宫", "田宅"] },
  { key: "fude", patterns: ["palace_fude", "福德宫", "福德"] },
  { key: "fumu", patterns: ["palace_fumu", "父母宫", "父母"] },
];

export const ZIWEI_STAR_NAMES = [
  "紫微", "天机", "太阳", "武曲", "天同", "廉贞", "天府", "太阴",
  "贪狼", "巨门", "天相", "天梁", "七杀", "破军", "左辅", "右弼",
  "文昌", "文曲", "天魁", "天钺", "禄存", "天马", "火星", "铃星",
  "擎羊", "陀罗", "地空", "地劫",
] as const;

export const DEFAULT_SCHOOL_OPTIONS: ZiWeiSchoolOptions = {
  ...DEFAULT_ZIWEI_ENGINE_OPTIONS,
  sihuaSchool: "beipai",
  brightnessSource: "zi_jian",
};

export const SIHUA_SCHOOL_LABELS: Record<string, string> = {
  beipai: "通用飞星派",
  zhongzhou: "王亭之中州派",
  quanshu: "紫微斗数全书系",
  beixiang: "北派秘传",
  custom: "自定义四化表",
};

export function createDefaultDisplayOptions(zeriMode: boolean): ZiWeiDisplayOptions {
  return {
    showTips: true,
    showOthers: true,
    showSmall: !zeriMode,
    showStarLight: true,
    showLaiyin: true,
    showBodyPalace: true,
    showSfszLine: true,
    zihuaAlways: !zeriMode,
    sixEvilBlack: false,
    showMingSihua: !zeriMode,
    showDaySihua: false,
    showYearAges: !zeriMode,
    showXiaoxianAges: !zeriMode,
    centerContent: zeriMode ? "clean" : "bazi",
  };
}

export function presetPatchFromKey(key: string): Partial<ZiWeiSchoolOptions> | null {
  const preset = (ZIWEI_SCHOOL_PRESETS as Record<string, Record<string, unknown>>)[key];
  if (!preset) return null;
  const { label: _label, sihua, ...rest } = preset;
  return {
    ...(rest as Partial<ZiWeiSchoolOptions>),
    ...(sihua !== undefined ? { sihuaSchool: String(sihua) } : {}),
  };
}

/**
 * 从存档/后端盘 params 恢复传本选项（非法值不静默吞掉：回显默认并给出提示）。
 * 缺经度时真太阳时不可用，回显「直接时间」并说明。
 */
export function restoreZiWeiSchoolOptions(params: unknown): {
  options: ZiWeiSchoolOptions;
  notice: string | null;
} {
  try {
    const engine = readZiWeiEngineOptions(params);
    const extras = readZiWeiExtraOptions(params);
    const rec = asRecord(params);
    const relatives = Array.isArray(rec?.taiSuiRelatives)
      ? { taiSuiRelatives: rec.taiSuiRelatives }
      : {};
    const hasLon = hasZiWeiLongitude(params);
    if (engine.timeAlg === 0 && !hasLon) {
      return {
        options: { ...DEFAULT_SCHOOL_OPTIONS, ...engine, ...extras, ...relatives, timeAlg: 1 },
        notice: "存档选择了真太阳时，但缺出生地经度，已回退直接时间。",
      };
    }
    return {
      options: { ...DEFAULT_SCHOOL_OPTIONS, ...engine, ...extras, ...relatives },
      notice: null,
    };
  } catch (error) {
    return {
      options: { ...DEFAULT_SCHOOL_OPTIONS },
      notice: `存档传本参数非法，已回退默认口径：${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

export function buildActiveChartWithFourPillars(
  base: ZiWeiChartLike | null | undefined,
): ZiWeiChartLike {
  if (!base || typeof base !== "object") return {};
  if (base.fourPillars) return base;
  const nl: ZiWeiNongliLike =
    base.nongli && typeof base.nongli === "object" ? base.nongli : {};
  const fc = base.fourColumns && typeof base.fourColumns === "object" ? base.fourColumns : {};
  const col = (k: string) => fc[k]?.ganzi || fc[k]?.ganZhi || "";
  const fourPillars = {
    year: col("year") || nl.yearJieqi || (nl.year != null ? String(nl.year) : ""),
    month: col("month") || nl.monthGanZi || "",
    day: col("day") || nl.dayGanZi || "",
    time: col("time") || nl.time || "",
  };
  if (!fourPillars.year && !fourPillars.month && !fourPillars.day && !fourPillars.time) {
    return base;
  }
  return { ...base, fourPillars };
}

export function resolveBirthYearGan(activeChart: ZiWeiChartLike | null | undefined): string {
  if (activeChart?.yearGan) return activeChart.yearGan;
  if (typeof activeChart?.nongli === "object" && activeChart.nongli?.yearGanZi) {
    return activeChart.nongli.yearGanZi.charAt(0);
  }
  if (typeof activeChart?.nongli === "string" && activeChart.nongli.length > 0) {
    return activeChart.nongli.charAt(0);
  }
  if (typeof activeChart?.fourPillars === "string" && activeChart.fourPillars.length > 0) {
    return activeChart.fourPillars.charAt(0);
  }
  if (typeof activeChart?.fourPillars === "object" && activeChart.fourPillars?.year) {
    return String(activeChart.fourPillars.year).charAt(0);
  }
  return "甲";
}

export function resolveDayStem(activeChart: ZiWeiChartLike | null | undefined): string {
  const fp = activeChart?.fourPillars;
  const raw =
    typeof fp === "string"
      ? fp.trim().split(/\s+/)[2]
      : fp && typeof fp === "object"
        ? fp.day
        : "";
  return raw ? String(raw).charAt(0) : "";
}

export function resolveGenderFlags(
  activeChart: ZiWeiChartLike | null | undefined,
  paramGender?: unknown,
): { isFemale: boolean; isYang: boolean } {
  const rawG = String(activeChart?.gender || paramGender || "").toLowerCase();
  const isFemale = rawG === "female" || rawG === "女" || rawG === "坤造" || rawG === "0";
  const rawPol = String(activeChart?.yearPolar || "").toLowerCase();
  const isYang = rawPol === "positive" || rawPol === "阳" || rawPol.includes("阳");
  return { isFemale, isYang };
}

export function formatLunarSummary(activeChart: ZiWeiChartLike | null | undefined): string {
  if (typeof activeChart?.nongli === "object" && activeChart.nongli) {
    const nl = activeChart.nongli;
    const yearText = nl.yearGanZi || nl.year || "";
    const hz = zwLunarHourZhi(activeChart);
    return `${yearText}年 ${nl.month || ""} ${nl.day || ""}${hz ? ` ${hz}时` : ""}`
      .replace(/\s+/g, " ")
      .trim();
  }
  return typeof activeChart?.nongli === "string" ? activeChart.nongli : "";
}

export function collectChartStarsForCustom(normalizedHouses: ZiWeiHouseData[]): ChartStarRef[] {
  const refs: ChartStarRef[] = [];
  const seen = new Set<string>();
  for (const house of normalizedHouses) {
    const branch = (house.ganzi || "").slice(-1);
    if (!DI_ZI.includes(branch)) continue;
    const groups = [
      house.starsMain,
      house.starsAssist,
      house.starsEvil,
      house.starsSmall,
      house.starsOthersGood,
      house.starsOthersBad,
    ];
    for (const group of groups) {
      if (!Array.isArray(group)) continue;
      for (const star of group) {
        const name = typeof star?.name === "string" ? star.name : "";
        if (!name) continue;
        const key = `${name}@${branch}`;
        if (seen.has(key)) continue;
        seen.add(key);
        refs.push({ name, branch, starlight: star?.starlight });
      }
    }
  }
  return refs;
}

export function applyBrightnessOverrides(
  normalizedHouses: ZiWeiHouseData[],
  resolveStarLight: (starName: string, branch: string, current?: string) => string | undefined,
): ZiWeiHouseData[] {
  const decorateStar = (star: ZiWeiStar, branch: string): ZiWeiStar => {
    const next = resolveStarLight(star.name, branch, star.starlight);
    return next === star.starlight ? star : { ...star, starlight: next };
  };
  return normalizedHouses.map((house) => {
    const branch = (house.ganzi || "").slice(-1);
    if (!DI_ZI.includes(branch)) return house;
    const decorateList = (list?: ZiWeiStar[]) =>
      list?.map((star) => decorateStar(star, branch));
    return {
      ...house,
      starsMain: decorateList(house.starsMain),
      starsAssist: decorateList(house.starsAssist),
      starsEvil: decorateList(house.starsEvil),
      starsSmall: decorateList(house.starsSmall),
      starsOthersGood: decorateList(house.starsOthersGood),
      starsOthersBad: decorateList(house.starsOthersBad),
    };
  });
}

export function buildHouseByZiMap(houses: ZiWeiHouseData[]): Map<number, ZiWeiHouseData> {
  const map = new Map<number, ZiWeiHouseData>();
  for (let i = 0; i < houses.length; i++) {
    const house = houses[i];
    const ziChar = house.ganzi?.slice(-1);
    const zIdx = DI_ZI.indexOf(ziChar);
    map.set(zIdx >= 0 ? zIdx : i % 12, house);
  }
  return map;
}

export function buildLimitsList(houses: ZiWeiHouseData[]): ZiWeiLimitItem[] {
  return houses
    .map((h, idx) => {
      const ziChar = h.ganzi?.slice(-1);
      const zIdx = DI_ZI.indexOf(ziChar);
      return {
        originalIndex: idx,
        ziIndex: zIdx >= 0 ? zIdx : idx,
        name: h.name,
        ganzi: h.ganzi,
        direction: h.direction,
      };
    })
    .filter((item) => Array.isArray(item.direction))
    .sort((a, b) => (a.direction?.[0] || 0) - (b.direction?.[0] || 0));
}

export function resolveDetectedPatterns(
  activeChart: ZiWeiChartLike,
  normalizedHouses: ZiWeiHouseData[],
): ZiWeiPatternResult[] {
  const tablePatterns =
    normalizedHouses.length >= 12
      ? detectPatterns({ ...activeChart, houses: normalizedHouses })
      : [];
  if (tablePatterns.length > 0) return tablePatterns;
  const inline = Array.isArray(activeChart?.patterns) ? activeChart.patterns : [];
  const out: ZiWeiPatternResult[] = [];
  for (const p of inline) {
    if (!p || !p.name) continue;
    out.push({
      name: p.name,
      category: p.category || "富贵",
      duanyi: p.duanyi || "",
      source_ref: p.source_ref || "补充格局",
      broken: Boolean(p.broken),
      logic: p.logic,
    });
  }
  return out;
}

export function buildZiWeiAiSnapshotText(params: {
  chartName?: string;
  activeChart: ZiWeiChartLike;
  normalizedHouses: ZiWeiHouseData[];
  lunarStr: string;
  genderLabel: string;
  birthYearGan: string;
  birthSiHua: readonly string[];
  detectedPatternsList: ZiWeiPatternResult[];
}): string {
  const {
    chartName,
    activeChart,
    normalizedHouses,
    lunarStr,
    genderLabel,
    birthYearGan,
    birthSiHua,
    detectedPatternsList,
  } = params;
  const fp = activeChart?.fourPillars;
  const fourPillarsText =
    typeof fp === "string" && fp
      ? fp
      : fp && typeof fp === "object"
        ? [fp.year, fp.month, fp.day, fp.time].filter(Boolean).join(" ")
        : "";
  const lines = [
    `盘名：${chartName || "紫微命盘"}；生辰：${lunarStr || fourPillarsText || "暂无数据"}；${genderLabel}`,
    `五行局：${activeChart?.wuxingJuText || "暂无数据"}；命主：${activeChart?.lifeMaster || "暂无数据"}；身主：${activeChart?.bodyMaster || "暂无数据"}；四柱：${fourPillarsText || "暂无数据"}`,
    `生年四化（${birthYearGan}）：禄${birthSiHua[0]} 权${birthSiHua[1]} 科${birthSiHua[2]} 忌${birthSiHua[3]}`,
    ...normalizedHouses.map((house) => {
      const mains =
        (house.starsMain || [])
          .map((star) => `${star.name}${star.starlight ? `(${star.starlight})` : ""}`)
          .join("、") || "无主星";
      const limit =
        Array.isArray(house.direction) && house.direction.length >= 2
          ? `${house.direction[0]}-${house.direction[1]}岁`
          : "暂无数据";
      return `· ${house.name || "未名宫"}${house.isLife ? "【命宫】" : ""}${house.isBody ? "【身宫】" : ""} [${house.ganzi || "干支暂无数据"}] 主星：${mains}；大限：${limit}`;
    }),
    `格局：${
      detectedPatternsList.length
        ? detectedPatternsList.map((p) => p.name).filter(Boolean).join("、")
        : "未检出"
    }`,
  ];
  return lines.join("\n");
}

export function toZiWeiChartData(
  activeChart: ZiWeiChartLike,
  houses: ZiWeiHouseData[],
): ZiWeiChartData {
  const nongli =
    typeof activeChart.nongli === "string"
      ? activeChart.nongli
      : activeChart.nongli
        ? {
            ...activeChart.nongli,
            year: activeChart.nongli.year != null ? String(activeChart.nongli.year) : undefined,
          }
        : undefined;
  const patterns = Array.isArray(activeChart.patterns)
    ? activeChart.patterns
        .filter((p): p is { name: string; category?: string; duanyi?: string; source_ref?: string } =>
          Boolean(p && p.name),
        )
        .map((p) => ({
          name: p.name,
          category: p.category,
          duanyi: p.duanyi,
          source_ref: p.source_ref,
        }))
    : undefined;
  return {
    ...activeChart,
    gender: activeChart.gender != null ? String(activeChart.gender) : undefined,
    nongli,
    patterns,
    houses,
  };
}
