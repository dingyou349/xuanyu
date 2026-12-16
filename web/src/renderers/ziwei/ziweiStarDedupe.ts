import type { ZiWeiStar } from "./ziweiConstants";

export type MinorStarGroup = "othersGood" | "othersBad" | "small";

export interface DisplayMinorStar {
  /** 原始星名（供读星卡词典与四化检索使用） */
  name: string;
  /** 宫格内展示用的精简名（若同宫同名则附神系短前缀消歧） */
  displayName: string;
  /** 星曜亮度 */
  starlight?: string;
  /** 主要归属分组 */
  group: MinorStarGroup;
  /** 神系来源标签（供读星卡与提示使用） */
  systemTag?: string;
  /** 若同宫存在异体或同源重名合并，记录合并说明 */
  mergedSystems?: string[];
}

/** 岁前十二神标准名 */
const SUIQIAN_SET = new Set([
  "岁建", "晦气", "丧门", "贯索", "官符", "小耗",
  "大耗", "岁破", "龙德", "白虎", "天德", "吊客", "病符",
]);

/** 博士十二神标准名 */
const BOSHI_SET = new Set([
  "博士", "力士", "青龙", "小耗", "将军", "奏书",
  "飞廉", "蜚廉", "喜神", "病符", "大耗", "伏兵", "官府",
]);

/** 将前十二神标准名 */
const JIANGQIAN_SET = new Set([
  "将星", "攀鞍", "岁驿", "息神", "华盖", "劫煞",
  "灾煞", "天煞", "指背", "咸池", "月煞", "亡神",
]);

/** 规范异体星名（如 飞廉/蜚廉 视为同源名） */
function canonicalStarKey(name: string): string {
  const trimmed = name.trim();
  if (trimmed === "飞廉" || trimmed === "蜚廉") return "蜚廉";
  return trimmed;
}

function inferSmallSystem(name: string, smallOccurrenceIndex: number): { short: string; full: string } {
  // 博士十二神与岁前十二神共有的重名星：小耗、大耗、病符
  if (name === "小耗" || name === "大耗" || name === "病符") {
    return smallOccurrenceIndex === 0
      ? { short: "博", full: "博士十二神" }
      : { short: "岁", full: "岁前十二神" };
  }
  if (JIANGQIAN_SET.has(name)) return { short: "将", full: "将前十二神" };
  if (SUIQIAN_SET.has(name)) return { short: "岁", full: "岁前十二神" };
  if (BOSHI_SET.has(name)) return { short: "博", full: "博士十二神" };
  return { short: "神", full: "十二神煞" };
}

/**
 * 对单宫内的杂曜吉星、杂曜凶星与十二神进行去重与神系消歧：
 * - 同宫内若杂曜与十二神出现同名/异体（如 `咸池×2`、`华盖×2`、`天德×2`、`蜚廉/飞廉`），
 *   保留一份主展示条目并记录所属神系，避免宫格内视觉重复；
 * - 若十二神内部本身存在双神系同名（如博士小耗 + 岁前小耗），按开关策略以 `博·小耗` / `岁·小耗`
 *   清晰标注，或当 showSmall 关闭时只显示杂曜。
 */
export function buildPalaceMinorStars(params: {
  existingStars?: ZiWeiStar[];
  starsOthersGood?: ZiWeiStar[];
  starsOthersBad?: ZiWeiStar[];
  starsSmall?: ZiWeiStar[];
  showOthers: boolean;
  showSmall: boolean;
  maxOthersGood?: number;
  maxOthersBad?: number;
  maxSmall?: number;
}): {
  othersGood: DisplayMinorStar[];
  othersBad: DisplayMinorStar[];
  small: DisplayMinorStar[];
} {
  const {
    existingStars = [],
    starsOthersGood = [],
    starsOthersBad = [],
    starsSmall = [],
    showOthers,
    showSmall,
    maxOthersGood = 4,
    maxOthersBad = 4,
    maxSmall = 4,
  } = params;

  const seenCanonical = new Map<string, DisplayMinorStar>();
  for (const star of existingStars) {
    if (!star?.name) continue;
    const key = canonicalStarKey(star.name);
    if (!seenCanonical.has(key)) {
      seenCanonical.set(key, {
        name: star.name,
        displayName: star.name,
        starlight: star.starlight,
        group: "othersGood",
        systemTag: "正辅星曜",
      });
    }
  }
  const othersGood: DisplayMinorStar[] = [];
  const othersBad: DisplayMinorStar[] = [];
  const small: DisplayMinorStar[] = [];

  if (showOthers) {
    for (const star of starsOthersGood) {
      if (!star?.name) continue;
      const key = canonicalStarKey(star.name);
      if (seenCanonical.has(key)) continue;
      const entry: DisplayMinorStar = {
        name: star.name,
        displayName: star.name,
        starlight: star.starlight,
        group: "othersGood",
        systemTag: "杂曜吉星",
      };
      seenCanonical.set(key, entry);
      if (othersGood.length < maxOthersGood) othersGood.push(entry);
    }

    for (const star of starsOthersBad) {
      if (!star?.name) continue;
      const key = canonicalStarKey(star.name);
      if (seenCanonical.has(key)) continue;
      const entry: DisplayMinorStar = {
        name: star.name,
        displayName: star.name,
        starlight: star.starlight,
        group: "othersBad",
        systemTag: "杂曜煞星",
      };
      seenCanonical.set(key, entry);
      if (othersBad.length < maxOthersBad) othersBad.push(entry);
    }
  }

  if (showSmall) {
    const smallCountByKey = new Map<string, number>();
    for (const star of starsSmall) {
      if (!star?.name) continue;
      const key = canonicalStarKey(star.name);
      const occ = smallCountByKey.get(key) ?? 0;
      smallCountByKey.set(key, occ + 1);
      const sys = inferSmallSystem(star.name, occ);

      const existing = seenCanonical.get(key);
      if (existing) {
        // 如果已由杂曜收录（如杂曜咸池/华盖/天德/蜚廉），合并神系来源而不重复占宫格位
        if (existing.group !== "small") {
          existing.mergedSystems = Array.from(
            new Set([...(existing.mergedSystems || [existing.systemTag || "杂曜"]), sys.full]),
          );
          continue;
        }
        // 同属十二神内部重名（如 博士小耗 + 岁前小耗）：给两条都加上短前缀消歧
        const prevSys = inferSmallSystem(existing.name, 0);
        existing.displayName = `${prevSys.short}·${existing.name}`;
        existing.systemTag = prevSys.full;
        if (small.length < maxSmall) {
          small.push({
            name: star.name,
            displayName: `${sys.short}·${star.name}`,
            starlight: star.starlight,
            group: "small",
            systemTag: sys.full,
          });
        }
        continue;
      }

      const entry: DisplayMinorStar = {
        name: star.name,
        displayName: star.name,
        starlight: star.starlight,
        group: "small",
        systemTag: sys.full,
      };
      seenCanonical.set(key, entry);
      if (small.length < maxSmall) small.push(entry);
    }
  }

  return { othersGood, othersBad, small };
}
